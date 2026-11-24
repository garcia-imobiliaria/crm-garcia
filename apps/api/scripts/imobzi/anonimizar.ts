// Anonimização dos dados do Imobzi para a nuvem (F-17): o imóvel fica real e o que fala de pessoas
// vira fictício. Textos do anúncio ficam, com nomes, telefones, e-mails e documentos cobertos. Um
// campo novo da fonte fica de fora até ser incluído aqui.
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

const CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const CNPJ = /(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g;
const TELEFONE = /(?<!\d)(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-.\s]?\d{4}(?!\d)/g;

/** Telefone sem DDD: celular, ou fixo da região (começa com 3) com hífen, para não cobrir "2023-2024". */
const TELEFONE_SEM_DDD = /(?<!\d)(?:9\d{4}[-.\s]?\d{4}|3\d{3}-\d{4})(?!\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const LINK_DE_CONVERSA = /wa\.me|whatsapp|^(?:tel|mailto):/i;

/** Ids, códigos e links da fonte são mantidos de propósito, e seus dígitos não são telefones. */
const CHAVE_MANTIDA = /(?:^|_)(?:id|code|url)$|^link_anuncio_externo$/;

/**
 * Cobre num texto os nomes completos conhecidos, documentos, telefones e e-mails.
 *
 * @param texto - Texto do anúncio.
 * @param nomes - Nomes completos dos contatos da importação; nomes de uma palavra são ignorados.
 *
 * @returns O texto coberto, ou nulo se não havia texto.
 */
function cobrir(texto: string | null, nomes: readonly string[]): string | null {
	if (texto === null) return null;
	const semIdentificadores = texto
		.replaceAll(EMAIL, "[e-mail]")
		.replaceAll(CNPJ, "[documento]")
		.replaceAll(CPF, (trecho) =>
			trecho.includes(".") || isValidCpf(trecho.replaceAll(/\D/g, "")) ? "[documento]" : trecho,
		)
		.replaceAll(TELEFONE, "[fone]")
		.replaceAll(TELEFONE_SEM_DDD, "[fone]");
	return nomes
		.map((nome) => nome.trim())
		.filter((nome) => nome.includes(" "))
		.reduce(
			(coberto, nome) => coberto.replaceAll(new RegExp(RegExp.escape(nome), "gi"), "[nome]"),
			semIdentificadores,
		);
}

/**
 * Anonimiza as colunas de um imóvel antes de gravar.
 *
 * @param imovel - Colunas de `mapearImovel`.
 * @param nomes - Nomes completos a cobrir nos textos.
 *
 * @returns As colunas permitidas: número fictício, sem complemento, e textos com as pessoas cobertas.
 */
export function anonimizarImovel(imovel: ImovelMapeado, nomes: readonly string[] = []) {
	const registro = imovel.imobzi_id;
	const { latitude, longitude } = imovel;
	const ponto =
		latitude !== undefined && longitude !== undefined ?
			{
				latitude,
				longitude,
			}
		:	{};
	const link = imovel.link_anuncio_externo;
	return {
		imobzi_id: registro,
		...ponto,
		codigo_referencia: imovel.codigo_referencia,
		codigo_alternativo: cobrir(imovel.codigo_alternativo, nomes),
		titulo: cobrir(imovel.titulo, nomes),
		descricao: cobrir(imovel.descricao, nomes),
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
		nome_condominio: cobrir(imovel.nome_condominio, nomes),
		publicado_site: imovel.publicado_site,
		mostrar_valor_site: imovel.mostrar_valor_site,
		quadra_bloco: cobrir(imovel.quadra_bloco, nomes),
		andares: imovel.andares,
		elevadores: imovel.elevadores,
		parcelas_iptu: imovel.parcelas_iptu,
		titulo_site: cobrir(imovel.titulo_site, nomes),
		meta_descricao_site: cobrir(imovel.meta_descricao_site, nomes),
		link_anuncio_externo: link !== null && LINK_DE_CONVERSA.test(link) ? null : link,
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
 * Percorre um JSON e junta os identificadores de cada texto, sem ids, códigos e links, que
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
	if (CHAVE_MANTIDA.test(chave)) return [];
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
