import { expect, test } from "vitest";

import { iconeMedida, pontaNorte } from "../lib/apresentacao-area";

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
