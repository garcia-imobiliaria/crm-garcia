// Cópia do Hermano para a produção (M1-07). Nesta máquina, a cópia restaurada (sem anonimizar)
// passa às migrações atuais, as fotos baixadas por ele viram objetos no disco, com o prefixo da
// produção, e saem dois arquivos: `carga.sql`, que troca o banco novo da produção numa transação
// só, e `fotos.tar`, com os arquivos para o volume `uploads`.
import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { PASTA_MIGRACOES } from "@crm/database";
import { prepararFoto, tipoDaImagem } from "@crm/domain/src/armazenamento/conteudo";
import { driverDisco } from "@crm/domain/src/armazenamento/drivers";

import { prepararCopia, sqlParaOServidor } from "./banco";

import type { Pool } from "pg";

import type { TipoImagem } from "@crm/domain/src/armazenamento/conteudo";
import type { Driver } from "@crm/domain/src/armazenamento/drivers";

/** Prefixo das chaves da produção: o `ARMAZENAMENTO_PREFIXO` de `deploy/compose.yml`. */
export const PREFIXO_PRODUCAO = "producao";

/** `server_version_num` do banco da produção (`postgres:16` em `deploy/compose.yml`). */
const VERSAO_PRODUCAO = 160_000;

/** Índice, no journal do Drizzle, da última migração aplicada na cópia do Hermano (0010). */
const ULTIMA_DA_COPIA = 10;

/** `created_at` das duas migrações do ramo `Cadastro` do Hermano, fora do `dev`. */
const MIGRACOES_DO_CADASTRO = new Set([1_795_573_469_153, 1_795_574_916_217]);

const CABECALHO = "foto_id,imovel_id,ordem,capa,arquivo";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NOME_DE_ARQUIVO = /^[\w-]+\.\w+$/;
const TIPOS: readonly TipoImagem[] = ["image/jpeg", "image/png", "image/webp"];

/** Uma foto do banco e o arquivo baixado para ela. */
export interface LinhaManifesto {
	foto: string;
	arquivo: string;
}

/** O que o preparo fez, só contagens. */
export interface ResumoProducao {
	/** Fotos de imóveis que passaram a apontar para um objeto. */
	fotos: number;

	/** Objetos criados para as fotos de imóveis (uma imagem pode servir a mais de uma foto). */
	arquivos: number;

	/** Fotos de imóveis que continuam no link do Imobzi (sem arquivo baixado ou com arquivo inválido). */
	semArquivo: number;
	fotosDeContatos: number;

	/** Contas importadas, todas sem acesso. */
	contas: number;
}

/**
 * Campos de uma linha do CSV do Hermano (separados por vírgula, cada um entre aspas, sem vírgulas
 * dentro).
 *
 * @param linha - Linha do arquivo.
 *
 * @returns Os valores, sem aspas.
 */
function campos(linha: string): string[] {
	return linha.split(",").map((valor) => valor.trim().replace(/^"(.*)"$/, "$1"));
}

/**
 * Lê o `manifesto-fotos.csv` que acompanha a cópia.
 *
 * @param csv - Conteúdo do arquivo.
 *
 * @returns Cada foto com o nome do arquivo dela na pasta `fotos/`.
 *
 * @throws {Error} Quando o cabeçalho ou uma linha foge do formato.
 */
export function lerManifesto(csv: string): LinhaManifesto[] {
	const [cabecalho = "", ...linhas] = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
	if (campos(cabecalho).join(",") !== CABECALHO)
		throw new Error(`Cabeçalho do manifesto inesperado: esperava ${CABECALHO}.`);
	return linhas.flatMap((linha, posicao) => {
		if (!linha.trim()) return [];
		const valores = campos(linha);
		const [foto = "", , , , arquivo = ""] = valores;
		if (valores.length !== 5 || !UUID.test(foto) || !NOME_DE_ARQUIVO.test(arquivo))
			throw new Error(`Linha ${String(posicao + 2)} do manifesto inválida.`);
		return [{ foto, arquivo }];
	});
}

/**
 * Tipo de um arquivo baixado, pelo conteúdo (os arquivos do Hermano não têm extensão de imagem).
 *
 * @param bytes - Conteúdo do arquivo.
 *
 * @returns O tipo da imagem, ou `null` quando não é uma imagem aceita.
 */
export function tipoDoArquivo(bytes: Uint8Array): TipoImagem | null {
	return TIPOS.find((tipo) => tipoDaImagem(bytes, tipo)) ?? null;
}

/**
 * Grava os bytes no disco e a linha do objeto, com a chave da produção.
 *
 * @param pool - Banco da cópia.
 * @param driver - Pasta `uploads` da saída.
 * @param bytes - Conteúdo.
 * @param tipo - Tipo MIME.
 *
 * @returns O id do objeto.
 */
async function guardarObjeto(
	pool: Pool,
	driver: Driver,
	bytes: Uint8Array,
	tipo: string,
): Promise<string> {
	const id = randomUUID();
	const chave = `${PREFIXO_PRODUCAO}/${id}`;
	await driver.gravar(chave, bytes, tipo);
	await pool.query(
		"INSERT INTO objetos (id, chave, tipo, tamanho, hash) VALUES ($1, $2, $3, $4, $5)",
		[id, chave, tipo, bytes.length, createHash("sha256").update(bytes).digest("hex")],
	);
	return id;
}

/**
 * Guarda uma foto baixada, preparada como um envio do painel.
 *
 * @param pool - Banco da cópia.
 * @param driver - Pasta `uploads` da saída.
 * @param caminho - Arquivo na pasta `fotos/`.
 *
 * @returns O id do objeto, ou `null` quando o arquivo falta ou não é imagem.
 */
async function guardarFoto(pool: Pool, driver: Driver, caminho: string): Promise<string | null> {
	const arquivo = Bun.file(caminho);
	if (!(await arquivo.exists())) return null;
	const bytes = new Uint8Array(await arquivo.arrayBuffer());
	const tipo = tipoDoArquivo(bytes);
	if (!tipo) return null;
	const preparada = await prepararFoto(bytes, tipo);
	return guardarObjeto(pool, driver, preparada.bytes, preparada.tipo);
}

/**
 * Confere em que migração a cópia está. O Drizzle só aplica migrações mais novas que a última
 * registrada, então uma migração desconhecida faria as nossas serem puladas sem aviso.
 *
 * @param pool - Banco da cópia.
 *
 * @throws {Error} Quando a cópia já foi preparada (tem todas as nossas migrações) ou não tem
 * exatamente as nossas até a 0010, mais as do ramo `Cadastro`.
 */
async function conferirEsquema(pool: Pool): Promise<void> {
	const journal = JSON.parse(
		await readFile(path.join(PASTA_MIGRACOES, "meta", "_journal.json"), "utf8"),
	) as { entries: { idx: number; when: number }[] };
	const { rows } = await pool.query<{ quando: string }>(
		"SELECT created_at::text AS quando FROM drizzle.__drizzle_migrations",
	);
	const aplicadas = new Set(rows.map(({ quando }) => Number(quando)));
	if (journal.entries.every(({ when }) => aplicadas.has(when)))
		throw new Error("Esta cópia já foi preparada: restaure o despejo do Hermano de novo.");
	const esperadas = journal.entries
		.filter(({ idx }) => idx <= ULTIMA_DA_COPIA)
		.map(({ when }) => when);
	const nossas = [...aplicadas].filter((quando) => !MIGRACOES_DO_CADASTRO.has(quando));
	if (nossas.length !== esperadas.length || !esperadas.every((quando) => aplicadas.has(quando)))
		throw new Error(
			`A cópia tem um esquema inesperado: esperava as migrações até a ${String(ULTIMA_DA_COPIA).padStart(4, "0")} (e as do ramo Cadastro). Nada mudou; avise o agente.`,
		);
}

/**
 * Arquivos de uma pasta.
 *
 * @param pasta - Caminho.
 *
 * @returns Os nomes, ou nenhum quando a pasta não existe.
 */
async function existentes(pasta: string): Promise<string[]> {
	try {
		return await readdir(pasta);
	} catch {
		return [];
	}
}

/**
 * Prepara a cópia restaurada, ainda no esquema em que chegou (0010), para a produção: as fotos de
 * contatos guardadas no banco são lidas antes do preparo comum (`prepararCopia`, que as apaga e
 * roda as migrações) e voltam como objetos; as fotos de imóveis do manifesto viram objetos; as
 * contas importadas ficam sem acesso, sem pedidos de nova senha.
 *
 * @param pool - Banco da cópia, nesta máquina.
 * @param opcoes - Pastas.
 * @param opcoes.pasta - Pasta extraída do `.7z`, com `fotos/` e `manifesto-fotos.csv`.
 * @param opcoes.uploads - Pasta vazia (ou inexistente) que recebe os objetos.
 *
 * @returns As contagens.
 *
 * @throws {Error} Quando a cópia já foi preparada, está num esquema inesperado ou a pasta de
 * saída não está vazia.
 */
export async function prepararParaProducao(
	pool: Pool,
	opcoes: { pasta: string; uploads: string },
): Promise<ResumoProducao> {
	await conferirEsquema(pool);
	if ((await existentes(opcoes.uploads)).length)
		throw new Error(`A pasta ${opcoes.uploads} não está vazia.`);
	const manifesto = lerManifesto(
		await readFile(path.join(opcoes.pasta, "manifesto-fotos.csv"), "utf8"),
	);

	const { rows: fotosDeContatos } = await pool.query<{
		contato_id: string;
		mime: string;
		conteudo: Buffer;
	}>("SELECT contato_id, mime, conteudo FROM contato_fotos");
	await prepararCopia(pool);

	const driver = driverDisco(opcoes.uploads);
	const objetos = new Map<string, string | null>();
	let fotos = 0;
	for (const { foto, arquivo } of manifesto) {
		if (!objetos.has(arquivo))
			objetos.set(
				arquivo,
				await guardarFoto(pool, driver, path.join(opcoes.pasta, "fotos", arquivo)),
			);
		const objeto = objetos.get(arquivo);
		if (!objeto) continue;
		const { rowCount } = await pool.query(
			"UPDATE imovel_fotos SET objeto_id = $2, link = NULL WHERE id = $1",
			[foto, objeto],
		);
		fotos += rowCount ?? 0;
	}
	for (const { contato_id: contato, mime, conteudo } of fotosDeContatos) {
		const objeto = await guardarObjeto(pool, driver, new Uint8Array(conteudo), mime);
		await pool.query(
			"INSERT INTO contato_fotos (contato_id, mime, objeto_id) VALUES ($1, $2, $3)",
			[contato, mime, objeto],
		);
	}
	const { rowCount: contas } = await pool.query("UPDATE usuarios SET ativo = false");
	await pool.query("DELETE FROM usuario_recuperacoes");
	const { rows: semArquivo } = await pool.query<{ total: number }>(
		"SELECT count(*)::int AS total FROM imovel_fotos WHERE objeto_id IS NULL",
	);
	return {
		fotos,
		arquivos: [...objetos.values()].filter(Boolean).length,
		semArquivo: semArquivo[0]?.total ?? 0,
		fotosDeContatos: fotosDeContatos.length,
		contas: contas ?? 0,
	};
}

/**
 * Envolve o SQL da cópia na carga da produção. Antes de apagar, recusa um banco que já tem imóveis
 * ou contatos (a carga é só para o banco novo) e guarda as contas da produção; depois de
 * restaurar, devolve essas contas: a importada com o mesmo e-mail fica com o nome, a senha, o
 * perfil e o acesso da produção (e o id da importada, que é o dos registros dela). No fim, mostra
 * as contagens. Roda com `psql --single-transaction -v ON_ERROR_STOP=1`.
 *
 * @param restauracao - SQL do `pg_dump` da cópia preparada, já ajustado ao servidor.
 *
 * @returns O SQL da carga.
 */
export function sqlDaCarga(restauracao: string): string {
	return `-- Carga dos dados reais na produção (deploy/PRODUCAO.md, 2.7). Gerado por producao.ts.
SET client_min_messages = warning;
CREATE TEMP TABLE contas_da_producao (nome text, email text, senha_hash text, perfil text, ativo boolean) ON COMMIT DROP;
DO $$
BEGIN
	IF to_regclass('public.imoveis') IS NOT NULL THEN
		IF EXISTS (SELECT 1 FROM public.imoveis) OR EXISTS (SELECT 1 FROM public.contatos) THEN
			RAISE EXCEPTION 'A produção já tem imóveis ou contatos: a carga é só para o banco novo. Nada mudou.';
		END IF;
		INSERT INTO pg_temp.contas_da_producao SELECT nome, email, senha_hash, perfil, ativo FROM public.usuarios;
	END IF;
END $$;
DROP SCHEMA IF EXISTS drizzle CASCADE;
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;

${restauracao}

UPDATE public.usuarios AS u
SET nome = c.nome, email = c.email, senha_hash = c.senha_hash, perfil = c.perfil, ativo = c.ativo
FROM pg_temp.contas_da_producao AS c
WHERE lower(trim(u.email)) = lower(trim(c.email));
INSERT INTO public.usuarios (nome, email, senha_hash, perfil, ativo)
SELECT c.nome, c.email, c.senha_hash, c.perfil, c.ativo FROM pg_temp.contas_da_producao AS c
WHERE NOT EXISTS (SELECT 1 FROM public.usuarios AS u WHERE lower(trim(u.email)) = lower(trim(c.email)));
SELECT
	(SELECT count(*) FROM public.imoveis) AS imoveis,
	(SELECT count(*) FROM public.imovel_fotos) AS fotos,
	(SELECT count(*) FROM public.imovel_fotos WHERE objeto_id IS NOT NULL) AS fotos_no_servidor,
	(SELECT count(*) FROM public.contatos) AS contatos,
	(SELECT count(*) FROM public.usuarios WHERE ativo) AS contas_ativas;
`;
}

/**
 * Roda um programa e devolve a saída.
 *
 * @param comando - Programa e argumentos.
 *
 * @returns O que ele escreveu na saída.
 *
 * @throws {Error} Quando termina com erro.
 */
async function executar(comando: string[]): Promise<string> {
	const processo = Bun.spawn(comando, { stdout: "pipe", stderr: "pipe" });
	const [codigo, saida, erros] = await Promise.all([
		processo.exited,
		new Response(processo.stdout).text(),
		new Response(processo.stderr).text(),
	]);
	if (codigo !== 0) throw new Error(`${comando[0] ?? ""} terminou com ${String(codigo)}: ${erros}`);
	return saida;
}

/**
 * Grava `carga.sql` (o banco preparado, em SQL para o PostgreSQL da produção) e `fotos.tar` (a
 * pasta `producao/` de `uploads`) na pasta de saída.
 *
 * @param opcoes - Banco e pasta.
 * @param opcoes.url - URL da cópia preparada.
 * @param opcoes.saida - Pasta de saída, com `uploads/` de `prepararParaProducao`.
 */
export async function gravarCarga(opcoes: { url: string; saida: string }): Promise<void> {
	const sql = await executar([
		"pg_dump",
		"--format=plain",
		"--no-owner",
		"--no-privileges",
		"--dbname",
		opcoes.url,
	]);
	await writeFile(
		path.join(opcoes.saida, "carga.sql"),
		sqlDaCarga(sqlParaOServidor(sql, VERSAO_PRODUCAO)),
		{ mode: 0o600 },
	);
	await executar([
		"tar",
		"-C",
		path.join(opcoes.saida, "uploads"),
		"-cf",
		path.join(opcoes.saida, "fotos.tar"),
		PREFIXO_PRODUCAO,
	]);
}
