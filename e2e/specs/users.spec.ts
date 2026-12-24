import { createUserResponse, userListResponse } from "@crm/shared";
import { buildUser, checked, latestMessageTo, tokenDoEmail } from "@crm/testing";

import { entrar, expect, sair, test } from "../fixtures";

test("administrador convida um usuário, que cria a senha e entra com o menu do seu perfil", async ({
	page,
}) => {
	const usuario = buildUser("corretor");
	await entrar(page, "administrador");
	await page.goto("/usuarios/novo");
	await expect(page.getByLabel(/senha/i)).toHaveCount(0);
	await page.getByLabel("Nome", { exact: true }).fill(usuario.nome);
	await page.getByLabel("E-mail").fill(usuario.email);
	await expect(page.getByLabel("Perfil").getByRole("option")).toHaveText([
		"Corretor",
		"Gerente",
		"Marketing",
		"Administrador",
	]);
	await page.getByLabel("Perfil").selectOption("Corretor");
	await page.getByRole("button", { name: "Enviar convite" }).click();
	await expect(page.getByRole("status")).toContainText(`Convite enviado para ${usuario.email}.`);
	await page.goto("/usuarios");
	await expect(page.getByRole("row").filter({ hasText: usuario.email })).toContainText(
		"Convite pendente",
	);

	await sair(page);
	const token = tokenDoEmail(await latestMessageTo(usuario.email));
	await page.goto(`/convite#token=${token}`);
	await expect(page.getByRole("heading", { level: 1, name: "Crie sua senha" })).toBeVisible();
	await expect(page.getByText("Ela será seu acesso ao CRM da Garcia.")).toBeVisible();
	await page.getByLabel("Senha", { exact: true }).fill(usuario.senha);
	await page.getByLabel("Confirmar senha").fill(usuario.senha);
	await page.getByRole("button", { name: "CRIAR SENHA" }).click();
	await expect(page.getByRole("status")).toContainText(
		"Senha criada. Entre com seu e-mail e a senha que você criou.",
	);
	await page.getByRole("link", { name: "Ir para o login" }).click();
	await page.getByPlaceholder("E-mail").fill(usuario.email);
	await page.getByLabel("Senha", { exact: true }).fill(usuario.senha);
	await page.getByRole("button", { name: "ENTRAR" }).click();
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu.getByRole("link", { name: "Contatos" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Arquivo" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Grupo OLX" })).toBeHidden();
	await expect(menu.getByRole("link", { name: /^Administrador/ })).toBeHidden();
});

test("usuário de marketing vê só imóveis no menu", async ({ page, api }) => {
	const usuario = buildUser("marketing");
	await api.contaAceita(usuario);
	await page.goto("/login");
	await page.getByPlaceholder("E-mail").fill(usuario.email);
	await page.getByLabel("Senha", { exact: true }).fill(usuario.senha);
	await page.getByRole("button", { name: "ENTRAR" }).click();
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu.getByRole("link", { name: "Imóveis" })).toBeVisible();
	await expect(menu.getByRole("link")).toHaveCount(1);
});

test("quem já é do financeiro continua com o perfil ao editar a conta", async ({ page, api }) => {
	const usuario = buildUser("financeiro");
	await api.contaAceita(usuario);
	await entrar(page, "administrador");
	await page.goto("/usuarios");
	await page.getByRole("link", { name: `Editar ${usuario.nome}`, exact: true }).click();
	await expect(page.getByLabel("Perfil")).toHaveValue("financeiro");
	await page.getByRole("button", { name: "Salvar alterações" }).click();
	await expect(page.getByRole("status")).toHaveText("Alterações salvas.");
	await expect(page.getByLabel("Perfil")).toHaveValue("financeiro");
});

test("só o administrador acessa o cadastro de usuários", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/usuarios/novo");
	// Sem acesso: a página restrita não aparece e a pessoa cai na listagem de imóveis.
	await expect.poll(() => new URL(page.url()).pathname).toBe("/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
});

test("administrador encontra um usuário na lista, troca o perfil e desativa a conta", async ({
	page,
	api,
}) => {
	const usuario = buildUser("corretor");
	const admin = await api.como("administrador");
	await api.contaAceita(usuario);

	await entrar(page, "administrador");
	await page.goto("/administracao");
	await page.getByRole("link", { name: /Usuários/ }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible();
	const linha = page.getByRole("row").filter({ hasText: usuario.email });
	await expect(linha).toContainText("Corretor");
	await expect(linha).toContainText("Ativo");

	await linha.getByRole("link", { name: `Editar ${usuario.nome}`, exact: true }).click();
	await expect(page.getByRole("heading", { level: 1, name: usuario.nome })).toBeVisible();
	await expect(page.getByLabel("Perfil").getByRole("option", { name: "Financeiro" })).toHaveCount(
		0,
	);
	await page.getByLabel("Perfil").selectOption("Gerente");
	await page.getByLabel("Conta ativa").uncheck();
	await page.getByRole("button", { name: "Salvar alterações" }).click();
	await expect(page.getByRole("status")).toHaveText("Alterações salvas.");

	await page.getByRole("link", { name: "Voltar para usuários" }).click();
	const atualizada = page.getByRole("row").filter({ hasText: usuario.email });
	await expect(atualizada).toContainText("Gerente");
	await expect(atualizada).toContainText("Inativo");
	const lista = checked(await admin.get("/api/usuarios"), 200, userListResponse).dados;
	expect(lista.find((conta) => conta.email === usuario.email)).toMatchObject({
		perfil: "gerente",
		ativo: false,
	});
});

test("o administrador não desativa nem rebaixa a própria conta pela tela", async ({ page }) => {
	await entrar(page, "administrador");
	await page.goto("/usuarios");
	await page.getByRole("link", { name: /\(você\)$/ }).click();
	await expect(page.getByLabel("Perfil")).toBeDisabled();
	await expect(page.getByLabel("Conta ativa")).toBeDisabled();
	await expect(
		page.getByText("Você não pode desativar nem trocar o perfil da sua própria conta."),
	).toBeVisible();
});

test("convite pendente: o administrador reenvia e cancela; conta em uso recebe link de nova senha", async ({
	page,
	api,
}) => {
	const { senha: _senha, ...convidado } = buildUser("corretor");
	const admin = await api.como("administrador");
	const { id } = checked(
		await admin.post("/api/usuarios", convidado),
		201,
		createUserResponse,
	).dados;
	const primeiro = await latestMessageTo(convidado.email);
	await entrar(page, "administrador");
	await page.goto(`/usuarios/${id}`);
	const acesso = page.getByRole("region", { name: "Acesso" });
	await expect(acesso).toContainText("Convite pendente");
	await acesso.getByRole("button", { name: "Reenviar convite" }).click();
	await expect(acesso.getByRole("status")).toContainText("Convite reenviado.");
	await latestMessageTo(convidado.email, { after: primeiro.ID });

	page.once("dialog", (aviso) => void aviso.accept());
	await acesso.getByRole("button", { name: "Cancelar convite" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Usuários" })).toBeVisible();
	await expect(page.getByRole("row").filter({ hasText: convidado.email })).toHaveCount(0);

	const colega = buildUser("corretor");
	const conta = await api.contaAceita(colega);
	const convite = await latestMessageTo(colega.email);
	await page.goto(`/usuarios/${conta.id}`);
	await expect(acesso.getByRole("button", { name: "Cancelar convite" })).toHaveCount(0);
	await acesso.getByRole("button", { name: "Enviar link de nova senha" }).click();
	await expect(acesso.getByRole("status")).toContainText("Link enviado.");
	const email = await latestMessageTo(colega.email, { after: convite.ID });
	expect(email.Subject).toContain("Redefinição de senha");
});
