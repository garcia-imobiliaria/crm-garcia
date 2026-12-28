import { createServer } from "node:http";

import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { NOME_COOKIE, StackClient } from "../src/stack-client";

import type { AddressInfo } from "node:net";

/** What the panel stand-in saw of a request. */
interface Received {
	origin: string | undefined;
	url: string | undefined;
}

describe("StackClient", () => {
	const received: Received[] = [];
	const forwardedFor: unknown[] = [];
	const server = createServer((req, res) => {
		forwardedFor.push(req.headers["x-forwarded-for"]);
		res.setHeader("Set-Cookie", `${NOME_COOKIE}=abc; Path=/`);
		received.push({ origin: req.headers.origin, url: req.url });
		res.end("{}");
	});
	let origin = "";

	beforeAll(async () => {
		await new Promise<void>((resolve) => {
			server.listen(0, "127.0.0.1", resolve);
		});
		origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
	});

	afterAll(() => {
		server.close();
	});

	test.each(["", "/"])(
		"sends the exact origin and path for an address ending in '%s'",
		async (end) => {
			received.length = 0;
			await new StackClient(`${origin}${end}`).anonymous().post("/api/login", {});
			expect(received).toEqual([{ origin, url: "/api/login" }]);
		},
	);

	test("logs in from the given address, so the login limiter counts it apart", async () => {
		forwardedFor.length = 0;
		const client = new StackClient(origin);
		await client.login("a@teste.example", "senha", "198.18.0.7");
		await client.login("a@teste.example", "senha");
		expect(forwardedFor).toEqual(["198.18.0.7", undefined]);
	});
});
