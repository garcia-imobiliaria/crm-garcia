import * as Sentry from "@sentry/nextjs";

import { limparEvento, limparSpan } from "./relatos-erro";

import type { OpcoesDeRelato } from "./relatos-erro";

/**
 * Starts the error reports with the privacy settings of every runtime: no user, cookies, bodies,
 * query strings or headers collected, and every event and span cleaned by `limparEvento` and
 * `limparSpan` before it is sent. One in ten page loads and requests is traced.
 *
 * @param opcoes - Result of `opcoesDeRelato`; `null` leaves Sentry off.
 */
export function iniciarRelatos(opcoes: OpcoesDeRelato | null): void {
	if (!opcoes) return;
	Sentry.init({
		...opcoes,
		dataCollection: {
			userInfo: false,
			cookies: false,
			httpHeaders: false,
			httpBodies: [],
			urlQueryParams: false,
		},
		tracesSampleRate: 0.1,
		// Only our own addresses receive the trace headers, never ViaCEP, Google or other services.
		tracePropagationTargets: [/^\/(?!\/)/],
		beforeSend: limparEvento,
		beforeSendSpan: limparSpan,
		beforeBreadcrumb: limparEvento,
	});
}
