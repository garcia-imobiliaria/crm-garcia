import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, test, vi } from "vitest";

import { item } from "../src/assert";
import { parseHits, recordHit, uncoveredRoutes } from "../src/route-coverage";

import type { RoutePattern } from "../src/route-coverage";

const uuid = "123e4567-e89b-12d3-a456-426614174000";
const routes: RoutePattern[] = [
	["GET", /^me$/],
	["POST", /^login$/],
	["GET", new RegExp(`^imoveis/[0-9a-fA-F-]{36}$`)],
	["PUT", new RegExp(`^imoveis/[0-9a-fA-F-]{36}$`)],
];

describe("parseHits", () => {
	test("reads METHOD and path, dropping the /api prefix and the query string", () => {
		expect(
			parseHits(`GET /api/imoveis?limit=1\nPOST /api/login\nGET /api/imoveis/${uuid}?x=1\n`),
		).toEqual([
			{ method: "GET", path: "imoveis" },
			{ method: "POST", path: "login" },
			{ method: "GET", path: `imoveis/${uuid}` },
		]);
	});

	test("ignores blank lines and requests outside /api", () => {
		expect(parseHits("\nGET /login\nGET /site/imovel/x\nGET /api/me\n")).toEqual([
			{ method: "GET", path: "me" },
		]);
	});

	test("upper-cases the method", () => {
		expect(parseHits("get /api/me")).toEqual([{ method: "GET", path: "me" }]);
	});
});

describe("uncoveredRoutes", () => {
	test("returns every route that no recorded request matches", () => {
		const hits = parseHits(`GET /api/me\nGET /api/imoveis/${uuid}\n`);
		expect(uncoveredRoutes(routes, hits).map(([method]) => method)).toEqual(["POST", "PUT"]);
	});

	test("a route is covered only by the same method", () => {
		const hits = parseHits(`GET /api/imoveis/${uuid}\n`);
		const missing = uncoveredRoutes([["PUT", item(routes, 3)[1]]], hits);
		expect(missing).toHaveLength(1);
	});

	test("returns nothing when every route has a hit", () => {
		const hits = parseHits(
			`GET /api/me\nPOST /api/login\nGET /api/imoveis/${uuid}\nPUT /api/imoveis/${uuid}\n`,
		);
		expect(uncoveredRoutes(routes, hits)).toEqual([]);
	});

	test("a request that matches no route does not cover anything", () => {
		expect(uncoveredRoutes(routes, parseHits("GET /api/desconhecido\n"))).toHaveLength(4);
	});
});

describe("recordHit", () => {
	const directory = mkdtempSync(join(tmpdir(), "crm-hits-"));
	afterAll(() => {
		rmSync(directory, { recursive: true, force: true });
	});

	test("appends one line per request to the file named by STACK_HIT_LOG", () => {
		const log = join(directory, "hits.log");
		vi.stubEnv("STACK_HIT_LOG", log);
		recordHit("get", "/api/imoveis?limit=1");
		recordHit("POST", "/api/login");
		vi.unstubAllEnvs();
		expect(parseHits(readFileSync(log, "utf8"))).toEqual([
			{ method: "GET", path: "imoveis" },
			{ method: "POST", path: "login" },
		]);
	});

	test("does nothing when STACK_HIT_LOG is not set", () => {
		vi.stubEnv("STACK_HIT_LOG", "");
		expect(() => {
			recordHit("GET", "/api/me");
		}).not.toThrow();
		vi.unstubAllEnvs();
	});
});
