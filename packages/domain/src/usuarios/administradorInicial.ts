import { validarCredenciais } from "./validacaoUsuario";

import type { Perfil } from "@crm/shared";

const VARIAVEIS = ["ADMIN_NOME", "ADMIN_EMAIL", "ADMIN_SENHA"] as const;

/**
 * Lê do ambiente os dados do primeiro administrador e os valida.
 *
 * @param env - Variáveis de ambiente (`ADMIN_NOME`, `ADMIN_EMAIL`, `ADMIN_SENHA`).
 *
 * @returns Os dados prontos para cadastro.
 *
 * @throws {Error} Se alguma variável faltar ou os dados forem inválidos.
 */
function lerAdministradorInicial(env: Record<string, string | undefined>): {
	nome: string;
	email: string;
	senha: string;
	perfil: Perfil;
} {
	const faltando = VARIAVEIS.filter((nome) => !env[nome]);
	if (faltando.length) throw new Error(`Defina no ambiente: ${faltando.join(", ")}.`);
	const dados = {
		nome: env.ADMIN_NOME ?? "",
		email: env.ADMIN_EMAIL ?? "",
		senha: env.ADMIN_SENHA ?? "",
		perfil: "administrador" as const,
	};
	const erros = validarCredenciais(dados, "cadastro");
	if (erros.length) throw new Error(erros.join(" "));
	return dados;
}
export { lerAdministradorInicial };
