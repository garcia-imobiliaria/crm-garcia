import { fakerPT_BR } from "@faker-js/faker";

/** Seed used when `TEST_SEED` is not set, so generated data is reproducible by default. */
export const DEFAULT_SEED = 20261009;

const fromEnvironment = Number(process.env.TEST_SEED);

/** Faker instance with Brazilian Portuguese data, seeded for reproducible runs. */
export const faker = fakerPT_BR;
faker.seed(
	Number.isInteger(fromEnvironment) && fromEnvironment > 0 ? fromEnvironment : DEFAULT_SEED,
);

/**
 * Restarts the generator so the next values are the same for the same seed.
 *
 * @param seed - Seed to use; defaults to `TEST_SEED` or the built-in default.
 */
export function reseed(seed: number = DEFAULT_SEED): void {
	faker.seed(seed);
}
