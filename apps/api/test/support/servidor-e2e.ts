// Mantém o ambiente de teste (schema descartável + API + painel compilado) no ar até
// SIGINT/SIGTERM. Usado pelo Playwright como webServer e para QA manual.
import { seedBaseline, StackClient, summarizeSeed } from "@crm/testing";

import { subirAmbiente } from "./ambiente";

const porta = Number(process.env.E2E_PORTA ?? "3201");
const ambiente = await subirAmbiente(porta);
if (process.env.E2E_SEED === "1") {
	const inicio = Date.now();
	const manifesto = await seedBaseline(new StackClient(ambiente.base));
	console.log(
		`Dados de exemplo criados em ${String(Date.now() - inicio)} ms:\n${summarizeSeed(manifesto)}`,
	);
}
// Os testes seguram respostas da API por este endereço (`portao.ts`).
console.log(`API de teste em ${ambiente.apiUrl}`);
console.log(`Ambiente de teste pronto em ${ambiente.base} (Ctrl+C encerra e limpa os dados).`);

let encerrando = false;

/** Encerra o ambiente uma única vez, mesmo com sinais repetidos. */
async function encerrar(): Promise<void> {
	if (encerrando) return;
	encerrando = true;
	await ambiente.encerrar();
	process.exit(0);
}

process.on("SIGINT", () => void encerrar());
process.on("SIGTERM", () => void encerrar());
