import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import pool from "../../src/db/pool";
import { mapearContato, objeto } from "./dados-completos";
import { agreementData } from "@crm/shared";
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

/** Imports a previously downloaded private export; fills blanks and records conflicts instead of merging identities. */
async function importar() {
	const pasta = process.argv[2];
	if (!pasta || !process.argv.includes("--apply"))
		throw Error("Informe a pasta do export e --apply.");
	const db = (await pool.query<{ nome: string }>("SELECT current_database() nome")).rows[0]!.nome;
	if (!process.argv.includes(`--database=${db}`))
		throw Error("Confirme o banco com --database=nome.");
	const dir = path.resolve(pasta);
	const backup = path.join(dir, `backup-${Date.now()}`);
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
		"contrato_arquivos",
		"imoveis",
		"imovel_fotos",
		"imovel_caracteristicas",
		"contato_fotos",
	];
	for (const t of tabelas) {
		const rows = (await pool.query(`SELECT * FROM ${t}`)).rows;
		await writeFile(path.join(backup, `${t}.json`), JSON.stringify(rows));
	}
	const admin = (
		await pool.query<{ id: string }>(
			"SELECT id FROM usuarios WHERE perfil='administrador' ORDER BY criado_em LIMIT 1",
		)
	).rows[0]!.id;
	const arquivos = (await readdir(dir)).filter((n) => /^contato-.*\.json$/.test(n));
	const ids = new Map<string, string>();
	const fontes: Record<string, unknown>[] = [];
	const conflitos: unknown[] = [];
	let contatos = 0,
		vinculos = 0,
		contratos = 0,
		relacoes = 0;
	for (const nome of arquivos) {
		const fonte = objeto(JSON.parse(await readFile(path.join(dir, nome), "utf8")));
		fontes.push(fonte);
		const c = mapearContato(fonte);
		const cx = await pool.connect();
		try {
			await cx.query("BEGIN");
			const existente = (
				await cx.query<Record<string, unknown>>(
					"SELECT * FROM contatos WHERE imobzi_id=$1 FOR UPDATE",
					[c.imobzi_id],
				)
			).rows[0];
			const id = texto(existente?.id) || crypto.randomUUID();
			const dados: Record<string, unknown> = { ...c };
			for (const k of ["cpf", "cnpj", "rg", "telefone", "email"]) {
				if (!dados[k]) continue;
				const dup = (
					await cx.query(
						"SELECT contato_id FROM contato_chaves WHERE tipo=$1 AND valor=contato_chave($1,$2) AND contato_id<>$3",
						[k, dados[k], id],
					)
				).rows;
				if (dup.length) {
					conflitos.push({
						codigo: fonte.code,
						campo: k,
						motivo: "Identificador já reservado; mantido somente no export privado",
					});
					dados[k] = null;
				}
			}
			const phones = [];
			for (const phone of c.telefones) {
				const dup = (
					await cx.query(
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
				for (const [k, v] of Object.entries(dados)) {
					const antigo = existente[k];
					if (k === "privado" || k === "nome" || k === "tipo_pessoa" || k === "imobzi_id") {
						dados[k] = antigo;
						continue;
					}
					if (k === "endereco" || k === "dados_bancarios")
						dados[k] = { ...objeto(v), ...objeto(antigo) };
					else if (antigo !== null && antigo !== "" && (!Array.isArray(antigo) || antigo.length))
						dados[k] = antigo;
				}
			}
			const keys = Object.keys(dados);
			const values = keys.map((k) =>
				typeof dados[k] === "object" && dados[k] !== null ? JSON.stringify(dados[k]) : dados[k],
			);
			await cx.query(
				`INSERT INTO contatos(id,criado_por,${keys.join(",")}) VALUES($1,$2,${keys.map((_, i) => `$${i + 3}`).join(",")}) ON CONFLICT(id) DO UPDATE SET ${keys.map((k) => `${k}=EXCLUDED.${k}`).join(",")}`,
				[id, admin, ...values],
			);
			await cx.query("COMMIT");
			ids.set(c.imobzi_id, id);
			contatos++;
		} catch (e) {
			await cx.query("ROLLBACK");
			conflitos.push({ codigo: fonte.code, erro: e instanceof Error ? e.message : "Falha" });
		} finally {
			cx.release();
		}
	}
	for (const fonte of fontes) {
		const url = texto(fonte.profile_image_url),
			contactId = ids.get(texto(fonte.db_id));
		if (url && contactId && url.startsWith("https://")) {
			try {
				const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
				const mime = r.headers.get("content-type")?.split(";")[0] ?? "";
				if (r.ok && ["image/jpeg", "image/png", "image/webp"].includes(mime)) {
					const bytes = Buffer.from(await r.arrayBuffer());
					if (bytes.length && bytes.length <= 2097152)
						await pool.query(
							"INSERT INTO contato_fotos(contato_id,mime,conteudo) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
							[contactId, mime, bytes],
						);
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
		const tags = lista(fonte.tags).map((t) =>
			typeof t === "string" ? t : texto(objeto(t).id) || texto(objeto(t).name),
		);
		if (tags.includes("property-owner"))
			for (const ref of lista(fonte.properties)) {
				const p = objeto(ref);
				const r = await pool.query(
					"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) SELECT id,$2,NULL FROM imoveis WHERE imobzi_id=$1 ON CONFLICT DO NOTHING",
					[texto(p.db_id), id],
				);
				vinculos += r.rowCount ?? 0;
			}
		const tipos: Record<string, string> = {
			"Cônjuge": "conjuge",
			"Irmão(a)": "irmao",
			"Mãe": "mae",
			"Pai": "pai",
		};
		for (const v of lista(fonte.persons_associated)) {
			const rel = objeto(v),
				destino = ids.get(texto(rel.person_id)),
				tipo = tipos[texto(rel.associate_type)];
			if (!destino || destino === id || !tipo) continue;
			try {
				const r = await pool.query(
					"INSERT INTO contato_relacoes(origem,destino,tipo) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
					[id, destino, tipo],
				);
				relacoes += r.rowCount ?? 0;
			} catch {
				conflitos.push({
					codigo: fonte.code,
					campo: "vinculo",
					motivo: "Vínculo incompatível com cônjuge já cadastrado",
				});
			}
		}
	}
	for (const nome of (await readdir(dir)).filter((n) => /^(lease|contract)-.*\.json$/.test(n))) {
		const fonte = objeto(JSON.parse(await readFile(path.join(dir, nome), "utf8"))),
			p = objeto(fonte.property);
		const imovel = (
			await pool.query<{ id: string }>("SELECT id FROM imoveis WHERE imobzi_id=$1", [
				texto(p.db_id),
			])
		).rows[0];
		if (!imovel) {
			conflitos.push({ locacao: fonte.code, motivo: "Imóvel não encontrado" });
			continue;
		}
		const partes = (v: unknown) =>
			lista(v).map((x) => {
				const c = objeto(x);
				const id = ids.get(texto(c.db_id));
				if (!id) throw Error("Participante não importado");
				return {
					contato_id: id,
					nome: texto(c.fullname) || texto(c.name),
					tipo_pessoa: c.type === "organization" ? "juridica" : "fisica",
				};
			});
		const cx = await pool.connect();
		try {
			await cx.query("BEGIN");
			const existente = (
				await cx.query<{ id: string }>(
					"SELECT id FROM contratos WHERE imovel_id=$1 AND excluido_em IS NULL FOR UPDATE",
					[imovel.id],
				)
			).rows[0];
			if (existente) {
				await cx.query("ROLLBACK");
				conflitos.push({ locacao: fonte.code, motivo: "Contrato existente preservado" });
				continue;
			}
			const venda = fonte.contract_type === "sale";
			const fee = objeto(fonte.management_fee),
				inicio = texto(fonte.start_at).slice(0, 10),
				fim = texto(fonte.end_at).slice(0, 10);
			const dt = new Date(inicio + "T12:00:00Z");
			dt.setUTCDate(1);
			dt.setUTCMonth(dt.getUTCMonth() + 1);
			const max = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
			dt.setUTCDate(Math.min(Number(fonte.due_day) || Number(inicio.slice(8)), max));
			const dados = agreementData.parse({
				modalidade: venda ? "venda" : "locacao",
				externo: true,
				imovel_id: imovel.id,
				titulo: `${venda ? "Venda" : "Locação"} Imobzi ${texto(fonte.code)}`,
				locadores: partes(p.owners),
				locatarios: partes(venda ? fonte.contacts : fonte.tenants),
				aluguel: texto(fonte.value),
				inicio,
				fim,
				com_administracao: false,
				gestao: {
					origem: "Imobzi",
					codigo_origem: texto(fonte.code),
					uso: fonte.lease_type === "commercial" ? "Comercial" : "Residencial",
					vencimento: dt.toISOString().slice(0, 10),
					administracao_percentual: texto(fee.percent),
					administracao_valor: texto(fee.value),
					indeterminado: !!fonte.indeterminate,
					status: texto(fonte.status),
					seguros: [],
				},
			});
			const r = (
				await cx.query<{ id: string }>(
					"INSERT INTO contratos(criado_por,imovel_id,titulo,dados) VALUES($1,$2,$3,$4) RETURNING id",
					[admin, imovel.id, dados.titulo, JSON.stringify(dados)],
				)
			).rows[0]!;
			await cx.query(
				"INSERT INTO contrato_versoes(contrato_id,versao,dados,criado_por) VALUES($1,1,$2,$3)",
				[r.id, JSON.stringify(dados), admin],
			);
			for (const c of dados.locadores) {
				await cx.query(
					"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) VALUES($1,$2,NULL) ON CONFLICT DO NOTHING",
					[imovel.id, c.contato_id],
				);
			}
			for (const c of dados.locatarios)
				await cx.query(
					"INSERT INTO contato_imoveis(contato_id,imovel_id,papel) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
					[c.contato_id, imovel.id, venda ? "comprador" : "inquilino"],
				);
			await cx.query("COMMIT");
			contratos++;
		} catch (e) {
			await cx.query("ROLLBACK");
			conflitos.push({ locacao: fonte.code, erro: e instanceof Error ? e.message : "Falha" });
		} finally {
			cx.release();
		}
	}
	await writeFile(
		path.join(dir, "relatorio-importacao.json"),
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
if (import.meta.main)
	importar()
		.catch((e: unknown) => {
			console.error(e instanceof Error ? e.message : "Falha");
			process.exitCode = 1;
		})
		.finally(() => pool.end());
