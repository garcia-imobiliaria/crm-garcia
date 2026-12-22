import { cookies } from "next/headers";

import { COOKIE_TEMA, temaDoCookie } from "./tema";

import type { Tema } from "./tema";

/**
 * The theme this browser chose for the panel, read from its cookie on the server so the first paint
 * already has the right colours.
 *
 * @returns The chosen theme; `sistema` when none was chosen.
 */
export async function temaAtual(): Promise<Tema> {
	return temaDoCookie((await cookies()).get(COOKIE_TEMA)?.value);
}
