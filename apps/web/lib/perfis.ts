import type { Perfil } from "@crm/shared";

/** Role names as the team says them, for menus, lists and forms. */
export const NOMES_PERFIS: Record<Perfil, string> = {
	administrador: "Administrador",
	gerente: "Gerente",
	corretor: "Corretor",
	marketing: "Marketing",
	financeiro: "Financeiro",
};
