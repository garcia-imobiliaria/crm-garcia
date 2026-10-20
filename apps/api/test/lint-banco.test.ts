import path from "node:path";

import { ESLint } from "eslint";
import { expect, test } from "vitest";

const raiz = path.join(import.meta.dirname, "..");

/** Controller que importa o acesso ao banco em vez de chamar o domínio. */
const CODIGO = `import pool from "@crm/domain/comum/pool";
import { criarBanco } from "@crm/database";

export const consultas = [pool, criarBanco];
`;

/**
 * Mensagens de `no-restricted-imports` ao analisar o código num caminho da API.
 *
 * @param arquivo - Caminho relativo à raiz da API.
 *
 * @returns As mensagens da regra.
 */
async function importacoesProibidas(arquivo: string) {
	const eslint = new ESLint({ cwd: raiz });
	const [resultado] = await eslint.lintText(CODIGO, { filePath: path.join(raiz, arquivo) });
	return (resultado?.messages ?? []).filter(
		(mensagem) => mensagem.ruleId === "no-restricted-imports",
	);
}

test("a API não acessa o banco: controllers e rotas chamam o domínio", async () => {
	expect(await importacoesProibidas("src/controllers/imovelController.ts")).toHaveLength(2);
	expect(await importacoesProibidas("src/routes/imovelRoutes.ts")).toHaveLength(2);
}, 60_000);
