// Anonimização dos dados do Imobzi para a nuvem (F-17): o mercado fica real (cidade, bairro, rua,
// preço, medidas) e tudo o que fala de pessoas vira fictício. O resultado é montado só com os
// campos permitidos, então um campo novo da fonte fica de fora até alguém liberá-lo aqui.
import { createHash } from "node:crypto";

import { cnpj, faker, isValidCpf, reseedFor } from "@crm/testing";

import type { mapearImovel } from "./importar-imoveis";
import type { ContatoImobzi } from "./importar-proprietarios";

/** Colunas de um imóvel mapeado do Imobzi. */
export type ImovelMapeado = ReturnType<typeof mapearImovel>;

const DDDS = [
	11, 21, 27, 31, 41, 48, 51, 61, 62, 65, 67, 71, 79, 81, 82, 83, 84, 85, 86, 91, 92, 98,
];

/**
 * Número estável para um registro: o mesmo registro e o mesmo uso dão sempre o mesmo valor.
 *
 * @param registro - Id do registro no Imobzi.
 * @param uso - O que o número decide, para usos diferentes não coincidirem.
 * @param limite - Limite superior, não incluído.
 *
 * @returns Inteiro de 0 a `limite - 1`.
 */
function numeroEstavel(registro: string, uso: string, limite: number): number {
	const resumo = createHash("sha256").update(`${uso}:${registro}`).digest();
	return resumo.readUIntBE(0, 6) % limite;
}

/**
 * Nome da rua sem número, complemento ou unidade.
 *
 * @param endereco - Endereço como veio do Imobzi.
 *
 * @returns A rua, ou nulo quando não sobra nome.
 */
function apenasRua(endereco: string | null): string | null {
	if (endereco === null) return null;
	const rua = endereco
		.replace(/,.*$/s, "")
		.replace(/\s+-\s.*$/s, "")
		.replace(/\s+(?:n|n[º°o.]|n[º°o]\.|n[uú]mero)\s*\d.*$/is, "")
		.replace(/\s+s\/n.*$/is, "")
		.replace(/\s+(?:ap|apt|apto|apartamento|casa|lote|lt|quadra|qd|bloco|bl)\.?\s+\d.*$/is, "")
		.trim();
	// "Rua 13" e "BR 230" são nomes; em "Rua Treze de Maio 452" o número é do imóvel.
	const semNumero = rua.replace(/\s+\d+\w?$/, "");
	return (semNumero.includes(" ") ? semNumero : rua) || null;
}

/**
 * Ponto a até cerca de 1,5 km do real: arredondado a centésimos de grau e espalhado na quadrícula.
 *
 * @param valor - Latitude ou longitude real.
 * @param registro - Id do registro no Imobzi.
 * @param uso - Qual coordenada é.
 *
 * @returns A coordenada aproximada.
 */
function aproximar(valor: number, registro: string, uso: string): number {
	const desvio = (numeroEstavel(registro, uso, 1000) - 500) / 100_000;
	return Number((Math.round(valor * 100) / 100 + desvio).toFixed(5));
}

/**
 * Anonimiza as colunas de um imóvel antes de gravar.
 *
 * @param imovel - Colunas de `mapearImovel`.
 *
 * @returns Só as colunas permitidas, com endereço e textos fictícios e sem fotos.
 */
export function anonimizarImovel(imovel: ImovelMapeado) {
	const registro = imovel.imobzi_id;
	const { latitude, longitude } = imovel;
	const ponto =
		latitude !== undefined && longitude !== undefined ?
			{
				latitude: aproximar(latitude, registro, "latitude"),
				longitude: aproximar(longitude, registro, "longitude"),
			}
		:	{};
	return {
		imobzi_id: registro,
		...ponto,
		codigo_referencia: imovel.codigo_referencia,
		codigo_alternativo: null,
		titulo: imovel.bairro ? `${imovel.tipo_imovel} em ${imovel.bairro}` : imovel.tipo_imovel,
		descricao: "Descrição fictícia: os textos do anúncio não vêm para este ambiente.",
		tipo_imovel: imovel.tipo_imovel,
		finalidade: imovel.finalidade,
		status: imovel.status,
		situacao: imovel.situacao,
		ativo: imovel.ativo,
		cep: imovel.cep,
		logradouro: apenasRua(imovel.logradouro),
		numero: String(10 + numeroEstavel(registro, "numero", 990)),
		complemento: null,
		bairro: imovel.bairro,
		cidade: imovel.cidade,
		estado: imovel.estado,
		valor_venda: imovel.valor_venda,
		valor_aluguel: imovel.valor_aluguel,
		area_total: imovel.area_total,
		area_util: imovel.area_util,
		area_terreno: imovel.area_terreno,
		quartos: imovel.quartos,
		suites: imovel.suites,
		banheiros: imovel.banheiros,
		vagas_garagem: imovel.vagas_garagem,
		nome_condominio: null,
		publicado_site: imovel.publicado_site,
		mostrar_valor_site: imovel.mostrar_valor_site,
		quadra_bloco: null,
		andares: imovel.andares,
		elevadores: imovel.elevadores,
		parcelas_iptu: imovel.parcelas_iptu,
		titulo_site: null,
		meta_descricao_site: null,
		link_anuncio_externo: null,
	};
}

/**
 * Anonimiza um contato da API do Imobzi antes de gravar. Só o id, o tipo de pessoa e os vínculos
 * com imóveis são reais.
 *
 * @param contato - Detalhe do contato no Imobzi.
 *
 * @returns O contato fictício, no mesmo formato.
 */
export function anonimizarContato(contato: ContatoImobzi): ContatoImobzi {
	const registro = String(contato.db_id);
	reseedFor(`imobzi:${registro}`);
	const empresa = Boolean(contato.cnpj);
	const nome = empresa ? faker.company.name() : faker.person.fullName();
	const ddd = DDDS[numeroEstavel(registro, "ddd", DDDS.length)] ?? 83;
	const digitos = String(numeroEstavel(registro, "telefone", 10_000_000)).padStart(7, "0");
	const resumo = createHash("sha256").update(`email:${registro}`).digest("hex").slice(0, 12);
	const temTelefone = Boolean(contato.cellphone?.number?.trim() || contato.phone?.number?.trim());
	const temEmail = Boolean(contato.email?.trim() || contato.emails?.[0]?.trim());
	return {
		db_id: contato.db_id,
		fullname: nome,
		...(empresa ? { cnpj: cnpj() } : {}),
		// Celulares brasileiros não começam com 90, então o número não alcança ninguém.
		...(temTelefone ?
			{ cellphone: { number: `(${ddd}) 90${digitos.slice(0, 3)}-${digitos.slice(3)}` } }
		:	{}),
		...(temEmail ? { email: `contato-${resumo}@example.com` } : {}),
		properties: (contato.properties ?? []).map((imovel) => ({ db_id: imovel.db_id })),
	};
}

const CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const CNPJ = /(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g;
const TELEFONE = /(?<!\d)(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-.\s]?\d{4}(?!\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const CHAVE_DE_ID = /(?:^|_)(?:id|code)$/;

/**
 * Identificadores pessoais escritos num texto, em forma comparável.
 *
 * @param texto - Texto livre ou valor de um campo.
 *
 * @returns CPFs válidos, CNPJs e telefones só com dígitos, e e-mails em minúsculas.
 */
function identificadoresDoTexto(texto: string): string[] {
	const digitos = (padrao: RegExp) =>
		(texto.match(padrao) ?? []).map((trecho) => trecho.replaceAll(/\D/g, ""));
	return [
		...digitos(CPF).filter((numero) => isValidCpf(numero)),
		...digitos(CNPJ),
		...digitos(TELEFONE).map((numero) =>
			numero.length > 11 && numero.startsWith("55") ? numero.slice(2) : numero,
		),
		...(texto.match(EMAIL) ?? []).map((endereco) => endereco.toLowerCase()),
	];
}

/**
 * Percorre um JSON e junta os identificadores de cada texto, sem os ids e códigos da fonte, que
 * são mantidos de propósito.
 *
 * @param valor - Qualquer valor JSON.
 * @param chave - Chave em que o valor está.
 *
 * @returns Os identificadores encontrados.
 */
function identificadores(valor: unknown, chave = ""): string[] {
	if (Array.isArray(valor)) return valor.flatMap((item) => identificadores(item, chave));
	if (typeof valor === "object" && valor !== null)
		return Object.entries(valor).flatMap(([nome, item]) => identificadores(item, nome));
	if (CHAVE_DE_ID.test(chave)) return [];
	if (typeof valor === "string") return identificadoresDoTexto(valor);
	return typeof valor === "number" ? identificadoresDoTexto(String(valor)) : [];
}

/**
 * Identificadores pessoais vistos nas respostas do Imobzi, inclusive em texto livre.
 *
 * @param fontes - Respostas brutas, só em memória.
 *
 * @returns O conjunto que não pode aparecer no destino.
 */
export function identificadoresReais(fontes: readonly unknown[]): Set<string> {
	return new Set(fontes.flatMap((fonte) => identificadores(fonte)));
}

/**
 * Conta os identificadores reais que aparecem nas linhas gravadas. Devolve só a contagem, para o
 * log nunca mostrar o dado.
 *
 * @param reais - Conjunto de `identificadoresReais`.
 * @param linhas - Linhas do destino.
 *
 * @returns Quantos identificadores reais distintos sobreviveram.
 */
export function sobreviventes(reais: ReadonlySet<string>, linhas: readonly unknown[]): number {
	const encontrados = new Set(identificadoresReais(linhas));
	return [...encontrados].filter((identificador) => reais.has(identificador)).length;
}
