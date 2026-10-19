// Qualificação das partes nos contratos: identidade, documentos, endereço e contatos.
import type { AgreementParty } from "@crm/shared";

/** Pessoa ou cônjuge qualificado. */
type Qualificado = Omit<AgreementParty, "conjuge"> & { conjuge?: AgreementParty["conjuge"] };

/**
 * Primeira letra em minúscula ("Brasileira" vira "brasileira").
 *
 * @param valor - Texto.
 *
 * @returns O texto aparado com a inicial minúscula.
 */
function inicialMinuscula(valor: string): string {
	const texto = valor.trim();
	return texto ? texto.charAt(0).toLocaleLowerCase("pt-BR") + texto.slice(1) : "";
}

/**
 * Um único valor de um campo que pode ter vários: o primeiro e-mail, o primeiro telefone ou o
 * primeiro bloco do endereço.
 *
 * @param valor - Texto informado.
 * @param tipo - Campo.
 *
 * @returns O primeiro valor.
 */
function unico(valor: string, tipo: "email" | "telefone" | "endereco"): string {
	const texto = valor.trim();
	if (!texto) return "";
	if (tipo === "email") return texto.split(/[;,\s]+/).find(Boolean) ?? "";
	if (tipo === "telefone") return texto.split(/\s*[/;\n]\s*|\s*,\s*/).find(Boolean) ?? "";
	return texto.split(/\r?\n\s*\r?\n/)[0] ?? "";
}

/**
 * CPF com pontos e traço.
 *
 * @param valor - CPF com ou sem máscara.
 *
 * @returns `000.000.000-00`, ou o valor sem alteração quando não tem 11 dígitos.
 */
export function cpf(valor: string): string {
	return valor.replaceAll(/\D/g, "").replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

/**
 * Documento de quem assina: CNPJ da empresa ou CPF da pessoa.
 *
 * @param pessoa - Participante.
 *
 * @returns Por exemplo `CPF: 000.000.000-00`.
 */
export function documento(pessoa: Pick<AgreementParty, "tipo_pessoa" | "cpf" | "cnpj">): string {
	return pessoa.tipo_pessoa === "juridica" ? `CNPJ: ${pessoa.cnpj}` : `CPF: ${cpf(pessoa.cpf)}`;
}

/**
 * Identidade de uma pessoa: nome, nacionalidade, estado civil, profissão e documentos.
 *
 * @param pessoa - Pessoa.
 *
 * @returns A identidade separada por vírgulas.
 */
function identidade(pessoa: Qualificado): string {
	const documentos =
		pessoa.tipo_pessoa === "juridica" ?
			`inscrita no CNPJ nº ${pessoa.cnpj}; representada por ${pessoa.representante}`
		:	`${pessoa.tratamento === "feminino" ? "inscrita" : "inscrito"} no ${pessoa.rg ? `RG nº ${pessoa.rg}${pessoa.orgao_expedidor ? ` ${pessoa.orgao_expedidor}` : ""} e ` : ""}CPF nº ${cpf(pessoa.cpf)}`;
	return [
		pessoa.nome,
		inicialMinuscula(pessoa.nacionalidade),
		pessoa.estado_civil,
		inicialMinuscula(pessoa.profissao),
		documentos,
	]
		.filter(Boolean)
		.join(", ");
}

/**
 * Qualificação completa de uma parte, com o cônjuge. Endereço, telefone e e-mail vêm do titular
 * e, quando ele não os tem, do cônjuge; só um de cada.
 *
 * @param pessoa - Parte do contrato.
 *
 * @returns O texto da qualificação.
 */
export function qualificar(pessoa: Qualificado): string {
	let texto = identidade(pessoa);
	const conjuge = pessoa.conjuge;
	if (conjuge)
		texto += `, e ${conjuge.tratamento === "feminino" ? "sua" : "seu"} cônjuge ${identidade(conjuge)}`;
	const campo = (campo: "endereco" | "telefone" | "email") =>
		unico(pessoa[campo], campo) || unico(conjuge?.[campo] ?? "", campo);
	const endereco = campo("endereco"),
		telefone = campo("telefone"),
		email = campo("email");
	if (endereco)
		texto += `, ${
			conjuge ? "residentes e domiciliados à "
			: pessoa.tratamento === "feminino" ? "residente e domiciliada à "
			: "residente e domiciliado à "
		}${endereco}`;
	if (telefone) texto += `, telefone para contato ${telefone}`;
	if (email) texto += `, e-mail: ${email}`;
	return texto;
}
