import { fakerPT_BR } from "@faker-js/faker";

import { checkoutIsolation } from "./isolation";

/** Seed used when `TEST_SEED` is not set, so generated data is reproducible by default. */
export const DEFAULT_SEED = 20261009;

const fromEnvironment = Number(process.env.TEST_SEED);
// A worktree gets its own default seed, so parallel runs never share e-mail addresses in Mailpit.
const baseSeed =
	Number.isInteger(fromEnvironment) && fromEnvironment > 0 ?
		fromEnvironment
	:	checkoutIsolation(import.meta.dirname, DEFAULT_SEED).seed;

/** Faker instance with Brazilian Portuguese data, seeded for reproducible runs. */
export const faker = fakerPT_BR;
faker.seed(baseSeed);

/**
 * Restarts the generator so the next values are the same for the same seed.
 *
 * @param seed - Seed to use; defaults to `TEST_SEED` or the built-in default.
 */
export function reseed(seed: number = DEFAULT_SEED): void {
	faker.seed(seed);
}

/**
 * Seeds the generator from the base seed and a label, so test files that share one database
 * produce different (but still reproducible) titles and e-mails.
 *
 * @param label - Stable text that identifies the caller, such as the test file path.
 */
export function reseedFor(label: string): void {
	// FNV-1a: small, stable string hash; collisions only cost uniqueness, never correctness.
	let hash = 0x811c9dc5;
	for (const char of label) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193);
	faker.seed(baseSeed ^ (hash >>> 0));
}
