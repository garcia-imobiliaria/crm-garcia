import { defineConfig, globalIgnores } from "eslint/config";
import nextTypescript from "eslint-config-next/typescript";
import nextVitals from "eslint-config-next/core-web-vitals";
import jsdoc from "eslint-plugin-jsdoc";
import tseslint from "typescript-eslint";

const eslintConfig = defineConfig([
	...nextVitals,
	...nextTypescript,
	{
		files: ["**/*.{ts,tsx}"],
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
			// Parameter and return types are carried by TypeScript.
			"jsdoc/require-param": "off",
			"jsdoc/require-returns": "off",
			"jsdoc/require-jsdoc": ["warn", { publicOnly: true }],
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
		files: ["test/**"],
		rules: { "jsdoc/require-jsdoc": "off", "@typescript-eslint/require-await": "off" },
	},
	{
		files: ["**/*.mjs"],
		extends: [tseslint.configs.disableTypeChecked],
	},
	globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
