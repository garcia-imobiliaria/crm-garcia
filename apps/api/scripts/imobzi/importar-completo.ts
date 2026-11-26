import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import pool from "@crm/domain/src/comum/pool";
import { gravarFotoImportada } from "@crm/domain/src/contatos/documentos";
import { agreementData } from "@crm/shared";

import { executarScript } from "../executar";

import { mapearContato, objeto } from "./dados-completos";

const lista = (valor: unknown): unknown[] => (Array.isArray(valor) ? valor : []);
const texto = (valor: unknown) =>
	typeof valor === "string" ? valor
	: typeof valor === "number" ? String(valor)
	: "";

/** Imports a previously downloaded private export; fills blanks and records conflicts instead of merging identities. */
async function importar() {
	const pasta = process.argv[2];
	if (!pasta || !process.argv.includes("--apply"))
		throw new Error("Informe a pasta do export e --apply.");
	const [banco] = (await pool.query<{ nome: string }>("SELECT current_database() nome")).rows;
	if (!banco) throw new Error("Banco não identificado.");
	const db = banco.nome;
	if (!process.argv.includes(`--database=${db}`))
		throw new Error("Confirme o banco com --database=nome.");
	const pastaExport = path.resolve(pasta);
	const backup = path.join(pastaExport, `backup-${Date.now()}`);
	await mkdir(backup);
	const tabelas = [
		"contatos",
		"contato_chaves",
		"contato_relacoes",
		"contato_conjuges",
		"imovel_proprietarios",
		"contato_imoveis",
		"contratos",
		"contrato_versoes",
		"contrato_documentos",
		"imoveis",
		"imovel_fotos",
		"imovel_caracteristicas",
		"contato_fotos",
	];
	for (const tabela of tabelas) {
		// Cópia de segurança da tabela inteira: cada linha como um registro JSON. Os arquivos ficam no
		// armazenamento; a cópia guarda só as linhas que apontam para eles.
		const rows = (
			await pool.query<{ registro: unknown }>(
				`SELECT to_jsonb(linha) AS registro FROM ${tabela} linha`,
			)
		).rows.map((linha) => linha.registro);
		await writeFile(path.join(backup, `${tabela}.json`), JSON.stringify(rows));
	}
	const [administrador] = (
		await pool.query<{ id: string }>(
			"SELECT id FROM usuarios WHERE perfil='administrador' ORDER BY criado_em LIMIT 1",
		)
	).rows;
	if (!administrador) throw new Error("Cadastre um administrador antes de importar.");
	const admin = administrador.id;
	const arquivos = (await readdir(pastaExport)).filter((nomeArquivo) =>
		/^contato-.*\.json$/.test(nomeArquivo),
	);
	const ids = new Map<string, string>();
	const fontes: Record<string, unknown>[] = [];
	const conflitos: unknown[] = [];
	let contatos = 0,
		vinculos = 0,
		contratos = 0,
		relacoes = 0;
	for (const nome of arquivos) {
		const fonte = objeto(JSON.parse(await readFile(path.join(pastaExport, nome), "utf8")));
		fontes.push(fonte);
		const contato = mapearContato(fonte);
		const conexao = await pool.connect();
		try {
			await conexao.query("BEGIN");
			// O contato já importado, inteiro: as colunas comparadas são as do contato mapeado.
			const existente = (
				await conexao.query<{ registro: Record<string, unknown> }>(
					"SELECT to_jsonb(contatos) AS registro FROM contatos WHERE imobzi_id=$1 FOR UPDATE",
					[contato.imobzi_id],
				)
			).rows[0]?.registro;
			const id = texto(existente?.id) || crypto.randomUUID();
			const dados: Record<string, unknown> = { ...contato };
			for (const chave of ["cpf", "cnpj", "rg", "telefone", "email"]) {
				if (!dados[chave]) continue;
				const dup = (
					await conexao.query(
						"SELECT contato_id FROM contato_chaves WHERE tipo=$1 AND valor=contato_chave($1,$2) AND contato_id<>$3",
						[chave, dados[chave], id],
					)
				).rows;
				if (dup.length) {
					conflitos.push({
						codigo: fonte.code,
						campo: chave,
						motivo: "Identificador já reservado; mantido somente no export privado",
					});
					dados[chave] = null;
				}
			}
			const phones = [];
			for (const phone of contato.telefones) {
				const dup = (
					await conexao.query(
						"SELECT 1 FROM contato_chaves WHERE tipo='telefone' AND valor=contato_chave('telefone',$1) AND contato_id<>$2",
						[phone.numero, id],
					)
				).rows;
				if (!dup.length) phones.push(phone);
				else
					conflitos.push({ codigo: fonte.code, campo: "telefone adicional", motivo: "Duplicado" });
			}
			dados.telefones = phones;
			if (existente) {
				for (const [chave, valor] of Object.entries(dados)) {
					const antigo = existente[chave];
					if (
						chave === "privado" ||
						chave === "nome" ||
						chave === "tipo_pessoa" ||
						chave === "imobzi_id"
					) {
						dados[chave] = antigo;
						continue;
					}
					if (chave === "endereco" || chave === "dados_bancarios")
						dados[chave] = { ...objeto(valor), ...objeto(antigo) };
					else if (antigo !== null && antigo !== "" && (!Array.isArray(antigo) || antigo.length))
						dados[chave] = antigo;
				}
			}
			const keys = Object.keys(dados);
			const values = keys.map((chave) =>
				typeof dados[chave] === "object" && dados[chave] !== null ?
					JSON.stringify(dados[chave])
				:	dados[chave],
			);
			await conexao.query(
				`INSERT INTO contatos(id,criado_por,${keys.join(",")}) VALUES($1,$2,${keys.map((_, posicao) => `$${posicao + 3}`).join(",")}) ON CONFLICT(id) DO UPDATE SET ${keys.map((chave) => `${chave}=EXCLUDED.${chave}`).join(",")}`,
				[id, admin, ...values],
			);
			await conexao.query("COMMIT");
			ids.set(contato.imobzi_id, id);
			contatos++;
		} catch (erro) {
			await conexao.query("ROLLBACK");
			conflitos.push({ codigo: fonte.code, erro: erro instanceof Error ? erro.message : "Falha" });
		} finally {
			conexao.release();
		}
	}
	for (const fonte of fontes) {
		const url = texto(fonte.profile_image_url),
			contactId = ids.get(texto(fonte.db_id));
		if (url && contactId && url.startsWith("https://")) {
			try {
				const resposta = await fetch(url, { signal: AbortSignal.timeout(15000) });
				const mime = resposta.headers.get("content-type")?.split(";")[0] ?? "";
				if (resposta.ok && ["image/jpeg", "image/png", "image/webp"].includes(mime)) {
					const bytes = Buffer.from(await resposta.arrayBuffer());
					if (bytes.length && bytes.length <= 2097152)
						await gravarFotoImportada(contactId, { mime, conteudo: bytes });
				}
			} catch {
				conflitos.push({ codigo: fonte.code, campo: "foto", motivo: "Download indisponível" });
			}
		}
	}
	for (const fonte of fontes) {
		const id = ids.get(texto(fonte.db_id));
		if (!id) continue;
		// A property association is not necessarily ownership. Only the owner tag authorizes this link.
		const tags = lista(fonte.tags).map((etiqueta) =>
			typeof etiqueta === "string" ? etiqueta : (
				texto(objeto(etiqueta).id) || texto(objeto(etiqueta).name)
			),
		);
		if (tags.includes("property-owner"))
			for (const ref of lista(fonte.properties)) {
				const pessoa = objeto(ref);
				const resposta = await pool.query(
					"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) SELECT id,$2,NULL FROM imoveis WHERE imobzi_id=$1 ON CONFLICT DO NOTHING",
					[texto(pessoa.db_id), id],
				);
				vinculos += resposta.rowCount ?? 0;
			}
		const tipos: Record<string, string> = {
			"Cônjuge": "conjuge",
			"Irmão(a)": "irmao",
			"Mãe": "mae",
			"Pai": "pai",
		};
		for (const associado of lista(fonte.persons_associated)) {
			const relacao = objeto(associado),
				destino = ids.get(texto(relacao.person_id)),
				tipo = tipos[texto(relacao.associate_type)];
			if (!destino || destino === id || !tipo) continue;
			try {
				const resposta = await pool.query(
					"INSERT INTO contato_relacoes(origem,destino,tipo) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
					[id, destino, tipo],
				);
				relacoes += resposta.rowCount ?? 0;
			} catch {
				conflitos.push({
					codigo: fonte.code,
					campo: "vinculo",
					motivo: "Vínculo incompatível com cônjuge já cadastrado",
				});
			}
		}
	}
	for (const nome of (await readdir(pastaExport)).filter((nomeArquivo) =>
		/^(lease|contract)-.*\.json$/.test(nomeArquivo),
	)) {
		const fonte = objeto(JSON.parse(await readFile(path.join(pastaExport, nome), "utf8"))),
			imovelFonte = objeto(fonte.property);
		const imovel = (
			await pool.query<{ id: string }>("SELECT id FROM imoveis WHERE imobzi_id=$1", [
				texto(imovelFonte.db_id),
			])
		).rows[0];
		if (!imovel) {
			conflitos.push({ locacao: fonte.code, motivo: "Imóvel não encontrado" });
			continue;
		}
		const partes = (valor: unknown) =>
			lista(valor).map((item) => {
				const parte = objeto(item);
				const id = ids.get(texto(parte.db_id));
				if (!id) throw new Error("Participante não importado");
				return {
					contato_id: id,
					nome: texto(parte.fullname) || texto(parte.name),
					tipo_pessoa: parte.type === "organization" ? "juridica" : "fisica",
				};
			});
		const conexao = await pool.connect();
		try {
			await conexao.query("BEGIN");
			const existente = (
				await conexao.query<{ id: string }>(
					"SELECT id FROM contratos WHERE imovel_id=$1 AND excluido_em IS NULL FOR UPDATE",
					[imovel.id],
				)
			).rows[0];
			if (existente) {
				await conexao.query("ROLLBACK");
				conflitos.push({ locacao: fonte.code, motivo: "Contrato existente preservado" });
				continue;
			}
			const venda = fonte.contract_type === "sale";
			const fee = objeto(fonte.management_fee),
				inicio = texto(fonte.start_at).slice(0, 10),
				fim = texto(fonte.end_at).slice(0, 10);
			const dataInicio = new Date(`${inicio}T12:00:00Z`);
			dataInicio.setUTCDate(1);
			dataInicio.setUTCMonth(dataInicio.getUTCMonth() + 1);
			const max = new Date(
				Date.UTC(dataInicio.getUTCFullYear(), dataInicio.getUTCMonth() + 1, 0),
			).getUTCDate();
			dataInicio.setUTCDate(Math.min(Number(fonte.due_day) || Number(inicio.slice(8)), max));
			const dados = agreementData.parse({
				modalidade: venda ? "venda" : "locacao",
				externo: true,
				imovel_id: imovel.id,
				titulo: `${venda ? "Venda" : "Locação"} Imobzi ${texto(fonte.code)}`,
				locadores: partes(imovelFonte.owners),
				locatarios: partes(venda ? fonte.contacts : fonte.tenants),
				aluguel: texto(fonte.value),
				inicio,
				fim,
				com_administracao: false,
				gestao: {
					origem: "Imobzi",
					codigo_origem: texto(fonte.code),
					uso: fonte.lease_type === "commercial" ? "Comercial" : "Residencial",
					vencimento: dataInicio.toISOString().slice(0, 10),
					administracao_percentual: texto(fee.percent),
					administracao_valor: texto(fee.value),
					indeterminado: !!fonte.indeterminate,
					status: texto(fonte.status),
					seguros: [],
				},
			});
			const resposta = (
				await conexao.query<{ id: string }>(
					"INSERT INTO contratos(criado_por,imovel_id,titulo,dados) VALUES($1,$2,$3,$4) RETURNING id",
					[admin, imovel.id, dados.titulo, JSON.stringify(dados)],
				)
			).rows[0];
			if (!resposta) throw new Error("Contrato não gravado.");
			await conexao.query(
				"INSERT INTO contrato_versoes(contrato_id,versao,dados,criado_por) VALUES($1,1,$2,$3)",
				[resposta.id, JSON.stringify(dados), admin],
			);
			for (const parte of dados.locadores) {
				await conexao.query(
					"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) VALUES($1,$2,NULL) ON CONFLICT DO NOTHING",
					[imovel.id, parte.contato_id],
				);
			}
			for (const parte of dados.locatarios)
				await conexao.query(
					"INSERT INTO contato_imoveis(contato_id,imovel_id,papel) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
					[parte.contato_id, imovel.id, venda ? "comprador" : "inquilino"],
				);
			await conexao.query("COMMIT");
			contratos++;
		} catch (erro) {
			await conexao.query("ROLLBACK");
			conflitos.push({ locacao: fonte.code, erro: erro instanceof Error ? erro.message : "Falha" });
		} finally {
			conexao.release();
		}
	}
	await writeFile(
		path.join(pastaExport, "relatorio-importacao.json"),
		JSON.stringify({ banco: db, contatos, vinculos, relacoes, contratos, conflitos }, null, 2),
	);
	console.log(
		JSON.stringify({
			banco: db,
			contatos,
			vinculos,
			relacoes,
			contratos,
			conflitos: conflitos.length,
		}),
	);
}
if (import.meta.main) await executarScript(importar);
