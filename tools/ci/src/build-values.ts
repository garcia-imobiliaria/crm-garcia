/**
 * Names whose value is missing, empty or only blanks: values a build cannot go without.
 *
 * @param ambiente - Environment to read, such as `process.env`.
 * @param nomes - Names to check, in the order to report them.
 *
 * @returns The names without a value, in the given order.
 */
export function valoresAusentes(
	ambiente: Record<string, string | undefined>,
	nomes: readonly string[],
): string[] {
	return nomes.filter((nome) => !ambiente[nome]?.trim());
}
