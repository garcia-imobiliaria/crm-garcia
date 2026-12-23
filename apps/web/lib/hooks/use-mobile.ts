import { useSyncExternalStore } from "react";

/** Below this width the side menu opens as a drawer (Tailwind's `md`). */
const MOBILE_BREAKPOINT = 768;

const CONSULTA = `(max-width: ${String(MOBILE_BREAKPOINT - 1)}px)`;

/**
 * Subscribes to changes of the phone-width media query.
 *
 * @param aoMudar - Called when the width crosses the breakpoint.
 *
 * @returns The unsubscribe function.
 */
function assinar(aoMudar: () => void): () => void {
	const consulta = window.matchMedia(CONSULTA);
	consulta.addEventListener("change", aoMudar);
	return () => consulta.removeEventListener("change", aoMudar);
}

/**
 * Whether the window is phone-sized. The server and the first render assume a computer; the
 * desktop menu is hidden by CSS below the breakpoint, so a phone never shows it.
 *
 * @returns `true` below 768 px.
 */
export function useIsMobile(): boolean {
	return useSyncExternalStore(
		assinar,
		() => window.matchMedia(CONSULTA).matches,
		() => false,
	);
}
