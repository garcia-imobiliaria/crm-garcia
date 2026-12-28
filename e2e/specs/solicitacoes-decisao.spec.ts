import {
	createdIdResponse,
	propertyCreatedResponse,
	propertyWriteResponse,
	requestCountsResponse,
} from "@crm/shared";
import { buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, expectAccessible, sair, test } from "../fixtures";

import type { Locator, Page } from "@playwright/test";

import type { Session } from "@crm/testing";

const MOTIVO = "Falta a autorização do proprietário para mudar o anúncio.";

/**
 * Imóvel que o corretor vê e não pode mudar sem aprovação.
 *
 * @param gerente - Sessão de quem cadastra.
 *
 * @returns O id e o título.
 */
async function novoImovel(gerente: Session): Promise<{ id: string; titulo: string }> {
	const titulo = `Casa decidida ${faker.string.alpha(8)}`;
	const { id } = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({
				titulo,
				tipo_imovel: "casa",
				finalidade: "venda",
				valor_venda: 400_000,
				visivel_corretores: true,
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
	return { id, titulo };
}

/**
 * Cartão da solicitação de um imóvel.
 *
 * @param page - Lista aberta.
 * @param titulo - Título do imóvel.
 *
 * @returns O cartão.
 */
const cartao = (page: Page, titulo: string): Locator =>
	page.getByRole("article").filter({ hasText: titulo });

/**
 * Item "Minhas solicitações" do menu, com o número quando houver.
 *
 * @param page - Painel aberto.
 *
 * @returns O link.
 */
const minhas = (page: Page): Locator =>
	page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: /^Minhas solicitações/ });

/**
 * Decisões que o corretor ainda não viu.
 *
 * @param corretor - Sessão do corretor.
 *
 * @returns O total e o que falta em cada lista.
 */
async function decisoesNovas(corretor: Session) {
	const { edicao, exclusao } = checked(
		await corretor.get("/api/solicitacoes/contagens"),
		200,
		requestCountsResponse,
	).dados;
	return { edicao: edicao.novas, total: edicao.novas + exclusao.novas };
}

test("a gestão recusa com um motivo; o corretor vê o número, o motivo, e o número some", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const corretor = await api.como("corretor");
	const imovel = await novoImovel(gerente);
	checked(
		await corretor.put(`/api/imoveis/${imovel.id}`, { valor_venda: 390_000 }),
		202,
		propertyWriteResponse,
	);

	await entrar(page, "gerente");
	await page.goto("/solicitacoes-edicao");
	const pendente = cartao(page, imovel.titulo);
	await expect(pendente.getByRole("link", { name: imovel.titulo })).toHaveAttribute(
		"href",
		`/imovel/${imovel.id}`,
	);
	await pendente.getByRole("button", { name: "Recusar" }).click();
	const dialogo = page.getByRole("dialog", { name: "Recusar solicitação" });
	await expect(dialogo).toContainText("O corretor vai ler este motivo.");
	const motivo = dialogo.getByRole("textbox", { name: "Motivo da recusa" });
	await expect(motivo).toBeFocused();
	await expect(motivo).toHaveValue("");
	await expectAccessible(page);

	// Sem motivo, nada é enviado; cancelar mantém a solicitação.
	await motivo.fill("   ");
	await dialogo.getByRole("button", { name: "Recusar solicitação" }).click();
	await expect(dialogo.getByRole("alert")).toHaveText("Informe o motivo da recusa.");
	await dialogo.getByRole("button", { name: "Cancelar" }).click();
	await expect(dialogo).toBeHidden();
	await pendente.getByRole("button", { name: "Recusar" }).click();
	await motivo.fill(MOTIVO);
	await dialogo.getByRole("button", { name: "Recusar solicitação" }).click();
	await expect(
		page.getByRole("status").filter({ hasText: `Solicitação de “${imovel.titulo}” recusada.` }),
	).toBeVisible();
	await expect(pendente).toHaveCount(0);

	const novas = await decisoesNovas(corretor);
	await sair(page);
	await entrar(page, "corretor");
	await page.goto("/solicitacoes");
	await expect(minhas(page)).toHaveText(`Minhas solicitações${String(novas.total)}`);
	const alteracoes = page.getByRole("link", { name: /Acompanhar solicitações de alteração/ });
	await expect(alteracoes).toContainText(/\d+ decis(ão nova|ões novas)/);
	await alteracoes.click();

	// A lista do corretor abre com todas, a mais recente primeiro.
	await expect(page.getByRole("link", { name: "Todas", exact: true })).toHaveAttribute(
		"aria-current",
		"page",
	);
	const recusada = page.getByRole("article").first();
	await expect(recusada).toContainText(imovel.titulo);
	await expect(recusada.getByText("Recusada", { exact: true })).toBeVisible();
	await expect(recusada).toContainText(MOTIVO);
	// Abrir a lista limpa o número, mas o destaque fica durante a visita.
	const restantes = novas.total - novas.edicao;
	await expect(minhas(page)).toHaveText(
		restantes > 0 ? `Minhas solicitações${String(restantes)}` : "Minhas solicitações",
	);
	await expect(recusada.getByText("Nova", { exact: true })).toBeVisible();
	await expectAccessible(page);
	await page.reload();
	await expect(recusada).toContainText(imovel.titulo);
	await expect(recusada.getByText("Nova", { exact: true })).toHaveCount(0);
});

test("se o imóvel mudou, a aprovação é recusada e o motivo vem escrito", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = await novoImovel(gerente);
	const proposta = await (
		await api.como("corretor")
	).put(`/api/imoveis/${imovel.id}`, { valor_venda: 390_000 });
	checked(proposta, 202, propertyWriteResponse);
	checked(
		await gerente.put(`/api/imoveis/${imovel.id}`, { valor_venda: 420_000 }),
		200,
		propertyWriteResponse,
	);

	await entrar(page, "gerente");
	await page.goto("/solicitacoes-edicao");
	const pendente = cartao(page, imovel.titulo);
	await pendente.getByRole("button", { name: "Aprovar alterações" }).click();
	await expect(pendente.getByRole("alert")).toContainText("O imóvel mudou depois da solicitação.");
	await pendente.getByRole("button", { name: "Recusar" }).click();
	const dialogo = page.getByRole("dialog", { name: "Recusar solicitação" });
	await expect(dialogo.getByRole("textbox", { name: "Motivo da recusa" })).toHaveValue(
		"O imóvel mudou depois da solicitação. Confira os dados e envie de novo.",
	);
	await dialogo.getByRole("button", { name: "Recusar solicitação" }).click();
	await expect(pendente).toHaveCount(0);
	await page.getByRole("link", { name: "Recusadas", exact: true }).click();
	await expect(cartao(page, imovel.titulo)).toContainText("Confira os dados e envie de novo.");
});

test("excluir o imóvel encerra a solicitação de alteração, e as duas listas falam igual", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const corretor = await api.como("corretor");
	const imovel = await novoImovel(gerente);
	checked(
		await corretor.put(`/api/imoveis/${imovel.id}`, { valor_venda: 390_000 }),
		202,
		propertyWriteResponse,
	);
	checked(
		await corretor.post(`/api/imoveis/${imovel.id}/solicitacoes-exclusao`, {}),
		201,
		createdIdResponse,
	);

	await entrar(page, "gerente");
	await page.goto("/solicitacoes-exclusao");
	const abas = page.getByRole("navigation", { name: "Situação das solicitações" });
	await expect(abas.getByRole("link")).toHaveText(["Pendentes", "Aprovadas", "Recusadas", "Todas"]);
	page.once("dialog", (dialogo) => void dialogo.accept());
	await cartao(page, imovel.titulo).getByRole("button", { name: "Aprovar e excluir" }).click();
	await expect(
		page.getByRole("status").filter({ hasText: `Solicitação de “${imovel.titulo}” aprovada.` }),
	).toBeVisible();
	await abas.getByRole("link", { name: "Aprovadas" }).click();
	await expect(cartao(page, imovel.titulo).getByText("Aprovada", { exact: true })).toBeVisible();

	await page.goto("/solicitacoes-edicao");
	await expect(abas.getByRole("link")).toHaveText(["Pendentes", "Aprovadas", "Recusadas", "Todas"]);
	await expect(cartao(page, imovel.titulo)).toHaveCount(0);
	await abas.getByRole("link", { name: "Recusadas" }).click();
	const encerrada = cartao(page, imovel.titulo);
	await expect(encerrada).toContainText("O imóvel foi excluído.");
	await expect(encerrada.getByRole("link", { name: imovel.titulo })).toHaveCount(0);
});

test("as telas de solicitações mostram o título e o contorno enquanto carregam", async ({
	page,
	segurarNaApi,
}) => {
	await entrar(page, "corretor");
	await page.goto("/novidades");
	const aviso = page.getByRole("status").filter({ hasText: "Carregando solicitações…" });
	for (const [caminho, titulo, abrir] of [
		["/api/solicitacoes/contagens", "Minhas solicitações", minhas(page)],
		[
			"/api/solicitacoes-edicao",
			"Solicitações de alteração",
			page.getByRole("link", { name: /Acompanhar solicitações de alteração/ }),
		],
		[
			"/api/solicitacoes-exclusao",
			"Solicitações de exclusão",
			page.getByRole("link", { name: /Acompanhar solicitações de exclusão/ }),
		],
	] as const) {
		if (caminho === "/api/solicitacoes-exclusao") await page.goto("/solicitacoes");
		const api = await segurarNaApi(caminho);
		await abrir.click();
		await api.chegou();
		await expect(aviso).toHaveCount(1);
		await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
		await api.liberar();
		await expect(aviso).toHaveCount(0);
		await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	}
});
