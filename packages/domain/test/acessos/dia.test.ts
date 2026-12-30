import { expect, test } from "vitest";

import { diaEmJoaoPessoa } from "../../src/acessos/servico";

test("o dia da contagem vira à meia-noite de João Pessoa, não à de Greenwich", () => {
	expect(diaEmJoaoPessoa(new Date("2026-12-31T02:59:59Z"))).toBe("2026-12-30");
	expect(diaEmJoaoPessoa(new Date("2026-12-31T03:00:00Z"))).toBe("2026-12-31");
	expect(diaEmJoaoPessoa(new Date("2027-01-01T02:00:00Z"))).toBe("2026-12-31");
});
