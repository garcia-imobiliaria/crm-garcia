import {
	agreementWriteResponse,
	contactWriteResponse,
	propertyCreatedResponse,
	propertyWriteResponse,
	requestCountsResponse,
} from "@crm/shared";
import { buildContact, buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, expectAccessible, sair, test } from "../fixtures";

import type { Session } from "@crm/testing";

/**
 * Imóvel que os corretores veem.
 *
 * @param sessao - Quem cadastra.
 *
 * @returns O id e o título.
 */
async function novoImovel(sessao: Session): Promise<{ id: string; titulo: string }> {
	const titulo = `Casa pedida ${faker.string.alpha(8)}`;
	const { id } = checked(
		await sessao.post(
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

test("depois de solicitar a exclusão, a página mostra a espera no lugar do botão e os números mudam", async ({
	page,
	api,
}) => {
	const corretor = await api.como("corretor");
	const gerente = await api.como("gerente");
	const imovel = await novoImovel(corretor);
	const esperando = async () => {
		const { edicao, exclusao } = checked(
			await gerente.get("/api/solicitacoes/contagens"),
			200,
			requestCountsResponse,
		).dados;
		return edicao.pendentes + exclusao.pendentes;
	};
	const antes = await esperando();

	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}`);
	await page.getByRole("button", { name: "Solicitar exclusão" }).click();
	const aviso = page.getByText(
		"Este imóvel já tem uma solicitação de exclusão aguardando a gestão.",
	);
	await expect(aviso).toBeVisible();
	await expect(page.getByRole("button", { name: "Solicitar exclusão" })).toHaveCount(0);
	await expect(page.getByLabel("Motivo da solicitação (opcional)")).toHaveCount(0);
	await page.reload();
	await expect(aviso).toBeVisible();
	await expect(page.getByRole("button", { name: "Solicitar exclusão" })).toHaveCount(0);
	await expectAccessible(page);

	await sair(page);
	await entrar(page, "gerente");
	expect(await esperando()).toBe(antes + 1);
	await expect(
		page
			.getByRole("navigation", { name: "Navegação principal" })
			.getByRole("link", { name: /^Gerente/ }),
	).toHaveText(`Gerente${String(antes + 1)}`);
});

test("com uma alteração em espera, a edição avisa antes de a pessoa preencher de novo", async ({
	page,
	api,
}) => {
	const imovel = await novoImovel(await api.como("gerente"));
	checked(
		await (await api.como("corretor")).put(`/api/imoveis/${imovel.id}`, { valor_venda: 390_000 }),
		202,
		propertyWriteResponse,
	);
	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}/editar`);
	await expect(
		page.getByText("Você já tem uma solicitação de alteração deste imóvel aguardando a gestão."),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Enviar para aprovação" })).toHaveCount(0);
	await expectAccessible(page);
	await page.getByRole("link", { name: "Ver a solicitação" }).click();
	await expect(page.getByRole("article").filter({ hasText: imovel.titulo })).toBeVisible();
});

test("um imóvel com contrato recusa a solicitação de exclusão na hora, com o motivo", async ({
	page,
	api,
}) => {
	const corretor = await api.como("corretor");
	const imovel = await novoImovel(corretor);
	const participante = async () => {
		const contato = checked(
			await corretor.post("/api/contatos", buildContact({ tipo_pessoa: "fisica" })),
			201,
			contactWriteResponse,
		).dados;
		return { contato_id: contato.id, nome: contato.nome };
	};
	const titulo = `Venda ${faker.string.alpha(8)}`;
	checked(
		await corretor.post("/api/contratos", {
			dados: {
				modalidade: "venda",
				externo: true,
				titulo,
				imovel_id: imovel.id,
				locadores: [await participante()],
				locatarios: [await participante()],
				inicio: "2026-12-01",
				fim: "2027-12-01",
				aluguel: "400000.00",
			},
		}),
		201,
		agreementWriteResponse,
	);
	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}`);
	await page.getByRole("button", { name: "Solicitar exclusão" }).click();
	await expect(
		page
			.getByRole("alert")
			.filter({ hasText: `Este imóvel tem o contrato “${titulo}” e não pode ser excluído.` }),
	).toBeVisible();
});

test("abrir a edição do imóvel mostra o contorno do formulário", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const imovel = await novoImovel(await api.como("corretor"));
	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}`);
	const catalogo = await segurarNaApi("/api/caracteristicas");
	await page.getByRole("link", { name: "Editar cadastro" }).click();
	await catalogo.chegou();
	const aviso = page.getByRole("status").filter({ hasText: "Carregando o cadastro…" });
	await expect(aviso).toHaveCount(1);
	await expect(page.getByRole("heading", { level: 1, name: imovel.titulo })).toHaveCount(0);
	await catalogo.liberar();
	await expect(page.getByRole("heading", { level: 1, name: "Editar imóvel" })).toBeVisible();
	await expect(page.getByRole("textbox", { name: "Valor de venda" })).toBeVisible();
	await expect(aviso).toHaveCount(0);
});
