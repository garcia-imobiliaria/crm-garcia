import * as Sentry from "@sentry/nextjs";

import { opcoesDeRelato } from "./lib/relatos-erro";
import { iniciarRelatos } from "./lib/relatos-erro-sentry";

// Browser side of the error reports. Next inlines each process.env read below at build time;
// only the production deploy sets the DSN.
iniciarRelatos(
	opcoesDeRelato({
		NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
		CRM_VERSAO: process.env.CRM_VERSAO,
		VERCEL: process.env.CRM_VERCEL,
	}),
);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
