import * as Sentry from "@sentry/nextjs";

/**
 * Runs once when the Next server starts, before it serves requests: stops the panel when the
 * production configuration is unsafe, with the problems in pt-BR, then starts the error reports
 * (`sentry.server.config.ts`).
 */
export async function register(): Promise<void> {
	if (process.env.NEXT_RUNTIME !== "nodejs") return;
	const { problemasDoPainel } = await import("./lib/configuracao");
	const problemas = problemasDoPainel(process.env);
	if (problemas.length > 0) {
		console.error(
			`O painel não pode iniciar. Corrija a configuração:\n${problemas.map((problema) => `- ${problema}`).join("\n")}`,
		);
		process.exit(1);
	}
	await import("./sentry.server.config");
}

/** Reports errors thrown while rendering or in route handlers on the server. */
export const onRequestError = Sentry.captureRequestError;
