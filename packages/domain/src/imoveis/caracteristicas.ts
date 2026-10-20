import { COLUNAS_CARACTERISTICA } from "../comum/colunas";

import type { CamposImovel, Caracteristica, Executor } from "../comum/tipos";

const TIPOS_BASE = ["apartamento", "casa", "terreno", "sala_comercial", "galpao", "rural"];
const GRUPOS: Record<string, string[]> = {
	residencial: [
		"apartamento",
		"apartamento duplex",
		"duplex",
		"casa",
		"casa condominio",
		"casa de condominio",
		"casa em condominio",
		"flat",
		"kitnet",
		"kitnet conjugado",
		"cobertura",
		"sobrado",
	],
	comercial: ["sala comercial", "galpao", "loja", "ponto comercial", "predio comercial"],
	terreno: ["terreno", "lote"],
	rural: ["rural", "chacara", "sitio", "fazenda"],
};

/** Grupo de características (residencial, comercial, terreno, rural) do tipo de imóvel. */
function grupoTipo(tipo: unknown): string | null {
	const chave = String(tipo || "")
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replaceAll(/[_/]/g, " ")
		.replaceAll(/\s+/g, " ")
		.trim();
	return Object.keys(GRUPOS).find((grupo) => GRUPOS[grupo]?.includes(chave)) || null;
}

/** Características associadas ao imóvel, na ordem do catálogo. */
async function buscarCaracteristicas(client: Executor, imovelId: string) {
	const { rows } = await client.query<Caracteristica>(
		`SELECT c.* FROM caracteristicas c JOIN imovel_caracteristicas ic ON ic.caracteristica_codigo = c.codigo WHERE ic.imovel_id = $1 ORDER BY c.ordem, c.codigo`,
		[imovelId],
	);
	return rows;
}

/** Verifica se os códigos existem, estão ativos e se aplicam ao tipo do imóvel. */
async function validarCaracteristicas(
	client: Executor,
	codigos: string[],
	imovel: Partial<CamposImovel>,
	anteriores: string[] = [],
): Promise<string[]> {
	if (!codigos.length) return [];
	const { rows } = await client.query<Caracteristica>(
		`SELECT ${COLUNAS_CARACTERISTICA} FROM caracteristicas WHERE codigo = ANY($1::text[])`,
		[codigos],
	);
	const grupo = grupoTipo(imovel.tipo_imovel);
	const uso = imovel.dados_complementares?.uso;
	const grupos = [
		grupo && ["terreno", "rural"].includes(grupo) ? [grupo]
		: uso === "residencial_comercial" ? ["residencial", "comercial"]
		: uso ? [String(uso)]
		: [grupo],
	].flat();
	const erros: string[] = [];
	for (const codigo of codigos) {
		const caracteristica = rows.find((item) => item.codigo === codigo);
		if (!caracteristica) {
			erros.push(`Característica desconhecida: ${codigo}.`);
			continue;
		}
		if (!caracteristica.ativo && !anteriores.includes(codigo))
			erros.push(`${caracteristica.nome} não está disponível para novas seleções.`);
		if (caracteristica.categoria === "condominio" && !areaComum(imovel.tipo_imovel))
			erros.push(
				`${caracteristica.nome} não se aplica ao tipo informado. Revise a seleção ou o tipo.`,
			);
		if (
			grupo &&
			caracteristica.grupos_tipo.length &&
			!grupos.some((grupo) => grupo !== null && caracteristica.grupos_tipo.includes(grupo))
		)
			erros.push(
				`${caracteristica.nome} não se aplica ao tipo informado. Revise a seleção ou o tipo do imóvel.`,
			);
	}
	return erros;
}

/** Substitui as características do imóvel pelo conjunto informado. */
async function salvarCaracteristicas(
	client: Executor,
	imovelId: string,
	codigos: string[],
): Promise<void> {
	// Só altera associações quando o cliente envia explicitamente o conjunto.
	await client.query(
		"DELETE FROM imovel_caracteristicas WHERE imovel_id = $1 AND NOT (caracteristica_codigo = ANY($2::text[]))",
		[imovelId, codigos],
	);
	if (codigos.length)
		await client.query(
			"INSERT INTO imovel_caracteristicas (imovel_id, caracteristica_codigo) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
			[imovelId, codigos],
		);
}

/** Indica se o tipo de imóvel costuma ter áreas comuns de condomínio. */
function areaComum(tipo: unknown): boolean {
	return /apart|flat|kitnet|cobertura|condom|sala|loja|comercial/i.test(String(tipo || ""));
}
export {
	areaComum,
	TIPOS_BASE,
	grupoTipo,
	buscarCaracteristicas,
	validarCaracteristicas,
	salvarCaracteristicas,
};
