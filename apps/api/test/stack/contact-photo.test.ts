import fs from "node:fs";

import { expect, test } from "vitest";

import {
	acknowledgement,
	contactDetailResponse,
	contactListResponse,
	contactWriteResponse,
	failureEnvelope,
} from "@crm/shared";
import { checked, parsed, png, presente } from "@crm/testing";

import { como, objetoDe, objetoExiste, stack } from "../support/stack";

import type { Session } from "@crm/testing";

/**
 * Sends a contact photo the way the panel does.
 *
 * @param sessao - Session that sends it.
 * @param contatoId - Contact id.
 * @param conteudo - Image content.
 * @param mime - MIME type of the image.
 *
 * @returns The response.
 */
function enviarFoto(
	sessao: Session,
	contatoId: string,
	conteudo: Uint8Array = png(),
	mime = "image/png",
) {
	return sessao.request("PUT", `/api/contatos/${contatoId}/foto`, {
		body: conteudo,
		contentType: mime,
	});
}

test("foto de contato: enviar, ler, aparecer na lista e na ficha, e remover", async () => {
	const gerente = como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", { nome: "Foto contato QA", privado: true }),
		201,
		contactWriteResponse,
	).dados;
	const url = `/api/contatos/${contato.id}/foto`;
	expect((await gerente.get(url)).status).toBe(404);
	const imagem = png();
	checked(await enviarFoto(gerente, contato.id, imagem), 200, acknowledgement);
	const lida = await gerente.get(url);
	expect(lida.status).toBe(200);
	expect(lida.headers.get("cache-control")).toBe("no-store");
	expect(lida.headers.get("content-type")).toBe("image/png");
	expect(lida.bytes).toEqual(imagem);
	const primeira = presente(await objetoDe("contato_fotos", "contato_id", contato.id), "objeto");
	expect(fs.readFileSync(primeira.arquivo)).toEqual(Buffer.from(imagem));

	const ficha = await gerente.get(`/api/contatos/${contato.id}`);
	expect(checked(ficha, 200, contactDetailResponse).dados.tem_foto).toBe(true);
	expect(ficha.text).not.toContain("conteudo");
	const lista = checked(
		await gerente.get("/api/contatos?busca=Foto%20contato%20QA"),
		200,
		contactListResponse,
	).dados;
	expect(lista.find((item) => item.id === contato.id)?.tem_foto).toBe(true);

	// Trocar a foto substitui a anterior.
	const outra = png({ width: 3, height: 2 });
	checked(await enviarFoto(gerente, contato.id, outra), 200, acknowledgement);
	expect((await gerente.get(url)).bytes).toEqual(outra);
	const segunda = presente(await objetoDe("contato_fotos", "contato_id", contato.id), "objeto");
	expect(await objetoExiste(primeira.id)).toBe(false);
	expect(fs.existsSync(primeira.arquivo)).toBe(false);

	checked(await gerente.delete(url), 200, acknowledgement);
	expect((await gerente.get(url)).status).toBe(404);
	expect(await objetoExiste(segunda.id)).toBe(false);
	expect(fs.existsSync(segunda.arquivo)).toBe(false);
	expect(
		checked(await gerente.get(`/api/contatos/${contato.id}`), 200, contactDetailResponse).dados
			.tem_foto,
	).toBe(false);
	const historico = checked(
		await gerente.get(`/api/contatos/${contato.id}`),
		200,
		contactDetailResponse,
	).dados.historico.map((evento) => evento.texto ?? "");
	expect(historico).toContain("Foto do contato atualizada");
	expect(historico).toContain("Foto do contato removida");
});

test("foto de contato rejeita formato inválido e respeita o acesso por perfil", async () => {
	const gerente = como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", { nome: "Foto privada QA", privado: true }),
		201,
		contactWriteResponse,
	).dados;
	const url = `/api/contatos/${contato.id}/foto`;
	const falso = new TextEncoder().encode("<script>falso</script>");
	const invalida = await enviarFoto(gerente, contato.id, falso);
	expect(invalida.status).toBe(400);
	parsed(invalida, failureEnvelope);
	expect((await enviarFoto(gerente, contato.id, falso, "text/html")).status).toBe(415);

	checked(await enviarFoto(gerente, contato.id), 200, acknowledgement);
	expect((await enviarFoto(stack.anonymous(), contato.id)).status).toBe(401);
	expect((await stack.anonymous().get(url)).status).toBe(401);
	for (const perfil of ["marketing", "financeiro"] as const) {
		expect((await enviarFoto(como(perfil), contato.id)).status, perfil).toBe(403);
		expect((await como(perfil).get(url)).status, perfil).toBe(403);
		expect((await como(perfil).delete(url)).status, perfil).toBe(403);
	}
	// Corretor sem acesso ao contato privado.
	const corretor = como("corretor");
	expect((await enviarFoto(corretor, contato.id)).status).toBe(404);
	expect((await corretor.get(url)).status).toBe(404);
	expect((await corretor.delete(url)).status).toBe(404);
	expect((await como("administrador").get(url)).status).toBe(200);
	const inexistente = "00000000-0000-4000-8000-000000000000";
	expect((await enviarFoto(gerente, inexistente)).status).toBe(404);
});

test("envios simultâneos de foto deixam uma única foto válida", async () => {
	const gerente = como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", { nome: "Foto concorrente QA" }),
		201,
		contactWriteResponse,
	).dados;
	const pequena = png({ width: 2, height: 2 }),
		grande = png({ width: 4, height: 4 });
	const respostas = await Promise.all([
		enviarFoto(gerente, contato.id, pequena),
		enviarFoto(gerente, contato.id, grande),
	]);
	expect(respostas.map((resposta) => resposta.status)).toEqual([200, 200]);
	const final = (await gerente.get(`/api/contatos/${contato.id}/foto`)).bytes;
	expect([pequena, grande]).toContainEqual(final);
});
