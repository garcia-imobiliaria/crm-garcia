// Mantém o ambiente de teste (schema descartável + API + painel compilado) no ar até
// SIGINT/SIGTERM. Usado pelo Playwright como webServer e para QA manual.
import { subirAmbiente } from "./ambiente";

const porta = Number(process.env.E2E_PORTA ?? "3201");
const ambiente = await subirAmbiente(porta);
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
