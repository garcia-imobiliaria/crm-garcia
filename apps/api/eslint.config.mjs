import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import jsdoc from "eslint-plugin-jsdoc";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
	globalIgnores(["uploads/**"]),
	js.configs.recommended,
	{
		files: ["**/*.ts"],
		extends: [
			tseslint.configs.strictTypeChecked,
			tseslint.configs.stylisticTypeChecked,
			jsdoc.configs["flat/recommended-typescript"],
		],
		languageOptions: {
			globals: globals.node,
			parserOptions: {
				project: ["./tsconfig.json", "./tsconfig.test.json"],
				tsconfigRootDir: import.meta.dirname,
			},
		},
		rules: {
			"no-unused-vars": "off",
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
			// Express 4 accepts async handlers passed as arguments.
			"@typescript-eslint/no-floating-promises": [
				"error",
				{
					allowForKnownSafeCalls: [
						{ from: "package", package: "node:test", name: ["test", "describe", "it"] },
					],
				},
			],
			"@typescript-eslint/no-misused-promises": [
				"error",
				{ checksVoidReturn: { arguments: false } },
			],
			"@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
			// pg and JSON values are often typed as numbers/strings but arrive as the other
			// (e.g. pg `numeric`), and String()/Number() on them is deliberate coercion.
			"@typescript-eslint/no-unnecessary-type-conversion": "off",
			"@typescript-eslint/no-base-to-string": "off",
			// Guards on `rows[0]` and env vars are real runtime checks that the types
			// (noUncheckedIndexedAccess is off) cannot see.
			"@typescript-eslint/no-unnecessary-condition": "off",
			"@typescript-eslint/no-non-null-assertion": "off",
			// Parameter and return types are carried by TypeScript.
			"jsdoc/require-param": "off",
			"jsdoc/require-returns": "off",
			"jsdoc/require-jsdoc": ["warn", { publicOnly: true }],
		},
	},
	{
		files: ["**/*.mjs"],
		languageOptions: { globals: globals.node },
		extends: [tseslint.configs.disableTypeChecked],
	},
	{
		files: ["**/*.ts"],
		rules: {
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
		},
	},
	{
		files: ["test/**", "test-api.ts"],
		// Mocks must keep the async signature of what they replace.
		rules: { "jsdoc/require-jsdoc": "off", "@typescript-eslint/require-await": "off" },
	},
	{
		// Express `req.body` and pg rows are `any`; tests and scripts work with untyped JSON.
		files: ["test/**", "test-api.ts", "scripts/**", "src/controllers/**", "src/middlewares/**"],
		rules: {
			"@typescript-eslint/no-unsafe-argument": "off",
			"@typescript-eslint/no-unsafe-assignment": "off",
			"@typescript-eslint/no-unsafe-call": "off",
			"@typescript-eslint/no-unsafe-member-access": "off",
			"@typescript-eslint/no-unsafe-return": "off",
		},
	},
	prettier,
]);
