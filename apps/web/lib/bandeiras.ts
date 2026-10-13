import * as bandeiras from "country-flag-icons/string/3x2";

/** 3:2 flag SVGs of country-flag-icons, by ISO code. Server-only: the panel serves them as files. */
const SVGS = new Map<string, string>(Object.entries(bandeiras));

/**
 * SVG of a country flag for the file name the panel asks for (`/flags/BR.svg`).
 *
 * @param arquivo - File name: an upper-case ISO code followed by `.svg`.
 *
 * @returns The SVG markup, or null when there is no such flag.
 */
export function bandeiraSvg(arquivo: string): string | null {
	const iso = /^([A-Z]{2})\.svg$/.exec(arquivo)?.[1];
	return (iso && SVGS.get(iso)) || null;
}
