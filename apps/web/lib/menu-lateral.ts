/** Cookie that keeps, per browser, whether the side menu is open or folded to icons. */
export const COOKIE_MENU = "menu_lateral";

/** Width of the open side menu; the page content starts after it (globals.css). */
export const LARGURA_MENU = "232px";

/** Width of the side menu folded to icons. */
export const LARGURA_MENU_RECOLHIDO = "4rem";

/**
 * Reads the side menu choice of this browser.
 *
 * @param valor - Value of the `menu_lateral` cookie, if any.
 *
 * @returns `false` only when the menu was folded; open by default.
 */
export function menuAbertoDoCookie(valor: string | undefined): boolean {
	return valor !== "recolhido";
}

/**
 * Value saved in the cookie for a choice.
 *
 * @param aberto - Whether the menu is open.
 *
 * @returns `aberto` or `recolhido`.
 */
export function valorDoCookieMenu(aberto: boolean): string {
	return aberto ? "aberto" : "recolhido";
}
