import * as Sentry from "@sentry/nextjs";

import { limparEvento } from "./relatos-erro";

import type { OpcoesDeRelato } from "./relatos-erro";

/**
 * Starts the error reports with the privacy settings of every runtime: no user, cookies, bodies,
 * query strings or headers collected, no performance tracing, and every event cleaned by
 * `limparEvento` before it is sent.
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
		tracesSampleRate: 0,
		beforeSend: limparEvento,
		beforeBreadcrumb: limparEvento,
	});
}
