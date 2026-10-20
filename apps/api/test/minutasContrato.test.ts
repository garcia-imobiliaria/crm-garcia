import { expect, test } from "vitest";
import * as extenso from "../src/services/extensoContrato";
import { gerarLocacao } from "../src/services/minutaLocacao";
import { gerarVenda } from "../src/services/minutaVenda";
import { prepararModeloBase } from "../src/services/modeloBaseContrato";
import { modeloLocacao } from "../src/services/modelosContrato";
import { locacao, pessoa, venda } from "./support/contratos";

/**
 * All replaced paragraphs of a generated document, joined.
 *
 * @param s - Replacements by paragraph index.
 *
 * @returns The text of every replaced paragraph.
 */
const tudo = (s: Record<number, string>) => Object.values(s).join("\n");

test("locação preenche os modelos sem variáveis ou exemplos do arquivo original", () => {
	for (const garantia of ["fiador", "seguro", "caucao"] as const) {
		const c = gerarLocacao(locacao(garantia));
		const texto = tudo(c.substituicoes);
		expect(texto, garantia).not.toMatch(
			/NOME COMPLETO|CPF xxx|sigla rg|valor por extenso|xx por extenso|IGPM ou IGP/i,
		);
		expect(texto).toContain(extenso.dinheiro("1000.00"));
		expect(texto).toContain(extenso.data("2026-05-22"));
		expect(texto).toContain(extenso.data("2027-05-22"));
		expect(texto).toContain("do IGP-M,");
		expect(c.local).toBe("João Pessoa, 20 de maio de 2026.");
		expect(c.semAdministradora).toBe(false);
		if (garantia === "seguro") expect(texto).toContain("25.027.928/0001-90");
		else expect(texto).not.toContain("LOFT");
	}
	expect(gerarLocacao(locacao("caucao")).titulo).toBe(
		"CONTRATO DE LOCAÇÃO RESIDENCIAL, COM CAUÇÃO",
	);
	expect(gerarLocacao(locacao("caucao")).substituicoes[102]).toBe(
		"CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO",
	);
	expect(gerarLocacao(locacao("seguro")).titulo).toBe(modeloLocacao("seguro")[0]?.texto);
	expect(gerarLocacao(locacao("caucao")).substituicoes[10]).toBe("");
});

test("prazo e valores usam as datas e o aluguel da versão", () => {
	const d = { ...locacao("fiador"), aluguel: "1280.35", inicio: "2024-02-29", fim: "2025-03-01" };
	const texto = tudo(gerarLocacao(d).substituicoes);
	expect(texto).toContain(extenso.dinheiro("1280.35"));
	expect(texto).toContain("12 (doze) meses e 1 (um) dia");
	expect(texto).toContain(extenso.data("2024-02-29"));
});

test("contato e cônjuge preservam telefone, e-mail e RG opcional; locatário sem endereço", () => {
	const d = locacao("fiador");
	const locataria = d.locatarios[0];
	if (!locataria) throw new Error("Locação sem locatária.");
	Object.assign(locataria, { telefone: "(83) 99999-0000", email: "locataria@example.com" });
	locataria.conjuge = {
		...pessoa("Pessoa D", "99422233344"),
		telefone: "(83) 98888-0000",
		email: "conjuge@example.com",
		rg: "1234",
		orgao_expedidor: "SSP/PB",
	};
	const texto = gerarLocacao(d).substituicoes[9] ?? "";
	expect(texto).toContain("(83) 99999-0000");
	expect(texto).toContain("locataria@example.com");
	expect(texto).not.toContain("conjuge@example.com");
	expect(texto).toContain("RG nº 1234 SSP/PB");
	expect(texto).not.toContain("Rua de Teste");
});

test("fiador usa endereço e os dois parágrafos removidos do modelo ficam vazios", () => {
	const c = gerarLocacao(locacao("fiador"));
	const texto = tudo(c.substituicoes);
	expect(c.substituicoes[10]).toContain("Rua de Teste");
	expect(c.substituicoes[27]).toBe("");
	expect(c.substituicoes[29]).toBe("");
	expect(texto).toMatch(/Os FIADORES renunciam/);
	expect(texto).toMatch(/Os FIADORES não se eximirão/);
	expect(texto).not.toContain("Tag do portão");
	expect(texto).not.toContain("remanejamento do painel");
});

test("inclusões de condomínio, água e gás são descritas conforme as opções", () => {
	for (const garantia of ["fiador", "seguro"] as const)
		for (const agua of [false, true])
			for (const gas of [false, true]) {
				const d = {
					...locacao(garantia),
					condominio_incluso: true,
					agua_inclusa: agua,
					gas_incluso: gas,
				};
				const texto =
					Object.values(gerarLocacao(d).substituicoes).find((t) =>
						t.startsWith("Como aluguel mensal"),
					) ?? "";
				expect(texto).toContain("já incluso o condomínio");
				expect(texto).not.toMatch(/Água não inclusa|gás não incluso/);
				if (agua) expect(texto).toContain("Água inclusa");
				if (gas) expect(texto).toMatch(/gás incluso/i);
				if (agua && !gas) expect(texto).toContain("condomínio (Água inclusa).");
			}
});

test("locação omite contato e assinatura do locador; pagamento usa o dia do vencimento", () => {
	for (const garantia of ["fiador", "seguro"] as const) {
		const d = { ...locacao(garantia), pagamento: "boleto" as const, vencimento: "2026-06-05" };
		const locadora = d.locadores[0];
		if (!locadora) throw new Error("Locação sem locadora.");
		Object.assign(locadora, { telefone: "TELEFONE DO LOCADOR", email: "locador@example.com" });
		const c = gerarLocacao(d);
		expect(c.substituicoes[4]).not.toContain("TELEFONE");
		expect(c.substituicoes[4]).not.toContain("@");
		expect(c.pares.flat().every((p) => !/^locador/i.test(p.papel))).toBe(true);
		expect(tudo(c.substituicoes)).toMatch(/no dia 5 de todo mês mediante boleto bancário/);
	}
});

test("padrões da configuração substituem multa, juros e multa rescisória", () => {
	const d = {
		...locacao("fiador"),
		padroes: { multa_atraso: "10", juros_mensal: "2", multa_rescisao: "3" },
	};
	const texto = tudo(gerarLocacao(d).substituicoes);
	expect(texto).toContain("multa de 10% sobre");
	expect(texto).toContain("juros de mora de 2% ao mês");
	expect(texto).toContain("multa no valor de 03 aluguéis");
});

test("assinaturas: locatários e fiadores com cônjuge e documento; testemunhas em branco quando ausentes", () => {
	const d = locacao("fiador");
	const c = gerarLocacao(d);
	expect(c.pares).toEqual([
		[{ nome: "Pessoa B", papel: "Locatária", documento: "CPF: 992.222.333-44" }],
		[{ nome: "Pessoa C", papel: "Fiadora", documento: "CPF: 993.222.333-44" }],
		[
			{ nome: "", papel: "Testemunha", documento: "CPF:" },
			{ nome: "", papel: "Testemunha", documento: "CPF:" },
		],
	]);
	const comTestemunhas = gerarLocacao({
		...d,
		testemunhas: [
			{ nome: "Teste Um", cpf: "11122233344" },
			{ nome: "Teste Dois", cpf: "" },
		],
	});
	expect(comTestemunhas.pares.at(-1)).toEqual([
		{ nome: "Teste Um", papel: "Testemunha", documento: "CPF: 111.222.333-44" },
		{ nome: "Teste Dois", papel: "Testemunha", documento: "CPF:" },
	]);
	expect(c.nomes).toEqual(["Pessoa A", "Pessoa B", "Pessoa C"]);
});

test("venda substitui as variáveis do modelo de herdeiros com valores por extenso", () => {
	const d = venda();
	d.venda.prazo_posse = "1";
	const c = gerarVenda(d);
	expect(tudo(c.substituicoes)).not.toMatch(/xxx|nome completo/i);
	expect(c.substituicoes[15]).toContain(extenso.dinheiro(d.aluguel));
	expect(c.substituicoes[47]).toMatch(/1 \(um\) dia a contar/);
	expect(c.substituicoes[19]).toMatch(/setenta e cinco mil reais/);
	expect(c.local).toContain(extenso.data(d.assinatura));
	expect(c.semAdministradora).toBe(true);
	expect(c.pares.map((linha) => linha.map((p) => p.papel))).toEqual([
		["Vendedora"],
		["Compradora"],
	]);
});

test("modelos base têm campos descritivos e nenhum dado de cadastro ou de exemplo", () => {
	for (const [m, g] of [
		["locacao", "fiador"],
		["locacao", "seguro"],
		["locacao", "caucao"],
		["venda", ""],
	] as const) {
		const p = prepararModeloBase(m, g);
		const t = JSON.stringify(p.conteudo);
		expect(p.conteudo.modeloBase).toBe(true);
		expect(t).toMatch(/\[NOME COMPLETO/);
		expect(t).toMatch(/POR EXTENSO/);
		expect(t).not.toMatch(/\bxxx?\b|Pessoa A|Rua de Teste|99122233344/);
		for (const campo of tudo(p.conteudo.substituicoes).match(/\[[^\]]+\]/g) ?? [])
			expect(campo).toBe(campo.toLocaleUpperCase("pt-BR"));
	}
	expect(prepararModeloBase("locacao", "seguro").nome).toBe(
		"Contrato base - Locação seguro-fiança.docx",
	);
	expect(() => prepararModeloBase("temporada", "fiador")).toThrow();
	expect(() => prepararModeloBase("locacao", "desconhecida")).toThrow();
});

test("modelo base LOFT preserva os itens romanos da garantia", () => {
	const s = prepararModeloBase("locacao", "seguro").conteudo.substituicoes;
	for (const p of modeloLocacao("seguro").filter((p) => p.indice > 98 && p.indice < 130))
		expect(s[p.indice]).toBe(p.texto);
});

test("revisão de redação e índice Todos nos modelos de locação", () => {
	for (const garantia of ["fiador", "seguro"] as const) {
		const texto = tudo(
			gerarLocacao({ ...locacao(garantia), indice_reajuste: "Todos" as const }).substituicoes,
		);
		expect(texto).toContain("período anual do (IGPM ou IGP ou IPC, etc.)");
		expect(texto).toContain("deste contrato, conterão");
		expect(texto).toContain("CLÁUSULA DÉCIMA SÉTIMA");
		expect(texto).not.toMatch(
			/providencias|vigentes a época|por escrito a LOCATÁRIA|LOCATÁRIA findo|responsabilizado por|ULA P$/m,
		);
		expect(texto).toContain("responsabilizada por");
	}
});

test("concordância das correções segue gênero e quantidade de locatários", () => {
	for (const tratamento of ["feminino", "masculino"] as const)
		for (const quantidade of [1, 2]) {
			const d = locacao("fiador");
			d.locatarios = Array.from({ length: quantidade }, (_, i) => ({
				...pessoa(`Pessoa ${i}`, "99222233344"),
				tratamento,
			}));
			const sufixo = (tratamento === "feminino" ? "a" : "o") + (quantidade === 2 ? "s" : "");
			const texto = tudo(gerarLocacao(d).substituicoes);
			expect(texto).toContain(`utilização inadequada praticad${sufixo}`);
			expect(texto).toContain(`ficando responsabilizad${sufixo} por`);
			expect(texto).toContain(
				`por escrito ${tratamento === "feminino" ? (quantidade === 2 ? "às" : "à") : quantidade === 2 ? "aos" : "ao"} LOCAT`,
			);
		}
});
