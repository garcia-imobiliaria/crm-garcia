// Contas semeadas no schema de teste. Sem imports: também é lido pelo e2e (Playwright, em Node).

/** Senha comum das contas de teste, uma por perfil. */
export const SENHA_TESTE = "Senha-visual-123";

/**
 * E-mail da conta de teste de um perfil.
 *
 * @param perfil - Perfil da conta, como `corretor`.
 *
 * @returns O e-mail, por exemplo `corretor@teste.example`.
 */
export function emailTeste(perfil: string): string {
	return `${perfil}@teste.example`;
}
