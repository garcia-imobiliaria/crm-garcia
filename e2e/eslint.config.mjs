import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

import { jsdocConfig, jsdocRules, jsdocRulesOff } from "../eslint.jsdoc.mjs";
import { qualityLinterOptions, qualityPlugins, qualityRules } from "../eslint.quality.mjs";

export default defineConfig([
	{ linterOptions: qualityLinterOptions },
	globalIgnores(["test-results/**", "playwright-report/**"]),
	js.configs.recommended,
	{
		files: ["**/*.ts"],
		plugins: qualityPlugins,
		extends: [
			tseslint.configs.strictTypeChecked,
			tseslint.configs.stylisticTypeChecked,
			jsdocConfig,
		],
		languageOptions: {
			globals: globals.node,
			parserOptions: { project: ["./tsconfig.json"], tsconfigRootDir: import.meta.dirname },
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
		// Specs are their own documentation.
		files: ["specs/**"],
		rules: jsdocRulesOff,
	},
	{
		files: ["**/*.mjs"],
		languageOptions: { globals: globals.node },
		extends: [tseslint.configs.disableTypeChecked],
	},
	prettier,
]);
