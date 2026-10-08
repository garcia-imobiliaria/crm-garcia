import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";

export default defineConfig([
	globalIgnores(["uploads/**"]),
	js.configs.recommended,
	{
		files: ["**/*.js"],
		languageOptions: { sourceType: "commonjs", globals: globals.node },
	},
	{
		rules: {
			// Rest destructuring is used to omit fields from objects.
			"no-unused-vars": ["error", { ignoreRestSiblings: true }],
		},
	},
	prettier,
]);
