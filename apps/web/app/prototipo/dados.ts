import dados from "./dados.json";

/** Imóvel de exemplo das versões do site, copiado do que já é público em garciaimoveis.com.br. */
export interface ImovelExemplo {
	cod: string;
	edificio: string | null;
	tipo: string;
	bairro: string;
	cidade: string;
	negocio: string;
	preco: number | null;
	area: number | null;
	quartos: number | null;
	suites: number | null;
	banheiros: number | null;
	vagas: number | null;
	descricao: string;
	caracteristicas: string[];
	fotos: string[];
}

/** Parâmetros da busca, como chegam na URL. */
export type Busca = Partial<Record<string, string | string[]>>;

export const imoveis: ImovelExemplo[] = dados;

export const foto = (id: string) => `/prototipo/foto/${id}`;

export const real = (valor: number | null) =>
	valor === null ? "Sob consulta" : (
		valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
	);

export const preco = (imovel: ImovelExemplo) =>
	`${real(imovel.preco)}${imovel.negocio === "alugar" && imovel.preco ? " por mês" : ""}`;

const plural = (total: number, unico: string, varios: string) =>
	`${String(total)} ${total === 1 ? unico : varios}`;

/** Título montado do cadastro: "Flat de 1 quarto em Cabo Branco". */
export const titulo = (imovel: ImovelExemplo) => {
	const quartos = imovel.quartos ? ` de ${plural(imovel.quartos, "quarto", "quartos")}` : "";
	return `${imovel.tipo.replace("Casa de Condomínio", "Casa em condomínio")}${quartos} em ${imovel.bairro}`;
};

/** Medidas por extenso, só as informadas. */
export const medidas = (imovel: ImovelExemplo) =>
	[
		imovel.area && `${imovel.area.toLocaleString("pt-BR")} m²`,
		imovel.quartos && plural(imovel.quartos, "quarto", "quartos"),
		imovel.suites && plural(imovel.suites, "suíte", "suítes"),
		imovel.banheiros && plural(imovel.banheiros, "banheiro", "banheiros"),
		imovel.vagas && plural(imovel.vagas, "vaga", "vagas"),
	].filter((medida): medida is string => Boolean(medida));

export const whatsapp = (texto: string) =>
	`https://wa.me/5583998965113?text=${encodeURIComponent(texto)}`;

export const interesse = (imovel: ImovelExemplo) =>
	whatsapp(`Olá! Quero saber mais sobre o imóvel ${imovel.cod}: ${titulo(imovel)}.`);

const texto = (valor: string | string[] | undefined) => (typeof valor === "string" ? valor : "");

/** Aplica a busca da URL aos imóveis de exemplo. */
export const buscar = (busca: Busca) => {
	const maximo = Number(texto(busca.max)) || Infinity;
	const quartos = Number(texto(busca.quartos)) || 0;
	const achados = imoveis.filter(
		(imovel) =>
			(!texto(busca.negocio) || imovel.negocio === busca.negocio) &&
			(!texto(busca.bairro) || imovel.bairro === busca.bairro) &&
			(!texto(busca.tipo) || imovel.tipo === busca.tipo) &&
			(imovel.quartos ?? 0) >= quartos &&
			(imovel.preco ?? 0) <= maximo,
	);
	if (busca.ordem === "menor")
		achados.sort((primeiro, segundo) => (primeiro.preco ?? 0) - (segundo.preco ?? 0));
	if (busca.ordem === "maior")
		achados.sort((primeiro, segundo) => (segundo.preco ?? 0) - (primeiro.preco ?? 0));
	return achados;
};

/** Até três imóveis parecidos: mesmo negócio, primeiro os do bairro, depois os de preço próximo. */
export const parecidos = (imovel: ImovelExemplo) => {
	const distancia = (outro: ImovelExemplo) =>
		(outro.bairro === imovel.bairro ? 0 : 1) +
		Math.abs(Math.log((outro.preco ?? 1) / (imovel.preco ?? 1)));
	return imoveis
		.filter((outro) => outro.cod !== imovel.cod && outro.negocio === imovel.negocio)
		.sort((primeiro, segundo) => distancia(primeiro) - distancia(segundo))
		.slice(0, 3);
};

export const bairros = [...new Set(imoveis.map((imovel) => imovel.bairro))].sort(
	(primeiro, segundo) => primeiro.localeCompare(segundo, "pt-BR"),
);
export const tipos = [...new Set(imoveis.map((imovel) => imovel.tipo))];
