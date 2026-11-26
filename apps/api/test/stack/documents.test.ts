import { createHash } from "node:crypto";
import fs from "node:fs";

import { expect, test } from "vitest";

import {
	contactWriteResponse,
	createdIdResponse,
	failureEnvelope,
	formOptionsResponse,
	messageResponse,
} from "@crm/shared";
import { buildDocumentPdf, checked, faker, presente } from "@crm/testing";

import { como, ficha, novoImovel, objetoDe, objetoExiste } from "../support/stack";

import type { Session } from "@crm/testing";

/**
 * Attaches a PDF to a property the way the panel does.
 *
 * @param sessao - Session that uploads it.
 * @param imovelId - Property id.
 * @param tipo - Document kind (query parameter).
 * @param conteudo - File content.
 *
 * @returns The upload response.
 */
function anexar(sessao: Session, imovelId: string, tipo: string, conteudo: Uint8Array) {
	return sessao.upload(
		`/api/imoveis/${imovelId}/documentos?tipo=${tipo}`,
		conteudo,
		"application/pdf",
		"Ficha João.pdf",
	);
}

test("documentos PDF: anexar, consultar, baixar e remover respeita autorização", async () => {
	// Casa à venda e disponível: ficha, inteiro teor e termo de venda se aplicam (1 de 3 = 33%).
	const imovel = await novoImovel("corretor", {
		tipo_imovel: "casa",
		finalidade: "venda",
		status: "disponivel",
	});
	const pdf = buildDocumentPdf();
	const corretor = como("corretor");
	const { id } = checked(
		await anexar(corretor, imovel.id, "ficha_cadastral", pdf),
		201,
		createdIdResponse,
	).dados;
	const guardado = presente(await objetoDe("imovel_documentos", "id", id), "objeto do documento");
	expect(guardado.hash).toBe(createHash("sha256").update(pdf).digest("hex"));
	expect(fs.readFileSync(guardado.arquivo)).toEqual(Buffer.from(pdf));
	const salvo = await ficha("corretor", imovel.id);
	expect(salvo.documentos).toHaveLength(1);
	expect(presente(salvo.qualidade_documental, "qualidade documental").percentual).toBe(33);

	const download = await corretor.get(`/api/documentos/${id}`);
	expect(download.status).toBe(200);
	expect(download.headers.get("content-type")).toBe("application/pdf");
	expect(download.headers.get("content-disposition")).toContain("attachment");
	expect(download.bytes).toEqual(pdf);
	expect((await como("marketing").get(`/api/documentos/${id}`)).status).toBe(404);
	expect((await como("financeiro").get(`/api/documentos/${id}`)).status).toBe(404);
	expect(
		(
			await anexar(
				corretor,
				imovel.id,
				"ficha_cadastral",
				new TextEncoder().encode("<html>erro</html>"),
			)
		).status,
	).toBe(400);
	const outro = await novoImovel("gerente", { visivel_corretores: true });
	expect((await anexar(corretor, outro.id, "ficha_cadastral", pdf)).status).toBe(404);
	checked(await corretor.delete(`/api/documentos/${id}`), 200, messageResponse);
	expect((await corretor.get(`/api/documentos/${id}`)).status).toBe(404);
	expect(await objetoExiste(guardado.id)).toBe(false);
	expect(fs.existsSync(guardado.arquivo)).toBe(false);
});

test("excluir o imóvel apaga os documentos dele do armazenamento", async () => {
	const imovel = await novoImovel("corretor");
	const { id } = checked(
		await anexar(como("corretor"), imovel.id, "outros", buildDocumentPdf()),
		201,
		createdIdResponse,
	).dados;
	const guardado = presente(await objetoDe("imovel_documentos", "id", id), "objeto do documento");
	expect((await como("gerente").delete(`/api/imoveis/${imovel.id}`)).status).toBe(204);
	expect(await objetoExiste(guardado.id)).toBe(false);
	expect(fs.existsSync(guardado.arquivo)).toBe(false);
});

test("download de contrato continua reservado a administrador e gerente", async () => {
	const imovel = await novoImovel("corretor");
	const { id } = checked(
		await anexar(como("corretor"), imovel.id, "contrato", buildDocumentPdf()),
		201,
		createdIdResponse,
	).dados;
	expect((await como("corretor").get(`/api/documentos/${id}`)).status).toBe(403);
	expect((await como("gerente").get(`/api/documentos/${id}`)).status).toBe(200);
});

test("documentos: tipo e nome inválidos, documento alheio ou inexistente", async () => {
	const imovel = await novoImovel("corretor");
	const corretor = como("corretor");
	checked(
		await anexar(corretor, imovel.id, "inexistente", buildDocumentPdf()),
		400,
		failureEnvelope,
	);
	// Nome que não decodifica como componente de URL.
	const nomeQuebrado = await corretor.request(
		"POST",
		`/api/imoveis/${imovel.id}/documentos?tipo=ficha_cadastral`,
		{
			body: buildDocumentPdf(),
			contentType: "application/pdf",
			headers: { "X-File-Name": "%E0%A4%A" },
		},
	);
	checked(nomeQuebrado, 400, failureEnvelope);
	const alheio = await novoImovel("gerente", { visivel_corretores: true });
	const { id } = checked(
		await anexar(como("gerente"), alheio.id, "ficha_cadastral", buildDocumentPdf()),
		201,
		createdIdResponse,
	).dados;
	checked(await corretor.delete(`/api/documentos/${id}`), 404, failureEnvelope);
	checked(await corretor.get(`/api/documentos/${faker.string.uuid()}`), 404, failureEnvelope);
	checked(
		await anexar(corretor, faker.string.uuid(), "ficha_cadastral", buildDocumentPdf()),
		404,
		failureEnvelope,
	);
});

test("opções do cadastro: o corretor vê só os imóveis acessíveis, com e sem contrato", async () => {
	const proprio = await novoImovel("corretor");
	const oculto = await novoImovel("gerente", { visivel_corretores: false });
	const sozinho = checked(
		await como("corretor").post("/api/contatos", { nome: "Sem cônjuge QA" }),
		201,
		contactWriteResponse,
	).dados;
	const opcoes = checked(
		await como("corretor").get("/api/opcoes-cadastro"),
		200,
		formOptionsResponse,
	);
	expect(opcoes.imoveis.find((item) => item.id === proprio.id)?.possui_contrato).toBe(false);
	expect(opcoes.imoveis.some((item) => item.id === oculto.id)).toBe(false);
	expect(opcoes.contatos.find((item) => item.id === sozinho.id)?.possui_conjuge).toBe(false);
	expect(opcoes.usuarios.length).toBeGreaterThan(0);
	expect(opcoes.cota_destaque).toBeNull();
	const gestao = checked(
		await como("gerente").get("/api/opcoes-cadastro"),
		200,
		formOptionsResponse,
	);
	expect(gestao.imoveis.some((item) => item.id === oculto.id)).toBe(true);
});
