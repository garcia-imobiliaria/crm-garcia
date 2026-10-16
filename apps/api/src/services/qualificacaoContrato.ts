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
	const s = valor.trim();
	return s ? s.charAt(0).toLocaleLowerCase("pt-BR") + s.slice(1) : "";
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
	return valor.replace(/\D/g, "").replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

/**
 * Documento de quem assina: CNPJ da empresa ou CPF da pessoa.
 *
 * @param p - Participante.
 *
 * @returns Por exemplo `CPF: 000.000.000-00`.
 */
export function documento(p: Pick<AgreementParty, "tipo_pessoa" | "cpf" | "cnpj">): string {
	return p.tipo_pessoa === "juridica" ? `CNPJ: ${p.cnpj}` : `CPF: ${cpf(p.cpf)}`;
}

/**
 * Identidade de uma pessoa: nome, nacionalidade, estado civil, profissão e documentos.
 *
 * @param q - Pessoa.
 *
 * @returns A identidade separada por vírgulas.
 */
function identidade(q: Qualificado): string {
	const documentos =
		q.tipo_pessoa === "juridica" ?
			`inscrita no CNPJ nº ${q.cnpj}; representada por ${q.representante}`
		:	`${q.tratamento === "feminino" ? "inscrita" : "inscrito"} no ${q.rg ? `RG nº ${q.rg}${q.orgao_expedidor ? " " + q.orgao_expedidor : ""} e ` : ""}CPF nº ${cpf(q.cpf)}`;
	return [
		q.nome,
		inicialMinuscula(q.nacionalidade),
		q.estado_civil,
		inicialMinuscula(q.profissao),
		documentos,
	]
		.filter(Boolean)
		.join(", ");
}

/**
 * Qualificação completa de uma parte, com o cônjuge. Endereço, telefone e e-mail vêm do titular
 * e, quando ele não os tem, do cônjuge; só um de cada.
 *
 * @param p - Parte do contrato.
 *
 * @returns O texto da qualificação.
 */
export function qualificar(p: Qualificado): string {
	let texto = identidade(p);
	const c = p.conjuge;
	if (c) texto += `, e ${c.tratamento === "feminino" ? "sua" : "seu"} cônjuge ${identidade(c)}`;
	const campo = (k: "endereco" | "telefone" | "email") => unico(p[k], k) || unico(c?.[k] ?? "", k);
	const endereco = campo("endereco"),
		telefone = campo("telefone"),
		email = campo("email");
	if (endereco)
		texto += `, ${
			c ? "residentes e domiciliados à "
			: p.tratamento === "feminino" ? "residente e domiciliada à "
			: "residente e domiciliado à "
		}${endereco}`;
	if (telefone) texto += `, telefone para contato ${telefone}`;
	if (email) texto += `, e-mail: ${email}`;
	return texto;
}
