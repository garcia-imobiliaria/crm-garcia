// importar-proprietarios.js
// 1) Busca só os contatos marcados com a tag "property-owner"
// 2) Para cada um, busca o detalhe (nome, telefone, e-mail e os
//    imóveis vinculados a ele)
// 3) Grava o contato na tabela `contatos` e cria o vínculo na tabela
//    `imovel_proprietarios`, usando o imobzi_id que já está nos
//    imóveis importados anteriormente.

import pool from "@crm/domain/src/comum/pool";
import { unico } from "@crm/domain/src/comum/unico";

import { executarScript } from "../executar";

import type { PoolClient } from "pg";

const CHAVE = process.env.IMOBZI_SECRET_KEY;
const BASE_URL = "https://api.imobzi.app/v1";

interface ResumoContato {
	code: string | number;
	contact_type?: string;
}

interface ListaContatos {
	contacts?: ResumoContato[];
	count: number;
	cursor?: string;
}

/** Detalhe de pessoa ou organização do Imobzi; apenas os campos usados. */
export interface ContatoImobzi {
	db_id: string | number;
	code?: string | number;
	fullname?: string;
	name?: string;
	cnpj?: string;
	cellphone?: { number?: string };
	phone?: { number?: string };
	email?: string;
	emails?: string[];
	properties?: { db_id: string | number }[];
}

function pausa(milissegundos: number) {
	return new Promise((resolve) => setTimeout(resolve, milissegundos));
}

async function chamarImobzi<T>(caminho: string): Promise<T> {
	const resposta = await fetch(`${BASE_URL}${caminho}`, {
		headers: { "X-Imobzi-Secret": CHAVE ?? "" },
	});
	if (!resposta.ok) {
		throw new Error(`Erro ${resposta.status} em ${caminho}`);
	}
	return (await resposta.json()) as T;
}

// 1) Lista resumida de todos os contatos marcados como "property-owner"
async function buscarContatosProprietarios() {
	const resumo: ResumoContato[] = [];
	let cursor: string | null = null;
	let pagina = 1;

	while (true) {
		const caminho =
			cursor ?
				`/contacts?tags=property-owner&contact_type=all&cursor=${encodeURIComponent(cursor)}`
			:	"/contacts?tags=property-owner&contact_type=all";

		const resp: ListaContatos = await chamarImobzi<ListaContatos>(caminho);
		const pagAtual = resp.contacts ?? [];

		console.log(
			`Página ${pagina}: ${pagAtual.length} proprietários encontrados (total: ${resp.count})`,
		);

		pagAtual.forEach((contato) =>
			resumo.push({ code: contato.code, contact_type: contato.contact_type }),
		);

		if (
			pagAtual.length === 0 ||
			resumo.length >= resp.count ||
			!resp.cursor ||
			resp.cursor === cursor
		)
			break;

		cursor = resp.cursor;
		pagina++;
		await pausa(150);
	}

	return resumo;
}

// 2) Busca o detalhe completo de um contato (pessoa ou organização)
async function buscarDetalheContato({ code, contact_type }: ResumoContato) {
	const caminho =
		contact_type === "organization" ? `/organization/code/${code}` : `/person/code/${code}`; // padrão: pessoa física

	return chamarImobzi<ContatoImobzi>(caminho);
}

// 3) Extrai telefone e e-mail únicos do formato do Imobzi
function extrairTelefone(detalhe: ContatoImobzi) {
	const candidato = detalhe.cellphone?.number || detalhe.phone?.number;
	return candidato?.trim() ? candidato.trim() : null;
}

function extrairEmail(detalhe: ContatoImobzi) {
	if (detalhe.email?.trim()) return detalhe.email.trim();
	if (Array.isArray(detalhe.emails) && detalhe.emails[0]) return detalhe.emails[0].trim() || null;
	return null;
}

/**
 * Grava (ou atualiza) o contato no banco, pelo id do Imobzi.
 *
 * @param client - Transação em curso.
 * @param detalhe - Contato no formato do Imobzi.
 *
 * @returns O id do contato gravado.
 */
async function gravarContato(client: PoolClient, detalhe: ContatoImobzi) {
	const tipoPessoa = detalhe.cnpj ? "juridica" : "fisica";
	const nome = detalhe.fullname || detalhe.name || `Contato ${detalhe.code}`;

	const { rows } = await client.query<{ id: number }>(
		`INSERT INTO contatos (imobzi_id, nome, tipo_pessoa, telefone, email)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (imobzi_id) DO UPDATE SET
       nome = EXCLUDED.nome, tipo_pessoa = EXCLUDED.tipo_pessoa,
       telefone = EXCLUDED.telefone, email = EXCLUDED.email
     RETURNING id`,
		[String(detalhe.db_id), nome, tipoPessoa, extrairTelefone(detalhe), extrairEmail(detalhe)],
	);

	return unico({ rows }).id;
}

/**
 * Liga o contato a um imóvel, se o imóvel já existir na nossa base.
 *
 * @param client - Transação em curso.
 * @param contatoId - Id do contato.
 * @param imobziPropertyId - Id do imóvel no Imobzi.
 *
 * @returns Se o imóvel existe.
 */
async function vincularImovel(
	client: PoolClient,
	contatoId: number,
	imobziPropertyId: string | number,
) {
	const { rows } = await client.query<{ id: number }>(
		"SELECT id FROM imoveis WHERE imobzi_id = $1",
		[String(imobziPropertyId)],
	);

	if (rows.length === 0) {
		console.warn(
			`   ⚠ Imóvel ${imobziPropertyId} vinculado a este contato, mas ainda não está na nossa base.`,
		);
		return false;
	}

	await client.query(
		`INSERT INTO imovel_proprietarios (imovel_id, contato_id)
     VALUES ($1, $2)
     ON CONFLICT (imovel_id, contato_id) DO NOTHING`,
		[unico({ rows }).id, contatoId],
	);
	return true;
}

/**
 * Busca o detalhe de todos os proprietários, sem gravar nem mostrar nada deles.
 *
 * @returns Os contatos encontrados e quantas buscas falharam.
 */
async function buscarProprietarios(): Promise<{ encontrados: ContatoImobzi[]; falhas: number }> {
	const encontrados: ContatoImobzi[] = [];
	let falhas = 0;
	for (const resumo of await buscarContatosProprietarios()) {
		try {
			encontrados.push(await buscarDetalheContato(resumo));
		} catch {
			falhas++;
		}
		await pausa(150);
	}
	return { encontrados, falhas };
}

async function importar() {
	if (!CHAVE) {
		console.error("❌ IMOBZI_SECRET_KEY não encontrada no .env");
		return;
	}

	console.log("🔎 Buscando contatos marcados como proprietários...\n");
	const contatosResumo = await buscarContatosProprietarios();
	console.log(`\n✅ ${contatosResumo.length} proprietários encontrados. Buscando detalhes...\n`);

	const client = await pool.connect();
	let sucesso = 0;
	let falhas = 0;
	let vinculos = 0;

	try {
		for (const resumo of contatosResumo) {
			try {
				const detalhe = await buscarDetalheContato(resumo);
				await client.query("BEGIN");
				const contatoId = await gravarContato(client, detalhe);

				console.log(`✔ Contato: ${detalhe.fullname || detalhe.name} (código ${resumo.code})`);

				const imoveisDoContato = detalhe.properties ?? [];
				for (const imovel of imoveisDoContato) {
					const ok = await vincularImovel(client, contatoId, imovel.db_id);
					if (ok) vinculos++;
				}

				await client.query("COMMIT");
				sucesso++;
			} catch (erro) {
				await client.query("ROLLBACK");
				falhas++;
				console.error(`✘ Falha no contato código ${resumo.code}:`, (erro as Error).message);
			}
			await pausa(150);
		}
	} finally {
		client.release();
	}

	console.log(
		`\n🏁 Concluído: ${sucesso} contatos importados, ${vinculos} vínculos com imóveis criados, ${falhas} falhas.`,
	);
}

if (import.meta.main) await executarScript(importar);
export { buscarProprietarios, gravarContato, vincularImovel };
