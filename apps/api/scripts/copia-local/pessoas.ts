// Pessoas fictícias da cópia local: cada rótulo (o id do registro e o papel) dá sempre a mesma
// pessoa, e cada valor fictício mantém o formato do real, trocando só os dígitos.
import { createHash } from "node:crypto";

import { cnpj, cpf, faker } from "@crm/testing";

/** Uma pessoa fictícia; os documentos e contatos saem do rótulo. */
export interface Pessoa {
	rotulo: string;
	nome: string;
	empresa: boolean;
}

const DDDS = [
	"11",
	"21",
	"27",
	"31",
	"41",
	"48",
	"51",
	"61",
	"62",
	"65",
	"67",
	"71",
	"79",
	"81",
	"82",
	"83",
	"84",
	"85",
	"86",
	"91",
	"92",
	"98",
];

/**
 * Resumo de um rótulo, para semear e escolher valores estáveis.
 *
 * @param partes - O que identifica o valor.
 *
 * @returns SHA-256 em hexadecimal.
 */
function resumo(...partes: string[]): string {
	return createHash("sha256").update(partes.join("\u0000")).digest("hex");
}

/**
 * Semeia o gerador pelo rótulo, independentemente de `TEST_SEED`.
 *
 * @param partes - O que identifica o valor.
 */
function semear(...partes: string[]): void {
	faker.seed(Number.parseInt(resumo(...partes).slice(0, 12), 16));
}

/**
 * Dígitos estáveis para um rótulo.
 *
 * @param quantidade - Quantos dígitos.
 * @param partes - O que identifica o valor.
 *
 * @returns Os dígitos, como texto.
 */
function digitosEstaveis(quantidade: number, ...partes: string[]): string {
	semear(...partes, "digitos");
	return Array.from({ length: quantidade }, () => faker.number.int({ min: 0, max: 9 })).join("");
}

/**
 * Põe os dígitos fictícios no formato do valor real: cada dígito do real é trocado, na ordem.
 *
 * @param real - Valor real, com sua pontuação.
 * @param digitos - Dígitos fictícios, tantos quantos o real tem.
 *
 * @returns O valor fictício formatado como o real.
 */
function noFormato(real: string, digitos: string): string {
	let posicao = 0;
	return real.replaceAll(/\d/g, () => digitos[posicao++] ?? "0");
}

/**
 * A pessoa fictícia de um rótulo.
 *
 * @param rotulo - Id do registro e papel, como `contato:<id>`.
 * @param empresa - Pessoa jurídica.
 *
 * @returns Nome fictício estável.
 */
export function pessoaFicticia(rotulo: string, empresa: boolean): Pessoa {
	semear(rotulo, "nome");
	return { rotulo, nome: empresa ? faker.company.name() : faker.person.fullName(), empresa };
}

/**
 * CPF ou CNPJ fictício e válido no formato do real; outro tamanho troca só os dígitos.
 *
 * @param rotulo - Rótulo da pessoa.
 * @param real - Documento real.
 *
 * @returns O documento fictício.
 */
export function documentoFicticio(rotulo: string, real: string): string {
	const quantidade = real.replaceAll(/\D/g, "").length;
	semear(rotulo, "documento", String(quantidade));
	if (quantidade === 11) return noFormato(real, cpf());
	if (quantidade === 14) return noFormato(real, cnpj());
	return noFormato(real, digitosEstaveis(quantidade, rotulo, "documento"));
}

/**
 * RG fictício: as letras (órgão, estado) ficam e os dígitos mudam.
 *
 * @param rotulo - Rótulo da pessoa.
 * @param real - RG real.
 *
 * @returns O RG fictício.
 */
export function rgFicticio(rotulo: string, real: string): string {
	return noFormato(real, digitosEstaveis(real.replaceAll(/\D/g, "").length, rotulo, "rg"));
}

/**
 * Telefone fictício para um número real da pessoa: o mesmo número dá sempre o mesmo fictício.
 * Depois do DDD vem 90, que não existe em celulares brasileiros, então ninguém atende.
 *
 * @param rotulo - Rótulo da pessoa.
 * @param real - Número real, em qualquer formato.
 *
 * @returns O número fictício no formato do real, ou `(DD) 90NNN-NNNN` quando o tamanho muda.
 */
export function telefoneFicticio(rotulo: string, real: string): string {
	const digitos = real.replaceAll(/\D/g, "");
	const pais = digitos.length > 11 && digitos.startsWith("55") ? "55" : "";
	const local = digitos.slice(pais.length);
	const escolha = Number.parseInt(resumo(rotulo, "ddd", digitos).slice(0, 8), 16);
	const ddd = DDDS[escolha % DDDS.length] ?? "83";
	const final = digitosEstaveis(7, rotulo, "telefone", digitos);
	const ficticio =
		local.length >= 10 ? `${ddd}90${final}` : `90${final}`.slice(0, Math.max(local.length, 8));
	if (pais.length + ficticio.length === digitos.length) return noFormato(real, pais + ficticio);
	return ficticio.length === 11 ?
			`(${ficticio.slice(0, 2)}) ${ficticio.slice(2, 7)}-${ficticio.slice(7)}`
		:	ficticio;
}

/**
 * E-mail fictício num domínio de exemplo, que nunca entrega.
 *
 * @param rotulo - Rótulo da pessoa.
 *
 * @returns O endereço.
 */
export function emailFicticio(rotulo: string): string {
	return `contato-${resumo(rotulo, "email").slice(0, 12)}@example.com`;
}

/**
 * Agência e conta fictícias no formato das reais.
 *
 * @param rotulo - Rótulo da pessoa.
 * @param real - Agência ou conta real.
 * @param uso - "agencia" ou "conta".
 *
 * @returns O número fictício.
 */
export function numeroBancarioFicticio(rotulo: string, real: string, uso: string): string {
	return noFormato(real, digitosEstaveis(real.replaceAll(/\D/g, "").length, rotulo, uso));
}

/**
 * Chave PIX aleatória fictícia, no formato de um UUID.
 *
 * @param rotulo - Rótulo da pessoa.
 *
 * @returns A chave.
 */
export function chaveAleatoriaFicticia(rotulo: string): string {
	const hex = resumo(rotulo, "pix");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
