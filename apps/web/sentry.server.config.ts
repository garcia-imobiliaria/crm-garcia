import { opcoesDeRelato } from "./lib/relatos-erro";
import { iniciarRelatos } from "./lib/relatos-erro-sentry";

// Server side of the error reports (instrumentation.ts). No DSN in this build, no reporting.
iniciarRelatos(
	opcoesDeRelato({
		NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
		CRM_VERSAO: process.env.CRM_VERSAO,
		VERCEL: process.env.CRM_VERCEL,
	}),
);
