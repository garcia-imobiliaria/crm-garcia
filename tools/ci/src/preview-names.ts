import { createHash } from "node:crypto";

/** Names a deployment of one Git branch uses on Vercel and Neon. */
export interface PreviewNames {
	/** `staging` for `dev`, `preview` for any other branch. */
	environment: "staging" | "preview";

	/** Neon branch holding this deployment's database. */
	neonBranch: string;

	/** Stable `*.vercel.app` host the panel deployment is aliased to. */
	panelHost: string;

	/** Start of every storage key this deployment writes (`ARMAZENAMENTO_PREFIXO`). */
	storagePrefix: string;
}

const DNS_LABEL_MAX = 63;
const PREFIX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PREFIX_MAX = 40;
const STAGING_BRANCH = "dev";

/**
 * Turns a Git branch name into lowercase words joined by single dashes.
 *
 * @param branch - Git branch name.
 *
 * @returns The slug; empty when the name has no letters or digits.
 */
function slug(branch: string): string {
	return branch
		.toLowerCase()
		.replaceAll(/[^a-z0-9]+/g, "-")
		.replaceAll(/^-|-$/g, "");
}

/**
 * Builds a DNS label from the prefix and the slug. A label longer than 63 characters is cut and
 * ends with a short hash of the branch, so two long branches never share a host.
 *
 * @param prefix - Validated prefix.
 * @param words - Slug of the branch.
 * @param branch - Original branch name, hashed when the label is cut.
 *
 * @returns The label.
 */
function hostLabel(prefix: string, words: string, branch: string): string {
	const full = `${prefix}-${words}`;
	if (full.length <= DNS_LABEL_MAX) return full;
	const hash = createHash("sha256").update(branch).digest("hex").slice(0, 6);
	const kept = full.slice(0, DNS_LABEL_MAX - hash.length - 1).replace(/-+$/, "");
	return `${kept}-${hash}`;
}

/**
 * Names of the Neon branch, the panel host and the storage prefix for a Git branch. `dev` is staging and uses the
 * Neon branch `dev` directly; every other branch gets `preview/<slug>`, created from `dev`.
 *
 * @param input - Branch and prefix.
 * @param input.branch - Git branch being deployed.
 * @param input.prefix - Start of every host, such as `crm-garcia`.
 *
 * @returns The names.
 *
 * @throws {Error} When the prefix is not a DNS label part or the branch has no letters or digits.
 */
export function previewNames({ branch, prefix }: { branch: string; prefix: string }): PreviewNames {
	if (!PREFIX.test(prefix) || prefix.length > PREFIX_MAX)
		throw new Error(
			`Invalid prefix "${prefix}": use up to ${String(PREFIX_MAX)} lowercase letters, digits and single dashes.`,
		);
	if (branch === STAGING_BRANCH)
		return {
			environment: "staging",
			neonBranch: STAGING_BRANCH,
			panelHost: `${prefix}-staging.vercel.app`,
			storagePrefix: "staging",
		};
	const words = slug(branch);
	if (words === "") throw new Error(`Invalid branch "${branch}": it has no letters or digits.`);
	// "staging" is taken by dev; a branch with that slug gets a distinct host.
	const hostWords = words === "staging" ? "branch-staging" : words;
	return {
		environment: "preview",
		neonBranch: `preview/${words}`,
		panelHost: `${hostLabel(prefix, hostWords, branch)}.vercel.app`,
		storagePrefix: `preview/${words}`,
	};
}
