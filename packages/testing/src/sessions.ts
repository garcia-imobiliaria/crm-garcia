import { ehPerfil } from "@crm/shared";

import type { Perfil } from "@crm/shared";

/**
 * Serializes the session cookie of each profile, to hand logged-in sessions from a global setup
 * to every worker through an environment variable (one login per profile per run).
 *
 * @param cookies - Session cookie value per profile.
 *
 * @returns JSON text.
 */
export function encodeSessions(cookies: Partial<Record<Perfil, string>>): string {
	return JSON.stringify(cookies);
}

/**
 * Reads what {@link encodeSessions} wrote. Anything unreadable yields no sessions, so the caller
 * falls back to logging in.
 *
 * @param text - Encoded sessions, or undefined when the variable is not set.
 *
 * @returns The cookie per known profile; unknown profiles and non-string values are dropped.
 */
export function decodeSessions(text: string | undefined): Partial<Record<Perfil, string>> {
	if (text === undefined || text === "") return {};
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		return {};
	}
	if (typeof parsed !== "object" || parsed === null) return {};
	const cookies: Partial<Record<Perfil, string>> = {};
	for (const [profile, cookie] of Object.entries(parsed))
		if (ehPerfil(profile) && typeof cookie === "string") cookies[profile] = cookie;
	return cookies;
}
