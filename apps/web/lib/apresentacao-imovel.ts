import type { Imovel } from "@/lib/tipos";

type DadosImovel = Partial<Imovel>;

/** Tipos cujo nome não sai do valor guardado só trocando `_` por espaço. */
const ROTULOS_TIPO: Record<string, string> = { galpao: "Galpão" };

/**
 * Nome de um tipo de imóvel para quem lê, a partir do valor guardado, como `sala_comercial`.
 *
 * @param tipo - Valor guardado.
 *
 * @returns O nome, com a primeira letra maiúscula.
 */
export function rotuloDoTipo(tipo: string) {
	const nome = ROTULOS_TIPO[tipo] ?? tipo.replaceAll("_", " ");
	return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/**
 * Short address of a property; buildings show the condominium and the apartment.
 *
 * @param imovel - Property fields.
 *
 * @returns The address, or a placeholder when none is known.
 */
export function endereco(imovel: DadosImovel) {
	const edificio = /apart|flat|studio|sala|loft|kitnet/i.test(imovel.tipo_imovel || "");
	return (
		[
			edificio ? imovel.nome_condominio || imovel.logradouro : imovel.logradouro,
			imovel.numero,
			edificio && imovel.numero_apartamento ?
				`apt ${imovel.numero_apartamento}`
			:	imovel.complemento,
		]
			.filter(Boolean)
			.join(", ") || "Endereço não informado"
	);
}

/**
 * Area used for prices per m²: the lot for land, the built area otherwise.
 *
 * @param imovel - Property fields.
 *
 * @returns The first positive area, or null.
 */
export function areaReferencia(imovel: DadosImovel) {
	const complementos = imovel.dados_complementares ?? {};
	const areas =
		/terreno|lote/i.test(imovel.tipo_imovel || "") ?
			[imovel.area_terreno, imovel.area_total, imovel.area_util]
		:	[imovel.area_util, complementos.area_construida, imovel.area_total];
	return areas.map(Number).find((area) => Number.isFinite(area) && area > 0) || null;
}

/**
 * Title of a property, or its type and code when it has none.
 *
 * @param imovel - Property fields.
 *
 * @returns The display title.
 */
export function tituloImovel(imovel: DadosImovel) {
	const titulo = imovel.titulo?.trim();
	if (titulo) return titulo;
	const tipo = (imovel.tipo_imovel || "Imóvel").replaceAll("_", " ");
	const codigo = imovel.codigo_referencia || imovel.id;
	return tipo.charAt(0).toUpperCase() + tipo.slice(1) + (codigo ? ` cód. ${codigo}` : "");
}

/**
 * Address for a catalog card, without the condominium when the title already names it.
 *
 * @param imovel - Property fields.
 *
 * @returns The card address.
 */
export function enderecoCard(imovel: DadosImovel) {
	const normal = (texto?: string | null) =>
		(texto || "")
			.normalize("NFD")
			.replaceAll(/[\u0300-\u036f]/g, "")
			.toLowerCase()
			.trim();
	return endereco(
		normal(imovel.titulo) === normal(imovel.nome_condominio) && imovel.nome_condominio ?
			{ ...imovel, nome_condominio: null }
		:	imovel,
	);
}
