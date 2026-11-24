import { createServer } from "node:http";

import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { StackClient } from "../src/stack-client";

import type { AddressInfo } from "node:net";

/** What the panel stand-in saw of a request. */
interface Received {
	origin: string | undefined;
	url: string | undefined;
}

describe("StackClient", () => {
	const received: Received[] = [];
	const server = createServer((req, res) => {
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
});
