import JSZip from "jszip";
import { expect, test } from "vitest";

import {
	ambientesDaVistoria,
	caracteristicaDaVistoria,
	distribuirMobilia,
	itemNoAmbiente,
} from "@crm/shared";
import { presente } from "@crm/testing";

import { planejarVistoria, planilhaVistoria } from "../../src/contratos/vistoria";
import { casar, entre, lerParte } from "../apoio/office";

const imovel = {
	tipo_imovel: "apartamento",
	mobiliado: true,
	quartos: 3,
	suites: 1,
	banheiros: 2,
	vagas_garagem: 1,
	dados_complementares: { salas: 1, cozinhas: 1 },
	caracteristicas: [
		{ codigo: "microondas", nome: "Micro-ondas", categoria: "imovel" },
		{ codigo: "airfryer", nome: "Air fryer", categoria: "imovel" },
		{ codigo: "piscina_condominio", nome: "Piscina compartilhada", categoria: "condominio" },
	],
};
test("vistoria desconta suítes dos totais e mantém seu banheiro adjacente", () => {
	const plano = planejarVistoria(imovel);
	const nomes = plano.ambientes.map((ambiente) => ambiente.nome);
	expect(nomes.filter((nome) => nome.startsWith("Quarto "))).toHaveLength(2);
	const suite = nomes.indexOf("Suíte — quarto");
	expect(suite).toBeGreaterThan(-1);
	expect(nomes[suite + 1]).toBe("Suíte — banheiro");
	expect(nomes.filter((nome) => nome.startsWith("Banheiro social"))).toHaveLength(1);
	expect(
		plano.ambientes.every((ambiente) => ambiente.itens.slice(-3).every((item) => item === "")),
	).toBe(true);
	expect(plano.ambientes.flatMap((ambiente) => ambiente.itens)).toContain("Micro-ondas");
	expect(plano.ambientes.flatMap((ambiente) => ambiente.itens)).toContain("Air fryer");
	expect(plano.ambientes.flatMap((ambiente) => ambiente.itens)).not.toContain(
		"Piscina compartilhada",
	);
	expect(plano.ambientes.flatMap((ambiente) => ambiente.itens)).not.toContain("Geladeira");
});
test("vistoria recusa contagens incoerentes e tipo sem modelo, sem inventar ambientes", () => {
	expect(() => planejarVistoria({ ...imovel, suites: 4 })).toThrow(/suítes/i);
	expect(() => planejarVistoria({ ...imovel, tipo_imovel: "terreno" })).toThrow(/modelo/i);
	expect(() => planejarVistoria({ ...imovel, quartos: 10000 })).toThrow(/quantidade/i);
});
test.each(["casa", "apartamento"])("modelos residenciais %s e comerciais", (tipo) => {
	for (const mobiliado of [true, false])
		expect(planejarVistoria({ ...imovel, tipo_imovel: tipo, mobiliado }).modelo).toContain(
			`${mobiliado ? "" : "não "}mobiliad${tipo === "casa" ? "a" : "o"}`,
		);
	expect(
		planejarVistoria({
			...imovel,
			tipo_imovel: "casa",
			dados_complementares: { uso: "comercial", salas: 2 },
		}).modelo,
	).toBe("Casa comercial");
	expect(planejarVistoria({ ...imovel, tipo_imovel: "loja", quartos: 0, suites: 0 }).modelo).toBe(
		"Loja comercial",
	);
});
test("Excel é editável, avaliações vazias, três linhas livres e suíte na mesma folha", async () => {
	const bytes = await planilhaVistoria(planejarVistoria(imovel), {
		endereco: "Rua A & B, 10",
		locadores: "Pessoa A",
		locatarios: "Pessoa B",
	});
	const z = await JSZip.loadAsync(bytes);
	const sheets = await Promise.all(
		Object.keys(z.files)
			.filter((nome) => /^xl\/worksheets\/sheet\d+\.xml$/.test(nome))
			.map((nome) => lerParte(z, nome)),
	);
	expect(
		sheets.some(
			(planilha) => planilha.includes("Suíte — quarto") && planilha.includes("Suíte — banheiro"),
		),
	).toBe(true);
	expect(sheets.join("")).toContain("Excelente");
	expect(sheets.join("")).toContain("Observação");
	expect(sheets.join("")).toContain("Rua A &amp; B, 10");
	expect(sheets.join("")).not.toContain("<f>");
	expect(sheets.join("")).not.toContain("<v>0</v>");
});

test("características de ambientes não duplicam as quantidades cadastradas", () => {
	const plano = planejarVistoria({
		...imovel,
		dados_complementares: { salas: 1, varandas: 1, dependencias: 1 },
		caracteristicas: [
			{ codigo: "sala_estar", nome: "Sala de estar", categoria: "imovel", grupo: "Ambientes" },
			{ codigo: "varanda", nome: "Varanda", categoria: "imovel", grupo: "Ambientes" },
			{ codigo: "dependencia", nome: "Dependência", categoria: "imovel", grupo: "Ambientes" },
		],
	});
	expect(plano.ambientes.filter((ambiente) => ambiente.nome.startsWith("Sala"))).toHaveLength(1);
	expect(plano.ambientes.filter((ambiente) => ambiente.nome.startsWith("Varanda"))).toHaveLength(1);
	expect(
		plano.ambientes.filter((ambiente) => ambiente.nome.startsWith("Dependência")),
	).toHaveLength(1);
});

test("vistoria preserva o modelo verde em folha contínua, cabeçalho único e numeração global", async () => {
	const plano = planejarVistoria(imovel);
	const z = await JSZip.loadAsync(
		await planilhaVistoria(plano, {
			endereco: "ENDEREÇO ÚNICO",
			locadores: "LOCADOR ÚNICO",
			locatarios: "LOCATÁRIO ÚNICO",
		}),
	);
	const nomes = Object.keys(z.files).filter((nome) => /^xl\/worksheets\/sheet\d+\.xml$/.test(nome));
	expect(nomes).toHaveLength(1);
	const sheet = await lerParte(z, presente(nomes[0], "planilha"));
	expect(sheet.match(/ENDEREÇO ÚNICO/g)).toHaveLength(1);
	expect(sheet).not.toContain("<rowBreaks");
	expect(
		sheet.match(/r="[FIL]\d+" s="\d+" t="inlineStr"><is><t xml:space="preserve">☐/g),
	).toBeNull();
	expect(sheet).toContain('ref="E13:G13"');
	expect(sheet).toContain("<b/>");
	expect(sheet).toContain('fitToHeight="0"');
	const workbook = await lerParte(z, "xl/workbook.xml");
	expect(workbook).toContain("$13:$13");
	expect(await lerParte(z, "xl/styles.xml")).toContain("FF3AAA35");
	expect(z.file("xl/media/image1.png")).not.toBeNull();
	const numbers = [...sheet.matchAll(/<t[^>]*>(\d+)\.<\/t>/g)].map((achado) => Number(achado[1]));
	expect(numbers).toEqual(
		Array.from(
			{ length: plano.ambientes.reduce((total, ambiente) => total + ambiente.itens.length, 0) },
			(_, posicao) => posicao + 1,
		),
	);
});

test.each([
	"Apartamento não mobiliado",
	"Apartamento mobiliado",
	"Casa não mobiliada",
	"Casa mobiliada",
])("avaliações mantêm fundo branco no modelo %s", async (modelo) => {
	const z = await JSZip.loadAsync(
		await planilhaVistoria(
			{ modelo, ambientes: [{ nome: "Sala", grupo: "Sala", itens: ["Pintura"] }] },
			{ endereco: "Rua QA", locadores: "A", locatarios: "B" },
		),
	);
	const sheet = await lerParte(z, "xl/worksheets/sheet1.xml");
	const styles = await lerParte(z, "xl/styles.xml");
	const cell = casar(/<c r="F16" s="(\d+)"/, sheet);
	const xfs =
		entre(styles, "<cellXfs", "</cellXfs>").match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g) ?? [];
	const fillId = Number(casar(/fillId="(\d+)"/, presente(xfs[Number(cell[1])], "estilo"))[1]);
	const fills = entre(styles, "<fills", "</fills>").match(/<fill>[\s\S]*?<\/fill>/g) ?? [];
	expect(fills[fillId]).toMatch(/patternType="none"|rgb="FFFFFFFF"/);
	expect(xfs[Number(cell[1])]).toContain('horizontal="center"');
});

test("itens longos recebem altura suficiente para preencher sem cortar palavras", async () => {
	const z = await JSZip.loadAsync(
		await planilhaVistoria(
			{
				modelo: "Casa não mobiliada",
				ambientes: [{ nome: "Banheiro", grupo: "Banheiro", itens: ["Descarga/enchimento\nbacia"] }],
			},
			{ endereco: "Rua QA", locadores: "A", locatarios: "B" },
		),
	);
	const sheet = await lerParte(z, "xl/worksheets/sheet1.xml");
	const [linha] = presente(
		[...sheet.matchAll(/<row\b[^>]*>[\s\S]*?<\/row>/g)].find((achado) =>
			achado[0].includes("Descarga/enchimento\nbacia"),
		),
		"linha da descarga",
	);
	expect(Number(casar(/ht="([\d.]+)"/, linha)[1])).toBeGreaterThanOrEqual(31.5);
});

test("ambientes usam os nomes cadastrados, números só para repetidos e terraço separado", () => {
	const plano = planejarVistoria({
		...imovel,
		dados_complementares: { salas: 1, cozinhas: 1, varandas: 1, terracos: 1 },
		caracteristicas: [
			{ codigo: "sala_tv", nome: "Sala de TV", categoria: "imovel", grupo: "Ambientes" },
			{ codigo: "cozinha", nome: "Cozinha", categoria: "imovel", grupo: "Ambientes" },
		],
	});
	expect(plano.ambientes.map((ambiente) => ambiente.nome)).toEqual(
		expect.arrayContaining([
			"Sala de TV",
			"Cozinha",
			"Varanda",
			"Terraço",
			"Quarto 1",
			"Quarto 2",
			"Suíte — quarto",
			"Suíte — banheiro",
		]),
	);
	expect(
		plano.ambientes
			.flatMap((ambiente) => ambiente.itens)
			.some((item) => item.startsWith("Característica:")),
	).toBe(false);
});

test("itens crescem 10%, quadrados acompanham a altura e não há faixa antes do ambiente", async () => {
	const z = await JSZip.loadAsync(
		await planilhaVistoria(
			{
				modelo: "Apartamento não mobiliado",
				ambientes: [
					{ nome: "Sala", grupo: "Sala", itens: ["Pintura", "", "", ""] },
					{ nome: "Varanda", grupo: "Varanda", itens: ["Piso"] },
				],
			},
			{ endereco: "Rua QA", locadores: "A", locatarios: "B" },
		),
	);
	const sheet = await lerParte(z, "xl/worksheets/sheet1.xml");
	const rows = [...sheet.matchAll(/<row\b[^>]*>[\s\S]*?<\/row>/g)].map((achado) => achado[0]);
	const item = presente(
		rows.find((linha) => linha.includes(">Pintura<")),
		"item",
	);
	expect(Number(casar(/ht="([\d.]+)"/, item)[1])).toBeCloseTo(17.25);
	const before = presente(rows[rows.findIndex((linha) => linha.includes(">Varanda<")) - 1], "item");
	expect(before).toContain(">4.</t>");
	const drawing = await lerParte(z, "xl/drawings/drawing1.xml");
	expect(drawing).not.toContain('name="Avaliação');
	const styles = await lerParte(z, "xl/styles.xml");
	const xfs =
		entre(styles, "<cellXfs", "</cellXfs>").match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g) ?? [];
	const borders =
		entre(styles, "<borders", "</borders>").match(
			/<border\b[^>]*\/>|<border\b[^>]*>[\s\S]*?<\/border>/g,
		) ?? [];
	for (const cell of ["F16", "I16", "L16", "F22", "I22", "L22"]) {
		const style = Number(casar(new RegExp(`<c r="${cell}" s="(\\d+)"`), sheet)[1]);
		const border = presente(
			borders[Number(casar(/borderId="(\d+)"/, presente(xfs[style], "item"))[1])],
			"borda",
		);
		for (const edge of ["left", "right", "top", "bottom"])
			expect(border).toContain(`<${edge} style="thin"`);
	}
});

test.each(["Flat", "Kitnet", "Kitnete", "Quitinete"])(
	"vistoria aceita %s e preserva o tipo no título",
	(tipo) => {
		const plano = planejarVistoria({ ...imovel, tipo_imovel: tipo });
		expect(plano.modelo).toContain(tipo === "Flat" ? "Flat" : "Kitnet");
		expect(plano.ambientes.some((ambiente) => ambiente.nome.includes("Suíte"))).toBe(true);
	},
);

test("ducha mantém a altura padrão e logo preserva proporção sem recorte", async () => {
	const z = await JSZip.loadAsync(
		await planilhaVistoria(
			{
				modelo: "Casa não mobiliada",
				ambientes: [
					{
						nome: "Banheiro",
						grupo: "Banheiro",
						itens: ["Descarga", "Ducha do vaso sanitário", "Vaso sanitário"],
					},
				],
			},
			{ endereco: "Rua QA", locadores: "A", locatarios: "B" },
		),
	);
	const sheet = await lerParte(z, "xl/worksheets/sheet1.xml");
	const rows = [...sheet.matchAll(/<row\b[^>]*>[\s\S]*?<\/row>/g)].map((achado) => achado[0]);
	for (const item of ["Descarga", "Ducha do vaso sanitário", "Vaso sanitário"]) {
		const row = presente(
			rows.find((linha) => linha.includes(`>${item}<`)),
			"item",
		);
		expect(Number(casar(/ht="([\d.]+)"/, row)[1])).toBeCloseTo(17.25);
	}
	const drawing = await lerParte(z, "xl/drawings/drawing1.xml");
	expect(drawing).not.toContain("a:srcRect");
	const logo = casar(/<xdr:ext cx="(\d+)" cy="(\d+)"/, drawing);
	expect(Number(logo[1]) / Number(logo[2])).toBeCloseTo(2048 / 1152, 3);
});

test("vistoria exclui infraestrutura e áreas comuns mesmo importadas como imóvel", () => {
	const plano = planejarVistoria({
		...imovel,
		caracteristicas: [
			{ codigo: "elevador", nome: "Elevador", categoria: "imovel", grupo: "Infraestrutura" },
			{ codigo: "piscina", nome: "Piscina", categoria: "imovel", grupo: "Áreas Comuns" },
			{ codigo: "portaria", nome: "Portaria", categoria: "imovel", grupo: "Área comum" },
		],
	});
	expect(plano.ambientes.flatMap((ambiente) => ambiente.itens)).not.toEqual(
		expect.arrayContaining(["Elevador"]),
	);
	expect(plano.ambientes.flatMap((ambiente) => ambiente.itens)).not.toContain("Piscina");
	expect(plano.ambientes.flatMap((ambiente) => ambiente.itens)).not.toContain("Portaria");
});
test("mobília fica no ambiente escolhido, eletrodomésticos na cozinha e camas sem inferência", () => {
	const plano = planejarVistoria({
		...imovel,
		dados_complementares: {
			...imovel.dados_complementares,
			vistoria_mobilia: { "quartos:1": ["cama_casal"], "salas:1": ["sofa", "microondas"] },
		},
		caracteristicas: [
			...imovel.caracteristicas,
			{ codigo: "cama_casal", nome: "Cama de casal", categoria: "imovel" },
			{ codigo: "cama_solteiro", nome: "Cama de solteiro", categoria: "imovel" },
			{ codigo: "sofa", nome: "Sofá", categoria: "imovel" },
		],
	});
	expect(
		presente(
			plano.ambientes.find((ambiente) => ambiente.nome === "Cozinha"),
			"item",
		).itens,
	).toContain("Micro-ondas");
	expect(
		presente(
			plano.ambientes.find((ambiente) => ambiente.nome === "Quarto 1"),
			"item",
		).itens,
	).toContain("Cama de casal");
	expect(
		presente(
			plano.ambientes.find((ambiente) => ambiente.nome === "Quarto 2"),
			"item",
		).itens,
	).not.toContain("Cama de casal");
	expect(
		presente(
			plano.ambientes.find((ambiente) => ambiente.nome === "Sala"),
			"item",
		).itens,
	).toContain("Sofá");
	expect(
		presente(
			plano.ambientes.find((ambiente) => ambiente.nome === "Sala"),
			"item",
		).itens,
	).not.toContain("Micro-ondas");
	expect(plano.ambientes.flatMap((ambiente) => ambiente.itens)).not.toContain("Cama de solteiro");
	expect(
		plano.ambientes.every((ambiente) => ambiente.itens.slice(-3).every((item) => item === "")),
	).toBe(true);
});
test("não mobiliado ignora a distribuição de mobília e mantém ficha padrão", () => {
	const planoSemMobilia = planejarVistoria({ ...imovel, mobiliado: false });
	const planoMobiliado = planejarVistoria({
		...imovel,
		mobiliado: false,
		caracteristicas: [],
		dados_complementares: {
			...imovel.dados_complementares,
			vistoria_mobilia: { "quartos:1": ["cama_casal"] },
		},
	});
	expect(planoSemMobilia.ambientes).toEqual(planoMobiliado.ambientes);
});

test("grupos comuns são excluídos e múltiplas cozinhas não recebem itens por adivinhação", () => {
	for (const grupo of ["Infraestrutura", "Área comum", "Áreas comuns"])
		expect(
			caracteristicaDaVistoria({ codigo: "teste", nome: "Teste", categoria: "imovel", grupo }),
		).toBe(false);
	const rooms = ambientesDaVistoria({ ...imovel, dados_complementares: { cozinhas: 2 } });
	const automatico = distribuirMobilia(rooms, imovel.caracteristicas, {});
	expect(automatico["cozinhas:1"]).toEqual([]);
	expect(automatico["cozinhas:2"]).toEqual([]);
	const explicito = distribuirMobilia(rooms, imovel.caracteristicas, {
		"cozinhas:2": ["microondas"],
	});
	expect(explicito["cozinhas:2"]).toEqual(["microondas"]);
});

test("garagem não integra os ambientes nem a planilha de vistoria", async () => {
	const plano = planejarVistoria({ ...imovel, vagas_garagem: 3 });
	expect(plano.ambientes.some((ambiente) => /garagem/i.test(ambiente.nome))).toBe(false);
	const zip = await JSZip.loadAsync(
		await planilhaVistoria(plano, { endereco: "Rua QA", locadores: "A", locatarios: "B" }),
	);
	expect(await lerParte(zip, "xl/worksheets/sheet1.xml")).not.toContain("Vaga de garagem");
});

test("cozinha sem contagem importada é inferida dos eletrodomésticos selecionados", () => {
	const plano = planejarVistoria({ ...imovel, dados_complementares: { salas: 1 } });
	expect(plano.ambientes.find((ambiente) => ambiente.nome === "Cozinha")?.itens).toContain(
		"Micro-ondas",
	);
	expect(plano.ambientes.find((ambiente) => ambiente.nome === "Cozinha")?.itens).toContain(
		"Air fryer",
	);
});

test("mobília de localização única é distribuída, mas não camas entre quartos distintos", () => {
	const features = [
		{ codigo: "sofa", nome: "Sofá", categoria: "imovel" },
		{ codigo: "cama_casal", nome: "Cama de casal", categoria: "imovel" },
	];
	const rooms = ambientesDaVistoria({ ...imovel, quartos: 1, suites: 0 });
	const auto = distribuirMobilia(rooms, features, {});
	expect(auto["salas:1"]).toContain("sofa");
	expect(auto["quartos:1"]).toContain("cama_casal");
	expect(distribuirMobilia(ambientesDaVistoria(imovel), features, {})["quartos:1"]).not.toContain(
		"cama_casal",
	);
	expect(distribuirMobilia(rooms, features, { "salas:1": [] })["salas:1"]).toEqual([]);
});

test("mobiliado importado com código Imobzi habilita mobília no Excel", async () => {
	const plano = planejarVistoria({
		...imovel,
		mobiliado: false,
		dados_complementares: {
			salas: 1,
			cozinhas: 1,
			vistoria_mobilia: { "quartos:1": ["cama_casal"] },
		},
		caracteristicas: [
			...imovel.caracteristicas,
			{ codigo: "imobzi_marca", nome: "Mobiliado", categoria: "imovel", grupo: "Imóvel" },
			{ codigo: "cama_casal", nome: "Cama de casal", categoria: "imovel" },
			{ codigo: "sofa", nome: "Sofá", categoria: "imovel" },
			{ codigo: "fogao", nome: "Fogão", categoria: "imovel" },
			{ codigo: "geladeira", nome: "Geladeira", categoria: "imovel" },
		],
	});
	expect(plano.modelo).toBe("Apartamento mobiliado");
	const zip = await JSZip.loadAsync(
		await planilhaVistoria(plano, { endereco: "Rua QA", locadores: "A", locatarios: "B" }),
	);
	const sheet = await lerParte(zip, "xl/worksheets/sheet1.xml");
	for (const item of ["Cama de casal", "Sofá", "Fogão", "Geladeira"]) expect(sheet).toContain(item);
});

test("seleção por ambiente não oferece camas na cozinha ou nos banheiros", () => {
	const rooms = ambientesDaVistoria(imovel);
	const cama = { codigo: "cama_casal", nome: "Cama de casal", categoria: "imovel" };
	const fogao = { codigo: "fogao", nome: "Fogão", categoria: "imovel" };
	expect(
		itemNoAmbiente(
			cama,
			presente(
				rooms.find((ambiente) => ambiente.tipo === "quartos"),
				"item",
			),
		),
	).toBe(true);
	expect(
		itemNoAmbiente(
			cama,
			presente(
				rooms.find((ambiente) => ambiente.tipo === "cozinhas"),
				"item",
			),
		),
	).toBe(false);
	expect(
		itemNoAmbiente(
			cama,
			presente(
				rooms.find((ambiente) => ambiente.tipo === "banheiros"),
				"item",
			),
		),
	).toBe(false);
	expect(
		itemNoAmbiente(
			fogao,
			presente(
				rooms.find((ambiente) => ambiente.tipo === "cozinhas"),
				"item",
			),
		),
	).toBe(true);
	expect(
		itemNoAmbiente(
			fogao,
			presente(
				rooms.find((ambiente) => ambiente.tipo === "quartos"),
				"item",
			),
		),
	).toBe(false);
});
