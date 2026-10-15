import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
	test: {
		name: "web",
		include: ["test/**/*.test.ts"],
	},
});
