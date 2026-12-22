// Cópia local no banco (F-17): prepara a cópia restaurada, anonimiza numa transação sem gatilhos,
// verifica contra a cópia bruta e só então grava o despejo que vai para a nuvem.
import { Pool } from "pg";

import { migrar } from "@crm/database";

import {
	anonimizarContato,
	anonimizarDadosContrato,
	anonimizarEnvio,
	anonimizarFicha,
	anonimizarUsuario,
	contextoDosContatos,
	semConversa,
} from "./anonimizacao";
import { pessoaFicticia } from "./pessoas";
import { CHAVE_MANTIDA, cobrirJson } from "./textos";
import { colherReais, contarSobreviventes, TABELAS_DA_AGENCIA } from "./verificacao";

import type { PoolClient } from "pg";

import type { LinhaContato } from "./anonimizacao";
import type { Sobreviventes, Tabela } from "./verificacao";

/** O que a anonimização trocou, só contagens. */
export interface ResumoAnonimizacao {
	contatos: number;
	usuarios: number;
	contratos: number;
	versoes: number;
	areas: number;
	revisoes: number;
	linhasCobertas: number;
}

/** Colunas que a anonimização troca uma a uma; a cobertura geral não passa por elas. */
const TRATADAS: Readonly<Record<string, ReadonlySet<string>>> = {
	contatos: new Set([
		"nome",
		"telefone",
		"telefones",
		"email",
		"cpf",
		"cnpj",
		"rg",
		"conjuge_nome",
		"dados_bancarios",
	]),
	usuarios: new Set(["nome", "email", "senha_hash"]),
	contratos: new Set(["dados"]),
	contrato_versoes: new Set(["dados"]),
	cadastro_envios: new Set(["dados"]),
	// Refeita no fim, a partir dos contatos fictícios.
	contato_chaves: new Set(["tipo", "valor"]),
};

const TIPOS_DE_TEXTO = new Set(["text", "varchar", "bpchar", "jsonb", "json", "_text", "_varchar"]);

/**
 * Abre uma conexão com o banco. Uma conexão ociosa que o servidor derruba (o Neon fecha as
 * paradas; um `DROP DATABASE ... WITH (FORCE)` também) vira uma linha no log, sem dados, em vez de
 * derrubar o processo.
 *
 * @param url - URL de conexão.
 *
 * @returns O pool, com uma conexão.
 */
export function abrirPool(url: string): Pool {
	const pool = new Pool({ connectionString: url, max: 1 });
	pool.on("error", (erro) => {
		console.error(`Uma conexão ociosa com o PostgreSQL caiu: ${descreverFalha(erro)}`);
	});
	return pool;
}

/**
 * Recusa um banco que não está nesta máquina: a cópia bruta nunca sai dela.
 *
 * @param url - URL de conexão.
 *
 * @returns A mesma URL.
 *
 * @throws {Error} Quando o servidor não é local.
 */
export function exigirLocal(url: string): string {
	const { hostname } = new URL(url);
	if (!["localhost", "127.0.0.1", "[::1]", "::1"].includes(hostname))
		throw new Error(`Recusado: a cópia local fica nesta máquina, e ${hostname} não é local.`);
	return url;
}

/**
 * Nome de tabela ou coluna entre aspas.
 *
 * @param nome - Identificador do catálogo.
 *
 * @returns O identificador seguro para SQL.
 */
function citar(nome: string): string {
	return `"${nome.replaceAll('"', '""')}"`;
}

/**
 * Tabelas do esquema `public`.
 *
 * @param conexao - Banco.
 *
 * @returns Os nomes, em ordem.
 */
async function listarTabelas(conexao: Pool | PoolClient): Promise<string[]> {
	const { rows } = await conexao.query<{ tablename: string }>(
		"SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
	);
	return rows.map((linha) => linha.tablename);
}

/**
 * Todas as linhas de todas as tabelas, como JSON.
 *
 * @param conexao - Banco.
 *
 * @returns As tabelas com suas linhas.
 */
export async function lerTabelas(conexao: Pool | PoolClient): Promise<Tabela[]> {
	const tabelas: Tabela[] = [];
	for (const tabela of await listarTabelas(conexao)) {
		const { rows } = await conexao.query<{ linha: Record<string, unknown> }>(
			`SELECT to_jsonb(t) AS linha FROM ${citar(tabela)} t`,
		);
		tabelas.push({ tabela, linhas: rows.map((linha) => linha.linha) });
	}
	return tabelas;
}

/**
 * `created_at` das migrações 0011 a 0015 do ramo `Cadastro` do Hermano, fora do `dev`. A cópia
 * pode ter qualquer parte delas.
 */
export const MIGRACOES_DO_CADASTRO = [
	1_795_573_469_153, 1_795_574_916_217, 1_796_068_430_720, 1_796_138_509_525, 1_796_223_148_264,
];

/**
 * Prepara a cópia restaurada para o esquema atual: tira as tabelas do cadastro público do ramo
 * `Cadastro` (esquema antigo; as nossas migrações recriam as fichas vazias) e o registro das
 * migrações dele, e as fotos de contatos guardadas no banco (pessoas reais, e a migração 0014 recusa
 * o banco com elas), e roda as migrações. Sem o registro do `Cadastro`, o Drizzle não pula as
 * nossas migrações, mais antigas que as últimas dele.
 *
 * @param pool - Banco da cópia.
 */
export async function prepararCopia(pool: Pool): Promise<void> {
	await pool.query("DROP TABLE IF EXISTS cadastro_documentos, cadastro_envios, cadastro_links");
	await pool.query(
		"DELETE FROM drizzle.__drizzle_migrations WHERE created_at = ANY($1::bigint[])",
		[MIGRACOES_DO_CADASTRO],
	);
	await pool.query("DELETE FROM contato_fotos");
	await migrar(pool);
}

/** Valor de uma coluna JSON, enviado como `jsonb` (uma lista não vira array do PostgreSQL). */
class Json {
	constructor(readonly valor: unknown) {}
}

/**
 * Atualiza as colunas de uma linha.
 *
 * @param conexao - Transação.
 * @param tabela - Tabela.
 * @param filtro - Condição SQL com parâmetros a partir de `$1`.
 * @param valoresDoFiltro - Parâmetros da condição.
 * @param colunas - Colunas e valores novos.
 */
async function atualizar(
	conexao: PoolClient,
	tabela: string,
	filtro: string,
	valoresDoFiltro: unknown[],
	colunas: Record<string, unknown>,
): Promise<void> {
	const entradas = Object.entries(colunas);
	if (!entradas.length) return;
	const deslocamento = valoresDoFiltro.length;
	const atribuicoes = entradas.map(([nome, valor], posicao) => {
		const parametro = `$${String(deslocamento + posicao + 1)}`;
		return `${citar(nome)} = ${valor instanceof Json ? `${parametro}::jsonb` : parametro}`;
	});
	const valores = entradas.map(([, valor]) =>
		valor instanceof Json ? JSON.stringify(valor.valor) : valor,
	);
	await conexao.query(`UPDATE ${citar(tabela)} SET ${atribuicoes.join(", ")} WHERE ${filtro}`, [
		...valoresDoFiltro,
		...valores,
	]);
}

/**
 * Colunas de texto, JSON ou listas de texto de cada tabela.
 *
 * @param conexao - Banco.
 *
 * @returns As colunas por tabela.
 */
async function colunasDeTexto(
	conexao: PoolClient,
): Promise<Map<string, { nome: string; json: boolean }[]>> {
	const { rows } = await conexao.query<{ tabela: string; coluna: string; tipo: string }>(
		"SELECT table_name AS tabela, column_name AS coluna, udt_name AS tipo FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position",
	);
	const colunas = new Map<string, { nome: string; json: boolean }[]>();
	for (const { tabela, coluna, tipo } of rows) {
		if (!TIPOS_DE_TEXTO.has(tipo) || CHAVE_MANTIDA.test(coluna) || TRATADAS[tabela]?.has(coluna))
			continue;
		colunas.set(tabela, [
			...(colunas.get(tabela) ?? []),
			{ nome: coluna, json: tipo.startsWith("json") },
		]);
	}
	return colunas;
}

/**
 * Cobre os textos de todas as colunas que a anonimização não troca uma a uma.
 *
 * @param conexao - Transação.
 * @param nomes - Nomes completos reais.
 *
 * @returns Quantas linhas mudaram.
 */
async function cobrirOResto(conexao: PoolClient, nomes: readonly string[]): Promise<number> {
	let cobertas = 0;
	for (const [tabela, colunas] of await colunasDeTexto(conexao)) {
		if (TABELAS_DA_AGENCIA.has(tabela)) continue;
		const lista = colunas.map((coluna) => citar(coluna.nome)).join(", ");
		const json = new Set(colunas.filter((coluna) => coluna.json).map((coluna) => coluna.nome));
		const { rows } = await conexao.query<Record<string, unknown>>(
			`SELECT ctid::text AS ctid__, ${lista} FROM ${citar(tabela)}`,
		);
		for (const linha of rows) {
			const novas = Object.fromEntries(
				colunas
					.map(({ nome }) => [nome, linha[nome], cobrirJson(linha[nome], nomes, nome)] as const)
					.filter(([, antes, depois]) => JSON.stringify(antes) !== JSON.stringify(depois))
					.map(([nome, , depois]) => [nome, json.has(nome) ? new Json(depois) : depois]),
			);
			if (!Object.keys(novas).length) continue;
			await atualizar(conexao, tabela, "ctid = $1::tid", [linha.ctid__], novas);
			cobertas++;
		}
	}
	return cobertas;
}

/**
 * Refaz as chaves de busca dos contatos com a mesma normalização dos gatilhos.
 *
 * @param conexao - Transação.
 */
async function refazerChaves(conexao: PoolClient): Promise<void> {
	await conexao.query("DELETE FROM contato_chaves");
	await conexao.query(
		`INSERT INTO contato_chaves (tipo, valor, contato_id)
		 SELECT DISTINCT tipo, valor, id FROM (
		   SELECT c.id, campo.tipo, contato_chave(campo.tipo, campo.valor) AS valor
		   FROM contatos c CROSS JOIN LATERAL (VALUES ('telefone', c.telefone), ('email', c.email), ('cpf', c.cpf), ('cnpj', c.cnpj), ('rg', c.rg)) AS campo(tipo, valor)
		   UNION ALL
		   SELECT c.id, 'telefone', contato_chave('telefone', item->>'numero')
		   FROM contatos c CROSS JOIN LATERAL jsonb_array_elements(coalesce(c.telefones, '[]'::jsonb)) AS item
		 ) chaves WHERE valor IS NOT NULL`,
	);
}

/**
 * Anonimiza a cópia numa transação, com os gatilhos desligados (`session_replication_role`, que
 * pede superusuário: o PostgreSQL local). O histórico, as datas e a retenção não mudam.
 *
 * @param pool - Banco da cópia, já preparada.
 * @param senhaHash - Hash de uma senha aleatória para os usuários importados.
 *
 * @returns As contagens.
 */
export async function anonimizarCopia(pool: Pool, senhaHash: string): Promise<ResumoAnonimizacao> {
	const conexao = await pool.connect();
	try {
		await conexao.query("BEGIN");
		await conexao.query("SET LOCAL session_replication_role = replica");
		const reais = colherReais(await lerTabelas(conexao));
		const { rows: contatos } = await conexao.query<LinhaContato>(
			"SELECT id, nome, tipo_pessoa, telefone, telefones, email, cpf, cnpj, rg, conjuge_nome, dados_bancarios FROM contatos",
		);
		const contexto = contextoDosContatos(contatos, reais.nomes);
		for (const contato of contatos) {
			const {
				id,
				telefones,
				dados_bancarios: banco,
				...colunas
			} = anonimizarContato(contato, contexto);
			await atualizar(conexao, "contatos", "id = $1", [id], {
				...colunas,
				telefones: new Json(telefones),
				dados_bancarios: new Json(banco),
			});
		}
		const { rows: usuarios } = await conexao.query<{ id: string }>(
			"SELECT id FROM usuarios ORDER BY criado_em, id",
		);
		for (const [posicao, usuario] of usuarios.entries())
			await atualizar(
				conexao,
				"usuarios",
				"id = $1",
				[usuario.id],
				anonimizarUsuario(posicao + 1, senhaHash),
			);
		const { rows: contratos } = await conexao.query<{ id: string; dados: unknown }>(
			"SELECT id, dados FROM contratos",
		);
		for (const contrato of contratos)
			await atualizar(conexao, "contratos", "id = $1", [contrato.id], {
				dados: new Json(anonimizarDadosContrato(contrato.dados, contrato.id, contexto)),
			});
		const { rows: versoes } = await conexao.query<{
			contrato_id: string;
			versao: number;
			dados: unknown;
		}>("SELECT contrato_id, versao, dados FROM contrato_versoes");
		for (const versao of versoes)
			await atualizar(
				conexao,
				"contrato_versoes",
				"contrato_id = $1 AND versao = $2",
				[versao.contrato_id, versao.versao],
				{
					dados: new Json(anonimizarDadosContrato(versao.dados, versao.contrato_id, contexto)),
				},
			);
		const { rows: envios } = await conexao.query<{ id: string; dados: unknown }>(
			"SELECT id, dados FROM cadastro_envios",
		);
		for (const envio of envios)
			await atualizar(conexao, "cadastro_envios", "id = $1", [envio.id], {
				dados: new Json(anonimizarEnvio(envio.dados, envio.id, contexto)),
			});
		const { rows: areas } = await conexao.query<{ id: string; ficha: unknown }>(
			"SELECT id, ficha FROM areas_mapeadas",
		);
		for (const area of areas)
			await atualizar(conexao, "areas_mapeadas", "id = $1", [area.id], {
				ficha: new Json(anonimizarFicha(area.ficha, area.id, contexto)),
			});
		const { rows: revisoes } = await conexao.query<{
			area_id: string;
			versao: number;
			dados: Record<string, unknown> | null;
		}>("SELECT area_id, versao, dados FROM revisoes_mapeamento");
		for (const revisao of revisoes)
			if (revisao.dados?.ficha !== undefined)
				await atualizar(
					conexao,
					"revisoes_mapeamento",
					"area_id = $1 AND versao = $2",
					[revisao.area_id, revisao.versao],
					{
						dados: new Json({
							...revisao.dados,
							ficha: anonimizarFicha(revisao.dados.ficha, revisao.area_id, contexto),
						}),
					},
				);
		const { rows: imoveis } = await conexao.query<{
			id: string;
			link_anuncio_externo: string | null;
			dados_complementares: Record<string, unknown> | null;
		}>("SELECT id, link_anuncio_externo, dados_complementares FROM imoveis");
		for (const imovel of imoveis) {
			const chave = imovel.dados_complementares?.chave_nome;
			await atualizar(conexao, "imoveis", "id = $1", [imovel.id], {
				link_anuncio_externo: semConversa(imovel.link_anuncio_externo),
				...(typeof chave === "string" && chave.trim() ?
					{
						dados_complementares: new Json({
							...imovel.dados_complementares,
							chave_nome: pessoaFicticia(`imovel:${imovel.id}:chave`, false).nome,
						}),
					}
				:	{}),
			});
		}
		const linhasCobertas = await cobrirOResto(conexao, contexto.nomes);
		await refazerChaves(conexao);
		await conexao.query("COMMIT");
		return {
			contatos: contatos.length,
			usuarios: usuarios.length,
			contratos: contratos.length,
			versoes: versoes.length,
			areas: areas.length,
			revisoes: revisoes.length,
			linhasCobertas,
		};
	} catch (erro) {
		await conexao.query("ROLLBACK");
		throw erro;
	} finally {
		conexao.release();
	}
}

/**
 * Grava o despejo completo da cópia (esquema e dados), no formato do `pg_restore`.
 *
 * @param url - URL da cópia.
 * @param saida - Arquivo a gravar.
 *
 * @throws {Error} Quando o `pg_dump` falha.
 */
async function despejar(url: string, saida: string): Promise<void> {
	const processo = Bun.spawn(
		[
			"pg_dump",
			"--format=custom",
			"--no-owner",
			"--no-privileges",
			"--file",
			saida,
			"--dbname",
			url,
		],
		{ stdout: "ignore", stderr: "pipe" },
	);
	const codigo = await processo.exited;
	if (codigo !== 0)
		throw new Error(
			`pg_dump terminou com ${String(codigo)}: ${await new Response(processo.stderr).text()}`,
		);
}

/**
 * Conta os dados reais que sobraram na cópia e, só quando nenhum sobrou, grava o despejo.
 *
 * @param opcoes - Bancos e destino.
 * @param opcoes.bruto - Cópia bruta, como chegou.
 * @param opcoes.copia - Cópia anonimizada.
 * @param opcoes.urlCopia - URL da cópia anonimizada, para o `pg_dump`.
 * @param opcoes.saida - Arquivo do despejo.
 *
 * @returns As contagens; o despejo existe só quando as duas são zero.
 */
export async function verificarEDespejar(opcoes: {
	bruto: Pool;
	copia: Pool;
	urlCopia: string;
	saida: string;
}): Promise<Sobreviventes> {
	const reais = colherReais(await lerTabelas(opcoes.bruto));
	const sobreviventes = contarSobreviventes(reais, await lerTabelas(opcoes.copia));
	if (sobreviventes.identificadores === 0 && sobreviventes.nomes === 0)
		await despejar(opcoes.urlCopia, opcoes.saida);
	return sobreviventes;
}

/**
 * Descreve uma falha sem dados: um erro do PostgreSQL pode trazer valores da linha no detalhe,
 * então dele só saem o código, a tabela e a restrição.
 *
 * @param erro - O que foi lançado.
 *
 * @returns Texto seguro para o log.
 */
export function descreverFalha(erro: unknown): string {
	if (
		typeof erro === "object" &&
		erro !== null &&
		"code" in erro &&
		typeof erro.code === "string"
	) {
		const { table, constraint } = erro as { table?: string; constraint?: string };
		return `Falha do PostgreSQL ${erro.code}${table ? ` em ${table}` : ""}${constraint ? ` (${constraint})` : ""}.`;
	}
	return erro instanceof Error ? erro.message : "Falha desconhecida.";
}

/**
 * Problemas do banco que vai receber o despejo: precisa ser remoto, por conexão direta (o
 * `pg_restore` não passa pelo pooler), PostgreSQL 16 ou mais e sem contatos reais (só os do
 * seed e os já anonimizados), para nunca apagar dados de produção.
 *
 * @param destino - O que se sabe do destino.
 * @param destino.url - URL de conexão.
 * @param destino.versao - `server_version_num`.
 * @param destino.contatosReais - Contatos com e-mail fora dos domínios de exemplo.
 *
 * @returns Mensagens em pt-BR, uma por problema.
 */
export function problemasDoDestino(destino: {
	url: string;
	versao: number;
	contatosReais: number;
}): string[] {
	const problemas: string[] = [];
	const { hostname } = new URL(destino.url);
	if (["localhost", "127.0.0.1", "[::1]", "::1"].includes(hostname))
		problemas.push("O destino é local: a carga é para o branch dev do Neon.");
	if (hostname.includes("-pooler")) problemas.push("Use a conexão direta do Neon, sem -pooler.");
	if (destino.versao < 160_000)
		problemas.push(`O destino precisa de PostgreSQL 16 ou mais (tem ${String(destino.versao)}).`);
	if (destino.contatosReais > 0)
		problemas.push(
			`O destino tem ${String(destino.contatosReais)} contato(s) com e-mail real: não é a homologação.`,
		);
	return problemas;
}

const E_MAIL_FICTICIO = "'@(example\\.com|teste\\.example)$'";

/**
 * Ajusta o SQL do `pg_restore` ao servidor: `transaction_timeout` só existe do PostgreSQL 17 em
 * diante, e o `pg_dump` 18 sempre o escreve.
 *
 * @param sql - SQL do despejo.
 * @param versao - `server_version_num` do destino.
 *
 * @returns O SQL que o servidor aceita.
 */
export function sqlParaOServidor(sql: string, versao: number): string {
	return versao < 170_000 ? sql.replaceAll(/^SET transaction_timeout = .*;$/gm, "") : sql;
}

/**
 * O que a carga precisa saber do destino antes de apagá-lo.
 *
 * @param pool - Banco de destino.
 *
 * @returns A versão do servidor e quantos contatos têm e-mail real.
 */
export async function lerDestino(pool: Pool): Promise<{ versao: number; contatosReais: number }> {
	const { rows } = await pool.query<{ versao: number; contatos: boolean }>(
		"SELECT current_setting('server_version_num')::int AS versao, to_regclass('public.contatos') IS NOT NULL AS contatos",
	);
	const versao = rows[0]?.versao ?? 0;
	if (!rows[0]?.contatos) return { versao, contatosReais: 0 };
	const { rows: reais } = await pool.query<{ total: number }>(
		`SELECT count(*)::int AS total FROM contatos WHERE email IS NOT NULL AND email !~ ${E_MAIL_FICTICIO}`,
	);
	return { versao, contatosReais: reais[0]?.total ?? 0 };
}

/**
 * Troca todo o banco pelo despejo e devolve as contas da equipe que já estavam nele (não as do
 * seed nem as importadas), para quem usa a homologação continuar entrando.
 *
 * @param pool - Banco de destino, já conferido com `problemasDoDestino`.
 * @param url - URL do mesmo banco, para o `pg_restore`.
 * @param despejo - Arquivo de `verificarEDespejar`.
 *
 * @returns Quantos imóveis, contatos e contas ativas ficaram.
 *
 * @throws {Error} Quando o `pg_restore` ou o `psql` falha; o destino fica como estava.
 */
export async function substituirPeloDespejo(pool: Pool, url: string, despejo: string) {
	const { versao } = await lerDestino(pool);
	const { rows: existe } = await pool.query<{ usuarios: boolean }>(
		"SELECT to_regclass('public.usuarios') IS NOT NULL AS usuarios",
	);
	const { rows: contas } =
		existe[0]?.usuarios ?
			await pool.query<{
				nome: string;
				email: string;
				senha_hash: string;
				perfil: string;
				ativo: boolean;
			}>(
				`SELECT nome, email, senha_hash, perfil, ativo FROM usuarios WHERE email !~ ${E_MAIL_FICTICIO}`,
			)
		:	{ rows: [] };
	const restauracao = Bun.spawn(
		["pg_restore", "--no-owner", "--no-privileges", "--file=-", despejo],
		{
			stdout: "pipe",
			stderr: "pipe",
		},
	);
	const sql = await new Response(restauracao.stdout).text();
	if ((await restauracao.exited) !== 0)
		throw new Error(`pg_restore falhou: ${await new Response(restauracao.stderr).text()}`);
	// Apagar e restaurar numa transação só: se algo falha, a homologação fica como estava.
	const script = `DROP SCHEMA IF EXISTS drizzle CASCADE;\nDROP SCHEMA public CASCADE;\nCREATE SCHEMA public;\n${sqlParaOServidor(sql, versao)}`;
	const carga = Bun.spawn(
		[
			"psql",
			"--no-psqlrc",
			"--quiet",
			"--set",
			"ON_ERROR_STOP=1",
			"--single-transaction",
			"--dbname",
			url,
		],
		{ stdin: new Blob([script]), stdout: "ignore", stderr: "pipe" },
	);
	if ((await carga.exited) !== 0)
		throw new Error(`psql falhou: ${await new Response(carga.stderr).text()}`);
	for (const conta of contas)
		await pool.query(
			"INSERT INTO usuarios (nome, email, senha_hash, perfil, ativo) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING",
			[conta.nome, conta.email, conta.senha_hash, conta.perfil, conta.ativo],
		);
	const { rows } = await pool.query<{ imoveis: number; contatos: number; contas: number }>(
		"SELECT (SELECT count(*)::int FROM imoveis) AS imoveis, (SELECT count(*)::int FROM contatos) AS contatos, (SELECT count(*)::int FROM usuarios WHERE ativo) AS contas",
	);
	return rows[0];
}
