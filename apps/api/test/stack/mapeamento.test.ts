import { expect, test } from "vitest";

import { como, db, novoImovel } from "../support/stack";

test("protege áreas privadas, conserva vínculos e não duplica versões idênticas", async () => {
	const dono = como("corretor"),
		gerente = como("gerente"),
		admin = como("administrador");
	const area = {
		id: crypto.randomUUID(),
		versao: 0,
		nome: "Terreno de teste",
		cor: "#287244",
		pasta: "Casas",
		opacidade: 35,
		compartilhada: false,
		pontos: [
			[-35, -7],
			[-35.01, -7],
			[-35, -7.01],
		],
	};
	const rota = "/api/mapeamento",
		links = rota + "/" + area.id + "/imoveis";
	expect((await dono.post(rota, area)).status).toBe(200);
	expect(JSON.stringify((await gerente.get(rota)).json)).toContain(area.id);
	expect(JSON.stringify((await admin.get(rota)).json)).toContain(area.id);
	expect((await como("marketing").get(rota)).status).toBe(403);
	expect((await como("financeiro").get(rota)).status).toBe(403);
	const casa = await novoImovel("corretor");
	expect((await dono.put(links, { imovel: casa.id, incluir: true })).status).toBe(204);
	expect((await gerente.post(rota, { ...area, versao: 1, nome: "Outro" })).status).toBe(409);
	expect((await dono.post(rota, { ...area, versao: 1 })).status).toBe(200);
	expect((await dono.post(rota, { ...area, versao: 1, compartilhada: true })).status).toBe(200);
	expect(JSON.stringify((await gerente.get(rota)).json)).toContain(area.id);
	expect(JSON.stringify((await dono.get(links)).json)).toContain(casa.id);
	expect((await dono.get(rota + "/" + area.id + "/historico")).status).toBe(200);
	expect((await dono.post(rota, { ...area, versao: 1, nome: "Atrasada" })).status).toBe(409);
});

test("pins e limite mensal do Street View", async () => {
	const gerente = como("gerente"),
		admin = como("administrador"),
		rota = "/api/mapeamento/street-view";
	expect(
		(await gerente.post("/api/mapeamento/pins", { nome: "Referência", ponto: [-34, -7] })).status,
	).toBe(201);
	expect((await gerente.get("/api/mapeamento/pins")).status).toBe(200);
	expect((await gerente.get(rota)).status).toBe(403);
	await db.query(
		"insert into consumo_street_view(mes,eventos) values (to_char(current_timestamp at time zone 'America/Los_Angeles','YYYY-MM'),3999) on conflict(mes) do update set eventos=3999",
	);
	expect((await gerente.post(rota, {})).status).toBe(200);
	expect((await admin.get(rota)).json).toMatchObject({ eventos: 4000, avisos: [4000] });
	await db.query(
		"update consumo_street_view set eventos=4999 where mes=to_char(current_timestamp at time zone 'America/Los_Angeles','YYYY-MM')",
	);
	const ultimas = await Promise.all([gerente.post(rota, {}), admin.post(rota, {})]);
	expect(ultimas.map((r) => r.status).sort()).toEqual([200, 429]);
	expect((await admin.get(rota)).json).toMatchObject({
		eventos: 5000,
		avisos: [4000, 4100, 4200, 4300, 4400, 4500, 4600, 4700, 4800, 4900, 5000],
	});
});
