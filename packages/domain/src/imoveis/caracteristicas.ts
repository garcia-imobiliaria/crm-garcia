import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";

import type { CamposImovel } from "../comum/tipos";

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

/**
 * Características associadas ao imóvel, na ordem do catálogo.
 *
 * @param banco - Conexão ou transação.
 * @param imovelId - Id do imóvel.
 *
 * @returns As características.
 */
function buscarCaracteristicas(banco: Banco, imovelId: string) {
	return repositorio.caracteristicasDoImovel(banco, imovelId);
}

/** Verifica se os códigos existem, estão ativos e se aplicam ao tipo do imóvel. */
async function validarCaracteristicas(
	banco: Banco,
	codigos: string[],
	imovel: Partial<CamposImovel>,
	anteriores: string[] = [],
): Promise<string[]> {
	if (!codigos.length) return [];
	const rows = await repositorio.caracteristicasPorCodigo(banco, codigos);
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

/**
 * Substitui as características do imóvel pelo conjunto informado. Só é chamada quando o cliente
 * envia o conjunto explicitamente.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 * @param codigos - Códigos que o imóvel passa a ter.
 */
async function salvarCaracteristicas(banco: Banco, imovelId: string, codigos: string[]) {
	await repositorio.substituirCaracteristicas(banco, imovelId, codigos);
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
