/** Panel colour theme chosen by the person; `sistema` follows the operating system. */
export type Tema = "sistema" | "claro" | "escuro";

/** Choices in the order the switch shows them, with their labels. */
export const TEMAS: readonly (readonly [Tema, string])[] = [
	["sistema", "Sistema"],
	["claro", "Claro"],
	["escuro", "Escuro"],
];

/** Name of the cookie that keeps the choice in this browser. */
export const COOKIE_TEMA = "tema";

const UM_ANO = 60 * 60 * 24 * 365;

/**
 * The theme kept in the cookie.
 *
 * @param valor - Cookie value, if any.
 *
 * @returns The theme, or `sistema` when the cookie is absent or holds anything else.
 */
export function temaDoCookie(valor: string | undefined): Tema {
	return TEMAS.find(([tema]) => tema === valor)?.[0] ?? "sistema";
}

/**
 * The `document.cookie` assignment that keeps a theme for a year on this site only.
 *
 * @param tema - The chosen theme.
 *
 * @returns The cookie string.
 */
export function cookieDoTema(tema: Tema): string {
	return `${COOKIE_TEMA}=${tema}; Path=/; Max-Age=${String(UM_ANO)}; SameSite=Lax`;
}
