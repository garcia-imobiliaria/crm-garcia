import { expect, test } from "vitest";

import { camposImobzi, mapearContato } from "../scripts/imobzi/dados-completos";

test("mapeia dados de identificação, endereço, telefones e campos do Imobzi", () => {
	const contato = mapearContato({
		db_id: 1,
		fullname: "Pessoa Teste",
		private: true,
		email: "teste@example.test",
		cellphone: { number: "(83) 99999-9999" },
		fields: {
			identidade: [
				[{ field_id: "cpf", value: "123.456.789-01" }],
				[{ field_id: "nationality", value: "Brasileira" }],
			],
			address: [
				[{ field_id: "address", value: "Rua Exemplo" }],
				[{ field_id: "city", value: "João Pessoa" }],
			],
		},
	});
	expect(contato.cpf).toBe("12345678901");
	expect(contato.nacionalidade).toBe("Brasileira");
	expect(contato.endereco.cidade).toBe("João Pessoa");
	expect(contato.privado).toBe(true);
	expect(camposImobzi({ x: [[{ field_id: "rg", value: "123" }]] }).rg).toBe("123");
});
