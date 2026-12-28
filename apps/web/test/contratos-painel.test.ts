import { expect, test } from "vitest";

import {
	arquivoDeOutraVersao,
	diasRestantes,
	mesesRestantes,
	pagamentoNoMes,
	pagamentoNoPainel,
	resumoMensal,
} from "../lib/contratos-painel";

test("previsão usa vencimento mensal e taxa real, incluindo 100%", () => {
	const base = {
		inicio: "2026-08-10",
		fim: "2027-08-09",
		valor: "1800",
		modalidade: "locacao",
		gestao: { vencimento: "2026-09-17", administracao_percentual: "100" },
	};
	expect(resumoMensal([base], "2026-08")).toEqual({
		aluguel: 0,
		administracao: 0,
		total: 0,
		proprio: 0,
		quantidade: 0,
	});
	expect(resumoMensal([base], "2026-10")).toEqual({
		aluguel: 1800,
		administracao: 1800,
		total: 1800,
		proprio: 0,
		quantidade: 1,
	});
	expect(resumoMensal([base], "2027-09").aluguel).toBe(0);
	expect(mesesRestantes("2026-12-16", "2026-10-16")).toBe(2);
	expect(mesesRestantes("2026-10-15", "2026-10-16")).toBe(0);
});

test("previsão respeita último vencimento, mês curto, centavos e encerramento", () => {
	const contrato = {
		inicio: "2028-01-31",
		fim: "2028-03-30",
		valor: "1234.56",
		modalidade: "locacao",
		gestao: { vencimento: "2028-01-31", administracao_percentual: "10" },
	};
	expect(resumoMensal([contrato], "2028-02")).toEqual({
		aluguel: 1234.56,
		administracao: 123.46,
		total: 123.46,
		proprio: 0,
		quantidade: 1,
	});
	expect(resumoMensal([contrato], "2028-03").quantidade).toBe(0);
	expect(
		resumoMensal([{ ...contrato, gestao: { ...contrato.gestao, indeterminado: true } }], "2028-04")
			.quantidade,
	).toBe(1);
	expect(
		resumoMensal(
			[
				{
					...contrato,
					gestao: { ...contrato.gestao, indeterminado: true, encerramento: "2028-03-01" },
				},
			],
			"2028-04",
		).quantidade,
	).toBe(0);
	expect(resumoMensal([{ ...contrato, modalidade: "venda" }], "2028-02").quantidade).toBe(0);
	expect(mesesRestantes("2028-02-29", "2028-01-31")).toBe(1);
});

test("dias restantes respeitam anos bissextos, encerramento e limite de 45 dias", () => {
	expect(diasRestantes("2028-03-01", "2028-02-28")).toBe(2);
	expect(diasRestantes("2026-12-01", "2026-10-17")).toBe(45);
	expect(diasRestantes("2026-10-16", "2026-10-17")).toBe(0);
	expect(diasRestantes("", "2026-10-17")).toBeNull();
});
test("dia de pagamento usa mês corrente e limita dias inexistentes", () => {
	expect(pagamentoNoMes(31, "2028-02")).toBe("2028-02-29");
	expect(pagamentoNoMes(31, "2027-02")).toBe("2027-02-28");
	expect(pagamentoNoMes(17, "2026-10")).toBe("2026-10-17");
	expect(pagamentoNoMes(0, "2026-10")).toBe("");
	expect(pagamentoNoMes(32, "2026-10")).toBe("");
});

test("aluguéis próprios não compõem a taxa de administração", () => {
	const contrato = {
		inicio: "2026-01-01",
		fim: "2027-01-01",
		modalidade: "locacao",
		valor: "1800",
		proprio: true,
		gestao: { administracao_percentual: "100" },
	};
	expect(
		resumoMensal(
			[
				contrato,
				{ ...contrato, proprio: false, valor: "2500", gestao: { administracao_percentual: "10" } },
			],
			"2026-10",
		),
	).toMatchObject({ aluguel: 2500, administracao: 250, proprio: 1800, total: 2050, quantidade: 2 });
});

test("valor negociado prevalece sem alterar percentual, inclusive isenção", () => {
	const contrato = {
		inicio: "2026-01-01",
		fim: "2027-01-01",
		modalidade: "locacao",
		valor: "2500",
		gestao: { administracao_percentual: "10", administracao_valor: "200.01" },
	};
	expect(resumoMensal([contrato], "2026-10")).toMatchObject({
		administracao: 200.01,
		total: 200.01,
	});
	expect(
		resumoMensal(
			[{ ...contrato, gestao: { ...contrato.gestao, administracao_valor: "0" } }],
			"2026-10",
		),
	).toMatchObject({ administracao: 0, total: 0 });
	expect(contrato.gestao.administracao_percentual).toBe("10");
});

test("o arquivo de uma versão anterior só aparece quando a atual não tem o seu", () => {
	const anexo = (id: string, versao: number, categoria: "contrato" | "administracao") => ({
		id,
		versao,
		categoria,
		nome: `${id}.pdf`,
		mime: "application/pdf" as const,
		criado_em: "2026-12-01T12:00:00Z",
	});
	const dados = { externo: false };
	const documentos = [
		anexo("adm", 3, "administracao"),
		anexo("segundo", 2, "contrato"),
		anexo("primeiro", 1, "contrato"),
	];
	expect(arquivoDeOutraVersao({ versao: 3, documentos, dados })?.id).toBe("segundo");
	expect(arquivoDeOutraVersao({ versao: 2, documentos, dados })).toBeUndefined();
	expect(arquivoDeOutraVersao({ versao: 1, documentos: [], dados })).toBeUndefined();
	expect(arquivoDeOutraVersao({ versao: 3, documentos, dados: { externo: true } })).toBeUndefined();
});

test("o pagamento mostrado nunca é anterior ao primeiro vencimento", () => {
	const contrato = {
		inicio: "2027-01-01",
		fim: "2027-12-31",
		valor: "1800",
		modalidade: "locacao",
		gestao: { vencimento: "2027-02-10", dia_pagamento: 10 },
	};
	expect(pagamentoNoPainel(contrato, "2026-12")).toBe("2027-02-10");
	expect(pagamentoNoPainel(contrato, "2027-02")).toBe("2027-02-10");
	expect(pagamentoNoPainel(contrato, "2027-05")).toBe("2027-05-10");
	// Sem o vencimento gravado, vale um mês depois do início.
	expect(pagamentoNoPainel({ ...contrato, gestao: { dia_pagamento: 5 } }, "2026-12")).toBe(
		"2027-02-05",
	);
	expect(pagamentoNoPainel({ ...contrato, gestao: {} }, "2027-03")).toBe("2027-03-01");
	expect(pagamentoNoPainel({ ...contrato, inicio: "", gestao: {} }, "2027-03")).toBe("");
});
