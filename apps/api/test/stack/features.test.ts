import { expect, test } from "vitest";

import { featureCatalogResponse, propertyWriteResponse } from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { como, db, ficha, novoImovel, stack } from "../support/stack";

test("catálogo autenticado, categorias distintas e cadastro persistido", async () => {
	expect((await stack.anonymous().get("/api/caracteristicas")).status).toBe(401);
	const catalogo = checked(
		await como("financeiro").get("/api/caracteristicas"),
		200,
		featureCatalogResponse,
	).dados;
	expect(catalogo).toHaveLength(85);
	expect(
		catalogo.find((caracteristica) => caracteristica.codigo === "churrasqueira_privativa")
			?.categoria,
	).toBe("imovel");
	expect(
		catalogo.find((caracteristica) => caracteristica.codigo === "churrasqueira_condominio")
			?.categoria,
	).toBe("condominio");
	const selecionadas = [
		"cozinha",
		"suite_master",
		"churrasqueira_privativa",
		"churrasqueira_condominio",
		"portaria_24h_condominio",
	];
	const imovel = await novoImovel("corretor", {
		tipo_imovel: "Casa de Condomínio",
		em_condominio: true,
		nome_condominio: "Condomínio de teste",
		caracteristicas: selecionadas,
	});
	const salvo = await ficha("financeiro", imovel.id);
	expect(salvo.em_condominio).toBe(true);
	expect(salvo.nome_condominio).toBe("Condomínio de teste");
	expect([...salvo.caracteristicas].sort()).toEqual([...selecionadas].sort());
	expect(salvo.caracteristicas_detalhes).toHaveLength(selecionadas.length);
	expect(
		(await como("financeiro").put(`/api/imoveis/${imovel.id}`, { caracteristicas: [] })).status,
	).toBe(403);
});

test("mudança de contexto não apaga características nem atualiza parcialmente", async () => {
	const selecionadas = ["suite_master", "sauna_condominio", "quadra_futebol_privativa"];
	const imovel = await novoImovel("gerente", {
		tipo_imovel: "Casa de Condomínio",
		em_condominio: true,
		caracteristicas: selecionadas,
	});
	const url = `/api/imoveis/${imovel.id}`;
	const gerente = como("gerente");
	expect((await gerente.put(url, { tipo_imovel: "casa", titulo: "Não deve mudar" })).status).toBe(
		400,
	);
	expect((await gerente.put(url, { tipo_imovel: "terreno" })).status).toBe(400);
	let salvo = await ficha("gerente", imovel.id);
	expect(salvo.em_condominio).toBe(true);
	expect(salvo.titulo).toBe(imovel.titulo);
	expect(salvo.tipo_imovel).toBe("Casa de Condomínio");
	expect([...salvo.caracteristicas].sort()).toEqual([...selecionadas].sort());
	checked(await gerente.put(url, { descricao: "Edição independente" }), 200, propertyWriteResponse);
	checked(
		await gerente.put(url, {
			em_condominio: false,
			tipo_imovel: "terreno",
			caracteristicas: ["quadra_futebol_privativa"],
		}),
		200,
		propertyWriteResponse,
	);
	salvo = await ficha("gerente", imovel.id);
	expect(salvo.em_condominio).toBe(false);
	expect(salvo.caracteristicas).toEqual(["quadra_futebol_privativa"]);
	checked(await gerente.put(url, { caracteristicas: [] }), 200, propertyWriteResponse);
	expect((await ficha("gerente", imovel.id)).caracteristicas).toEqual([]);
});

test("não infere condomínio, não duplica atributos e rejeita códigos inválidos", async () => {
	const imovel = await novoImovel("corretor", {
		tipo_imovel: "casa",
		nome_condominio: "Nome importado",
		caracteristicas: ["quadra_poliesportiva_privativa"],
		mobiliado: true,
	});
	expect(imovel.em_condominio).toBeNull();
	expect(imovel.mobiliado).toBe(true);
	for (const extra of [
		{ caracteristicas: ["inexistente"] },
		{ caracteristicas: ["cozinha", "cozinha"] },
		{ caracteristicas: ["sauna_condominio"] },
		{ caracteristicas: ["mobiliado"] },
		{ caracteristicas: "cozinha" },
		{ em_condominio: "sim" },
	])
		expect(
			(
				await como("corretor").post("/api/imoveis", {
					...buildProperty({ tipo_imovel: "casa" }),
					...extra,
				})
			).status,
			JSON.stringify(extra),
		).toBe(400);
	expect((await ficha("corretor", imovel.id)).caracteristicas).toEqual([
		"quadra_poliesportiva_privativa",
	]);
	expect((await como("gerente").delete(`/api/imoveis/${imovel.id}`)).status).toBe(204);
	const { rows } = await db.query<{ total: number }>(
		"SELECT count(*)::int AS total FROM imovel_caracteristicas WHERE imovel_id = $1",
		[imovel.id],
	);
	expect(rows[0]?.total).toBe(0);
});

test("característica desativada pode ser preservada, mas não selecionada em outro imóvel", async () => {
	const imovel = await novoImovel("corretor", {
		tipo_imovel: "casa",
		caracteristicas: ["energia_solar"],
	});
	// Altera o catálogo compartilhado: os arquivos da pilha rodam em série, e o finally restaura.
	await db.query("UPDATE caracteristicas SET ativo = FALSE WHERE codigo = 'energia_solar'");
	try {
		checked(
			await como("corretor").put(`/api/imoveis/${imovel.id}`, {
				caracteristicas: ["energia_solar", "cozinha"],
			}),
			200,
			propertyWriteResponse,
		);
		expect(
			(
				await como("corretor").post(
					"/api/imoveis",
					buildProperty({ tipo_imovel: "casa", caracteristicas: ["energia_solar"] }),
				)
			).status,
		).toBe(400);
	} finally {
		await db.query("UPDATE caracteristicas SET ativo = TRUE WHERE codigo = 'energia_solar'");
	}
});

test("tipos do catálogo somam os de base aos cadastrados, sem repetir", async () => {
	const tipo = `Galpão ${faker.string.alpha(8)}`;
	await novoImovel("gerente", { tipo_imovel: tipo });
	await novoImovel("gerente", { tipo_imovel: tipo });
	const { tipos } = checked(
		await como("corretor").get("/api/caracteristicas"),
		200,
		featureCatalogResponse,
	);
	const valores = tipos.map((opcao) => opcao.valor);
	expect(valores.filter((valor) => valor === tipo)).toHaveLength(1);
	expect(valores).toContain("casa");
	expect(new Set(valores).size).toBe(valores.length);
});
