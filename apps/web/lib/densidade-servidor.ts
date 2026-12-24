import { cookies } from "next/headers";

import { COOKIE_DENSIDADE, densidadeDoCookie } from "./densidade";

import type { Densidade } from "./densidade";

/**
 * The density this browser chose for the panel, read from its cookie on the server so the first
 * paint already has the right spacing.
 *
 * @returns The chosen density; `confortavel` when none was chosen.
 */
export async function densidadeAtual(): Promise<Densidade> {
	return densidadeDoCookie((await cookies()).get(COOKIE_DENSIDADE)?.value);
}
