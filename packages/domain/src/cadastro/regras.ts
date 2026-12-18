// Regras puras da ficha cadastral: quem precisa de cônjuge e de certidão, o que falta para enviar
// e o que diverge entre a ficha e um contato existente.
import { CONTACT_ADDRESS_FIELDS, registrationPersonRequired } from "@crm/shared";

import type { RegistrationDraftData } from "@crm/shared";

/** Documentos que cada pessoa da ficha anexa. */
const DOCUMENTOS_DA_PESSOA = ["identidade", "residencia", "renda_ir"] as const;

/** Campos de texto que a ficha e o contato têm em comum. */
const CAMPOS_COMPARADOS = [
	"nome",
	"telefone",
	"email",
	"rg",
	"sexo",
	"nacionalidade",
	"estado_civil",
	"profissao",
] as const;

/** Documento anexado, como a regra o vê. */
export interface DocumentoAnexado {
	pessoa: string;
	tipo: string;
}

/** Dados de um contato existente, no formato da ficha. */
export type DadosDoContato = Partial<Record<(typeof CAMPOS_COMPARADOS)[number], string | null>> & {
	endereco?: Partial<Record<string, string>> | null;
};

/**
 * Texto sem acentos, em minúsculas e sem espaços nas pontas, para comparar.
 *
 * @param texto - Texto a normalizar.
 *
 * @returns O texto comparável.
 */
function comparavel(texto: string): string {
	return texto
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036f]/g, "")
		.trim()
		.toLowerCase();
}

/**
 * Valor preenchido de um campo.
 *
 * @param valor - Valor recebido.
 *
 * @returns O texto, ou `undefined` quando vazio ou não é texto.
 */
function preenchido(valor: unknown): string | undefined {
	return typeof valor === "string" && valor.trim() !== "" ? valor.trim() : undefined;
}

/**
 * Se o estado civil é de quem é casado(a).
 *
 * @param estadoCivil - Estado civil informado.
 *
 * @returns Verdadeiro para casado(a).
 */
export function ehCasado(estadoCivil: string | undefined): boolean {
	return comparavel(estadoCivil ?? "").includes("casad");
}

/**
 * Se a ficha precisa dos dados e documentos do cônjuge: casado(a) ou em união estável.
 *
 * @param estadoCivil - Estado civil informado.
 *
 * @returns Verdadeiro quando o cônjuge ou companheiro(a) preenche a ficha também.
 */
export function exigeConjuge(estadoCivil: string | undefined): boolean {
	const normalizado = comparavel(estadoCivil ?? "");
	return normalizado.includes("casad") || normalizado.includes("uniao estavel");
}

/**
 * Caminho do campo de um problema, como o formulário o conhece (`endereco.bairro`).
 *
 * @param prefixo - `conjuge.` para o cônjuge, vazio para a pessoa.
 * @param caminho - Caminho do problema no contrato.
 *
 * @returns O caminho com pontos.
 */
function caminhoDoCampo(prefixo: string, caminho: readonly PropertyKey[]): string {
	return `${prefixo}${caminho.map(String).join(".")}`;
}

/**
 * Confere os dados de uma pessoa contra o que o envio exige.
 *
 * @param pessoa - Dados da pessoa.
 * @param prefixo - `conjuge.` para o cônjuge, vazio para a pessoa.
 * @param campos - Mensagens por campo, preenchido aqui.
 */
function conferirPessoa(
	pessoa: RegistrationDraftData,
	prefixo: string,
	campos: Record<string, string>,
): void {
	const resultado = registrationPersonRequired.safeParse(pessoa);
	if (resultado.success) return;
	for (const problema of resultado.error.issues) {
		const campo = caminhoDoCampo(prefixo, problema.path);
		campos[campo] ??=
			problema.code === "invalid_type" ? "Preenchimento obrigatório." : problema.message;
	}
}

/**
 * Pendências de uma ficha para ser enviada: campos e documentos que faltam ou sobram.
 *
 * @param dados - Rascunho salvo.
 * @param documentos - Documentos já anexados.
 *
 * @returns A mensagem de cada campo com pendência; vazio quando a ficha pode ser enviada.
 */
export function validarEnvio(
	dados: RegistrationDraftData,
	documentos: readonly DocumentoAnexado[],
): Record<string, string> {
	const campos: Record<string, string> = {};
	conferirPessoa(dados, "", campos);
	const conjuge = exigeConjuge(dados.estado_civil);
	if (conjuge) conferirPessoa(dados.conjuge ?? {}, "conjuge.", campos);
	const anexados = new Set(documentos.map((documento) => `${documento.pessoa}:${documento.tipo}`));
	for (const tipo of DOCUMENTOS_DA_PESSOA)
		if (!anexados.has(`principal:${tipo}`))
			campos[`documento.${tipo}`] = "Anexe este documento obrigatório.";
	if (conjuge)
		for (const tipo of DOCUMENTOS_DA_PESSOA)
			if (!anexados.has(`conjuge:${tipo}`))
				campos[`documento.conjuge.${tipo}`] = "Anexe este documento obrigatório.";
	const casado = ehCasado(dados.estado_civil);
	if (casado && !anexados.has("principal:certidao_casamento"))
		campos["documento.certidao_casamento"] = "Anexe a certidão de casamento.";
	if (!casado && anexados.has("principal:certidao_casamento"))
		campos["documento.certidao_casamento"] = "A certidão de casamento é só para quem é casado(a).";
	return campos;
}

/** Resultado de juntar os dados da ficha aos de um contato. */
export interface DadosResolvidos {
	/** Dados completos a gravar no contato (`endereco` é o endereço inteiro). */
	dados: Record<string, unknown>;

	/** Campos em que a ficha e o contato divergem e ninguém escolheu o valor. */
	pendencias: string[];
}

/**
 * Junta os dados da ficha aos de um contato existente. O que o contato não tem vem da ficha; o
 * que os dois têm igual fica; onde divergem, vale o valor escolhido por quem revisa (um dos dois),
 * e sem escolha o campo fica pendente. Nada é unido sozinho.
 *
 * @param novos - Dados da ficha.
 * @param atual - Dados do contato existente, ou `undefined` para um contato novo.
 * @param escolhas - Valor escolhido para cada campo em que divergem.
 *
 * @returns Os dados a gravar e os campos pendentes.
 */
export function resolverConflitos(
	novos: RegistrationDraftData,
	atual: DadosDoContato | undefined,
	escolhas: RegistrationDraftData = {},
): DadosResolvidos {
	const pendencias: string[] = [];
	const decidir = (
		campo: string,
		novo: string | undefined,
		existente: string | undefined,
		escolhido: string | undefined,
	): string | undefined => {
		if (!novo) return existente;
		if (!existente) return novo;
		if (comparavel(novo) === comparavel(existente)) return existente;
		if (escolhido === novo || escolhido === existente) return escolhido;
		pendencias.push(campo);
		return undefined;
	};
	const dados: Record<string, string> = {};
	for (const campo of CAMPOS_COMPARADOS) {
		const valor = decidir(
			campo,
			preenchido(novos[campo]),
			preenchido(atual?.[campo]),
			preenchido(escolhas[campo]),
		);
		if (valor) dados[campo] = valor;
	}
	const endereco: Record<string, string> = {};
	for (const campo of CONTACT_ADDRESS_FIELDS) {
		const valor = decidir(
			`endereco.${campo}`,
			preenchido(novos.endereco?.[campo]),
			preenchido(atual?.endereco?.[campo]),
			preenchido(escolhas.endereco?.[campo]),
		);
		if (valor) endereco[campo] = valor;
	}
	return { dados: { ...dados, endereco }, pendencias };
}
