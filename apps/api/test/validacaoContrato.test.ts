import { expect, test } from "vitest";
import { ErroContrato, pendencias, validarContrato } from "../src/services/validacaoContrato";
import { locacao, pessoa, venda } from "./support/contratos";

/**
 * Field messages of a rejected validation.
 *
 * @param dados - Data sent.
 *
 * @returns The message per field.
 */
function campos(dados: unknown): Record<string, string> {
	try {
		validarContrato(dados);
	} catch (e) {
		if (e instanceof ErroContrato) return e.campos ?? { mensagem: e.message };
		throw e;
	}
	throw new Error("Validação aceitou dados inválidos.");
}

test("locação completa é aceita e normaliza nacionalidade e estado civil pelo tratamento", () => {
	const d = locacao("fiador");
	const locadora = d.locadores[0];
	if (!locadora) throw new Error("Locação sem locadora.");
	Object.assign(locadora, { nacionalidade: "", estado_civil: "Casado" });
	const v = validarContrato(d);
	expect(v.modalidade).toBe("locacao");
	if (v.modalidade !== "locacao" || v.externo) throw new Error("Tipo inesperado.");
	expect(v.locadores[0]).toMatchObject({ nacionalidade: "Brasileira", estado_civil: "casada" });
	expect(pendencias(v)).toEqual([]);
});

test("locação recusa datas, valores, garantia e participantes inválidos", () => {
	const d = locacao("fiador");
	expect(campos({ ...d, fim: "2026-05-21" })).toHaveProperty("fim");
	expect(campos({ ...d, vencimento: "2025-02-30" })).toHaveProperty("vencimento");
	expect(campos({ ...d, vencimento: "2028-01-01" })).toHaveProperty("vencimento");
	expect(campos({ ...d, aluguel: "NaN" })).toHaveProperty("aluguel");
	expect(campos({ ...d, garantia: "sem" })).toHaveProperty("garantia");
	expect(campos({ ...d, pagamento: "" })).toHaveProperty("pagamento");
	expect(campos({ ...d, condominio_incluso: undefined })).toHaveProperty("condominio_incluso");
	expect(campos({ ...d, garantia: "seguro" })).toHaveProperty("fiadores");
	expect(campos({ ...d, locatarios: d.locadores })).toHaveProperty(["locatarios.0.nome"]);
	expect(campos({ ...d, padroes: { multa_atraso: "dez" } })).toHaveProperty("multa_atraso");
	const empresa = { ...pessoa("Empresa", ""), tipo_pessoa: "juridica", conjuge: pessoa("X", "1") };
	expect(campos({ ...d, locadores: [empresa] })).toHaveProperty(["locadores.0.conjuge"]);
	expect(campos({ ...d, modalidade: "temporada" })).toHaveProperty("modalidade");
});

test("rascunho de locação é aceito e lista o que falta para gerar", () => {
	const v = validarContrato({
		...locacao("caucao"),
		endereco_imovel: "",
		inicio: "",
		garantia_valor: "",
		locatarios: [],
		condominio: "",
	});
	expect(pendencias(v)).toEqual([
		"Informe o endereço do imóvel.",
		"Informe o início.",
		"Informe o valor da caução.",
		"Informe o condomínio (zero quando não houver).",
		"Adicione inquilino.",
	]);
});

test("venda exige qualificação completa e sinal mais saldo igual ao preço", () => {
	expect(validarContrato(venda()).modalidade).toBe("venda");
	const d = venda();
	expect(campos({ ...d, venda: { ...d.venda, saldo: "1" } })).toHaveProperty("saldo");
	expect(campos({ ...d, venda: { ...d.venda, comissao: "200000.00" } })).toHaveProperty("comissao");
	const comprador = d.locatarios[0];
	if (!comprador) throw new Error("Venda sem comprador.");
	expect(
		campos({ ...d, locatarios: [{ ...comprador, cpf: d.locadores[0]?.cpf ?? "" }] }),
	).toHaveProperty("participantes");
	expect(campos({ ...d, locatarios: [{ ...comprador, profissao: "" }] })).toHaveProperty(
		"participantes",
	);
});

test("contrato externo: metadados obrigatórios por modalidade", () => {
	const externo = {
		externo: true,
		modalidade: "temporada",
		titulo: "Temporada QA",
		imovel_id: "11111111-1111-4111-8111-111111111111",
		locadores: [{ contato_id: "11111111-1111-4111-8111-111111111112", nome: "A" }],
		locatarios: [{ contato_id: "11111111-1111-4111-8111-111111111113", nome: "B" }],
		aluguel: "900.00",
		inicio: "2026-12-20",
		fim: "2027-01-05",
	};
	expect(validarContrato(externo)).toMatchObject({ externo: true, modalidade: "temporada" });
	expect(validarContrato({ ...externo, modalidade: "venda", fim: "" })).toMatchObject({ fim: "" });
	expect(campos({ ...externo, fim: "2026-12-01" })).toHaveProperty("fim");
	expect(campos({ ...externo, aluguel: "" })).toHaveProperty("aluguel");
	expect(campos({ ...externo, locatarios: externo.locadores })).toHaveProperty("locatarios");
	expect(campos({ ...externo, modalidade: "outra" })).toHaveProperty("modalidade");
});

test("administração é opcional apenas para locação", () => {
	const d = locacao("caucao");
	expect(validarContrato({ ...d, com_administracao: true })).toHaveProperty(
		"com_administracao",
		true,
	);
	expect(validarContrato({ ...d, com_administracao: false })).toHaveProperty(
		"com_administracao",
		false,
	);
	expect(campos({ ...venda(), com_administracao: true })).toHaveProperty("com_administracao");
	expect(campos({ ...d, com_administracao: "sim" })).toHaveProperty("com_administracao");
});

test("venda preserva comissão e datas operacionais, recusando finalização anterior", () => {
	const d = venda();
	expect(
		validarContrato({
			...d,
			financeiro: {
				comissao_percentual: "5",
				comissao_valor: (Number(d.aluguel) * 0.05).toFixed(2),
				pagamento: "2027-01-02",
				finalizacao: "2027-02-03",
			},
		}),
	).toHaveProperty("financeiro.finalizacao", "2027-02-03");
	expect(
		campos({
			...d,
			financeiro: {
				comissao_percentual: "101",
				comissao_valor: "5",
				pagamento: "2026-02-30",
				finalizacao: "2020-01-01",
			},
		}),
	).toHaveProperty("financeiro.finalizacao");
});

test("contrato não sobrescreve a preferência de repasse do contato", () => {
	const d = { ...locacao(), com_administracao: true, pagamento: "boleto" };
	expect(validarContrato({ ...d, repasse_metodo: "pix" })).not.toHaveProperty("repasse_metodo");
	expect(validarContrato(d)).toHaveProperty("pagamento", "boleto");
});
