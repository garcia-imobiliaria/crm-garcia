import type { Perfil, UserRecord } from "@crm/shared";

/** Role names as the team says them, for menus, lists and forms. */
export const NOMES_PERFIS: Record<Perfil, string> = {
	administrador: "Administrador",
	gerente: "Gerente",
	corretor: "Corretor",
	marketing: "Marketing",
	financeiro: "Financeiro",
};

/**
 * Status of an account as the users list shows it.
 *
 * @param conta - Account from the API.
 *
 * @returns The label.
 */
export function situacaoDaConta(conta: Pick<UserRecord, "ativo" | "convite_pendente">): string {
	if (!conta.ativo) return "Inativo";
	return conta.convite_pendente ? "Convite pendente" : "Ativo";
}
