import { entrar, expect, test } from "../fixtures";

test("confere um contorno e identifica um ponto importado", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/mapeamento");
	await page.getByLabel("Arquivo KML").setInputFiles({
		name: "amostra.kml",
		mimeType: "application/xml",
		buffer: Buffer.from(
			"<kml><Document><Placemark><name>Lote teste</name><Polygon><outerBoundaryIs><LinearRing><coordinates>0,0 1,0 1,1 0,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark><Placemark><name>Referência</name><Point><coordinates>1,1</coordinates></Point></Placemark></Document></kml>",
		),
	});
	await expect(page.getByRole("img", { name: "Lote teste" })).toBeVisible();
	await expect(page.getByText("Ponto de referência")).toBeVisible();
});

test("reimportar uma área exportada preserva pasta, estilo e versão", async ({ page, api }) => {
	await entrar(page, "gerente");
	await page.goto("/mapeamento");
	const nome = "Área de teste " + crypto.randomUUID();
	const arquivo =
		'<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Folder><name>Vendas</name><Placemark><name>' +
		nome +
		"</name><Style><PolyStyle><color>66332211</color></PolyStyle></Style><Polygon><outerBoundaryIs><LinearRing><coordinates>0,0 1,0 1,1 0,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Folder></Document></kml>";
	const entrada = page.getByLabel("Arquivo KML");
	await entrada.setInputFiles({
		name: "origem.kml",
		mimeType: "application/xml",
		buffer: Buffer.from(arquivo),
	});
	await page.getByRole("button", { name: "Conferir e cadastrar área" }).click();
	await expect(page.getByLabel("Pasta", { exact: true })).toHaveValue("Vendas");
	await expect(page.getByLabel("Cor", { exact: true })).toHaveValue("#112233");
	await page.getByRole("button", { name: "Salvar área" }).click();
	await expect(page.getByText("Área salva.", { exact: true })).toBeVisible();
	const espera = page.waitForEvent("download");
	await page.getByRole("button", { name: "Exportar áreas cadastradas" }).click();
	const caminho = await (await espera).path();
	if (!caminho) throw Error("Exportação indisponível.");
	await entrada.setInputFiles(caminho);
	const card = page
		.locator("li")
		.filter({ has: page.getByText(nome, { exact: true }) })
		.filter({ has: page.getByRole("button", { name: "Conferir e cadastrar área" }) });
	await card.getByRole("button", { name: "Conferir e cadastrar área" }).click();
	const salvo = page.waitForResponse(
		(r) => r.url().endsWith("/api/mapeamento") && r.request().method() === "POST",
	);
	await page.getByRole("button", { name: "Salvar área" }).click();
	expect((await salvo).status()).toBe(200);
	const resposta = await (await api.como("gerente")).get("/api/mapeamento");
	const areas = (
		resposta.json as { dados: { nome: string; versao: number; opacidade: number }[] }
	).dados.filter((x) => x.nome === nome);
	expect(areas).toHaveLength(1);
	expect(areas[0]).toMatchObject({ versao: 1, opacidade: 40 });
});

test("mapa e controles de desenho estão disponíveis ao entrar", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/mapeamento");
	await expect(page.getByLabel("Mapa das áreas", { exact: true })).toBeVisible();
	const arquivo = page.getByRole("switch", { name: "Mostrar Arquivo" });
	await arquivo.check();
	await expect(arquivo).toBeChecked();
	await arquivo.uncheck();
	await page.getByRole("button", { name: "Desenhar nova área" }).click();
	await expect(page.getByText(/Clique nos cantos do terreno/)).toBeVisible();
	const compartilhar = page.getByRole("checkbox", { name: "Compartilhar com a equipe" });
	await compartilhar.check();
	await expect(compartilhar).toBeChecked();
});
