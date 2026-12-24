/** How tightly the panel spaces lists, tables, cards and page margins, as the person chose. */
export type Densidade = "confortavel" | "compacta";

/** Choices in the order the menu shows them, with their labels. */
export const DENSIDADES: readonly (readonly [Densidade, string])[] = [
	["confortavel", "Confortável"],
	["compacta", "Compacta"],
];

/** Name of the cookie that keeps the choice in this browser. */
export const COOKIE_DENSIDADE = "densidade";

const UM_ANO = 60 * 60 * 24 * 365;

/**
 * The density kept in the cookie.
 *
 * @param valor - Cookie value, if any.
 *
 * @returns The density, or `confortavel` when the cookie is absent or holds anything else.
 */
export function densidadeDoCookie(valor: string | undefined): Densidade {
	return DENSIDADES.find(([densidade]) => densidade === valor)?.[0] ?? "confortavel";
}

/**
 * The `document.cookie` assignment that keeps a density for a year on this site only.
 *
 * @param densidade - The chosen density.
 *
 * @returns The cookie string.
 */
export function cookieDaDensidade(densidade: Densidade): string {
	return `${COOKIE_DENSIDADE}=${densidade}; Path=/; Max-Age=${String(UM_ANO)}; SameSite=Lax`;
}
