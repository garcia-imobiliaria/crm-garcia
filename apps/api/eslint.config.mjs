import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import {
	jsdocConfig,
	jsdocEntryPointRules,
	jsdocRules,
	jsdocRulesOff,
} from "../../eslint.jsdoc.mjs";

export default defineConfig([
	globalIgnores(["uploads/**"]),
	js.configs.recommended,
	{
		files: ["**/*.ts"],
		extends: [
			tseslint.configs.strictTypeChecked,
			tseslint.configs.stylisticTypeChecked,
			jsdocConfig,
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
			// Express 5 accepts async handlers passed as arguments.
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
			// Guards on env vars and loosely typed pg/JSON values are real runtime checks
			// that the types cannot see.
			"@typescript-eslint/no-unnecessary-condition": "off",
			"@typescript-eslint/no-non-null-assertion": "off",
			...jsdocRules,
		},
	},
	{
		files: ["**/*.mjs"],
		languageOptions: { globals: globals.node },
		extends: [tseslint.configs.disableTypeChecked],
	},
	{
		files: ["src/controllers/**", "src/middlewares/**"],
		rules: jsdocEntryPointRules,
	},
	{
		files: ["test/**"],
		// Tests are their own spec; mocks must keep the async signature of what they replace.
		rules: { ...jsdocRulesOff, "@typescript-eslint/require-await": "off" },
	},
	{
		// Express `req.body` and pg rows are `any`; tests and scripts work with untyped JSON.
		files: ["test/**", "scripts/**", "src/controllers/**", "src/middlewares/**"],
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
