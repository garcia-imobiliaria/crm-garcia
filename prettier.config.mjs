/** @type {import("prettier").Config} */
export default {
	semi: true,
	tabWidth: 2,
	useTabs: true,
	printWidth: 100,
	endOfLine: "lf",
	singleQuote: false,
	trailingComma: "all",
	bracketSpacing: true,
	proseWrap: "preserve",
	arrowParens: "always",
	quoteProps: "consistent",
	overrides: [
		{
			files: ["*.json"],
			excludeFiles: ["package.json", "package-lock.json"],
			options: { tabWidth: 4, useTabs: false },
		},
	],
};
