import transacao from "../comum/transacao";

/** Trava consultiva que impede duas exclusões simultâneas (várias instâncias ou execuções). */
const TRAVA_RETENCAO = 74192045;

/** Intervalo entre as verificações enquanto a API roda. */
const INTERVALO_MS = 60 * 60 * 1000;

/**
 * Exclui os documentos de contatos sem vínculo com imóvel há 45 dias ou mais e registra cada
 * exclusão no histórico do contato. Uma execução simultânea apenas retorna 0.
 *
 * @returns Quantos documentos foram excluídos.
 */
export async function excluirVencidos(): Promise<number> {
	return transacao(async (cliente) => {
		const trava = await cliente.query<{ ok: boolean }>("SELECT pg_try_advisory_xact_lock($1) ok", [
			TRAVA_RETENCAO,
		]);
		if (!trava.rows[0]?.ok) return 0;
		// Serializa a exclusão com novas associações: um vínculo gravado agora suspende o prazo.
		await cliente.query("LOCK TABLE contato_imoveis, imovel_proprietarios, imoveis IN SHARE MODE");
		const resultado = await cliente.query<{ id: string; contato_id: string }>(
			"DELETE FROM contato_documentos WHERE sem_vinculo_desde<=now()-interval '45 days' AND NOT contato_tem_vinculo(contato_id) RETURNING id,contato_id",
		);
		for (const documento of resultado.rows)
			await cliente.query("INSERT INTO contato_historico(contato_id,texto) VALUES($1,$2)", [
				documento.contato_id,
				`Documento excluído automaticamente após 45 dias sem vínculo: ${documento.id}`,
			]);
		return resultado.rows.length;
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
