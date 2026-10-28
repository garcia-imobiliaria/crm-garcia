import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

import { jsdocConfig, jsdocRules, jsdocRulesOff } from "../../eslint.jsdoc.mjs";
import { qualityLinterOptions, qualityPlugins, qualityRules } from "../../eslint.quality.mjs";

export default defineConfig([
	{ linterOptions: qualityLinterOptions },
	globalIgnores(["migrations/**"]),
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
			parserOptions: { project: ["./tsconfig.json"], tsconfigRootDir: import.meta.dirname },
		},
		rules: {
			"no-unused-vars": "off",
			"@typescript-eslint/no-unused-vars": [
				"error",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
			// Variável vazia vale como ausente (`DB_HOST=` usa o padrão), então `||` é intencional.
			"@typescript-eslint/prefer-nullish-coalescing": [
				"error",
				{ ignorePrimitives: { string: true, number: true, boolean: true } },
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
