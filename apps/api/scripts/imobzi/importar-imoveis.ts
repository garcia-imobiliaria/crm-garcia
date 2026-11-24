// importar-imoveis.js
// Busca TODOS os imóveis do Imobzi (com paginação) e grava/atualiza
// no nosso banco de dados. Pode ser rodado várias vezes sem duplicar
// (usa o imobzi_id para saber se já existe).

import { createHash } from "node:crypto";

import pool from "@crm/domain/src/comum/pool";
import { unico } from "@crm/domain/src/comum/unico";

import { executarScript } from "../executar";

import type { PoolClient } from "pg";

import type { PropertyStage } from "@crm/shared";

const CHAVE = process.env.IMOBZI_SECRET_KEY;
const BASE_URL = "https://api.imobzi.app/v1";

interface ResumoImobzi {
	db_id: string | number;
}

interface ListaImobzi {
	properties?: ResumoImobzi[];
	count: number;
	cursor?: string;
}

interface FotoImobzi {
	db_id?: string | number;
	url: string;
	position?: number;
}

/** Detalhe de imóvel do Imobzi; apenas os campos usados na importação. */
export interface ImovelImobzi {
	latitude?: number;
	longitude?: number;
	features?: Record<string, { name: string; active?: boolean }[]>;
	db_id: string | number;
	code?: string;
	alternative_code?: string;
	building_name?: string;
	description?: string;
	property_type?: string;
	rental_value?: number;
	sale_value?: number;
	status?: string;
	property_situation?: string;
	active?: boolean;
	zipcode?: string;
	address?: string;
	address_complement?: string;
	neighborhood?: string;
	city?: string;
	state?: string;
	area?: number;
	useful_area?: number;
	lot_area?: number;
	bedroom?: number;
	suite?: number;
	bathroom?: number;
	garage?: number;
	site_publish?: boolean;
	site_publish_price?: boolean;
	property_block?: string;
	floors?: number;
	elevators?: number;
	iptu_installments?: number;
	site_title?: string;
	site_meta_description?: string;
	platform_listing_url?: string;
	photos?: { photos?: FotoImobzi[] };
	cover_photo?: { db_id: string | number };
}

function pausa(milissegundos: number) {
	return new Promise((resolve) => setTimeout(resolve, milissegundos));
}

async function chamarImobzi<T>(caminho: string, tentativas = 3): Promise<T> {
	for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
		try {
			const resposta = await fetch(`${BASE_URL}${caminho}`, {
				headers: { "X-Imobzi-Secret": CHAVE ?? "" },
			});
			if (!resposta.ok) {
				throw new Error(`Erro ${resposta.status} ao chamar ${caminho}`);
			}
			return (await resposta.json()) as T;
		} catch (erro) {
			const ultimaTentativa = tentativa === tentativas;
			console.warn(
				`   ⚠ Tentativa ${tentativa}/${tentativas} falhou para ${caminho}: ${(erro as Error).message}`,
			);
			if (ultimaTentativa) throw erro;
			await pausa(2000 * tentativa); // espera um pouco mais a cada nova tentativa
		}
	}
	throw new Error(`Sem tentativas para ${caminho}`);
}

// 1) Busca a lista resumida de TODOS os imóveis, combinando várias
// "smart lists" do Imobzi (porque nenhuma sozinha traz tudo) e
// removendo duplicados pelo db_id.
async function buscarIdsDeUmaLista(smartList: string) {
	const ids: (string | number)[] = [];
	let cursor: string | null = null;
	let pagina = 1;

	while (true) {
		const caminho =
			cursor ?
				`/properties?smart_list=${smartList}&cursor=${encodeURIComponent(cursor)}`
			:	`/properties?smart_list=${smartList}`;

		const resp: ListaImobzi = await chamarImobzi<ListaImobzi>(caminho);
		const pagAtual = resp.properties ?? [];

		console.log(
			`  [${smartList}] Página ${pagina}: ${pagAtual.length} imóveis (total dessa lista: ${resp.count})`,
		);

		pagAtual.forEach((imovel) => ids.push(imovel.db_id));

		if (pagAtual.length === 0 || ids.length >= resp.count || !resp.cursor || resp.cursor === cursor)
			break;

		cursor = resp.cursor;
		pagina++;
		await pausa(150);
	}

	return ids;
}

async function buscarTodosOsIds() {
	// Cada uma dessas listas cobre um pedaço diferente do total.
	const listas = ["all", "inactives", "unavailable_properties", "reserved"];
	const idsUnicos = new Set<string | number>();

	for (const lista of listas) {
		console.log(`Buscando lista "${lista}"...`);
		try {
			const ids = await buscarIdsDeUmaLista(lista);
			ids.forEach((id) => idsUnicos.add(id));
		} catch (erro) {
			console.error(
				`❌ Não foi possível buscar a lista "${lista}" (pulando): ${(erro as Error).message}`,
			);
		}
		await pausa(150);
	}

	return Array.from(idsUnicos);
}

// Nossa tabela só aceita estes 5 valores de status. O Imobzi manda o
// status dele com palavras próprias — este "tradutor" faz a ponte.
// Conforme formos vendo os valores reais (avisos no terminal), vamos
// completando esta lista junto.
const MAPA_STATUS: Record<string, string> = {
	disponivel: "disponivel",
	disponível: "disponivel",
	available: "disponivel",
	reservado: "reservado",
	reserved: "reservado",
	alugado: "alugado",
	rented: "alugado",
	vendido: "vendido",
	sold: "vendido",
	solded: "vendido",
	inativo: "inativo",
	inactive: "inativo",
};

function traduzirStatus(statusOriginal?: string) {
	if (!statusOriginal) return "disponivel";
	const chave = statusOriginal.toString().trim().toLowerCase();
	const traduzido = MAPA_STATUS[chave];
	if (!traduzido) {
		console.warn(
			`   ⚠ status desconhecido do Imobzi: "${statusOriginal}" → usando "disponivel" por padrão`,
		);
		return "disponivel";
	}
	return traduzido;
}

// A coluna `situacao` só aceita lancamento, em_construcao e pronto. Os valores
// reais do Imobzi ainda não foram vistos: só a grafia desses três (e os nomes
// antigos do campo `etapa` do CRM) é aceita; o resto fica nulo, com aviso no
// terminal, até alguém confirmar o mapeamento.
const MAPA_SITUACAO: Record<string, PropertyStage> = {
	lancamento: "lancamento",
	projeto: "lancamento",
	em_construcao: "em_construcao",
	construcao: "em_construcao",
	pronto: "pronto",
};

/**
 * Traduz a situação da obra do Imobzi para um valor aceito por `imoveis.situacao`.
 *
 * @param original - `property_situation` do Imobzi.
 *
 * @returns A situação traduzida, ou nulo quando ausente ou desconhecida (com aviso).
 */
function traduzirSituacao(original?: string): PropertyStage | null {
	const chave = (original ?? "")
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036f]/g, "")
		.trim()
		.toLowerCase()
		.replaceAll(/[\s-]+/g, "_");
	if (!chave) return null;
	const traduzida = MAPA_SITUACAO[chave];
	if (!traduzida)
		console.warn(`   ⚠ situação desconhecida do Imobzi: "${String(original)}" → gravada como nula`);
	return traduzida ?? null;
}

/**
 * Coordenadas do Imobzi, só quando as duas existem e cabem no globo.
 *
 * @param imovel - Detalhe do imóvel no Imobzi.
 *
 * @returns `latitude` e `longitude`, ou nada para manter o imóvel sem ponto no mapa.
 */
function coordenadas(imovel: Pick<ImovelImobzi, "latitude" | "longitude">) {
	const { latitude, longitude } = imovel;
	if (latitude === undefined || longitude === undefined) return {};
	if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return {};
	if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return {};
	return { latitude, longitude };
}

// 2) Converte um imóvel do formato Imobzi para o formato da nossa tabela

/**
 * Converte um imóvel da API do Imobzi para as colunas da tabela `imoveis`.
 *
 * @param imovel - Detalhe do imóvel no Imobzi.
 *
 * @returns As colunas a gravar; área do terreno e situação vão para as próprias colunas.
 */
function mapearImovel(imovel: ImovelImobzi) {
	return {
		imobzi_id: String(imovel.db_id),
		...coordenadas(imovel),
		codigo_referencia: imovel.code || `IMV-${imovel.db_id}`,
		codigo_alternativo: imovel.alternative_code || null,
		titulo: imovel.building_name || `Imóvel ${imovel.code || imovel.db_id}`,
		descricao: imovel.description || null,
		tipo_imovel: imovel.property_type || "apartamento",
		finalidade:
			(imovel.rental_value ?? 0) > 0 && (imovel.sale_value ?? 0) > 0 ? "venda_aluguel"
			: (imovel.rental_value ?? 0) > 0 ? "aluguel"
			: "venda",
		status: traduzirStatus(imovel.status),
		situacao: traduzirSituacao(imovel.property_situation),
		ativo: imovel.active !== undefined ? imovel.active : true,
		cep: imovel.zipcode || null,
		logradouro: imovel.address || null,
		complemento: imovel.address_complement || null,
		bairro: imovel.neighborhood || null,
		cidade: imovel.city || null,
		estado: imovel.state || null,
		valor_venda: imovel.sale_value || null,
		valor_aluguel: imovel.rental_value || null,
		area_total: imovel.area || null,
		area_util: imovel.useful_area || null,
		area_terreno: imovel.lot_area || null,
		quartos: imovel.bedroom || 0,
		suites: imovel.suite || 0,
		banheiros: imovel.bathroom || 0,
		vagas_garagem: imovel.garage || 0,
		nome_condominio: imovel.building_name || null,
		publicado_site: imovel.site_publish || false,
		mostrar_valor_site: imovel.site_publish_price !== undefined ? imovel.site_publish_price : true,
		quadra_bloco: imovel.property_block || null,
		andares: imovel.floors || null,
		elevadores: imovel.elevators || null,
		parcelas_iptu: imovel.iptu_installments || null,
		titulo_site: imovel.site_title || null,
		meta_descricao_site: imovel.site_meta_description || null,
		link_anuncio_externo: imovel.platform_listing_url || null,
	};
}

// 3) Grava (ou atualiza) um imóvel no banco, usando imobzi_id como chave

/**
 * Insere ou atualiza o imóvel pelo `imobzi_id` e sincroniza suas fotos; imóveis com Temporada no CRM não são sobrescritos.
 *
 * @param client - Transação em curso.
 * @param imovel - Colunas mapeadas por `mapearImovel`.
 * @param detalhe - Galeria e capa do imóvel no Imobzi.
 *
 * @returns O id da linha gravada.
 */
async function gravarImovel(
	client: Pick<PoolClient, "query">,
	imovel: Record<string, unknown>,
	detalhe: Pick<ImovelImobzi, "photos" | "cover_photo" | "features">,
) {
	const colunas = Object.keys(imovel);
	const valores = Object.values(imovel);
	const placeholders = colunas.map((_, posicao) => `$${posicao + 1}`).join(", ");
	const atualizacoes = colunas
		.filter((coluna) => coluna !== "imobzi_id")
		.map((coluna) => `${coluna} = EXCLUDED.${coluna}`)
		.join(", ");

	const query = `
    INSERT INTO imoveis (${colunas.join(", ")})
    VALUES (${placeholders})
    ON CONFLICT (imobzi_id) DO UPDATE SET ${atualizacoes}
    WHERE NOT ('temporada' = ANY(string_to_array(imoveis.finalidade, '_')))
    RETURNING id;
  `;

	const { rows } = await client.query<{ id: number }>(query, valores);
	// O mapeamento atual não conhece temporada. Exige revisão em vez de apagá-la.
	if (!rows.length)
		throw new Error(
			"Imóvel com temporada no CRM: importação ignorada; revise o conflito manualmente.",
		);
	const imovelId = unico({ rows }).id;
	// Only an explicit feature collection replaces the associations.
	if (detalhe.features && typeof detalhe.features === "object") {
		const catalogo = await client.query<{ codigo: string; nome: string; categoria: string }>(
			"SELECT codigo,nome,categoria FROM caracteristicas WHERE ativo=true",
		);
		const normalizar = (texto: string) =>
			texto
				.normalize("NFD")
				.replaceAll(/[\u0300-\u036f]/g, "")
				.toLowerCase()
				.trim();
		const codigos = new Set<string>();
		for (const [grupo, itens] of Object.entries(detalhe.features)) {
			if (!Array.isArray(itens)) continue;
			const categoria =
				normalizar(grupo).includes("condominio") ? "condominio"
				: normalizar(grupo) === "imovel" ? "imovel"
				: "gerais";
			for (const item of itens) {
				if (item.active === false || !item.name?.trim()) continue;
				const nome = item.name.trim();
				const existente = catalogo.rows.find(
					(item) => item.categoria === categoria && normalizar(item.nome) === normalizar(nome),
				);
				const codigo =
					existente?.codigo ??
					`imobzi_${createHash("sha256")
						.update(`${categoria}:${normalizar(nome)}`)
						.digest("hex")
						.slice(0, 32)}`;
				if (!existente)
					await client.query(
						"INSERT INTO caracteristicas(codigo,nome,categoria,grupo,grupos_tipo,ordem,ativo) VALUES($1,$2,$3,$4,'{}',500,true) ON CONFLICT(codigo) DO NOTHING",
						[codigo, nome.slice(0, 120), categoria, grupo.slice(0, 60)],
					);
				codigos.add(codigo);
			}
		}
		await client.query("DELETE FROM imovel_caracteristicas WHERE imovel_id=$1", [imovelId]);
		for (const codigo of codigos)
			await client.query(
				"INSERT INTO imovel_caracteristicas(imovel_id,caracteristica_codigo) VALUES($1,$2) ON CONFLICT DO NOTHING",
				[imovelId, codigo],
			);
	}

	// Galeria completa de fotos: apaga as antigas e grava a lista atual,
	// marcando como capa a que bater com o db_id do cover_photo.
	// Resposta sem galeria não é evidência de que as fotos foram removidas.
	if (!Array.isArray(detalhe.photos?.photos)) return imovelId;
	const listaFotos = detalhe.photos.photos;
	await client.query("DELETE FROM imovel_fotos WHERE imovel_id = $1", [imovelId]);
	const capaDbId = detalhe.cover_photo ? detalhe.cover_photo.db_id : null;

	const indiceCapa = Math.max(
		0,
		listaFotos.findIndex((foto) => foto.db_id === capaDbId),
	);
	for (const [indice, foto] of listaFotos.entries()) {
		await client.query(
			"INSERT INTO imovel_fotos (imovel_id, url, ordem, is_capa) VALUES ($1, $2, $3, $4)",
			[imovelId, foto.url, foto.position || 0, indice === indiceCapa],
		);
	}

	return imovelId;
}

/**
 * Busca o detalhe de todos os imóveis, sem gravar nem mostrar nada deles.
 *
 * @returns Os imóveis encontrados e quantas buscas falharam.
 */
async function buscarImoveis(): Promise<{ encontrados: ImovelImobzi[]; falhas: number }> {
	const encontrados: ImovelImobzi[] = [];
	let falhas = 0;
	for (const id of await buscarTodosOsIds()) {
		try {
			encontrados.push(await chamarImobzi<ImovelImobzi>(`/property/${id}`));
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

	console.log("🔎 Buscando lista de imóveis...\n");
	const ids = await buscarTodosOsIds();
	console.log(`\n✅ ${ids.length} imóveis encontrados. Buscando detalhes de cada um...\n`);

	const client = await pool.connect();
	let sucesso = 0;
	let falhas = 0;

	try {
		for (const id of ids) {
			try {
				const detalhe = await chamarImobzi<ImovelImobzi>(`/property/${id}`);
				const imovel = mapearImovel(detalhe);

				await client.query("BEGIN");
				await gravarImovel(client, imovel, detalhe);
				await client.query("COMMIT");
				sucesso++;
				console.log(
					`✔ Importado: ${imovel.codigo_referencia} — ${imovel.titulo} (${(detalhe.photos?.photos ?? []).length} fotos)`,
				);
			} catch (erro) {
				await client.query("ROLLBACK");
				falhas++;
				console.error(`✘ Falha no imóvel ${id}:`, (erro as Error).message);
			}
			await pausa(150);
		}
	} finally {
		client.release();
	}

	console.log(`\n🏁 Concluído: ${sucesso} importados, ${falhas} com falha.`);
}

if (import.meta.main) await executarScript(importar);
export { buscarImoveis, gravarImovel, mapearImovel, traduzirSituacao };
