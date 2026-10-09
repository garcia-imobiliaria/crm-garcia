import jsdoc from "eslint-plugin-jsdoc";

/** Type-level declarations that carry a contract and therefore need a description. */
const CONTRACT_CONTEXTS = ["TSInterfaceDeclaration", "TSMethodSignature", "TSTypeAliasDeclaration"];

/** Base `eslint-plugin-jsdoc` config for TypeScript files: types live in the signature, not in tags. */
export const jsdocConfig = jsdoc.configs["flat/recommended-typescript"];

/**
 * Documentation rules shared by the `api` and `web` workspaces.
 *
 * Narrows `flat/recommended-typescript` to the conventions this repository follows:
 * exported declarations and domain contracts must be documented with a real
 * description, a blank line separates the description from the first tag, and
 * tag groups are ordered.
 */
export const jsdocRules = {
	"jsdoc/no-undefined-types": ["error", { disableReporting: true, markVariablesAsUsed: true }],
	"jsdoc/tag-lines": ["error", "any", { startLines: 1 }],
	"jsdoc/lines-before-block": ["error", { ignoreSingleLines: false }],
	"jsdoc/sort-tags": [
		"error",
		{
			linesBetween: 1,
			reportIntraTagGroupSpacing: true,
			reportTagGroupSpacing: true,
			tagSequence: [
				{ tags: ["param", "arg", "argument"] },
				{ tags: ["returns", "return"] },
				{ tags: ["throws", "exception"] },
				{ tags: ["see"] },
				{ tags: ["example"] },
				{ tags: ["-other"] },
			],
		},
	],
	// Autofix is disabled: it inserts empty `/** */` stubs that satisfy the rule
	// without documenting anything. A missing block must be written by hand.
	"jsdoc/require-jsdoc": [
		"error",
		{ publicOnly: true, contexts: CONTRACT_CONTEXTS, enableFixer: false },
	],
	// Every block that exists must say something, including function blocks: listing
	// contexts replaces the defaults, so `any` is what keeps functions covered.
	// Properties are not required to have a block (see `require-jsdoc` above), only
	// to describe themselves when they do.
	"jsdoc/require-description": ["error", { contexts: ["any"], checkConstructors: false }],
	// Same reason as `require-jsdoc`: the fixer adds bare `@param name` tags with no meaning.
	"jsdoc/require-param": ["warn", { enableFixer: false }],
};

/**
 * Rules relaxed for framework entry points (React components, Express handlers): their
 * signature is fixed by the framework, so the summary says what they do and per-argument
 * `@param`/`@returns` lines would only restate `req`, `res`, `props` or the rendered element.
 */
export const jsdocEntryPointRules = {
	"jsdoc/require-returns": "off",
	"jsdoc/require-param": "off",
};

/** Every jsdoc rule disabled, for tests and mocks where the code is its own spec. */
export const jsdocRulesOff = Object.fromEntries(
	Object.keys(jsdoc.rules ?? {}).map((rule) => [`jsdoc/${rule}`, "off"]),
);
