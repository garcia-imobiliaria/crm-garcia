// Conferência de CPF, CNPJ, telefone e CEP, usada pelo formulário do painel e pelo domínio: o
// formulário avisa antes de enviar e a API recusa com a mesma regra.

/** DDDs em uso no Brasil (plano de numeração da Anatel). */
const DDDS = new Set(
	(
		"11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 " +
		"51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 " +
		"91 92 93 94 95 96 97 98 99"
	).split(" "),
);

const PESOS_CPF = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CNPJ = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

/**
 * Dígito verificador módulo 11. Cada caractere vale o código ASCII menos 48, o que dá o próprio
 * número aos dígitos e, no CNPJ alfanumérico, 17 ao `A`.
 *
 * @param base - Caracteres protegidos pelo dígito.
 * @param pesos - Pesos, dos quais valem os últimos `base.length`.
 *
 * @returns O dígito.
 */
function digitoVerificador(base: string, pesos: readonly number[]): string {
	const inicio = pesos.length - base.length;
	const soma = Array.from(base).reduce(
		(total, caractere, posicao) =>
			total + (caractere.charCodeAt(0) - 48) * (pesos[inicio + posicao] ?? 0),
		0,
	);
	const resto = soma % 11;
	return String(resto < 2 ? 0 : 11 - resto);
}

/**
 * Documento sem a pontuação, em maiúsculas.
 *
 * @param documento - CPF, CNPJ ou CEP como digitado ou gravado.
 *
 * @returns Só o que distingue um documento do outro.
 */
export function semPontuacao(documento: string): string {
	return documento.replaceAll(/[./\s-]/g, "").toUpperCase();
}

/**
 * Se os dois últimos caracteres são os dígitos verificadores dos demais.
 *
 * @param documento - Documento sem pontuação.
 * @param pesos - Pesos do segundo dígito.
 *
 * @returns Falso também para um caractere só repetido, que passa na conta e não existe.
 */
function conferemDigitos(documento: string, pesos: readonly number[]): boolean {
	if (new Set(documento).size === 1) return false;
	const base = documento.slice(0, -2);
	const primeiro = digitoVerificador(base, pesos);
	return documento === `${base}${primeiro}${digitoVerificador(base + primeiro, pesos)}`;
}

/**
 * Se o CPF tem onze dígitos e os verificadores certos.
 *
 * @param cpf - CPF, com ou sem pontuação.
 *
 * @returns Verdadeiro para um CPF possível.
 */
export function cpfValido(cpf: string): boolean {
	const documento = semPontuacao(cpf);
	return /^\d{11}$/.test(documento) && conferemDigitos(documento, PESOS_CPF);
}

/**
 * Se o CNPJ, numérico ou alfanumérico, tem os verificadores certos.
 *
 * @param cnpj - CNPJ, com ou sem pontuação.
 *
 * @returns Verdadeiro para um CNPJ possível.
 */
export function cnpjValido(cnpj: string): boolean {
	const documento = semPontuacao(cnpj);
	return /^[A-Z0-9]{12}\d{2}$/.test(documento) && conferemDigitos(documento, PESOS_CNPJ);
}

/**
 * Se o CEP tem oito dígitos.
 *
 * @param cep - CEP, com ou sem pontuação.
 *
 * @returns Verdadeiro para um CEP completo.
 */
export function cepValido(cep: string): boolean {
	return /^\d{8}$/.test(semPontuacao(cep));
}

/**
 * Telefone sem máscara. O brasileiro (sem `+`, ou com `+55`) fica só com DDD e número; o de outro
 * país mantém o `+`. Dois textos do mesmo número dão a mesma chave.
 *
 * @param numero - Número como digitado ou gravado.
 *
 * @returns A chave do número.
 */
export function chaveTelefone(numero: string): string {
	const texto = numero.trim();
	const digitos = texto.replaceAll(/\D/g, "");
	if (texto.startsWith("+")) return digitos.startsWith("55") ? digitos.slice(2) : `+${digitos}`;
	return [12, 13].includes(digitos.length) && digitos.startsWith("55") ? digitos.slice(2) : digitos;
}

/**
 * Se o telefone brasileiro tem DDD existente e 10 ou 11 dígitos. Um número de outro país só
 * precisa de um tamanho possível.
 *
 * @param numero - Número, com ou sem máscara.
 *
 * @returns Verdadeiro para um número possível.
 */
export function telefoneValido(numero: string): boolean {
	if (!/^[+()\d\s.-]+$/.test(numero)) return false;
	const chave = chaveTelefone(numero);
	if (chave.startsWith("+")) return /^\+\d{8,15}$/.test(chave);
	return [10, 11].includes(chave.length) && DDDS.has(chave.slice(0, 2));
}

/** Campos de um cadastro conferidos pelos dígitos ou pelo formato. */
export interface Identificadores {
	cpf?: string | null;
	cnpj?: string | null;
	cep?: string | null;

	/** Telefones na ordem do formulário; linhas vazias são ignoradas. */
	telefones?: readonly string[];
}

/**
 * Mensagem de cada campo novo ou alterado que não passa. O que já estava gravado é aceito como
 * está, para um cadastro antigo continuar editável; mudar só a máscara não é alterar.
 *
 * @param novo - O que vai ser gravado.
 * @param gravado - O que o cadastro já tem; vazio num cadastro novo.
 *
 * @returns Mensagem por campo (`cpf`, `cnpj`, `cep`, `telefone0`...); vazio quando tudo passa.
 */
export function errosDeIdentificadores(
	novo: Identificadores,
	gravado: Identificadores = {},
): Record<string, string> {
	const erros: Record<string, string> = {};
	for (const [campo, valido, mensagem] of [
		["cpf", cpfValido, "CPF inválido. Confira os números."],
		["cnpj", cnpjValido, "CNPJ inválido. Confira os caracteres."],
		["cep", cepValido, "CEP inválido. Informe os 8 dígitos."],
	] as const) {
		const valor = novo[campo]?.trim();
		if (!valor || semPontuacao(valor) === semPontuacao(gravado[campo] ?? "")) continue;
		if (!valido(valor)) erros[campo] = mensagem;
	}
	const gravados = new Set((gravado.telefones ?? []).map(chaveTelefone));
	for (const [posicao, numero] of (novo.telefones ?? []).entries()) {
		if (!numero.trim() || gravados.has(chaveTelefone(numero))) continue;
		if (!telefoneValido(numero))
			erros[`telefone${String(posicao)}`] = "Telefone inválido. Confira o DDD e o número.";
	}
	return erros;
}
