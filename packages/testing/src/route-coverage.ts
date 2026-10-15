import { appendFileSync } from "node:fs";

/** A panel route: HTTP method and a pattern for the path below `/api`, without a leading slash. */
export type RoutePattern = readonly [method: string, pattern: RegExp];

/** One recorded request. */
export interface Hit {
	method: string;
	path: string;
}

/**
 * Parses a request log written by the stack client: one `METHOD /api/path?query` per line.
 * Requests outside `/api` (pages, assets) are not routes of the panel API and are dropped.
 *
 * @param text - Request log.
 *
 * @returns The hits, with the method upper-cased and the path below `/api` without query string.
 */
export function parseHits(text: string): Hit[] {
	const hits: Hit[] = [];
	for (const line of text.split("\n")) {
		const match = /^(\S+)\s+\/api\/([^?\s]*)/.exec(line.trim());
		if (match?.[1] !== undefined && match[2] !== undefined)
			hits.push({ method: match[1].toUpperCase(), path: match[2] });
	}
	return hits;
}

/**
 * Finds the routes that no recorded request exercised.
 *
 * @param routes - The panel's route table.
 * @param hits - Requests recorded during the stack run.
 *
 * @returns The routes with no hit of the same method on a matching path.
 */
export function uncoveredRoutes(
	routes: readonly RoutePattern[],
	hits: readonly Hit[],
): RoutePattern[] {
	return routes.filter(
		([method, pattern]) => !hits.some((hit) => hit.method === method && pattern.test(hit.path)),
	);
}

/**
 * Appends a request to the log named by `STACK_HIT_LOG`, so the end of a stack run can tell
 * which panel routes were exercised. Does nothing when the variable is not set.
 *
 * @param method - HTTP method.
 * @param path - Request path, e.g. `/api/imoveis?limit=1`.
 */
export function recordHit(method: string, path: string): void {
	const log = process.env.STACK_HIT_LOG;
	if (log === undefined || log === "") return;
	appendFileSync(log, `${method.toUpperCase()} ${path}\n`);
}
