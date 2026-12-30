import { expect, test } from "vitest";

import {
	galleryResponse,
	olxBlockedResponse,
	olxFeedResponse,
	propertyWriteResponse,
} from "@crm/shared";
import { checked, faker, png, presente, rawData } from "@crm/testing";

import { como, db, novoImovel, stack } from "../support/stack";

test("Grupo OLX: conferência privada, seleção e download bloqueado sem requisitos", async () => {
	const caminho = "/api/integracoes/grupo-olx";
	expect((await stack.anonymous().get(caminho)).status).toBe(401);
	for (const perfil of ["corretor", "marketing", "financeiro"] as const)
		expect((await como(perfil).get(caminho)).status).toBe(403);
	const segredo = `SEGREDO_OLX_TESTE_${faker.string.alpha(10)}`;
	const imovel = await novoImovel("gerente", {
		publicar_portais: true,
		titulo: "Imóvel para conferir no portal",
		dados_complementares: { observacoes_internas: segredo },
	});
	const conferencia = await como("gerente").get(caminho);
	const feed = checked(conferencia, 200, olxFeedResponse).dados;
	expect(rawData(conferencia)).not.toHaveProperty("xml");
	const selecionado = presente(
		feed.imoveis.find((item) => item.id === imovel.id),
		"imóvel selecionado",
	);
	expect(selecionado.erros.some((erro) => erro.includes("cinco fotos"))).toBe(true);
	expect(conferencia.text).not.toContain(segredo);
	checked(
		await como("gerente").put(`/api/imoveis/${imovel.id}`, { publicar_portais: false }),
		200,
		propertyWriteResponse,
	);
	expect(
		checked(await como("gerente").get(caminho), 200, olxFeedResponse).dados.imoveis.some(
			(item) => item.id === imovel.id,
		),
	).toBe(false);

	// A exportação exige que todos os selecionados estejam prontos: tira os demais da seleção
	// (os arquivos da pilha rodam em série) e restaura no finally.
	const { rows } = await db.query<{ id: string }>("SELECT id FROM imoveis WHERE publicar_portais");
	const preferencias = rows.map((linha) => linha.id);
	try {
		await db.query("UPDATE imoveis SET publicar_portais = FALSE WHERE publicar_portais");
		const pronto = await novoImovel("gerente", {
			tipo_imovel: "casa",
			publicar_portais: true,
			numero: "100",
			area_util: 80,
			banheiros: 2,
			quartos: 2,
			finalidade: "venda_aluguel",
			valor_aluguel: 2000,
			descricao: "Imóvel com espaços amplos, iluminados, e boa localização para morar.",
			fotos: Array.from(
				{ length: 5 },
				(_, numero) => `https://fotos.example.com/olx-${String(numero)}.jpg`,
			),
		});
		const arquivo = checked(
			await como("gerente").get(`${caminho}?exportar=1`),
			200,
			olxFeedResponse,
		).dados;
		expect(arquivo.exportavel).toBe(true);
		const xml = presente(arquivo.xml, "xml");
		expect(xml).toMatch(/<TransactionType>Sale\/Rent<\/TransactionType>/);
		expect(xml).toContain(pronto.codigo_referencia);
		expect(xml).not.toContain(segredo);
	} finally {
		await db.query("UPDATE imoveis SET publicar_portais = FALSE WHERE publicar_portais");
		if (preferencias.length)
			await db.query("UPDATE imoveis SET publicar_portais = TRUE WHERE id = ANY($1::uuid[])", [
				preferencias,
			]);
	}
});

/** Token do feed que a pilha de teste configura (`global-stack.ts`). */
const TOKEN = "token-do-feed-de-teste-com-mais-de-32-caracteres";

const feedPublico = (token?: string) =>
	stack
		.anonymous()
		.get(`/site/integracoes/grupo-olx.xml${token === undefined ? "" : `?token=${token}`}`);

const conferir = async () =>
	checked(await como("gerente").get("/api/integracoes/grupo-olx"), 200, olxFeedResponse).dados;

test("o portal lê pelo endereço do site só os anúncios prontos, com fotos JPEG públicas", async () => {
	const { rows } = await db.query<{ id: string }>("SELECT id FROM imoveis WHERE publicar_portais");
	try {
		await db.query("UPDATE imoveis SET publicar_portais = FALSE WHERE publicar_portais");
		for (const token of [undefined, "", "errado", `${TOKEN}x`]) {
			const recusado = await feedPublico(token);
			expect(recusado.status).toBe(404);
			expect(recusado.text).toBe("");
		}
		// Nada selecionado: indisponível, nunca uma lista vazia que tiraria os anúncios do ar.
		expect((await conferir()).ligado).toBe(true);
		const antes = Date.now();
		const vazio = await feedPublico(TOKEN);
		expect(vazio.status).toBe(503);
		expect(vazio.text).not.toContain("ListingDataFeed");
		const semAnuncios = presente((await conferir()).ultima_leitura ?? undefined, "leitura");
		expect(semAnuncios.anuncios).toBe(0);
		expect(Date.parse(semAnuncios.lido_em)).toBeGreaterThanOrEqual(antes - 1000);
		checked(
			await como("administrador").get("/api/integracoes/grupo-olx?exportar=1"),
			422,
			olxBlockedResponse,
		);

		const incompleto = await novoImovel("gerente", { publicar_portais: true });
		expect((await feedPublico(TOKEN)).status).toBe(503);
		const pronto = await novoImovel("gerente", {
			tipo_imovel: "casa",
			// Fora do site: a foto fica pública por causa do portal.
			publicado_site: false,
			publicar_portais: true,
			numero: "100",
			area_util: 80,
			banheiros: 2,
			quartos: 2,
			finalidade: "venda",
			descricao: "Imóvel com espaços amplos, iluminados, e boa localização para morar.",
		});
		const gerente = como("gerente");
		for (let cor = 0; cor < 5; cor += 1)
			checked(
				await gerente.upload(
					`/api/imoveis/${pronto.id}/fotos`,
					png({ width: 640, height: 480, rgb: [cor * 40, 120, 160] }),
					"image/png",
				),
				201,
				galleryResponse,
			);

		const lido = await feedPublico(TOKEN);
		expect(lido.status).toBe(200);
		expect(lido.headers.get("content-type")).toMatch(/^application\/xml/);
		expect(lido.headers.get("cache-control")).toBe("no-store");
		expect(lido.text).toContain(pronto.codigo_referencia);
		expect(lido.text).not.toContain(incompleto.codigo_referencia);
		const leitura = presente((await conferir()).ultima_leitura ?? undefined, "leitura");
		expect(leitura.anuncios).toBe(1);
		// Quem não tem o token não conta como leitura do portal.
		await feedPublico("errado");
		expect((await conferir()).ultima_leitura).toEqual(leitura);
		const fotos = [
			...lido.text.matchAll(
				/>https:\/\/site\.teste\.example(\/site\/fotos\/[0-9a-f-]{36}\.jpg)<\/Item>/g,
			),
		].map((achada) => presente(achada[1], "caminho da foto"));
		expect(new Set(fotos).size).toBe(5);
		const caminho = presente(fotos[0], "primeira foto");
		const foto = await stack.anonymous().get(caminho);
		expect(foto.status).toBe(200);
		expect(foto.headers.get("content-type")).toBe("image/jpeg");
		expect([...foto.bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);

		// Sai do portal: a foto deixa de ser pública.
		checked(
			await gerente.put(`/api/imoveis/${pronto.id}`, { publicar_portais: false }),
			200,
			propertyWriteResponse,
		);
		expect((await stack.anonymous().get(caminho)).status).toBe(404);
	} finally {
		await db.query("UPDATE imoveis SET publicar_portais = FALSE WHERE publicar_portais");
		if (rows.length)
			await db.query("UPDATE imoveis SET publicar_portais = TRUE WHERE id = ANY($1::uuid[])", [
				rows.map((linha) => linha.id),
			]);
	}
});
