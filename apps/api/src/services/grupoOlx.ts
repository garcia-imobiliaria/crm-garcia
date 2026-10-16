// VRSync: https://developers.grupozap.com/feeds/vrsync/elements/details.html
import type { Caracteristica, Imovel } from "../tipos";

/** Foto de um imóvel; o portal exige URL pública. */
interface FotoPortal {
	url: string;
	titulo?: string | null;
}

/** Imóvel carregado com fotos, mídias e características para exportação ao portal. */
interface ImovelPortal extends Partial<Imovel> {
	caracteristicas?: (Pick<Caracteristica, "codigo" | "nome" | "categoria"> & { ativo?: boolean })[];
	fotos?: FotoPortal[];
	midias?: { tipo: string; url: string }[];
}

/** Dados públicos da imobiliária no cabeçalho do feed. */
interface ConfigFeed {
	nome?: string;
	email?: string;
	telefone?: string;
}

interface CaracteristicaMapeada {
	codigo: string;
	nome: string;
	categoria: string;
	destino: string | null;
}

// Conversão na fronteira: os códigos e rótulos internos permanecem intactos.
const normalizar = (v: unknown): string =>
	String(v || "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[_/]/g, " ")
		.replace(/\s+/g, " ")
		.trim();

/**
 * Indica se o texto tem caractere de controle proibido no XML 1.0 (abaixo de U+0020, exceto
 * tabulação, quebra de linha e retorno de carro).
 *
 * @param texto - Texto a conferir.
 *
 * @returns Verdadeiro quando há caractere proibido.
 */
function temControleXml(texto: string): boolean {
	for (let n = 0; n < texto.length; n++) {
		const codigo = texto.charCodeAt(n);
		if (codigo < 0x20 && codigo !== 0x09 && codigo !== 0x0a && codigo !== 0x0d) return true;
	}
	return false;
}

/** Rótulo público da situação da obra (`imoveis.situacao`). */
const ROTULOS_SITUACAO: Record<string, string> = {
	lancamento: "Lançamento",
	em_construcao: "Em construção",
	pronto: "Pronto",
};
const TIPOS: Record<string, string> = {
	"apartamento": "Residential / Apartment",
	"apartamento duplex": "Residential / Apartment",
	"duplex": "Residential / Apartment",
	"casa": "Residential / Home",
	"casa condominio": "Residential / Condo",
	"casa de condominio": "Residential / Condo",
	"casa em condominio": "Residential / Condo",
	"casa de vila": "Residential / Village House",
	"cobertura": "Residential / Penthouse",
	"sobrado": "Residential / Sobrado",
	"flat": "Residential / Flat",
	"kitnet": "Residential / Kitnet",
	"kitnet conjugado": "Residential / Kitnet",
	"studio": "Residential / Studio",
	"loft": "Residential / Loft",
	"sala comercial": "Commercial / Office",
	"galpao": "Commercial / Industrial",
	"loja": "Commercial / Business",
	"ponto comercial": "Commercial / Business",
	"predio comercial": "Commercial / Edificio Comercial",
	"rural": "Residential / Agricultural",
	"sitio": "Residential / Agricultural",
	"fazenda": "Residential / Agricultural",
	"chacara": "Residential / Farm Ranch",
};
const FEATURES: Record<string, string> = {
	quadra_futebol_privativa: "Indoor Soccer",
	quadra_futebol_condominio: "Indoor Soccer",
	varanda: "Balcony",
	area_servico_isolada: "Maid's Quarters",
	spa: "Spa",
	cinema: "Media Room",
	recepcao: "Reception room",
	studio_beleza: "Beauty Room",
	cozinha: "Kitchen",
	lavabo: "Lavabo",
	area_servico: "Maid's Quarters",
	escritorio: "Home Office",
	varanda_gourmet: "Gourmet Balcony",
	churrasqueira_privativa: "BBQ",
	piscina_privativa: "Private Pool",
	quadra_poliesportiva_privativa: "Sports Court",
	sauna_privativa: "Sauna",
	jardim_privativo: "Garden Area",
	churrasqueira_condominio: "BBQ",
	piscina_condominio: "Pool",
	quadra_poliesportiva_condominio: "Sports Court",
	sauna_condominio: "Sauna",
	salao_festas_condominio: "Party Room",
	academia_condominio: "Gym",
	playground_condominio: "Playground",
	portaria_24h_condominio: "Concierge 24h",
	energia_solar: "Solar Energy",
	closet: "Closet",
	quintal: "Backyard",
	deposito: "Warehouse",
	armario_quarto: "Bedroom Wardrobe",
	armario_cozinha: "Kitchen Cabinets",
	fogao: "Cooker",
	fechadura_eletronica: "Digital Locker",
	academia_privativa: "Gym",
	cameras_privativas: "Security Camera",
	area_gourmet: "Gourmet Area",
	bicicletario: "Bicycles Place",
	brinquedoteca: "Toys Place",
	espaco_pet: "Pet Space",
	quadra_tenis: "Tennis court",
	coworking: "Coworking",
	vigilante: "Controlled Access",
	camera_seguranca: "Security Camera",
	elevador_social: "Elevator",
	elevador_servico: "Elevator",
	gerador: "Generator",
	zelador: "Caretaker",
};
const ESTADOS: Record<string, string> = {
	AC: "Acre",
	AL: "Alagoas",
	AP: "Amapá",
	AM: "Amazonas",
	BA: "Bahia",
	CE: "Ceará",
	DF: "Distrito Federal",
	ES: "Espírito Santo",
	GO: "Goiás",
	MA: "Maranhão",
	MT: "Mato Grosso",
	MS: "Mato Grosso do Sul",
	MG: "Minas Gerais",
	PA: "Pará",
	PB: "Paraíba",
	PR: "Paraná",
	PE: "Pernambuco",
	PI: "Piauí",
	RJ: "Rio de Janeiro",
	RN: "Rio Grande do Norte",
	RS: "Rio Grande do Sul",
	RO: "Rondônia",
	RR: "Roraima",
	SC: "Santa Catarina",
	SP: "São Paulo",
	SE: "Sergipe",
	TO: "Tocantins",
};
const ESCAPES: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&apos;",
};
const xml = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
const tag = (nome: string, valor: unknown, attrs = ""): string =>
	`<${nome}${attrs}>${xml(valor)}</${nome}>`;
const preenchido = (v: unknown): boolean => v !== null && v !== undefined && v !== "";
function urlPublica(valor: string): boolean {
	try {
		const u = new URL(valor),
			h = u.hostname.toLowerCase();
		return (
			["https:", "http:"].includes(u.protocol) &&
			!u.username &&
			!u.password &&
			!u.hash &&
			h.includes(".") &&
			!h.includes(":") &&
			!/^\d+\.\d+\.\d+\.\d+$/.test(h) &&
			!/(^|\.)(localhost|local|internal|test|invalid)$/.test(h)
		);
	} catch {
		return false;
	}
}

/**
 * Converte um imóvel em fragmento VRSync, listando erros que impedem a exportação e avisos.
 *
 * @param i - Imóvel com fotos, mídias e características.
 *
 * @returns O fragmento XML, o mapeamento de características, erros e avisos.
 */
function prepararImovel(i: ImovelPortal) {
	const erros: string[] = [],
		avisos: string[] = [],
		d = i.dados_complementares ?? {};
	const titulo = String(i.titulo || i.titulo_site || "").trim();
	const chave = normalizar(i.tipo_imovel);
	const tipo =
		["terreno", "lote"].includes(chave) ?
			`${d.uso === "comercial" ? "Commercial" : "Residential"} / Land Lot`
		:	TIPOS[chave];
	if (!tipo) erros.push("Tipo de imóvel sem correspondência VRSync.");
	if (titulo.length < 10 || titulo.length > 100 || /<[^>]*>/.test(titulo))
		erros.push("Título do anúncio: informe de 10 a 100 caracteres, sem HTML.");
	const modalidades = String(i.finalidade || "").split("_");
	const venda = modalidades.includes("venda"),
		aluguel = modalidades.includes("aluguel"),
		diaria = modalidades.includes("temporada");
	if (
		!modalidades.length ||
		modalidades.some((m) => !["venda", "aluguel", "temporada"].includes(m))
	)
		erros.push("Modalidade não reconhecida.");
	if (aluguel && diaria)
		erros.push(
			"Aluguel mensal e temporada: o VRSync aceita apenas um período por anúncio. Revise a modalidade antes de exportar.",
		);
	const transacao =
		venda ?
			aluguel || diaria ?
				"Sale/Rent"
			:	"For Sale"
		:	"For Rent";
	const mapeamento: CaracteristicaMapeada[] = (i.caracteristicas ?? []).map((c) => ({
		codigo: c.codigo,
		nome: c.nome,
		categoria: c.categoria,
		destino: FEATURES[c.codigo] || null,
	}));
	if (i.mobiliado)
		mapeamento.push({
			codigo: "mobiliado",
			nome: "Mobiliado",
			categoria: "imovel",
			destino: "Furnished",
		});
	if (i.aceita_pet)
		mapeamento.push({
			codigo: "aceita_pet",
			nome: "Permite animais",
			categoria: "imovel",
			destino: "Pets Allowed",
		});
	const marcas: [string, string, string | null][] = [
		["alto_padrao", "Alto padrão", null],
		["aceita_permuta", "Aceita permuta", null],
		["esquina", "Imóvel de esquina", "Corner Property"],
	];
	for (const [codigo, nome, destino] of marcas) {
		if (d[codigo] === true) mapeamento.push({ codigo, nome, categoria: "imovel", destino });
	}
	if (d.orientacao_solar)
		mapeamento.push({
			codigo: "orientacao_solar",
			nome: `Face ${d.orientacao_solar}`,
			categoria: "imovel",
			destino: null,
		});
	if (i.situacao)
		mapeamento.push({
			codigo: "situacao",
			nome: ROTULOS_SITUACAO[i.situacao] ?? i.situacao,
			categoria: "imovel",
			destino: null,
		});
	for (const [n, nome] of (d.proximidades ?? []).entries())
		mapeamento.push({
			codigo: `proximidade_${n}`,
			nome: `Próximo a ${nome}`,
			categoria: "gerais",
			destino: null,
		});
	if (mapeamento.some((c) => !c.nome)) erros.push("Há característica sem nome: revise o catálogo.");
	const grupos = { imovel: "No imóvel", condominio: "No condomínio", gerais: "Infraestrutura" };
	const extras = Object.entries(grupos)
		.map(([grupo, label]) => {
			const nomes = mapeamento.filter((c) => c.categoria === grupo).map((c) => c.nome);
			return nomes.length ? `${label}: ${nomes.join(", ")}.` : "";
		})
		.filter(Boolean);
	const descricao = [String(i.descricao || "").trim(), ...extras].filter(Boolean).join("\n\n");
	if (
		!String(i.descricao || "").trim() ||
		descricao.length < 50 ||
		descricao.length > 3000 ||
		/<[^>]*>/.test(descricao)
	)
		erros.push(
			"Descrição com características: precisa de 50 a 3.000 caracteres, sem HTML. Nenhum texto será truncado.",
		);
	if (mapeamento.some((c) => !c.destino))
		avisos.push(
			"Características sem filtro equivalente serão enviadas apenas na descrição. Confira o mapeamento.",
		);
	let detalhes = tag("PropertyType", tipo || "") + tag("Description", descricao);
	const uso = (
		{
			residencial: "Residential",
			comercial: "Commercial",
			residencial_comercial: "Residential / Commercial",
		} as Record<string, string>
	)[d.uso ?? ""];
	if (uso) detalhes += tag("UsageType", uso);
	function numero(campo: string, nome: string, attrs: string, obrigatorio = false, minimo = 0) {
		const valor = i[campo];
		const rotulo =
			(
				{
					ListPrice: "Preço de venda",
					RentalPrice: "Preço de aluguel",
					PropertyAdministrationFee: "Condomínio",
					Iptu: "IPTU",
					Bedrooms: "Quartos",
					Bathrooms: "Banheiros",
					Suites: "Suítes",
					Garage: "Vagas",
					UnitFloor: "Andar",
					Floors: "Andares",
					YearBuilt: "Ano de construção",
				} as Record<string, string>
			)[nome] || nome;
		if (!preenchido(valor)) {
			if (obrigatorio) erros.push(`${rotulo}: valor obrigatório.`);
			return;
		}
		if (!Number.isFinite(Number(valor)) || Number(valor) < minimo) {
			erros.push(`${rotulo}: valor inválido.`);
			return;
		}
		if (Number(valor) % 1)
			avisos.push(`${rotulo}: casas decimais desconsideradas conforme VRSync.`);
		detalhes += tag(nome, Math.trunc(Number(valor)), attrs);
	}
	if (venda) numero("valor_venda", "ListPrice", ' currency="BRL"', true, 1);
	if (aluguel || diaria)
		numero(
			aluguel ? "valor_aluguel" : "valor_temporada",
			"RentalPrice",
			` currency="BRL" period="${aluguel ? "Monthly" : "Daily"}"`,
			true,
			1,
		);
	numero("valor_condominio", "PropertyAdministrationFee", ' currency="BRL"');
	numero("valor_iptu", "Iptu", ' currency="BRL" period="Yearly"');
	const terreno = /Land Lot|Agricultural|Farm Ranch|Industrial/.test(tipo || "");
	const area = terreno ? i.area_terreno || i.area_total : i.area_util;
	if (!(Number(area) >= 1))
		erros.push(terreno ? "Informe a área do terreno em m²." : "Informe a área útil em m².");
	else {
		if (
			terreno &&
			i.unidade_medida_terreno &&
			!["m²", "m2", "square metres"].includes(String(i.unidade_medida_terreno))
		)
			erros.push("Converta a área do terreno para m² antes de exportar.");
		detalhes += tag(
			terreno ? "LotArea" : "LivingArea",
			Math.trunc(Number(area)),
			' unit="square metres"',
		);
		if (Number(area) % 1) avisos.push("Área: casas decimais desconsideradas conforme VRSync.");
	}
	if (terreno) {
		if (Number(i.area_util) >= 1)
			detalhes += tag("LivingArea", Math.trunc(Number(i.area_util)), ' unit="square metres"');
		else
			avisos.push(
				"Área: LotArea segue a regra deste tipo. A documentação também menciona LivingArea obrigatório; confirme essa divergência na homologação, sem inventar área útil.",
			);
	}
	numero("quartos", "Bedrooms", "");
	numero("banheiros", "Bathrooms", "", !terreno);
	numero("suites", "Suites", "");
	numero("vagas_garagem", "Garage", ' type="Parking Space"');
	numero("andar", "UnitFloor", "");
	numero("andares", "Floors", "");
	numero("ano_construcao", "YearBuilt", "");
	if (tipo === "Residential / Studio" && !(Number(i.quartos) >= 1))
		erros.push("Studio exige pelo menos um dormitório no VRSync.");
	if (tipo === "Residential / Kitnet" && Number(i.quartos) > 0)
		erros.push(
			"Kitnet exige zero dormitórios no VRSync; revise o tipo sem perder a informação cadastrada.",
		);
	const features = [
		...new Set(mapeamento.map((c) => c.destino).filter((destino) => destino !== null)),
	];
	if (features.length)
		detalhes += `<Features>${features.map((f) => tag("Feature", f)).join("")}</Features>`;
	for (const campo of ["logradouro", "numero", "bairro", "cidade"])
		if (!String(i[campo] || "").trim()) erros.push(`Endereço: preencha ${campo}.`);
	if (!ESTADOS[i.estado ?? ""]) erros.push("Endereço: UF inválida.");
	if (!/^\d{8}$/.test(String(i.cep || "").replace(/\D/g, "")))
		erros.push("Endereço: CEP precisa de oito dígitos.");
	let local =
		tag("Country", "Brasil", ' abbreviation="BR"') +
		tag("State", ESTADOS[i.estado ?? ""] || "", ` abbreviation="${xml(i.estado)}"`) +
		tag("City", i.cidade) +
		tag("Neighborhood", i.bairro) +
		tag("Address", i.logradouro) +
		tag("StreetNumber", i.numero) +
		tag("PostalCode", String(i.cep || "").replace(/\D/g, ""));
	const complemento = [
		i.nome_condominio,
		i.numero_apartamento ? `Apt ${String(i.numero_apartamento)}` : "",
		i.complemento,
	]
		.filter(Boolean)
		.join(", ");
	if (complemento) local += tag("Complement", complemento);
	if (preenchido(i.latitude) && preenchido(i.longitude)) {
		if (Math.abs(Number(i.latitude)) <= 90 && Math.abs(Number(i.longitude)) <= 180)
			local += tag("Latitude", i.latitude) + tag("Longitude", i.longitude);
		else erros.push("Coordenadas inválidas.");
	}
	const fotos = i.fotos ?? [];
	if (fotos.length < 5) erros.push("São necessárias pelo menos cinco fotos para o portal.");
	const ids = new Set();
	for (const [n, f] of fotos.entries()) {
		if (!urlPublica(f.url))
			erros.push(
				`Foto ${n + 1}: precisa de URL pública; arquivos locais protegidos por login não podem ser enviados.`,
			);
		else if (!/\.jpe?g$/i.test(new URL(f.url).pathname))
			erros.push(`Foto ${n + 1}: confirme/converta para JPEG com URL .jpg ou .jpeg (até 7 MB).`);
		if (ids.has(f.url)) erros.push(`Foto ${n + 1}: URL duplicada.`);
		ids.add(f.url);
	}
	if (fotos.length)
		avisos.push(
			"Fotos: endereço conferido; acesso externo, conteúdo JPEG e limite de 7 MB ainda precisam de validação antes da ativação.",
		);
	const videos = (i.midias ?? []).filter((m) => m.tipo === "video");
	if (videos.length > 1) erros.push("O portal aceita somente um vídeo por anúncio.");
	let video = "";
	if (videos.length === 1) {
		try {
			const u = new URL(videos[0]?.url ?? "");
			const codigo =
				["youtube.com", "www.youtube.com"].includes(u.hostname) && u.pathname === "/watch" ?
					u.searchParams.get("v")
				: u.hostname === "youtu.be" ? u.pathname.slice(1)
				: null;
			if (!["https:", "http:"].includes(u.protocol) || !/^[a-zA-Z0-9_-]{11}$/.test(codigo || ""))
				throw Error("YouTube inválido");
			video = tag("Item", `https://www.youtube.com/watch?v=${codigo}`, ' medium="video"');
		} catch {
			erros.push("Vídeo: informe um link válido do YouTube.");
		}
	}
	if ((i.midias ?? []).some((m) => m.tipo !== "video"))
		avisos.push("Tours virtuais não têm destino neste exportador; não serão incluídos.");
	const media = fotos
		.map((f, n) =>
			tag(
				"Item",
				f.url,
				` medium="image"${n === 0 ? ' primary="true"' : ""} caption="${xml(f.titulo || `Foto ${n + 1}`)}"`,
			),
		)
		.join("");
	const codigo = String(i.codigo_referencia || i.id);
	if (!codigo || codigo.length > 50) erros.push("Identificador precisa de 1 a 50 caracteres.");
	const fragmento =
		tag("ListingID", codigo) +
		tag("Title", titulo) +
		tag("TransactionType", transacao) +
		tag("PublicationType", "STANDARD") +
		`<Media>${media}${video}</Media><Details>${detalhes}</Details><Location displayAddress="Neighborhood">${local}</Location>`;
	if (temControleXml(fragmento))
		erros.push("Há caracteres de controle incompatíveis com XML. Revise os textos.");
	return { id: i.id, codigo, titulo, transacao, mapeamento, erros, avisos, fragmento };
}

/**
 * Monta o feed VRSync com os imóveis marcados para portais; só é exportável sem erros.
 *
 * @param imoveis - Imóveis candidatos.
 * @param config - Contato público da imobiliária.
 * @param agora - Data de geração do feed.
 *
 * @returns O XML (quando exportável), os erros gerais e o resultado de cada imóvel.
 */
function prepararFeed(imoveis: ImovelPortal[], config: ConfigFeed = {}, agora = new Date()) {
	const selecionados = imoveis.filter(
		(i) =>
			i.publicar_portais && i.ativo !== false && ["disponivel", "reservado"].includes(i.status!),
	);
	const registros = selecionados.map(prepararImovel),
		erros = [];
	if (temControleXml([config.nome, config.email, config.telefone].join("")))
		erros.push("Contato público contém caracteres inválidos.");
	if (!config.nome?.trim())
		erros.push("O nome público da imobiliária ainda precisa ser configurado.");
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.email || ""))
		erros.push("O e-mail público da imobiliária ainda precisa ser configurado.");
	if (!registros.length) erros.push("Nenhum imóvel elegível marcado para portais.");
	if (new Set(registros.map((r) => r.codigo)).size !== registros.length)
		erros.push("Identificadores duplicados no feed.");
	if (registros.length > 50000) erros.push("Limite de 50.000 imóveis por feed excedido.");
	const liberado = !erros.length && registros.every((r) => !r.erros.length);
	const contato =
		tag("Name", config.nome) +
		tag("Email", config.email) +
		(config.telefone ? tag("Telephone", config.telefone) : "");
	const conteudo =
		liberado ?
			`<?xml version="1.0" encoding="UTF-8"?>\n<ListingDataFeed xmlns="http://www.vivareal.com/schemas/1.0/VRSync" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.vivareal.com/schemas/1.0/VRSync http://xml.vivareal.com/vrsync.xsd"><Header>${tag("Provider", "Garcia CRM")}${tag("Email", config.email)}${tag("ContactName", config.nome)}${tag("PublishDate", agora.toISOString())}</Header><Listings>${registros.map((r) => `<Listing>${r.fragmento}<ContactInfo>${contato}</ContactInfo></Listing>`).join("")}</Listings></ListingDataFeed>`
		:	null;
	return {
		modo: "preparacao_local",
		erros,
		exportavel: liberado,
		xml: conteudo,
		ignorados: imoveis.length - selecionados.length,
		imoveis: registros.map(({ fragmento, ...r }) => r),
	};
}
export { prepararImovel, prepararFeed, FEATURES };
