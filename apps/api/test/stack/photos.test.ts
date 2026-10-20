import fs from "node:fs";
import path from "node:path";

import { expect, test } from "vitest";

import { failureEnvelope, galleryResponse } from "@crm/shared";
import { checked, faker, item, png } from "@crm/testing";

import { como, ficha, novoImovel, pastaUploads, stack } from "../support/stack";

import type { Session } from "@crm/testing";

test("fotos: título, reordenação, exclusão em lote e acesso", async () => {
	const imovel = await novoImovel("corretor", {
		fotos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
	});
	const fotos = (await ficha("corretor", imovel.id)).fotos;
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
	const gravada = path.join(pastaUploads, path.basename(url));
	expect(item(fotos).is_capa).toBe(true);
	expect(fs.existsSync(gravada)).toBe(true);
	expect((await stack.anonymous().get(url)).status).toBe(401);
	const leitura = await corretor.get(url);
	expect(leitura.status).toBe(200);
	expect(leitura.headers.get("content-type")).toBe("image/png");
	expect(leitura.bytes).toEqual(imagem);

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
