/** Panel port of the e2e and manual-QA stack in the main checkout. */
export const DEFAULT_E2E_PORT = 3201;

/** First port handed to worktrees; they get one of the 90 ports from here. */
const WORKTREE_PORT_BASE = 3210;
const WORKTREE_PORTS = 90;

/** Where Claude Code creates worktrees for parallel agents. */
const WORKTREE_PATH = /[\\/]\.claude[\\/]worktrees[\\/]([^\\/]+)/;

/** Port and data seed of one checkout's test runs. */
export interface CheckoutIsolation {
	/** Worktree name, or `null` for the main checkout. */
	worktree: string | null;

	/** Panel port of the e2e and manual-QA stack. */
	port: number;

	/** Faker seed: generated names and e-mails differ between worktrees (Mailpit is shared). */
	seed: number;
}

/**
 * 32-bit FNV-1a hash of a text.
 *
 * @param text - Text to hash.
 *
 * @returns An unsigned 32-bit integer.
 */
function fnv1a(text: string): number {
	let hash = 0x811c9dc5;
	for (const caractere of text) {
		hash ^= caractere.codePointAt(0) ?? 0;
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash;
}

/**
 * Test isolation for a checkout. The main checkout keeps the default port and seed; a worktree
 * under `.claude/worktrees/<name>` gets a stable port and seed of its own, so agents can run the
 * stack and the e2e suite side by side. `E2E_PORTA` and `TEST_SEED` still override both.
 *
 * @param path - Any path inside the checkout.
 * @param defaultSeed - Seed of the main checkout.
 *
 * @returns The worktree name, port and seed.
 */
export function checkoutIsolation(path: string, defaultSeed: number): CheckoutIsolation {
	const worktree = WORKTREE_PATH.exec(path)?.[1] ?? null;
	if (!worktree) return { worktree: null, port: DEFAULT_E2E_PORT, seed: defaultSeed };
	const hash = fnv1a(worktree);
	return {
		worktree,
		port: WORKTREE_PORT_BASE + (hash % WORKTREE_PORTS),
		seed: (hash % 2_000_000_000) + 1,
	};
}
