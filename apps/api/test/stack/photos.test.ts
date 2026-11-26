import fs from "node:fs";
import path from "node:path";

import { expect, test } from "vitest";

import {
	archiveDetailResponse,
	closingResponse,
	createdIdResponse,
	failureEnvelope,
	galleryResponse,
} from "@crm/shared";
import { checked, faker, item, png } from "@crm/testing";

import { como, db, ficha, novaConta, novoImovel, pastaUploads, stack } from "../support/stack";

import type { Session } from "@crm/testing";

test("fotos: título, reordenação, exclusão em lote e acesso", async () => {
	const imovel = await novoImovel("corretor", {
		fotos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
	});
	const fotos = (await ficha("corretor", imovel.id)).fotos;
	expect(fotos.map((foto) => [foto.url, foto.armazenada])).toEqual([
		["https://example.com/1.jpg", false],
		["https://example.com/2.jpg", false],
		["https://example.com/3.jpg", false],
	]);
	const url = `/api/imoveis/${imovel.id}/fotos`;
	const corretor = como("corretor");
	expect(
		(await como("financeiro").put(`${url}/${item(fotos).id}`, { titulo: "Não pode" })).status,
	).toBe(403);
	checked(
		await corretor.put(`${url}/${item(fotos).id}`, { titulo: "Sala de estar" }),
		200,
		galleryResponse,
	);
	checked(
		await corretor.put(`${url}/ordem`, {
			ids: [item(fotos, 2).id, item(fotos).id, item(fotos, 1).id],
		}),
		200,
		galleryResponse,
	);
	expect(item((await ficha("corretor", imovel.id)).fotos, 1).titulo).toBe("Sala de estar");

	const outro = await novoImovel("gerente", { fotos: ["https://example.com/outra.jpg"] });
	const outra = item((await ficha("gerente", outro.id)).fotos);
	expect((await corretor.post(`${url}/remover`, { ids: [item(fotos).id, outra.id] })).status).toBe(
		409,
	);
	checked(
		await corretor.post(`${url}/remover`, { ids: [item(fotos, 2).id, item(fotos).id] }),
		200,
		galleryResponse,
	);
	const restantes = (await ficha("corretor", imovel.id)).fotos;
	expect(restantes).toHaveLength(1);
	expect(item(restantes).ordem).toBe(0);
	expect(item(restantes).is_capa).toBe(true);
	checked(
		await como("marketing").post(`${url}/remover`, { ids: [item(fotos, 1).id] }),
		200,
		galleryResponse,
	);
	expect((await ficha("corretor", imovel.id)).fotos).toHaveLength(0);
});

test("galeria local: permissões, upload, capa, ordem, remoção e conflitos", async () => {
	const imagem = png();
	const imovel = await novoImovel("corretor");
	const galeria = `/api/imoveis/${imovel.id}/fotos`;
	const enviar = (sessao: Session, body = imagem, tipo = "image/png") =>
		sessao.upload(galeria, body, tipo);
	const corretor = como("corretor");
	expect((await enviar(stack.anonymous())).status).toBe(401);
	expect((await enviar(como("financeiro"))).status).toBe(403);
	expect((await enviar(corretor, new TextEncoder().encode("não é imagem"))).status).toBe(400);

	let fotos = checked(await enviar(corretor), 201, galleryResponse).dados;
	const url = item(fotos).url;
	expect(url).toMatch(/^\/api\/fotos\/[0-9a-f-]{36}$/);
	expect(item(fotos).armazenada).toBe(true);
	const objetoId = path.basename(url);
	const gravada = path.join(pastaUploads, "local", objetoId);
	expect(item(fotos).is_capa).toBe(true);
	expect(fs.existsSync(gravada)).toBe(true);
	expect((await stack.anonymous().get(url)).status).toBe(401);
	const leitura = await corretor.get(url);
	expect(leitura.status).toBe(200);
	expect(leitura.headers.get("content-type")).toBe("image/png");
	expect(leitura.headers.get("cache-control")).toBe("private, max-age=86400");
	expect(leitura.bytes).toEqual(imagem);
	const { sessao: alheio } = await novaConta("corretor");
	expect((await alheio.get(url)).status).toBe(404);

	fotos = checked(await enviar(como("gerente")), 201, galleryResponse).dados;
	const ids = fotos.map((foto) => foto.id).reverse();
	const ordenada = checked(
		await corretor.put(`${galeria}/ordem`, { ids }),
		200,
		galleryResponse,
	).dados;
	expect(item(ordenada).id).toBe(item(ids));
	expect(item(ordenada).is_capa).toBe(true);
	expect((await corretor.put(`${galeria}/ordem`, { ids: [ids[0], ids[0]] })).status).toBe(400);
	expect((await corretor.put(`${galeria}/ordem`, { ids: [ids[0]] })).status).toBe(409);
	const outro = await novoImovel("gerente");
	expect((await corretor.put(`/api/imoveis/${outro.id}/fotos/ordem`, { ids: [] })).status).toBe(
		403,
	);

	const restante = checked(
		await corretor.delete(`${galeria}/${item(fotos).id}`),
		200,
		galleryResponse,
	).dados;
	expect(restante).toHaveLength(1);
	expect(item(restante).is_capa).toBe(true);
	expect(fs.existsSync(gravada)).toBe(false);
	expect((await db.query("SELECT 1 FROM objetos WHERE id = $1", [objetoId])).rows).toHaveLength(0);
	expect((await corretor.get(url)).status).toBe(404);
	expect((await como("gerente").delete(`/api/imoveis/${outro.id}/fotos/${item(ids)}`)).status).toBe(
		404,
	);
});

test("galeria: limite de 60 fotos, foto ou imóvel inexistente e título inválido", async () => {
	const corretor = como("corretor");
	const cheio = await novoImovel("corretor", {
		fotos: Array.from({ length: 60 }, (_, numero) => `https://example.com/${String(numero)}.jpg`),
	});
	const limite = await corretor.upload(`/api/imoveis/${cheio.id}/fotos`, png(), "image/png");
	expect(checked(limite, 409, failureEnvelope).mensagem).toContain("60 fotos");
	const fotoAlheia = item((await ficha("corretor", cheio.id)).fotos).id;
	const imovel = await novoImovel("corretor");
	const galeria = `/api/imoveis/${imovel.id}/fotos`;
	checked(
		await corretor.put(`${galeria}/${fotoAlheia}`, { titulo: "Outra" }),
		404,
		failureEnvelope,
	);
	checked(
		await corretor.put(`/api/imoveis/${faker.string.uuid()}/fotos/${fotoAlheia}`, {
			titulo: "Sem imóvel",
		}),
		404,
		failureEnvelope,
	);
	checked(
		await corretor.put(`${galeria}/${fotoAlheia}`, { titulo: "x".repeat(161) }),
		400,
		failureEnvelope,
	);
	checked(await corretor.delete(`${galeria}/${fotoAlheia}`), 404, failureEnvelope);
});

test("foto acima de 2560 px é guardada como JPEG de 2560 px", async () => {
	const imovel = await novoImovel("corretor");
	const fotos = checked(
		await como("corretor").upload(
			`/api/imoveis/${imovel.id}/fotos`,
			png({ width: 4000, height: 3000 }),
			"image/png",
		),
		201,
		galleryResponse,
	).dados;
	const leitura = await como("corretor").get(item(fotos).url);
	expect(leitura.headers.get("content-type")).toBe("image/jpeg");
	expect(await new Bun.Image(leitura.bytes).metadata()).toMatchObject({
		width: 2560,
		height: 1920,
		format: "jpeg",
	});
});

test("imagem grande corrompida é recusada com 400 e não deixa objeto", async () => {
	const imovel = await novoImovel("corretor");
	const corrompida = png({ width: 4000, height: 3000 });
	// Cabeçalho PNG válido (passa pela assinatura); os dados comprimidos viram lixo.
	corrompida.fill(7, 60, corrompida.length - 12);
	const contar = async () =>
		(await db.query<{ n: number }>("SELECT count(*)::int AS n FROM objetos")).rows[0]?.n ?? 0;
	const antes = await contar();
	checked(
		await como("corretor").upload(`/api/imoveis/${imovel.id}/fotos`, corrompida, "image/png"),
		400,
		failureEnvelope,
	);
	expect(await contar()).toBe(antes);
});

test("a foto do fechamento fica no Arquivo depois de sair da galeria", async () => {
	const gerente = como("gerente");
	const imovel = await novoImovel("gerente", { finalidade: "venda" });
	const galeria = `/api/imoveis/${imovel.id}/fotos`;
	const foto = item(
		checked(await gerente.upload(galeria, png(), "image/png"), 201, galleryResponse).dados,
	);
	const { atualizado_em } = await ficha("gerente", imovel.id);
	const { evento_id: eventoId } = checked(
		await gerente.post(`/api/imoveis/${imovel.id}/fechamento`, {
			modalidade: "venda",
			data_evento: "2026-01-20",
			valor: 300000,
			atualizado_em,
		}),
		201,
		closingResponse,
	);
	const detalhe = await gerente.get(`/api/arquivo/${eventoId}`);
	const evento = checked(detalhe, 200, archiveDetailResponse).dados;
	expect(
		evento.fotos.map(({ url, armazenada, is_capa }) => ({ url, armazenada, is_capa })),
	).toEqual([{ url: foto.url, armazenada: true, is_capa: true }]);
	expect(JSON.parse(detalhe.text)).not.toHaveProperty(["dados", "dados", "fotos"]);

	checked(await gerente.delete(`${galeria}/${foto.id}`), 200, galleryResponse);
	const objetoId = path.basename(foto.url);
	expect(fs.existsSync(path.join(pastaUploads, "local", objetoId))).toBe(true);
	expect((await gerente.get(foto.url)).status).toBe(200);
	expect((await como("corretor").get(foto.url)).status).toBe(404);
});

test("registro do Arquivo com links e reabertura sem imóvel copiam as fotos", async () => {
	const corretor = como("corretor");
	const { id } = checked(
		await corretor.post("/api/arquivo", {
			data_evento: "2025-06-01",
			origem: "concorrente",
			dados: {
				titulo: "Casa vendida pela concorrência",
				tipo_imovel: "casa",
				finalidade: "venda",
				valor_venda: 400000,
				logradouro: "Rua do Arquivo",
				bairro: "Centro",
				cidade: "João Pessoa",
				estado: "PB",
				cep: "58010000",
				fotos: ["https://example.com/a.jpg", "https://example.com/b.jpg"],
			},
		}),
		201,
		createdIdResponse,
	).dados;
	const evento = checked(
		await corretor.get(`/api/arquivo/${id}`),
		200,
		archiveDetailResponse,
	).dados;
	expect(evento.fotos.map(({ url, armazenada, is_capa }) => [url, armazenada, is_capa])).toEqual([
		["https://example.com/a.jpg", false, true],
		["https://example.com/b.jpg", false, false],
	]);
	const reaberto = checked(
		await corretor.post(`/api/arquivo/${id}/reabrir`, {
			dados: {
				titulo: "Casa reaberta",
				tipo_imovel: "casa",
				finalidade: "venda",
				valor_venda: 410000,
				logradouro: "Rua do Arquivo",
				bairro: "Centro",
				cidade: "João Pessoa",
				estado: "PB",
				cep: "58010000",
			},
		}),
		200,
		createdIdResponse,
	).dados;
	expect((await ficha("corretor", reaberto.id)).fotos.map((foto) => foto.url)).toEqual([
		"https://example.com/a.jpg",
		"https://example.com/b.jpg",
	]);
});

test("excluir o imóvel apaga as fotos que só ele usava", async () => {
	const imovel = await novoImovel("corretor");
	const foto = item(
		checked(
			await como("corretor").upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png"),
			201,
			galleryResponse,
		).dados,
	);
	const objetoId = path.basename(foto.url);
	expect((await como("gerente").delete(`/api/imoveis/${imovel.id}`)).status).toBe(204);
	expect((await db.query("SELECT 1 FROM objetos WHERE id = $1", [objetoId])).rows).toHaveLength(0);
	expect(fs.existsSync(path.join(pastaUploads, "local", objetoId))).toBe(false);
});

test("dois envios para a última vaga: um entra, o outro não deixa objeto", async () => {
	const imovel = await novoImovel("corretor", {
		fotos: Array.from({ length: 59 }, (_, numero) => `https://example.com/v${String(numero)}.jpg`),
	});
	const contar = async () =>
		(await db.query<{ n: number }>("SELECT count(*)::int AS n FROM objetos")).rows[0]?.n ?? 0;
	const antes = await contar();
	const galeria = `/api/imoveis/${imovel.id}/fotos`;
	const respostas = await Promise.all([
		como("corretor").upload(galeria, png({ rgb: [10, 20, 30] }), "image/png"),
		como("corretor").upload(galeria, png({ rgb: [30, 20, 10] }), "image/png"),
	]);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([201, 409]);
	expect((await ficha("corretor", imovel.id)).fotos).toHaveLength(60);
	expect(await contar()).toBe(antes + 1);
});
