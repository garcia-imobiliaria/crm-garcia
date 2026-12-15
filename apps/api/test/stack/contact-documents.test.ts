import fs from "node:fs";

import { expect, test } from "vitest";

import {
	acknowledgement,
	CONTACT_DOCUMENTS_MAX,
	contactDetailResponse,
	contactDocumentCreatedResponse,
	contactDocumentListResponse,
	contactWriteResponse,
	failureEnvelope,
} from "@crm/shared";
import { buildDocumentPdf, checked, parsed, png, presente, rawItems } from "@crm/testing";

import { como, db, idDe, objetoDe, objetoExiste, stack } from "../support/stack";

import type { Session } from "@crm/testing";

/**
 * Attaches a document to a contact the way the panel does.
 *
 * @param sessao - Session that uploads it.
 * @param contatoId - Contact id.
 * @param conteudo - File content.
 * @param opcoes - Upload options.
 * @param opcoes.tipo - Category (query parameter).
 * @param opcoes.mime - MIME type of the file.
 * @param opcoes.nome - File name sent in `X-File-Name`.
 *
 * @returns The upload response.
 */
function anexar(
	sessao: Session,
	contatoId: string,
	conteudo: Uint8Array = buildDocumentPdf(),
	{ tipo = "renda", mime = "application/pdf", nome = "Comprovante de renda.pdf" } = {},
) {
	return sessao.upload(`/api/contatos/${contatoId}/documentos?tipo=${tipo}`, conteudo, mime, nome);
}

/**
 * Creates a contact as one profile.
 *
 * @param perfil - Profile of the seeded account that creates it.
 * @param nome - Contact name.
 *
 * @returns The created contact.
 */
async function novoContato(perfil: "gerente" | "corretor", nome: string) {
	return checked(await como(perfil).post("/api/contatos", { nome }), 201, contactWriteResponse)
		.dados;
}

test("documentos de contatos: anexar, listar, baixar, visualizar e excluir com histórico", async () => {
	const gerente = como("gerente");
	const contato = await novoContato("gerente", "Contato documental QA");
	const url = `/api/contatos/${contato.id}/documentos`;
	const pdf = buildDocumentPdf();
	const anexado = checked(
		await anexar(gerente, contato.id, pdf),
		201,
		contactDocumentCreatedResponse,
	).dados;
	expect(anexado).toMatchObject({ nome: "Comprovante de renda.pdf", tipo: "renda" });
	expect(anexado.tamanho).toBe(pdf.length);
	const guardado = presente(
		await objetoDe("contato_documentos", "id", anexado.id),
		"objeto do documento",
	);
	expect(fs.readFileSync(guardado.arquivo)).toEqual(Buffer.from(pdf));

	const lista = await gerente.get(url);
	expect(
		checked(lista, 200, contactDocumentListResponse).dados.map((documento) => documento.id),
	).toEqual([anexado.id]);
	expect(rawItems(lista)[0]).not.toHaveProperty("conteudo");

	const baixado = await gerente.get(`${url}/${anexado.id}`);
	expect(baixado.status).toBe(200);
	expect(baixado.headers.get("cache-control")).toBe("no-store");
	expect(baixado.headers.get("content-type")).toBe("application/pdf");
	expect(baixado.headers.get("content-disposition")).toMatch(/^attachment/);
	expect(baixado.bytes).toEqual(pdf);
	const visualizado = await gerente.get(`${url}/${anexado.id}?visualizar=1`);
	expect(visualizado.status).toBe(200);
	expect(visualizado.headers.get("content-disposition")).toMatch(/^inline/);

	const imagem = png();
	const foto = checked(
		await anexar(gerente, contato.id, imagem, {
			tipo: "identidade",
			mime: "image/png",
			nome: "RG.png",
		}),
		201,
		contactDocumentCreatedResponse,
	).dados;
	expect(foto.mime).toBe("image/png");

	checked(await gerente.delete(`${url}/${anexado.id}`), 200, acknowledgement);
	expect((await gerente.get(`${url}/${anexado.id}`)).status).toBe(404);
	expect(await objetoExiste(guardado.id)).toBe(false);
	expect(fs.existsSync(guardado.arquivo)).toBe(false);
	expect((await gerente.delete(`${url}/${anexado.id}`)).status).toBe(404);
	const historico = checked(
		await gerente.get(`/api/contatos/${contato.id}`),
		200,
		contactDetailResponse,
	).dados.historico.map((evento) => evento.texto ?? "");
	for (const acao of ["anexado", "consultado", "excluído"])
		expect(
			historico.some((texto) => texto.includes(acao)),
			acao,
		).toBe(true);
});

test("documentos de contatos rejeitam formato, categoria e nome inválidos", async () => {
	const gerente = como("gerente");
	const contato = await novoContato("gerente", "Contato documento inválido QA");
	const html = new TextEncoder().encode("<html>falso</html>");
	for (const [conteudo, opcoes] of [
		[html, {}],
		[html, { mime: "image/png" }],
		[buildDocumentPdf(), { tipo: "invalido" }],
		[buildDocumentPdf(), { nome: "pasta/arquivo.pdf" }],
		[buildDocumentPdf(), { nome: "x".repeat(161) }],
	] as const) {
		const resposta = await anexar(gerente, contato.id, conteudo, opcoes);
		expect(resposta.status, JSON.stringify(opcoes)).toBe(400);
		parsed(resposta, failureEnvelope);
	}
	// Formato que nem o painel aceita para contatos.
	expect((await anexar(gerente, contato.id, html, { mime: "text/html" })).status).toBe(415);
	expect(
		checked(
			await gerente.get(`/api/contatos/${contato.id}/documentos`),
			200,
			contactDocumentListResponse,
		).dados,
	).toEqual([]);
});

test("documentos de contatos seguem o acesso ao contato em cada perfil", async () => {
	const doGerente = await novoContato("gerente", "Contato privado documental QA");
	const doCorretor = await novoContato("corretor", "Contato do corretor documental QA");
	const documento = checked(
		await anexar(como("gerente"), doGerente.id),
		201,
		contactDocumentCreatedResponse,
	).dados;
	const url = `/api/contatos/${doGerente.id}/documentos`;

	expect((await anexar(stack.anonymous(), doGerente.id)).status).toBe(401);
	expect((await stack.anonymous().get(`${url}/${documento.id}`)).status).toBe(401);
	for (const perfil of ["marketing", "financeiro"] as const) {
		expect((await anexar(como(perfil), doGerente.id)).status, perfil).toBe(403);
		expect((await como(perfil).get(url)).status, perfil).toBe(403);
		expect((await como(perfil).get(`${url}/${documento.id}`)).status, perfil).toBe(403);
		expect((await como(perfil).delete(`${url}/${documento.id}`)).status, perfil).toBe(403);
	}
	// Corretor sem acesso ao contato privado: nem sabe que o documento existe.
	const corretor = como("corretor");
	expect((await anexar(corretor, doGerente.id)).status).toBe(404);
	expect((await corretor.get(url)).status).toBe(404);
	expect((await corretor.get(`${url}/${documento.id}`)).status).toBe(404);
	expect((await corretor.delete(`${url}/${documento.id}`)).status).toBe(404);
	// O criador do contato tem acesso; administrador e gerente acessam todos.
	checked(await anexar(corretor, doCorretor.id), 201, contactDocumentCreatedResponse);
	for (const perfil of ["administrador", "gerente"] as const)
		checked(await como(perfil).get(url), 200, contactDocumentListResponse);
	// Liberado ao corretor, o contato privado passa a mostrar os documentos.
	checked(
		await como("gerente").put(`/api/contatos/${doGerente.id}`, {
			nome: doGerente.nome,
			acesso_usuarios: [await idDe("corretor")],
		}),
		200,
		contactWriteResponse,
	);
	expect((await corretor.get(`${url}/${documento.id}`)).status).toBe(200);
});

test("documento só é lido pelo contato a que pertence, e contato inexistente responde 404", async () => {
	const gerente = como("gerente");
	const principal = await novoContato("gerente", "Contato documental A QA");
	const outro = await novoContato("gerente", "Contato documental B QA");
	const documento = checked(
		await anexar(gerente, principal.id),
		201,
		contactDocumentCreatedResponse,
	).dados;
	expect((await gerente.get(`/api/contatos/${outro.id}/documentos/${documento.id}`)).status).toBe(
		404,
	);
	expect(
		(await gerente.delete(`/api/contatos/${outro.id}/documentos/${documento.id}`)).status,
	).toBe(404);
	const inexistente = "00000000-0000-4000-8000-000000000000";
	expect((await gerente.get(`/api/contatos/${inexistente}/documentos`)).status).toBe(404);
	expect((await anexar(gerente, inexistente)).status).toBe(404);
	expect(
		(await gerente.get(`/api/contatos/${principal.id}/documentos/${inexistente}`)).status,
	).toBe(404);
});

test("limite de documentos por contato resiste a envios simultâneos", async () => {
	const gerente = como("gerente");
	const contato = await novoContato("gerente", "Contato no limite documental QA");
	const autor = await idDe("gerente");
	// Documentos antigos que só ocupam vagas: todos apontam para um objeto sem arquivo.
	const objeto = await db.query<{ id: string }>(
		"INSERT INTO objetos(chave,tipo,tamanho,hash) VALUES('local/vagas-' || gen_random_uuid(),'application/pdf',1,repeat('0',64)) RETURNING id",
	);
	await db.query(
		`INSERT INTO contato_documentos(contato_id,nome,tipo,mime,objeto_id,criado_por)
		 SELECT $1,'Antigo '||n||'.pdf','outros','application/pdf',$2,$3 FROM generate_series(1,$4::int) n`,
		[contato.id, objeto.rows[0]?.id, autor, CONTACT_DOCUMENTS_MAX - 1],
	);
	const respostas = await Promise.all([anexar(gerente, contato.id), anexar(gerente, contato.id)]);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([201, 409]);
	const lista = checked(
		await gerente.get(`/api/contatos/${contato.id}/documentos`),
		200,
		contactDocumentListResponse,
	).dados;
	expect(lista).toHaveLength(CONTACT_DOCUMENTS_MAX);
});
