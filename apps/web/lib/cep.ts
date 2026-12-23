import * as z from "zod";

/** ViaCEP answer: the address of a CEP, or `erro` when the CEP does not exist. */
const enderecoViaCep = z.object({
	erro: z.union([z.boolean(), z.string()]).optional(),
	logradouro: z.string().optional(),
	bairro: z.string().optional(),
	localidade: z.string().optional(),
	uf: z.string().optional(),
});

/** Message when ViaCEP cannot be reached. */
export const CEP_INDISPONIVEL = "Consulta indisponível. Preencha manualmente.";

/** Message after the address was filled in. */
export const CEP_PREENCHIDO = "Endereço preenchido pelo CEP. Confira os dados.";

/** A CEP that does not exist; the message is ready for the user. */
export class CepNaoEncontrado extends Error {
	override message = "CEP não encontrado. Preencha manualmente.";
}

/** Address fields a CEP gives; a CEP for a whole city has no street or neighbourhood. */
export interface EnderecoDoCep {
	logradouro?: string;
	bairro?: string;
	cidade?: string;
	estado?: string;
}

/**
 * Looks up a CEP in ViaCEP.
 *
 * @param cep - The 8 digits.
 * @param signal - Cancels the lookup.
 *
 * @returns Only the fields ViaCEP knows, so spreading them keeps what was typed in the others.
 *
 * @throws {CepNaoEncontrado} When the CEP does not exist.
 */
export async function consultarCep(cep: string, signal: AbortSignal): Promise<EnderecoDoCep> {
	const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal });
	const encontrado = enderecoViaCep.parse(await resposta.json());
	if (!resposta.ok || encontrado.erro) throw new CepNaoEncontrado();
	return {
		...(encontrado.logradouro && { logradouro: encontrado.logradouro }),
		...(encontrado.bairro && { bairro: encontrado.bairro }),
		...(encontrado.localidade && { cidade: encontrado.localidade }),
		...(encontrado.uf && { estado: encontrado.uf }),
	};
}
