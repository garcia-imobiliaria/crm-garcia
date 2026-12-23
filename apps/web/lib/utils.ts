import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

import type { ClassValue } from "clsx";

/**
 * Joins class names and lets later Tailwind utilities win over earlier ones (shadcn's helper).
 *
 * @param entradas - Class names, conditionals or arrays of them.
 *
 * @returns One class string.
 */
export function juntarClasses(...entradas: ClassValue[]): string {
	return twMerge(clsx(entradas));
}
