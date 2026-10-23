import {
	caracteristicaDaVistoria,
	ambientesDaVistoria,
	distribuirMobilia,
	itemNoAmbiente,
} from "@crm/shared";
import { expect, test } from "vitest";
import JSZip from "jszip";
import { planejarVistoria, planilhaVistoria } from "../src/services/vistoria";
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
	const p = planejarVistoria(imovel);
	const nomes = p.ambientes.map((a) => a.nome);
	expect(nomes.filter((n) => n.startsWith("Quarto "))).toHaveLength(2);
	const suite = nomes.indexOf("Suíte — quarto");
	expect(suite).toBeGreaterThan(-1);
	expect(nomes[suite + 1]).toBe("Suíte — banheiro");
	expect(nomes.filter((n) => n.startsWith("Banheiro social"))).toHaveLength(1);
	expect(p.ambientes.every((a) => a.itens.slice(-3).every((i) => i === ""))).toBe(true);
	expect(p.ambientes.flatMap((a) => a.itens)).toContain("Micro-ondas");
	expect(p.ambientes.flatMap((a) => a.itens)).toContain("Air fryer");
	expect(p.ambientes.flatMap((a) => a.itens)).not.toContain("Piscina compartilhada");
	expect(p.ambientes.flatMap((a) => a.itens)).not.toContain("Geladeira");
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
			.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
			.map((n) => z.file(n)!.async("string")),
	);
	expect(sheets.some((s) => s.includes("Suíte — quarto") && s.includes("Suíte — banheiro"))).toBe(
		true,
	);
	expect(sheets.join("")).toContain("Excelente");
	expect(sheets.join("")).toContain("Observação");
	expect(sheets.join("")).toContain("Rua A &amp; B, 10");
	expect(sheets.join("")).not.toContain("<f>");
	expect(sheets.join("")).not.toContain("<v>0</v>");
});

test("características de ambientes não duplicam as quantidades cadastradas", () => {
	const p = planejarVistoria({
		...imovel,
		dados_complementares: { salas: 1, varandas: 1, dependencias: 1 },
		caracteristicas: [
			{ codigo: "sala_estar", nome: "Sala de estar", categoria: "imovel", grupo: "Ambientes" },
			{ codigo: "varanda", nome: "Varanda", categoria: "imovel", grupo: "Ambientes" },
			{ codigo: "dependencia", nome: "Dependência", categoria: "imovel", grupo: "Ambientes" },
		],
	});
	expect(p.ambientes.filter((a) => a.nome.startsWith("Sala"))).toHaveLength(1);
	expect(p.ambientes.filter((a) => a.nome.startsWith("Varanda"))).toHaveLength(1);
	expect(p.ambientes.filter((a) => a.nome.startsWith("Dependência"))).toHaveLength(1);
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
	const nomes = Object.keys(z.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
	expect(nomes).toHaveLength(1);
	const sheet = await z.file(nomes[0]!)!.async("string");
	expect(sheet.match(/ENDEREÇO ÚNICO/g)).toHaveLength(1);
	expect(sheet).not.toContain("<rowBreaks");
	expect(
		sheet.match(/r="[FIL]\d+" s="\d+" t="inlineStr"><is><t xml:space="preserve">☐/g),
	).toBeNull();
	expect(sheet).toContain('ref="E13:G13"');
	expect(sheet).toContain("<b/>");
	expect(sheet).toContain('fitToHeight="0"');
	const workbook = await z.file("xl/workbook.xml")!.async("string");
	expect(workbook).toContain("$13:$13");
	expect(await z.file("xl/styles.xml")!.async("string")).toContain("FF3AAA35");
	expect(z.file("xl/media/image1.png")).not.toBeNull();
	const numbers = [...sheet.matchAll(/<t[^>]*>(\d+)\.<\/t>/g)].map((m) => Number(m[1]));
	expect(numbers).toEqual(
		Array.from(
			{ length: plano.ambientes.reduce((n, a) => n + a.itens.length, 0) },
			(_, i) => i + 1,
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
	const sheet = await z.file("xl/worksheets/sheet1.xml")!.async("string");
	const styles = await z.file("xl/styles.xml")!.async("string");
	const cell = /<c r="F16" s="(\d+)"/.exec(sheet)!;
	const xfs = styles
		.split("<cellXfs")[1]!
		.split("</cellXfs>")[0]!
		.match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g)!;
	const fillId = Number(/fillId="(\d+)"/.exec(xfs[Number(cell[1])]!)![1]);
	const fills = styles
		.split("<fills")[1]!
		.split("</fills>")[0]!
		.match(/<fill>[\s\S]*?<\/fill>/g)!;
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
	const sheet = await z.file("xl/worksheets/sheet1.xml")!.async("string");
	const linha = [...sheet.matchAll(/<row\b[^>]*>[\s\S]*?<\/row>/g)].find((m) =>
		m[0].includes("Descarga/enchimento\nbacia"),
	)![0];
	expect(Number(/ht="([\d.]+)"/.exec(linha)![1])).toBeGreaterThanOrEqual(31.5);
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
	expect(plano.ambientes.map((a) => a.nome)).toEqual(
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
	expect(plano.ambientes.flatMap((a) => a.itens).some((i) => i.startsWith("Característica:"))).toBe(
		false,
	);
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
	const sheet = await z.file("xl/worksheets/sheet1.xml")!.async("string");
	const rows = [...sheet.matchAll(/<row\b[^>]*>[\s\S]*?<\/row>/g)].map((m) => m[0]);
	const item = rows.find((r) => r.includes(">Pintura<"))!;
	expect(Number(/ht="([\d.]+)"/.exec(item)![1])).toBeCloseTo(17.25);
	const before = rows[rows.findIndex((r) => r.includes(">Varanda<")) - 1]!;
	expect(before).toContain(">4.</t>");
	const drawing = await z.file("xl/drawings/drawing1.xml")!.async("string");
	expect(drawing).not.toContain('name="Avaliação');
	const styles = await z.file("xl/styles.xml")!.async("string");
	const xfs = styles
		.split("<cellXfs")[1]!
		.split("</cellXfs>")[0]!
		.match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g)!;
	const borders = styles
		.split("<borders")[1]!
		.split("</borders>")[0]!
		.match(/<border\b[^>]*\/>|<border\b[^>]*>[\s\S]*?<\/border>/g)!;
	for (const cell of ["F16", "I16", "L16", "F22", "I22", "L22"]) {
		const style = Number(new RegExp(`<c r="${cell}" s="(\\d+)"`).exec(sheet)![1]);
		const border = borders[Number(/borderId="(\d+)"/.exec(xfs[style]!)![1])]!;
		for (const edge of ["left", "right", "top", "bottom"])
			expect(border).toContain(`<${edge} style="thin"`);
	}
});

test.each(["Flat", "Kitnet", "Kitnete", "Quitinete"])(
	"vistoria aceita %s e preserva o tipo no título",
	(tipo) => {
		const plano = planejarVistoria({ ...imovel, tipo_imovel: tipo });
		expect(plano.modelo).toContain(tipo === "Flat" ? "Flat" : "Kitnet");
		expect(plano.ambientes.some((a) => a.nome.includes("Suíte"))).toBe(true);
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
	const sheet = await z.file("xl/worksheets/sheet1.xml")!.async("string");
	const rows = [...sheet.matchAll(/<row\b[^>]*>[\s\S]*?<\/row>/g)].map((m) => m[0]);
	for (const item of ["Descarga", "Ducha do vaso sanitário", "Vaso sanitário"]) {
		const row = rows.find((r) => r.includes(`>${item}<`))!;
		expect(Number(/ht="([\d.]+)"/.exec(row)![1])).toBeCloseTo(17.25);
	}
	const drawing = await z.file("xl/drawings/drawing1.xml")!.async("string");
	expect(drawing).not.toContain("a:srcRect");
	const logo = /<xdr:ext cx="(\d+)" cy="(\d+)"/.exec(drawing)!;
	expect(Number(logo[1]) / Number(logo[2])).toBeCloseTo(2048 / 1152, 3);
});

test("vistoria exclui infraestrutura e áreas comuns mesmo importadas como imóvel", () => {
	const p = planejarVistoria({
		...imovel,
		caracteristicas: [
			{ codigo: "elevador", nome: "Elevador", categoria: "imovel", grupo: "Infraestrutura" },
			{ codigo: "piscina", nome: "Piscina", categoria: "imovel", grupo: "Áreas Comuns" },
			{ codigo: "portaria", nome: "Portaria", categoria: "imovel", grupo: "Área comum" },
		],
	});
	expect(p.ambientes.flatMap((a) => a.itens)).not.toEqual(expect.arrayContaining(["Elevador"]));
	expect(p.ambientes.flatMap((a) => a.itens)).not.toContain("Piscina");
	expect(p.ambientes.flatMap((a) => a.itens)).not.toContain("Portaria");
});
test("mobília fica no ambiente escolhido, eletrodomésticos na cozinha e camas sem inferência", () => {
	const p = planejarVistoria({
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
	expect(p.ambientes.find((a) => a.nome === "Cozinha")!.itens).toContain("Micro-ondas");
	expect(p.ambientes.find((a) => a.nome === "Quarto 1")!.itens).toContain("Cama de casal");
	expect(p.ambientes.find((a) => a.nome === "Quarto 2")!.itens).not.toContain("Cama de casal");
	expect(p.ambientes.find((a) => a.nome === "Sala")!.itens).toContain("Sofá");
	expect(p.ambientes.find((a) => a.nome === "Sala")!.itens).not.toContain("Micro-ondas");
	expect(p.ambientes.flatMap((a) => a.itens)).not.toContain("Cama de solteiro");
	expect(p.ambientes.every((a) => a.itens.slice(-3).every((i) => i === ""))).toBe(true);
});
test("não mobiliado ignora a distribuição de mobília e mantém ficha padrão", () => {
	const a = planejarVistoria({ ...imovel, mobiliado: false });
	const b = planejarVistoria({
		...imovel,
		mobiliado: false,
		caracteristicas: [],
		dados_complementares: {
			...imovel.dados_complementares,
			vistoria_mobilia: { "quartos:1": ["cama_casal"] },
		},
	});
	expect(a.ambientes).toEqual(b.ambientes);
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
	expect(plano.ambientes.some((a) => /garagem/i.test(a.nome))).toBe(false);
	const zip = await JSZip.loadAsync(
		await planilhaVistoria(plano, { endereco: "Rua QA", locadores: "A", locatarios: "B" }),
	);
	expect(await zip.file("xl/worksheets/sheet1.xml")!.async("string")).not.toContain(
		"Vaga de garagem",
	);
});

test("cozinha sem contagem importada é inferida dos eletrodomésticos selecionados", () => {
	const plano = planejarVistoria({ ...imovel, dados_complementares: { salas: 1 } });
	expect(plano.ambientes.find((a) => a.nome === "Cozinha")?.itens).toContain("Micro-ondas");
	expect(plano.ambientes.find((a) => a.nome === "Cozinha")?.itens).toContain("Air fryer");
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
	const sheet = await zip.file("xl/worksheets/sheet1.xml")!.async("string");
	for (const item of ["Cama de casal", "Sofá", "Fogão", "Geladeira"]) expect(sheet).toContain(item);
});

test("seleção por ambiente não oferece camas na cozinha ou nos banheiros", () => {
	const rooms = ambientesDaVistoria(imovel);
	const cama = { codigo: "cama_casal", nome: "Cama de casal", categoria: "imovel" };
	const fogao = { codigo: "fogao", nome: "Fogão", categoria: "imovel" };
	expect(
		itemNoAmbiente(
			cama,
			rooms.find((r) => r.tipo === "quartos")!,
		),
	).toBe(true);
	expect(
		itemNoAmbiente(
			cama,
			rooms.find((r) => r.tipo === "cozinhas")!,
		),
	).toBe(false);
	expect(
		itemNoAmbiente(
			cama,
			rooms.find((r) => r.tipo === "banheiros")!,
		),
	).toBe(false);
	expect(
		itemNoAmbiente(
			fogao,
			rooms.find((r) => r.tipo === "cozinhas")!,
		),
	).toBe(true);
	expect(
		itemNoAmbiente(
			fogao,
			rooms.find((r) => r.tipo === "quartos")!,
		),
	).toBe(false);
});
