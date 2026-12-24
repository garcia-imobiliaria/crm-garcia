import path from "node:path";

import js from "@eslint/js";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";
import jsdoc from "eslint-plugin-jsdoc";
import unicorn from "eslint-plugin-unicorn";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

// ---------------------------------------------------------------------------------------------
// Documentation
// ---------------------------------------------------------------------------------------------

/** Type-level declarations that carry a contract and therefore need a description. */
const CONTRACT_CONTEXTS = ["TSInterfaceDeclaration", "TSMethodSignature", "TSTypeAliasDeclaration"];

/**
 * Documentation rules for every workspace.
 *
 * Narrows `flat/recommended-typescript` to the conventions this repository follows:
 * exported declarations and domain contracts must be documented with a real
 * description, a blank line separates the description from the first tag, and
 * tag groups are ordered.
 */
const jsdocRules = {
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

/** Every jsdoc rule disabled, for tests and mocks where the code is its own spec. */
const jsdocRulesOff = Object.fromEntries(
	Object.keys(jsdoc.rules ?? {}).map((rule) => [`jsdoc/${rule}`, "off"]),
);

// ---------------------------------------------------------------------------------------------
// Code quality
//
// The goal is code a person reads without decoding: descriptive names, modern syntax
// (async/await, for...of, array methods) and the repository's guardrails enforced by the
// linter instead of by review.
// ---------------------------------------------------------------------------------------------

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
 * Restricted syntax: each entry names the modern or safe alternative. A section that adds its
 * own entries spreads these first, since setting the rule replaces the whole list.
 */
const qualityRestrictedSyntax = [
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
const qualityRules = {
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
	"unicorn/name-replacements": [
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
				// Full words the plugin would rather see shortened: names here are written out.
				application: false,
				applications: false,
				configuration: false,
				// pt-BR abbreviations (`cfg` also drops the plugin's English suggestion).
				qtd: { quantidade: true },
				cfg: { config: false, configuracao: true },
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
	"unicorn/no-instanceof-builtins": "error",
	"unicorn/prefer-single-call": "error",
	"unicorn/no-useless-spread": "error",
	"unicorn/prefer-number-properties": "error",

	// Guardrail 3 of docs/plan/README.md: no silenced checks.
	"@typescript-eslint/no-non-null-assertion": "error",
	"@typescript-eslint/switch-exhaustiveness-check": [
		"error",
		{ considerDefaultExhaustiveForUnions: true },
	],
};

/** `any` is expected where Express `req.body` or untyped JSON flows in. */
const unsafeAnyOff = {
	"@typescript-eslint/no-unsafe-argument": "off",
	"@typescript-eslint/no-unsafe-assignment": "off",
	"@typescript-eslint/no-unsafe-call": "off",
	"@typescript-eslint/no-unsafe-member-access": "off",
	"@typescript-eslint/no-unsafe-return": "off",
};

/** Runtime-neutral code: runs in the browser and on the server, so no platform APIs. */
const platformGlobals = [
	{ name: "Bun", message: "Shared code must not use Bun APIs." },
	{ name: "process", message: "Shared code must not read the environment." },
	{ name: "window", message: "Shared code must not use DOM APIs." },
	{ name: "document", message: "Shared code must not use DOM APIs." },
	{ name: "Buffer", message: "Shared code must not depend on Node.js buffers." },
];

export default defineConfig([
	// Inline `eslint-disable` comments are ignored and reported (guardrail 3).
	{ linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" } },
	globalIgnores([
		"**/dist/**",
		"**/uploads/**",
		"apps/web/.next/**",
		"apps/web/out/**",
		"apps/web/build/**",
		"apps/web/next-env.d.ts",
		"packages/database/migrations/**",
		"packages/domain/modelos/**",
		"e2e/test-results/**",
		"e2e/playwright-report/**",
	]),
	js.configs.recommended,
	{
		files: ["apps/web/**"],
		extends: [nextVitals, nextTypescript],
		// Resolved against the working directory, so an absolute path works from any workspace.
		settings: { next: { rootDir: path.join(import.meta.dirname, "apps/web") } },
	},

	// Every TypeScript file: type-checked rules against the file's own workspace tsconfig.
	{
		files: ["**/*.{ts,tsx}"],
		plugins: { unicorn },
		extends: [
			tseslint.configs.strictTypeChecked,
			tseslint.configs.stylisticTypeChecked,
			jsdoc.configs["flat/recommended-typescript"],
		],
		languageOptions: {
			parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
		},
		rules: {
			"no-unused-vars": "off",
			"@typescript-eslint/no-unused-vars": [
				"error",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
			...jsdocRules,
			...qualityRules,
		},
	},
	{
		files: ["apps/api/**", "packages/domain/**", "packages/testing/**", "tools/ci/**", "e2e/**"],
		languageOptions: { globals: globals.node },
	},

	// Application code (apps and the domain they share).
	{
		files: ["apps/**/*.{ts,tsx}", "packages/domain/**/*.ts"],
		rules: {
			"@typescript-eslint/no-unused-vars": [
				"error",
				// Rest destructuring is used to omit fields from objects.
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
			],
			"@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
			// Empty string / 0 / false mean "missing" in this codebase, so `||` is intentional.
			"@typescript-eslint/prefer-nullish-coalescing": [
				"error",
				{
					ignorePrimitives: { string: true, number: true, boolean: true },
					ignoreTernaryTests: true,
				},
			],
			"@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
			// pg and JSON values are often typed as numbers/strings but arrive as the other
			// (e.g. pg `numeric`), and String()/Number() on them is deliberate coercion.
			"@typescript-eslint/no-unnecessary-type-conversion": "off",
			"@typescript-eslint/no-base-to-string": "off",
		},
	},
	{
		files: ["apps/api/**/*.ts", "packages/domain/**/*.ts"],
		rules: {
			// Express 5 accepts async handlers passed as arguments.
			"@typescript-eslint/no-floating-promises": [
				"error",
				{
					allowForKnownSafeCalls: [
						{ from: "package", package: "vitest", name: ["test", "describe", "it"] },
					],
				},
			],
			"@typescript-eslint/no-misused-promises": [
				"error",
				{ checksVoidReturn: { arguments: false } },
			],
			// Guards on env vars and loosely typed pg/JSON values are real runtime checks
			// that the types cannot see.
			"@typescript-eslint/no-unnecessary-condition": "off",
		},
	},

	// apps/api: maps HTTP; the domain owns the database (repositories in @crm/domain).
	{
		files: ["apps/api/src/**/*.ts"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: [
								"pg",
								"@crm/database",
								"@crm/domain/src/comum/pool",
								"@crm/domain/src/comum/transacao",
								"@crm/domain/src/comum/conexao",
							],
							message: "A API não acessa o banco: chame a operação no serviço do domínio.",
						},
					],
				},
			],
		},
	},
	{
		// Express `req.body` is `any`; tests and scripts work with untyped JSON.
		files: [
			"apps/api/test/**",
			"apps/api/scripts/**",
			"apps/api/src/controllers/**",
			"apps/api/src/middlewares/**",
		],
		rules: unsafeAnyOff,
	},

	// apps/web
	{
		files: ["apps/web/**/*.{ts,tsx}"],
		rules: {
			// Async handlers passed to onSubmit/onClick are standard React.
			"@typescript-eslint/no-misused-promises": [
				"error",
				{ checksVoidReturn: { attributes: false } },
			],
		},
	},
	{
		// The panel shell is drawn once by app/(painel)/layout.tsx so it stays mounted across
		// navigations; a page or boundary that draws it again remounts the menu on every click.
		files: ["apps/web/app/**/page.tsx", "apps/web/app/**/loading.tsx", "apps/web/app/**/error.tsx"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["**/CabecalhoPainel", "**/MenuPainel"],
							message:
								"The panel shell lives in app/(painel)/layout.tsx; pages render only their <main>.",
						},
					],
				},
			],
		},
	},

	// packages/domain: business rules know nothing about HTTP or the UI; the apps adapt them.
	{
		files: ["packages/domain/**/*.ts"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["express", "next", "next/*", "react", "react-dom"],
							message: "@crm/domain must not depend on HTTP or UI frameworks.",
						},
						{ group: ["**/apps/**"], message: "@crm/domain must not import from an app." },
					],
				},
			],
		},
	},
	{
		// SQL stays in the repositories: services and helpers call them. Raw `pg` (`query`) and
		// Drizzle builders on `banco` are both queries.
		files: ["packages/domain/src/**/*.ts"],
		ignores: ["packages/domain/src/**/repositorio.ts", "packages/domain/src/comum/transacao.ts"],
		rules: {
			"no-restricted-syntax": [
				"error",
				...qualityRestrictedSyntax,
				{
					selector: "CallExpression[callee.property.name='query']",
					message: "SQL fica no repositório do módulo (repositorio.ts); chame uma função dele.",
				},
				{
					selector:
						"CallExpression[callee.object.name='banco'][callee.property.name=/^(select|selectDistinct|insert|update|delete|execute)$/]",
					message:
						"Consultas ficam no repositório do módulo (repositorio.ts); chame uma função dele.",
				},
			],
		},
	},
	{
		// Tests work with untyped JSON.
		files: ["packages/domain/test/**"],
		rules: unsafeAnyOff,
	},

	// packages/database
	{
		files: ["packages/database/**/*.ts"],
		rules: {
			// Variável vazia vale como ausente (`DB_HOST=` usa o padrão), então `||` é intencional.
			"@typescript-eslint/prefer-nullish-coalescing": [
				"error",
				{ ignorePrimitives: { string: true, number: true, boolean: true } },
			],
		},
	},

	// packages/shared: runtime-neutral contracts.
	{
		files: ["packages/shared/**/*.ts"],
		rules: {
			"no-restricted-globals": ["error", ...platformGlobals],
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{ group: ["node:*"], message: "Shared code must not import Node.js modules." },
						{ group: ["@crm/*"], message: "Shared code must not depend on other workspaces." },
					],
				},
			],
		},
	},

	// Tests and specs.
	{
		// Tests and specs are their own spec.
		files: ["apps/*/test/**", "packages/*/test/**", "tools/*/test/**", "e2e/specs/**"],
		rules: jsdocRulesOff,
	},
	{
		// Mocks must keep the async signature of what they replace.
		files: ["apps/*/test/**", "packages/domain/test/**"],
		rules: { "@typescript-eslint/require-await": "off" },
	},

	{
		files: ["**/*.mjs"],
		languageOptions: { globals: globals.node },
		extends: [tseslint.configs.disableTypeChecked],
	},
	prettier,
]);
