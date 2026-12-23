"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/**
 * Reports an error that an error page caught in the browser. Errors thrown on the server are
 * already reported there (`onRequestError` in instrumentation.ts); without a DSN this does nothing.
 *
 * @param erro - Error the page received.
 */
export function useRelatarErro(erro: Error): void {
	useEffect(() => {
		Sentry.captureException(erro);
	}, [erro]);
}
