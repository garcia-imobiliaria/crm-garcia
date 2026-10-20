import { emTransacao } from "../comum/conexao";

import * as repositorio from "./repositorio";

/** Trava consultiva que impede duas exclusões simultâneas (várias instâncias ou execuções). */
const TRAVA_RETENCAO = 74192045;

/** Dias sem vínculo com imóvel até o documento ser excluído. */
const PRAZO_DIAS = 45;

/** Intervalo entre as verificações enquanto a API roda. */
const INTERVALO_MS = 60 * 60 * 1000;

/**
 * Exclui os documentos de contatos sem vínculo com imóvel há 45 dias ou mais e registra cada
 * exclusão no histórico do contato. Uma execução simultânea apenas retorna 0.
 *
 * @returns Quantos documentos foram excluídos.
 */
export async function excluirVencidos(): Promise<number> {
	return emTransacao(async ({ banco }) => {
		if (!(await repositorio.travarRetencao(banco, TRAVA_RETENCAO))) return 0;
		return (await repositorio.excluirDocumentosVencidos(banco, PRAZO_DIAS)).length;
	});
}

/**
 * Verifica os documentos vencidos ao iniciar e a cada hora. Uma falha é registrada no log sem
 * derrubar a API; a verificação seguinte tenta de novo.
 *
 * @returns Função que interrompe as verificações.
 */
export function iniciar(): () => void {
	let rodando = false;
	const executar = async () => {
		if (rodando) return;
		rodando = true;
		try {
			await excluirVencidos();
		} catch (erro) {
			const detalhes = typeof erro === "object" && erro !== null ? erro : {};
			const codigo =
				"code" in detalhes ? detalhes.code
				: "name" in detalhes ? detalhes.name
				: "desconhecido";
			console.error("Falha na retenção de documentos:", codigo);
		} finally {
			rodando = false;
		}
	};
	void executar();
	const timer = setInterval(() => void executar(), INTERVALO_MS);
	timer.unref();
	return () => {
		clearInterval(timer);
	};
}
