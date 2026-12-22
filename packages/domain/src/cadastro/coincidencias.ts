// Contatos que já existem e coincidem com um envio: o mesmo CPF ou CNPJ é duplicidade (a gestão
// escolhe o contato correto); o mesmo telefone ou e-mail só avisa. Nada é unido sozinho.
import { exigeConjuge } from "./regras";
import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";
import type { RegistrationDraftData } from "@crm/shared";

/** Contatos que coincidem com uma pessoa da ficha. */
interface CoincidenciasDaPessoa {
	duplicados: Awaited<ReturnType<typeof repositorio.contatosComChaves>>;
	semelhantes: Awaited<ReturnType<typeof repositorio.contatosComChaves>>;
}

/**
 * Contatos que coincidem com uma pessoa da ficha.
 *
 * @param banco - Conexão.
 * @param pessoa - Dados da pessoa.
 *
 * @returns Os duplicados (CPF ou CNPJ) e os semelhantes (telefone ou e-mail, sem repetir os duplicados).
 */
async function coincidenciasDaPessoa(
	banco: Banco,
	pessoa: RegistrationDraftData,
): Promise<CoincidenciasDaPessoa> {
	const duplicados = await repositorio.contatosComChaves(banco, [
		{ tipo: "cpf", valor: pessoa.cpf ?? "" },
		{ tipo: "cnpj", valor: pessoa.cnpj ?? "" },
	]);
	const semelhantes = await repositorio.contatosComChaves(banco, [
		{ tipo: "telefone", valor: pessoa.telefone ?? "" },
		{ tipo: "email", valor: pessoa.email ?? "" },
	]);
	return {
		duplicados,
		semelhantes: semelhantes.filter(
			(contato) => !duplicados.some((duplicado) => duplicado.id === contato.id),
		),
	};
}

/**
 * Contatos que coincidem com a pessoa da ficha e com o cônjuge, quando a ficha tem um.
 *
 * @param banco - Conexão.
 * @param dados - Dados do envio.
 *
 * @returns Os contatos que coincidem com cada pessoa.
 */
export async function coincidencias(banco: Banco, dados: RegistrationDraftData) {
	const principal = await coincidenciasDaPessoa(banco, dados);
	const conjuge =
		dados.conjuge && exigeConjuge(dados.estado_civil) ?
			await coincidenciasDaPessoa(banco, dados.conjuge)
		:	{ duplicados: [], semelhantes: [] };
	return {
		duplicados: principal.duplicados,
		semelhantes: principal.semelhantes,
		duplicados_conjuge: conjuge.duplicados,
		semelhantes_conjuge: conjuge.semelhantes,
	};
}
