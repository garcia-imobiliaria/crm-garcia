import * as armazenamento from "../armazenamento/servico";
import { emTransacao } from "../comum/conexao";

import * as repositorio from "./repositorio";

/** Trava consultiva que impede duas exclusões simultâneas (várias instâncias ou execuções). */
const TRAVA_RETENCAO = 74192046;

/** Dias até os documentos e os dados pessoais de um envio revisado, ou de um rascunho cujo link acabou, serem apagados. */
const PRAZO_DIAS = 30;

/** Intervalo entre as verificações enquanto a API roda. */
const INTERVALO_MS = 60 * 60 * 1000;

/**
 * Exclui os documentos (linhas e arquivos) e apaga os dados pessoais de envios rejeitados e
 * aprovados (30 dias depois da revisão) e de rascunhos nunca enviados cujo link expirou ou foi
 * revogado (30 dias depois). Envios pendentes não são tocados. Uma
 * execução simultânea apenas retorna 0.
 *
 * @returns Quantos documentos foram excluídos.
 */
export async function excluirVencidos(): Promise<number> {
	const objetos = await emTransacao(async ({ banco }) => {
		if (!(await repositorio.travarRetencao(banco, TRAVA_RETENCAO))) return [];
		const excluidos = await repositorio.excluirDocumentosVencidos(banco, PRAZO_DIAS);
		await repositorio.apagarDadosVencidos(banco, PRAZO_DIAS);
		return excluidos;
	});
	// Os arquivos saem do armazenamento depois da exclusão confirmada.
	await armazenamento.soltarELimpar(objetos);
	return objetos.length;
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
			console.error("Falha na retenção de documentos do cadastro:", codigo);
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
