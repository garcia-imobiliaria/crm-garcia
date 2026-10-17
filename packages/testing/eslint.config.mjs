import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

import { jsdocConfig, jsdocRules, jsdocRulesOff } from "../../eslint.jsdoc.mjs";
import { qualityLinterOptions, qualityPlugins, qualityRules } from "../../eslint.quality.mjs";

export default defineConfig([
	{ linterOptions: qualityLinterOptions },
	globalIgnores(["dist/**"]),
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
		files: ["test/**/*.ts"],
		rules: jsdocRulesOff,
	},
	prettier,
]);
