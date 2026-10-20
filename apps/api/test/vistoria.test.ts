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
	const suite = nomes.indexOf("Suíte 1 — quarto");
	expect(suite).toBeGreaterThan(-1);
	expect(nomes[suite + 1]).toBe("Suíte 1 — banheiro");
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
	expect(
		sheets.some((s) => s.includes("Suíte 1 — quarto") && s.includes("Suíte 1 — banheiro")),
	).toBe(true);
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
