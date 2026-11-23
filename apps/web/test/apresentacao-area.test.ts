import { expect, test } from "vitest";

import { fonteMedida, iconeMedida, pontaNorte } from "../lib/apresentacao-area";

test("fundo da medida diminui com a fonte e acompanha o texto", () => {
	const largura = (svg: string) => Number(/<rect[^>]*width="([\d.]+)"/.exec(svg)?.[1]);
	expect(largura(iconeMedida("50 m", 6, 0))).toBeLessThan(largura(iconeMedida("50 m", 12, 0)));
	expect(largura(iconeMedida("5 m", 12, 0))).toBeLessThan(largura(iconeMedida("1500 m", 12, 0)));
	expect(largura(iconeMedida("50 m", 6, 0))).toBeLessThan(25);
});
test("balão aponta ao vértice mais ao norte independente da ordem", () => {
	const pontos: [number, number][] = [
		[-35, -7],
		[-34.9, -6.9],
		[-34.8, -7.1],
	];
	expect(pontaNorte(pontos)).toEqual({ lng: -34.9, lat: -6.9 });
	expect(pontaNorte([...pontos].reverse())).toEqual({ lng: -34.9, lat: -6.9 });
});

test("medidas aumentam mais quinze por cento em cada zoom", () => {
	for (const zoom of [10, 16, 20])
		expect(fonteMedida(zoom)).toBeCloseTo(Math.min(12, Math.max(6, zoom - 8)) * 1.21 * 1.15);
});

test("fundo preto tem opacidade de 75%", () => {
	expect(iconeMedida("50 m", 12, 0)).toContain('fill-opacity="0.75"');
});
