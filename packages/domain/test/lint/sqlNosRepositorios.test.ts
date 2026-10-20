import path from "node:path";

import { ESLint } from "eslint";
import { expect, test } from "vitest";

const raiz = path.join(import.meta.dirname, "../..");

/** Código com SQL cru e consulta do Drizzle, como apareceria fora de um repositório. */
const CODIGO = `import type { Banco } from "@crm/database";

import type { Executor } from "../comum/tipos";

/**
 * Consulta de exemplo.
 *
 * @param executor - Conexão.
 * @param banco - Conexão.
 *
 * @returns Nada.
 */
export async function exemplo(executor: Executor, banco: Banco) {
	await executor.query("SELECT 1");
	await banco.select().from(schemaQualquer);
}
`;

/**
 * Mensagens da regra de SQL ao analisar o código num caminho do pacote.
 *
 * @param arquivo - Caminho relativo à raiz do pacote.
 *
 * @returns As mensagens de `no-restricted-syntax` sobre SQL.
 */
async function mensagensDeSql(arquivo: string) {
	// Só a regra testada, sem tipos: o programa do TypeScript leria o arquivo do disco, não o
	// texto de exemplo.
	const eslint = new ESLint({
		cwd: raiz,
		ruleFilter: ({ ruleId }) => ruleId === "no-restricted-syntax",
		overrideConfig: {
			languageOptions: { parserOptions: { project: null, projectService: false } },
		},
	});
	const [resultado] = await eslint.lintText(CODIGO, { filePath: path.join(raiz, arquivo) });
	return (resultado?.messages ?? []).filter(
		(mensagem) =>
			mensagem.ruleId === "no-restricted-syntax" && mensagem.message.includes("repositório"),
	);
}

test("serviços não consultam o banco: o SQL fica nos repositórios", async () => {
	expect(await mensagensDeSql("src/imoveis/servico.ts")).toHaveLength(2);
}, 60_000);

test("repositórios e a transação podem consultar o banco", async () => {
	expect(await mensagensDeSql("src/imoveis/repositorio.ts")).toHaveLength(0);
	expect(await mensagensDeSql("src/comum/transacao.ts")).toHaveLength(0);
}, 60_000);
