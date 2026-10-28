import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

import { jsdocConfig, jsdocRules, jsdocRulesOff } from "../../eslint.jsdoc.mjs";
import { qualityLinterOptions, qualityPlugins, qualityRules } from "../../eslint.quality.mjs";

const eslintConfig = defineConfig([
	{ linterOptions: qualityLinterOptions },
	...nextVitals,
	...nextTypescript,
	{
		files: ["**/*.{ts,tsx}"],
		plugins: qualityPlugins,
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
			...qualityRules,
		},
	},
	{
		// The panel shell is drawn once by app/(painel)/layout.tsx so it stays mounted across
		// navigations; a page or boundary that draws it again remounts the menu on every click.
		files: ["app/**/page.tsx", "app/**/loading.tsx", "app/**/error.tsx"],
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
