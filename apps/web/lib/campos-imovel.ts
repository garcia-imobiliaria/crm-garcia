import { rotuloDoTipo } from "./apresentacao-imovel";
import { finalidadesDoImovel } from "./finalidades";

/** Nome de cada campo do imóvel para quem lê, na ordem do formulário. */
export const ROTULOS_CAMPOS: Record<string, string> = {
	logradouro: "Logradouro",
	numero: "Número",
	complemento: "Complemento",
	cidade: "Cidade",
	bairro: "Bairro",
	estado: "UF",
	cep: "CEP",
	em_condominio: "Em condomínio",
	nome_condominio: "Nome do condomínio",
	latitude: "Latitude",
	longitude: "Longitude",
	uso: "Finalidade",
	tipo_imovel: "Tipo",
	situacao: "Etapa da construção",
	status: "Status",
	alto_padrao: "Alto padrão",
	aceita_permuta: "Aceita permuta",
	aceita_financiamento: "Aceita financiamento",
	finalidade: "Modalidades do negócio",
	valor_venda: "Valor de venda",
	valor_aluguel: "Valor de aluguel",
	valor_temporada: "Diária de referência",
	valor_condominio: "Condomínio",
	valor_iptu: "IPTU anual",
	taxas_extras: "Taxas extras",
	quartos: "Quartos",
	suites: "Suítes",
	banheiros: "Banheiros",
	vagas_garagem: "Vagas",
	varandas: "Varandas",
	terracos: "Terraços",
	salas: "Salas",
	cozinhas: "Cozinhas",
	areas_servico: "Áreas de serviço",
	dependencias: "Dependências",
	lavabos: "Lavabos",
	quintais: "Quintais",
	area_util: "Área útil (m²)",
	area_construida: "Área construída (m²)",
	area_total: "Área total (m²)",
	area_terreno: "Área do terreno (m²)",
	dimensoes_terreno: "Dimensões do terreno",
	orientacao_solar: "Posição do sol",
	numero_apartamento: "Apartamento/unidade",
	andar: "Andar",
	ano_construcao: "Ano de construção",
	esquina: "Imóvel de esquina",
	caracteristicas: "Características",
	mobiliado: "Mobiliado",
	aceita_pet: "Permitido animal",
	proximidades: "Próximo a",
	vistoria_mobilia: "Mobília da vistoria",
	proprietarios: "Proprietários",
	captador_contato_id: "Captador",
	captador_id: "Captador",
	corretores: "Corretores",
	corretor_id: "Corretor",
	conjuge_nome: "Cônjuge",
	visita_acompanhada: "Visita acompanhada apenas por corretor",
	horarios_visita: "Dias e horários para visita",
	chave_local: "Localização da chave",
	chave_nome: "Responsável pela chave",
	chave_telefone: "Telefone do responsável",
	observacoes_internas: "Observações internas",
	titulo: "Título do anúncio",
	descricao: "Descrição completa",
	publicado_site: "Publicar no site",
	mostrar_valor_site: "Mostrar valor no site",
	exibir_valor_venda: "Exibir preço de venda",
	exibir_valor_aluguel: "Exibir preço de locação",
	publicar_portais: "Publicar no Grupo OLX",
	destaque: "Destaque no integrador",
	visivel_corretores: "Compartilhar com outros corretores",
	permite_placa: "Permite colocar placa",
	tem_placa: "Possui placa atualmente",
	contrato_exclusividade: "Exclusividade",
	exclusividade_captacao: "Exclusividade de captação",
	exclusividade_venda: "Exclusividade de venda",
};

/** Valor guardado e nome de cada opção dos campos de escolha. */
export const OPCOES_CAMPOS = {
	uso: [
		["residencial", "Residencial"],
		["comercial", "Comercial"],
		["residencial_comercial", "Residencial e comercial"],
		["rural", "Rural"],
	],
	situacao: [
		["lancamento", "Lançamento"],
		["em_construcao", "Em construção"],
		["pronto", "Pronto"],
	],
	status: [
		["disponivel", "Disponível"],
		["reservado", "Em negociação"],
		["vendido", "Vendido"],
		["alugado", "Alugado"],
		["inativo", "Inativo"],
	],
	orientacao_solar: [
		["norte", "Face norte"],
		["sul", "Face sul"],
		["leste", "Face leste"],
		["oeste", "Face oeste"],
		["nordeste", "Face nordeste"],
		["noroeste", "Face noroeste"],
		["sudeste", "Face sudeste"],
		["sudoeste", "Face sudoeste"],
	],
	chave_local: [
		["imobiliaria", "Imobiliária"],
		["portaria", "Portaria"],
		["proprietario", "Proprietário"],
		["caseiro", "Caseiro"],
		["vizinho", "Vizinho"],
		["outros", "Outros"],
	],
} satisfies Record<string, [string, string][]>;

/** Nome de um ambiente da vistoria, pela parte do id antes do número (`quartos:1`). */
const AMBIENTES: Record<string, string> = {
	fachada: "Fachada",
	salas: "Sala",
	cozinhas: "Cozinha",
	areas_servico: "Área de serviço",
	varandas: "Varanda",
	terracos: "Terraço",
	quintais: "Quintal",
	dependencias: "Dependência",
	lavabos: "Lavabo",
	quartos: "Quarto",
	suites: "Suíte",
	banheiros: "Banheiro",
};

/** Um campo que o pedido muda: o valor antes e depois ou, nas listas, o que entra e o que sai. */
export type MudancaDoPedido = { campo: string; rotulo: string } & (
	| { antes: string; depois: string; incluir?: undefined; retirar?: undefined }
	| { incluir: string[]; retirar: string[]; antes?: undefined; depois?: undefined }
);

/**
 * Nome legível de um código que não está em nenhuma lista.
 *
 * @param codigo - Código, como `campo_antigo`.
 *
 * @returns O código com espaços e a primeira letra maiúscula.
 */
const legivel = (codigo: string) =>
	codigo.charAt(0).toUpperCase() + codigo.slice(1).replaceAll("_", " ");

/**
 * Nome de cada característica do catálogo, por código. As do condomínio dizem que são dele: o
 * catálogo tem, por exemplo, uma "Piscina" do imóvel e outra do condomínio.
 *
 * @param caracteristicas - Características do catálogo.
 *
 * @returns Os nomes, por código.
 */
export function nomesDasCaracteristicas(
	caracteristicas: readonly { codigo: string; nome: string; categoria: string }[],
): Record<string, string> {
	return Object.fromEntries(
		caracteristicas.map(({ codigo, nome, categoria }) => [
			codigo,
			categoria === "condominio" ? `${nome} (condomínio)` : nome,
		]),
	);
}

/**
 * Itens de um campo de lista: o nome de cada um, pelo que o identifica.
 *
 * @param campo - Campo.
 * @param valor - Valor guardado; vazio quando o imóvel não tinha a lista.
 * @param catalogo - Nome de cada característica, por código.
 *
 * @returns Os itens, ou `null` quando o campo não é uma lista de nomes.
 */
function itens(
	campo: string,
	valor: unknown,
	catalogo: Readonly<Record<string, string>>,
): Map<string, string> | null {
	const lista = (Array.isArray(valor) ? valor : []).filter((item) => typeof item === "string");
	if (campo === "caracteristicas")
		return new Map(lista.map((codigo) => [codigo, catalogo[codigo] ?? legivel(codigo)]));
	if (campo === "proximidades") return new Map(lista.map((nome) => [nome, nome]));
	if (campo !== "vistoria_mobilia") return null;
	const ambientes = typeof valor === "object" && valor !== null ? Object.entries(valor) : [];
	return new Map(
		ambientes.flatMap(([id, codigos]) => {
			const [tipo = "", numero = ""] = id.split(":");
			const ambiente = AMBIENTES[tipo] ? `${AMBIENTES[tipo]} ${numero}` : "Outro ambiente";
			return [...(itens("caracteristicas", codigos, catalogo) ?? [])].map(
				([codigo, nome]): [string, string] => [`${id} ${codigo}`, `${nome} (${ambiente})`],
			);
		}),
	);
}

/**
 * Nomes dos itens de uma lista que a outra não tem.
 *
 * @param lista - Lista de onde saem os nomes.
 * @param outra - Lista com que comparar.
 *
 * @returns Os nomes.
 */
const soEm = (lista: Map<string, string>, outra: Map<string, string>) =>
	[...lista].filter(([chave]) => !outra.has(chave)).map(([, nome]) => nome);

/**
 * Valor de um campo como o formulário o mostra.
 *
 * @param campo - Campo.
 * @param valor - Valor guardado.
 *
 * @returns O texto; nunca um código interno nem o id de um contato.
 */
function texto(campo: string, valor: unknown): string {
	if (valor === null || valor === undefined || valor === "") return "Não informado";
	if (typeof valor === "boolean") return valor ? "Sim" : "Não";
	if (typeof valor === "object" || /_id$|^corretores$/.test(campo)) return "Preenchido";
	const simples = String(valor);
	if (campo.startsWith("valor_") || campo === "taxas_extras")
		return Number(valor)
			.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
			.replaceAll("\u00a0", " ");
	if (campo.startsWith("area_") && campo !== "areas_servico")
		return Number(valor).toLocaleString("pt-BR");
	if (campo === "tipo_imovel") return rotuloDoTipo(simples);
	if (campo === "finalidade")
		return finalidadesDoImovel(simples)
			.map(({ nome }) => nome)
			.join(" e ");
	const opcoes: Readonly<Partial<Record<string, [string, string][]>>> = OPCOES_CAMPOS;
	return opcoes[campo]?.find(([opcao]) => opcao === simples)?.[1] ?? simples;
}

/**
 * O que um pedido de alteração muda no imóvel, um campo por linha e na ordem do formulário.
 *
 * @param alteracoes - Campos propostos.
 * @param base - Os mesmos campos como estavam no momento do pedido.
 * @param catalogo - Nome de cada característica, por código.
 *
 * @returns As mudanças; o campo enviado com o mesmo valor fica de fora.
 */
export function mudancasDoPedido(
	alteracoes: Readonly<Record<string, unknown>>,
	base: Readonly<Record<string, unknown>>,
	catalogo: Readonly<Record<string, string>>,
): MudancaDoPedido[] {
	const abrir = ({ dados_complementares, ...colunas }: Readonly<Record<string, unknown>>) => ({
		...colunas,
		...(typeof dados_complementares === "object" ? dados_complementares : {}),
	});
	const antigos: Record<string, unknown> = abrir(base);
	const ordem = Object.keys(ROTULOS_CAMPOS);
	const posicao = (campo: string) =>
		campo in ROTULOS_CAMPOS ? ordem.indexOf(campo) : ordem.length;
	return Object.entries(abrir(alteracoes))
		.sort(([primeiro], [segundo]) => posicao(primeiro) - posicao(segundo))
		.flatMap(([campo, valor]): MudancaDoPedido[] => {
			const rotulo = ROTULOS_CAMPOS[campo] ?? legivel(campo);
			const novos = itens(campo, valor, catalogo);
			const velhos = itens(campo, antigos[campo], catalogo);
			if (novos && velhos) {
				const incluir = soEm(novos, velhos);
				const retirar = soEm(velhos, novos);
				return incluir.length || retirar.length ? [{ campo, rotulo, incluir, retirar }] : [];
			}
			const antes = texto(campo, antigos[campo]);
			const depois = texto(campo, valor);
			// Dois valores que se leem igual sem serem iguais (um contato trocado) ainda são mudança.
			const mudou = antes !== depois || depois === "Preenchido";
			return mudou ? [{ campo, rotulo, antes, depois }] : [];
		});
}
