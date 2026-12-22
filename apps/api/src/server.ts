import { problemasDeConfiguracao } from "./configuracao";

const problemas = problemasDeConfiguracao(process.env);
if (problemas.length > 0) {
	console.error(
		`A API não pode iniciar. Corrija a configuração:\n${problemas.map((problema) => `- ${problema}`).join("\n")}`,
	);
	process.exit(1);
}

// Só depois da validação: app e pool leem o ambiente ao serem importados.
const { default: app } = await import("./app");
const { default: pool } = await import("@crm/domain/src/comum/pool");
const { iniciar: iniciarRetencao } =
	await import("@crm/domain/src/contatos/retencaoDocumentosContatos");
const { iniciar: iniciarRetencaoCadastro } = await import("@crm/domain/src/cadastro/retencao");

const PORT = process.env.PORT || 3000;
// Exclui documentos de contatos sem vínculo há 45 dias: ao iniciar e a cada hora.
const pararRetencao = iniciarRetencao();
// Exclui os documentos de envios rejeitados e de rascunhos nunca enviados após 30 dias.
const pararRetencaoCadastro = iniciarRetencaoCadastro();
const server = app.listen(PORT, () => {
	console.log(`API do CRM Imobiliário rodando na porta ${PORT}`);
});

/** Para a retenção, deixa de aceitar conexões e fecha o pool do PostgreSQL. */
function encerrar() {
	pararRetencao();
	pararRetencaoCadastro();
	server.close(async () => {
		await pool.end();
	});
}
process.on("SIGTERM", encerrar);
process.on("SIGINT", encerrar);
