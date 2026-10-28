import unicorn from "eslint-plugin-unicorn";

/**
 * Code-quality rules shared by every workspace, next to `eslint.jsdoc.mjs`.
 *
 * The goal is code a person reads without decoding: descriptive names, modern syntax
 * (async/await, for...of, array methods) and the repository's guardrails enforced by the
 * linter instead of by review.
 */
export const qualityPlugins = { unicorn };

/** Short names that read clearly and are kept on purpose. */
const ALLOWED_ABBREVIATIONS = {
	// Express and Next.js conventions.
	req: true,
	res: true,
	props: true,
	params: true,
	// React refs and common, unambiguous words.
	ref: true,
	refs: true,
	ctx: true,
	db: true,
	env: true,
	args: true,
};

/**
 * Restricted syntax: each entry names the modern or safe alternative. Exported so a workspace
 * that adds its own entries keeps these (setting the rule replaces the whole list).
 */
export const qualityRestrictedSyntax = [
	{
		selector: "CallExpression[callee.property.name=/^(then|catch|finally)$/]",
		message:
			"Use async/await with try/catch/finally instead of .then()/.catch()/.finally() chains.",
	},
	{
		selector: "TSAsExpression > TSAsExpression.expression[typeAnnotation.type='TSUnknownKeyword']",
		message:
			"`as unknown as` bypasses the type checker: parse with a schema or narrow the value instead.",
	},
	{
		selector: "Literal[value=/\\bSELECT\\s+\\*/i], TemplateElement[value.raw=/\\bSELECT\\s+\\*/i]",
		message: "Name the columns instead of SELECT *: the response shape stays explicit.",
	},
];

/** Rules for every TypeScript file. */
export const qualityRules = {
	// Names: at least three characters, loop indexes included (prefer array methods or for...of).
	// Exceptions are whole words or fixed terms: `_` marks an unused value, `z` is zod's
	// documented namespace import, and the rest read the same in English and pt-BR.
	"id-length": [
		"error",
		{
			min: 3,
			properties: "never",
			exceptions: ["_", "z", "id", "db", "fs", "os", "ok", "de", "ip", "UF"],
		},
	],
	"unicorn/prevent-abbreviations": [
		"error",
		{
			allowList: ALLOWED_ABBREVIATIONS,
			checkFilenames: false,
			checkProperties: false,
			// `false` keeps the short form, also inside compound names (`capaDbId`, `reqBody`).
			replacements: {
				...Object.fromEntries(Object.keys(ALLOWED_ABBREVIATIONS).map((short) => [short, false])),
				// English abbreviations that are pt-BR words ("ver" is "to see", as in `podeVer`).
				ver: false,
				// pt-BR abbreviations.
				qtd: { quantidade: true },
				cfg: { configuracao: true },
			},
		},
	],
	"unicorn/catch-error-name": ["error", { name: "erro", ignore: ["^falha$"] }],

	// Modern syntax.
	"no-restricted-syntax": ["error", ...qualityRestrictedSyntax],
	"no-var": "error",
	"prefer-const": "error",
	"prefer-template": "error",
	"object-shorthand": "error",
	"prefer-arrow-callback": "error",
	"prefer-rest-params": "error",
	"prefer-spread": "error",
	"prefer-object-spread": "error",
	"eqeqeq": ["error", "smart"],
	"unicorn/no-for-loop": "error",
	"unicorn/prefer-node-protocol": "error",
	"unicorn/prefer-at": "error",
	"unicorn/prefer-array-some": "error",
	"unicorn/prefer-array-find": "error",
	"unicorn/prefer-array-flat-map": "error",
	"unicorn/prefer-string-replace-all": "error",
	"unicorn/prefer-string-starts-ends-with": "error",
	"unicorn/prefer-optional-catch-binding": "error",
	"unicorn/no-lonely-if": "error",
	"unicorn/throw-new-error": "error",
	"unicorn/prefer-type-error": "error",
	"unicorn/no-instanceof-array": "error",
	"unicorn/no-array-push-push": "error",
	"unicorn/no-useless-spread": "error",
	"unicorn/prefer-number-properties": "error",

	// Guardrail 3 of docs/plan/README.md: no silenced checks.
	"@typescript-eslint/no-non-null-assertion": "error",
	"@typescript-eslint/switch-exhaustiveness-check": [
		"error",
		{ considerDefaultExhaustiveForUnions: true },
	],
};

/** Inline `eslint-disable` comments are ignored and reported (guardrail 3). */
export const qualityLinterOptions = {
	noInlineConfig: true,
	reportUnusedDisableDirectives: "error",
};
