import { defineConfig } from "drizzle-kit";

import { configuracaoConexao } from "./src/conexao";

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/schema/index.ts",
	out: "./migrations",
	dbCredentials: configuracaoConexao(process.env),
	strict: true,
	verbose: true,
});
