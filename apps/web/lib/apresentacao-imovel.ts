import type { Imovel } from "@/lib/tipos";

type DadosImovel = Partial<Imovel>;

export function endereco(i: DadosImovel) {
	const edificio = /apart|flat|studio|sala|loft|kitnet/i.test(i.tipo_imovel || "");
	return (
		[
			edificio ? i.nome_condominio || i.logradouro : i.logradouro,
			i.numero,
			edificio && i.numero_apartamento ? `apt ${i.numero_apartamento}` : i.complemento,
		]
			.filter(Boolean)
			.join(", ") || "Endereço não informado"
	);
}
export function areaReferencia(i: DadosImovel) {
	const d = i.dados_complementares || {};
	const areas = /terreno|lote/i.test(i.tipo_imovel || "")
		? [d.area_terreno, i.area_total, i.area_util]
		: [i.area_util, d.area_construida, i.area_total];
	return areas.map(Number).find((n) => Number.isFinite(n) && n > 0) || null;
}

export function tituloImovel(i: DadosImovel) {
	const titulo = i.titulo?.trim();
	if (titulo) return titulo;
	const tipo = (i.tipo_imovel || "Imóvel").replaceAll("_", " ");
	const codigo = i.codigo_referencia || i.id;
	return tipo.charAt(0).toUpperCase() + tipo.slice(1) + (codigo ? " cód. " + codigo : "");
}
export function enderecoCard(i: DadosImovel) {
	const normal = (s?: string | null) =>
		(s || "")
			.normalize("NFD")
			.replace(/[\u0300-\u036f]/g, "")
			.toLowerCase()
			.trim();
	return endereco(
		normal(i.titulo) === normal(i.nome_condominio) && i.nome_condominio
			? { ...i, nome_condominio: null }
			: i,
	);
}
