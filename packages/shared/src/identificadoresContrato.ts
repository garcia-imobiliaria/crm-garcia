// Conferência de CPF, CNPJ e telefone das pessoas de um contrato, usada pelos formulários do
// painel e pelo domínio.
import {
	chaveTelefone,
	cnpjValido,
	cpfValido,
	errosDeIdentificadores,
	semPontuacao,
} from "./identificadores";

/** Pessoa de um contrato. A de um externo sem formulário completo só tem o nome. */
interface PessoaConferida {
	nome: string;
	tipo_pessoa?: "fisica" | "juridica";
	cpf?: string;
	cnpj?: string;
	telefone?: string;
	conjuge?: PessoaConferida | null;
}

/** O que a conferência lê de um contrato, do formulário ou gravado. */
export interface ContratoConferido {
	locadores: readonly PessoaConferida[];
	locatarios: readonly PessoaConferida[];
	fiadores?: readonly PessoaConferida[];
	testemunhas?: readonly { nome: string; cpf: string }[];
}

/** Números de uma pessoa e o lugar dela no formulário. */
interface Conferencia {
	/** Prefixo dos campos (`locadores.0.conjuge`, `testemunhas.1`). */
	prefixo: string;
	nome: string;
	cpf: string;
	cnpj: string;
	telefone: string;
}

/**
 * Pessoas do contrato, com cônjuges e testemunhas. Só entra o documento que o tipo de pessoa usa:
 * o outro nem aparece no formulário.
 *
 * @param contrato - Contrato do formulário ou gravado.
 *
 * @returns Uma conferência por pessoa, na ordem do formulário.
 */
function conferenciasDe(contrato: ContratoConferido): Conferencia[] {
	const conferencia = (pessoa: PessoaConferida, prefixo: string): Conferencia => ({
		prefixo,
		nome: pessoa.nome || "Participante",
		cpf: pessoa.tipo_pessoa === "juridica" ? "" : (pessoa.cpf ?? ""),
		cnpj: pessoa.tipo_pessoa === "juridica" ? (pessoa.cnpj ?? "") : "",
		telefone: pessoa.telefone ?? "",
	});
	return [
		...(["locadores", "locatarios", "fiadores"] as const).flatMap((grupo) =>
			(contrato[grupo] ?? []).flatMap((pessoa, posicao) => {
				const prefixo = `${grupo}.${String(posicao)}`;
				return [
					conferencia(pessoa, prefixo),
					...(pessoa.conjuge ? [conferencia(pessoa.conjuge, `${prefixo}.conjuge`)] : []),
				];
			}),
		),
		...(contrato.testemunhas ?? []).map((testemunha, posicao) => ({
			prefixo: `testemunhas.${String(posicao)}`,
			nome: testemunha.nome || `Testemunha ${String(posicao + 1)}`,
			cpf: testemunha.cpf,
			cnpj: "",
			telefone: "",
		})),
	];
}

/**
 * Mensagem de cada CPF, CNPJ ou telefone novo ou alterado que não passa na conferência. O número
 * errado que o contrato gravado já tinha é aceito, para um contrato antigo continuar editável.
 *
 * @param novo - Contrato que vai ser gravado.
 * @param gravado - Versão atual; vazio num contrato novo.
 *
 * @returns Mensagem por campo (`locadores.0.cpf`...); vazio quando tudo passa.
 */
export function errosDoContrato(
	novo: ContratoConferido,
	gravado?: ContratoConferido,
): Record<string, string> {
	const gravadas = gravado ? conferenciasDe(gravado) : [];
	const documentos = new Set(
		gravadas.flatMap((pessoa) => [semPontuacao(pessoa.cpf), semPontuacao(pessoa.cnpj)]),
	);
	const telefones = new Set(gravadas.map((pessoa) => chaveTelefone(pessoa.telefone)));
	const erros: Record<string, string> = {};
	for (const { prefixo, nome, cpf, cnpj, telefone } of conferenciasDe(novo)) {
		const daPessoa = errosDeIdentificadores({
			cpf: documentos.has(semPontuacao(cpf)) ? "" : cpf,
			cnpj: documentos.has(semPontuacao(cnpj)) ? "" : cnpj,
			telefones: telefones.has(chaveTelefone(telefone)) ? [] : [telefone],
		});
		for (const [campo, mensagem] of Object.entries(daPessoa))
			erros[`${prefixo}.${campo === "telefone0" ? "telefone" : campo}`] = `${nome}: ${mensagem}`;
	}
	return erros;
}

/**
 * CPFs e CNPJs errados que o documento gerado imprimiria.
 *
 * @param contrato - Contrato gravado.
 *
 * @returns Uma frase por número a corrigir.
 */
export function numerosACorrigir(contrato: ContratoConferido): string[] {
	return conferenciasDe(contrato).flatMap(({ nome, cpf, cnpj }) => [
		...(cpf && !cpfValido(cpf) ? [`Corrija o CPF de ${nome}.`] : []),
		...(cnpj && !cnpjValido(cnpj) ? [`Corrija o CNPJ de ${nome}.`] : []),
	]);
}
