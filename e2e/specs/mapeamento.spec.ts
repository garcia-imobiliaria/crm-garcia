import { entrar, expect, test } from "../fixtures";

test("confere um contorno e identifica um ponto importado", async ({ page }) => {
	page.on("dialog", (dialog) => dialog.accept());
	await entrar(page, "gerente");
	await page.goto("/mapeamento?config=dados");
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
	await page.goto("/mapeamento?config=dados");
	const nome = `Área de teste ${crypto.randomUUID()}`;
	const arquivo = `<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Folder><name>Vendas</name><Placemark><name>${
		nome
	}</name><Style><PolyStyle><color>66332211</color></PolyStyle></Style><Polygon><outerBoundaryIs><LinearRing><coordinates>-35,-7 -34.99,-7 -35,-7.01 -35,-7</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Folder></Document></kml>`;
	page.on("dialog", (dialog) => dialog.accept());
	const entrada = page.getByLabel("Arquivo KML");
	await entrada.setInputFiles({
		name: "origem.kml",
		mimeType: "application/xml",
		buffer: Buffer.from(arquivo),
	});
	await expect(page.getByText(/locais encontrados/)).toBeVisible();
	const espera = page.waitForEvent("download");
	await page.getByRole("button", { name: "Exportar KML" }).click();
	const caminho = await (await espera).path();
	if (!caminho) throw new Error("Exportação indisponível.");
	await entrada.setInputFiles(caminho);
	await expect(page.getByText(/mantidos/)).toBeVisible();
	const resposta = await (await api.como("gerente")).get("/api/mapeamento");
	const areas = (
		resposta.json as { dados: { nome: string; versao: number; opacidade: number }[] }
	).dados.filter((area) => area.nome === nome);
	expect(areas).toHaveLength(1);
	expect(areas[0]).toMatchObject({ versao: 1, opacidade: 40 });
});

test("mapa e controles de desenho estão disponíveis ao entrar", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/mapeamento");
	await expect(page.getByLabel("Mapa das áreas", { exact: true })).toBeVisible();
	const arquivo = page.getByRole("button", { name: "Exibir arquivos" });
	await arquivo.click();
	await expect(arquivo).toHaveAttribute("aria-pressed", "true");
	await arquivo.click();
	await page.getByRole("button", { name: "Desenhar nova área" }).click();
	await expect(page.getByRole("button", { name: "Desenhar nova área" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await page.getByRole("button", { name: "Desenhar nova área" }).click();
	await expect(page.getByRole("button", { name: "Desenhar nova área" })).toHaveAttribute(
		"aria-pressed",
		"false",
	);
});
