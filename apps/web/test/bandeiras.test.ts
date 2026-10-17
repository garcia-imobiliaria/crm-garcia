import { expect, test } from "vitest";

import { bandeiraSvg } from "../lib/bandeiras";
import { PAISES_TELEFONE } from "../lib/contato";

test("toda opção de país do telefone tem bandeira SVG", () => {
	for (const pais of PAISES_TELEFONE)
		expect(bandeiraSvg(`${pais.iso}.svg`), pais.iso).toMatch(/^<svg/);
});

test("só nomes ISO em maiúsculas com .svg; o resto não existe", () => {
	for (const nome of ["br.svg", "BR", "BR.png", "../BR.svg", "ZZ.svg", "toString.svg", "BRA.svg"])
		expect(bandeiraSvg(nome), nome).toBeNull();
});
