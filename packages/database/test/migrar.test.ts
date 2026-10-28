import { expect, test } from "vitest";

import { problemaDeHistorico } from "../src/migrar";

test("banco novo ou já no Drizzle segue para as migrações", () => {
	expect(problemaDeHistorico({ migracoesSql: false })).toBeNull();
});

test("banco migrado pelas migrações SQL antigas é recusado com o caminho para recriá-lo", () => {
	expect(problemaDeHistorico({ migracoesSql: true })).toMatch(
		/migrações SQL anteriores.*banco vazio.*db:migrate.*db:seed/s,
	);
});
