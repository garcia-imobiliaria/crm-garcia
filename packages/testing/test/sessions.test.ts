import { describe, expect, test } from "vitest";

import { decodeSessions, encodeSessions } from "../src/sessions";

describe("sessions", () => {
	test("round-trips the cookie of each profile", () => {
		const cookies = { administrador: "a.b.c", corretor: "d.e.f" };
		expect(decodeSessions(encodeSessions(cookies))).toEqual(cookies);
	});

	test("decodes nothing from a missing or empty value", () => {
		expect(decodeSessions(undefined)).toEqual({});
		expect(decodeSessions("")).toEqual({});
	});

	test("decodes nothing from text that is not JSON", () => {
		expect(decodeSessions("not json")).toEqual({});
	});

	test("drops unknown profiles and values that are not strings", () => {
		const text = JSON.stringify({ gerente: "ok", intruso: "x", corretor: 42, financeiro: null });
		expect(decodeSessions(text)).toEqual({ gerente: "ok" });
	});
});
