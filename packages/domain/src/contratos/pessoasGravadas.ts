// Reconhece, num envio repetido, as pessoas que o envio anterior já transformou em contatos.
import type { AgreementData } from "@crm/shared";

/** O que identifica uma pessoa entre dois envios do mesmo contrato. */
interface Pessoa {
	contato_id: string | null;
	nome: string;
	cpf?: string;
	cnpj?: string;
}

/**
 * Participantes e cônjuges de uma versão, na ordem do formulário.
 *
 * @param dados - Dados da versão.
 *
 * @returns As próprias pessoas da versão, não cópias.
 */
function pessoasDe(dados: AgreementData): Pessoa[] {
	const titulares: (Pessoa & { conjuge?: Pessoa | null })[] = [
		...dados.locadores,
		...dados.locatarios,
		...("fiadores" in dados ? dados.fiadores : []),
	];
	return titulares.flatMap((titular) => (titular.conjuge ? [titular, titular.conjuge] : [titular]));
}

/**
 * CPF ou CNPJ sem pontuação.
 *
 * @param pessoa - Pessoa do contrato.
 *
 * @returns O documento, ou vazio.
 */
function documentoDe(pessoa: Pessoa): string {
	return (pessoa.cpf || pessoa.cnpj || "").replaceAll(/[^a-z0-9]/gi, "").toUpperCase();
}

/**
 * Liga cada pessoa ainda sem contato ao contato que o contrato gravado já tem para ela: mesmo nome
 * e nenhum documento diferente. Sem isso, repetir um envio cuja resposta se perdeu cadastraria a
 * mesma pessoa de novo. Altera `dados`.
 *
 * @param dados - Dados recebidos.
 * @param gravados - Dados da versão atual.
 */
export function reconhecerPessoas(dados: AgreementData, gravados: AgreementData) {
	const recebidas = pessoasDe(dados);
	const usados = new Set(recebidas.map((pessoa) => pessoa.contato_id));
	const livres = pessoasDe(gravados).filter((pessoa) => !usados.has(pessoa.contato_id));
	for (const pessoa of recebidas) {
		if (pessoa.contato_id || !pessoa.nome) continue;
		const documento = documentoDe(pessoa);
		const posicao = livres.findIndex((gravada) => {
			const documentoGravado = documentoDe(gravada);
			return (
				gravada.nome === pessoa.nome &&
				(!documento || !documentoGravado || documento === documentoGravado)
			);
		});
		if (posicao < 0) continue;
		const [gravada] = livres.splice(posicao, 1);
		pessoa.contato_id = gravada?.contato_id ?? null;
	}
}
