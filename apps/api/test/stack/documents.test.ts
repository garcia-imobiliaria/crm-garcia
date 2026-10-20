import { expect, test } from "vitest";

import { createdIdResponse, messageResponse } from "@crm/shared";
import { buildDocumentPdf, checked, presente } from "@crm/testing";

import { como, ficha, novoImovel } from "../support/stack";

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
