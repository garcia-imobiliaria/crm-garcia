import { afterEach, expect, test, vi } from "vitest";

import { limitePorMinuto } from "../../src/enderecos/limite";

afterEach(() => {
	vi.useRealTimers();
});

test("aceita o máximo de consultas por minuto e recusa a seguinte", () => {
	const consultar = limitePorMinuto(2);
	expect([consultar("ana"), consultar("ana"), consultar("ana")]).toEqual([true, true, false]);
});

test("cada usuário tem a sua janela", () => {
	const consultar = limitePorMinuto(1);
	expect([consultar("ana"), consultar("bia"), consultar("ana")]).toEqual([true, true, false]);
});

test("a janela recomeça depois de um minuto", () => {
	vi.useFakeTimers();
	const consultar = limitePorMinuto(1);
	expect(consultar("ana")).toBe(true);
	vi.advanceTimersByTime(59999);
	expect(consultar("ana")).toBe(false);
	vi.advanceTimersByTime(1);
	expect(consultar("ana")).toBe(true);
});
