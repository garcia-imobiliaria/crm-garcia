import { expect, test } from "vitest";
import { mapearContato, camposImobzi } from "../scripts/imobzi/dados-completos";
test("mapeia dados de identificação, endereço, telefones e campos do Imobzi", () => {
	const c = mapearContato({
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
	expect(c.cpf).toBe("12345678901");
	expect(c.nacionalidade).toBe("Brasileira");
	expect(c.endereco.cidade).toBe("João Pessoa");
	expect(c.privado).toBe(true);
	expect(camposImobzi({ x: [[{ field_id: "rg", value: "123" }]] }).rg).toBe("123");
});
