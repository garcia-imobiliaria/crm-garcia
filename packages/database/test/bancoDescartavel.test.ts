import { expect, test } from "vitest";

import { nomeBancoDescartavel, validarNomeDescartavel } from "../src/bancoDescartavel";

test("o nome do banco descartável é único e reconhecível", () => {
	const nome = nomeBancoDescartavel();
	expect(nome).toMatch(/^crm_teste_[a-f0-9]{16}$/);
	expect(nomeBancoDescartavel()).not.toBe(nome);
});

test("só apaga bancos com o nome de teste, nunca o banco de desenvolvimento ou um nome forjado", () => {
	expect(() => {
		validarNomeDescartavel("crm_teste_0123456789abcdef");
	}).not.toThrow();
	for (const nome of ["crm_imobiliario", "crm_teste_0123", "crm_teste_0123456789abcdef; DROP"])
		expect(() => {
			validarNomeDescartavel(nome);
		}).toThrow(/descartável/);
});
