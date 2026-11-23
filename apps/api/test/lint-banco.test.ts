import path from "node:path";

import { ESLint } from "eslint";
import { expect, test } from "vitest";

const raiz = path.join(import.meta.dirname, "..");

/** Controller que importa o acesso ao banco em vez de chamar o domínio. */
const CODIGO = `import pool from "@crm/domain/src/comum/pool";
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
	// Só a regra testada, sem tipos: o programa do TypeScript leria o arquivo do disco, não o
	// texto de exemplo.
	const eslint = new ESLint({
		cwd: raiz,
		ruleFilter: ({ ruleId }) => ruleId === "no-restricted-imports",
		overrideConfig: {
			languageOptions: { parserOptions: { project: null, projectService: false } },
		},
	});
	const [resultado] = await eslint.lintText(CODIGO, { filePath: path.join(raiz, arquivo) });
	return (resultado?.messages ?? []).filter(
		(mensagem) => mensagem.ruleId === "no-restricted-imports",
	);
}

test("a API não acessa o banco: controllers e rotas chamam o domínio", async () => {
	expect(await importacoesProibidas("src/controllers/imovelController.ts")).toHaveLength(2);
	expect(await importacoesProibidas("src/routes/imovelRoutes.ts")).toHaveLength(2);
}, 60_000);
