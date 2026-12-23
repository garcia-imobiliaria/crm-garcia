import { expect, test } from "vitest";

import { situacaoDaConta } from "../lib/perfis";

test("a situação mostra o convite pendente, e a conta inativa antes de tudo", () => {
	expect(situacaoDaConta({ ativo: true, convite_pendente: false })).toBe("Ativo");
	expect(situacaoDaConta({ ativo: true, convite_pendente: true })).toBe("Convite pendente");
	expect(situacaoDaConta({ ativo: false, convite_pendente: true })).toBe("Inativo");
});
