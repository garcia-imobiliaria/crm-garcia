import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

import { jsdocConfig, jsdocRules, jsdocRulesOff } from "../../eslint.jsdoc.mjs";
import { qualityLinterOptions, qualityPlugins, qualityRules } from "../../eslint.quality.mjs";

/** Runtime-neutral code: runs in the browser and on the server, so no platform APIs. */
const platformGlobals = [
	{ name: "Bun", message: "Shared code must not use Bun APIs." },
	{ name: "process", message: "Shared code must not read the environment." },
	{ name: "window", message: "Shared code must not use DOM APIs." },
	{ name: "document", message: "Shared code must not use DOM APIs." },
	{ name: "Buffer", message: "Shared code must not depend on Node.js buffers." },
];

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
			parserOptions: { project: ["./tsconfig.json"], tsconfigRootDir: import.meta.dirname },
		},
		rules: {
			"no-unused-vars": "off",
			"@typescript-eslint/no-unused-vars": [
				"error",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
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
