import { faker } from "./faker";

/**
 * Computes a mod-11 check digit as used by CPF and CNPJ.
 *
 * @param digits - Digits the check digit protects.
 * @param weights - Weight of each digit, same length as `digits`.
 *
 * @returns The check digit (0 to 9).
 */
function checkDigit(digits: readonly number[], weights: readonly number[]): number {
	const sum = digits.reduce((total, digit, index) => total + digit * (weights[index] ?? 0), 0);
	const rest = sum % 11;
	return rest < 2 ? 0 : 11 - rest;
}

/**
 * Random digits, never all equal (those are valid by arithmetic but rejected by real validators).
 *
 * @param count - How many digits to generate.
 *
 * @returns The digits.
 */
function randomDigits(count: number): number[] {
	let digits: number[];
	do digits = Array.from({ length: count }, () => faker.number.int({ min: 0, max: 9 }));
	while (digits.every((digit) => digit === digits[0]));
	return digits;
}

/**
 * A valid CPF with check digits, digits only.
 *
 * @returns Eleven digits.
 */
export function cpf(): string {
	const base = randomDigits(9);
	const first = checkDigit(base, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
	const second = checkDigit([...base, first], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
	return [...base, first, second].join("");
}

/**
 * A valid CNPJ for the head office (branch 0001) with check digits, digits only.
 *
 * @returns Fourteen digits.
 */
export function cnpj(): string {
	const base = [...randomDigits(8), 0, 0, 0, 1];
	const first = checkDigit(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
	const second = checkDigit([...base, first], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
	return [...base, first, second].join("");
}

/**
 * A Brazilian mobile number in the usual written format, for example `(83) 98765-4321`.
 *
 * @returns The formatted number, 15 characters long.
 */
export function phone(): string {
	const area = faker.helpers.arrayElement(["83", "81", "84", "85", "11", "21"]);
	const first = faker.string.numeric({ length: 4, allowLeadingZeros: true });
	const second = faker.string.numeric({ length: 4, allowLeadingZeros: true });
	return `(${area}) 9${first}-${second}`;
}

/**
 * A postal code (CEP) in the João Pessoa range, digits only.
 *
 * @returns Eight digits starting with 580.
 */
export function postalCode(): string {
	return String(faker.number.int({ min: 58_000_000, max: 58_099_999 }));
}

/**
 * Whether a string is a CPF with correct check digits.
 *
 * @param value - Candidate CPF, digits only.
 *
 * @returns True when the number is valid.
 */
export function isValidCpf(value: string): boolean {
	if (!/^\d{11}$/.test(value)) return false;
	const digits = Array.from(value, Number);
	if (digits.every((digit) => digit === digits[0])) return false;
	const first = checkDigit(digits.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
	const second = checkDigit(digits.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
	return digits[9] === first && digits[10] === second;
}

/**
 * Whether a string is a CNPJ with correct check digits.
 *
 * @param value - Candidate CNPJ, digits only.
 *
 * @returns True when the number is valid.
 */
export function isValidCnpj(value: string): boolean {
	if (!/^\d{14}$/.test(value)) return false;
	const digits = Array.from(value, Number);
	if (digits.every((digit) => digit === digits[0])) return false;
	const first = checkDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
	const second = checkDigit(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
	return digits[12] === first && digits[13] === second;
}
