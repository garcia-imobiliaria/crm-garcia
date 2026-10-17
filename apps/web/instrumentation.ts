/**
 * Runs once when the Next server starts, before it serves requests: stops the panel when the
 * production configuration is unsafe, with the problems in pt-BR.
 */
export async function register(): Promise<void> {
	if (process.env.NEXT_RUNTIME !== "nodejs") return;
	const { problemasDoPainel } = await import("./lib/configuracao");
	const problemas = problemasDoPainel(process.env);
	if (problemas.length === 0) return;
	console.error(
		`O painel não pode iniciar. Corrija a configuração:\n${problemas.map((problema) => `- ${problema}`).join("\n")}`,
	);
	process.exit(1);
}
