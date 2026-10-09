import { defineConfig, globalIgnores } from "eslint/config";
import nextTypescript from "eslint-config-next/typescript";
import nextVitals from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";
import {
	jsdocEntryPointRules,
	jsdocConfig,
	jsdocRules,
	jsdocRulesOff,
} from "../../eslint.jsdoc.mjs";

const eslintConfig = defineConfig([
	...nextVitals,
	...nextTypescript,
	{
		files: ["**/*.{ts,tsx}"],
		extends: [
			tseslint.configs.strictTypeChecked,
			tseslint.configs.stylisticTypeChecked,
			jsdocConfig,
		],
		languageOptions: {
			parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
		},
		rules: {
			"no-unused-vars": "off",
			"@typescript-eslint/no-unused-vars": [
				"error",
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
			// Async handlers passed to onSubmit/onClick are standard React.
			"@typescript-eslint/no-misused-promises": [
				"error",
				{ checksVoidReturn: { attributes: false } },
			],
			"@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
			// JSON values are often typed as numbers/strings but arrive as the other,
			// and String()/Number() on them is deliberate coercion.
			"@typescript-eslint/no-unnecessary-type-conversion": "off",
			"@typescript-eslint/no-base-to-string": "off",
			...jsdocRules,
		},
	},
	{
		files: ["**/*.tsx"],
		rules: jsdocEntryPointRules,
	},
	{
		// Next.js convention files are framework entry points; the route path documents them.
		files: ["app/**/{page,layout,route,loading,error,not-found,template,default}.{ts,tsx}"],
		rules: { ...jsdocEntryPointRules, "jsdoc/require-jsdoc": "off" },
	},
	{
		files: ["test/**"],
		rules: { ...jsdocRulesOff, "@typescript-eslint/require-await": "off" },
	},
	{
		files: ["**/*.mjs"],
		extends: [tseslint.configs.disableTypeChecked],
	},
	globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
