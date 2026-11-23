import { expect, test } from "vitest";

import { AGREEMENT_SIGNING_CITY } from "@crm/shared";

import { ErroContrato, pendencias, validarContrato } from "../../src/contratos/validacaoContrato";
import { locacao, pessoa, venda } from "../apoio/contratos";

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
	} catch (erro) {
		if (erro instanceof ErroContrato) return erro.campos ?? { mensagem: erro.message };
		throw erro;
	}
	throw new Error("Validação aceitou dados inválidos.");
}

test("locação completa é aceita e normaliza nacionalidade e estado civil pelo tratamento", () => {
	const dados = locacao("fiador");
	const locadora = dados.locadores[0];
	if (!locadora) throw new Error("Locação sem locadora.");
	Object.assign(locadora, { nacionalidade: "", estado_civil: "Casado" });
	const validado = validarContrato(dados);
	expect(validado.modalidade).toBe("locacao");
	if (validado.modalidade !== "locacao" || validado.externo) throw new Error("Tipo inesperado.");
	expect(validado.locadores[0]).toMatchObject({
		nacionalidade: "Brasileira",
		estado_civil: "casada",
	});
	expect(pendencias(validado)).toEqual([]);
});

test("locação recusa datas, valores, garantia e participantes inválidos", () => {
	const dados = locacao("fiador");
	expect(campos({ ...dados, fim: "2026-05-21" })).toHaveProperty("fim");
	expect(campos({ ...dados, vencimento: "2025-02-30" })).toHaveProperty("vencimento");
	expect(campos({ ...dados, vencimento: "2028-01-01" })).toHaveProperty("vencimento");
	expect(campos({ ...dados, aluguel: "NaN" })).toHaveProperty("aluguel");
	expect(campos({ ...dados, garantia: "sem" })).toHaveProperty("garantia");
	expect(campos({ ...dados, pagamento: "" })).toHaveProperty("pagamento");
	expect(campos({ ...dados, condominio_incluso: undefined })).toHaveProperty("condominio_incluso");
	expect(campos({ ...dados, garantia: "seguro" })).toHaveProperty("fiadores");
	expect(campos({ ...dados, locatarios: dados.locadores })).toHaveProperty(["locatarios.0.nome"]);
	expect(campos({ ...dados, padroes: { multa_atraso: "dez" } })).toHaveProperty("multa_atraso");
	const empresa = { ...pessoa("Empresa", ""), tipo_pessoa: "juridica", conjuge: pessoa("X", "1") };
	expect(campos({ ...dados, locadores: [empresa] })).toHaveProperty(["locadores.0.conjuge"]);
	expect(campos({ ...dados, modalidade: "temporada" })).toHaveProperty("modalidade");
});

test("rascunho de locação é aceito e lista o que falta para gerar", () => {
	const validado = validarContrato({
		...locacao("caucao"),
		endereco_imovel: "",
		inicio: "",
		garantia_valor: "",
		locatarios: [],
		condominio: "",
	});
	expect(pendencias(validado)).toEqual([
		"Informe o endereço do imóvel.",
		"Informe o início.",
		"Informe o valor da caução.",
		"Informe o condomínio (zero quando não houver).",
		"Adicione inquilino.",
	]);
});

test("venda exige qualificação completa e sinal mais saldo igual ao preço", () => {
	expect(validarContrato(venda()).modalidade).toBe("venda");
	const dados = venda();
	expect(campos({ ...dados, venda: { ...dados.venda, saldo: "1" } })).toHaveProperty("saldo");
	expect(campos({ ...dados, venda: { ...dados.venda, comissao: "200000.00" } })).toHaveProperty(
		"comissao",
	);
	const comprador = dados.locatarios[0];
	if (!comprador) throw new Error("Venda sem comprador.");
	expect(
		campos({ ...dados, locatarios: [{ ...comprador, cpf: dados.locadores[0]?.cpf ?? "" }] }),
	).toHaveProperty("participantes");
	expect(campos({ ...dados, locatarios: [{ ...comprador, profissao: "" }] })).toHaveProperty(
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
	const dados = locacao("caucao");
	expect(validarContrato({ ...dados, com_administracao: true })).toHaveProperty(
		"com_administracao",
		true,
	);
	expect(validarContrato({ ...dados, com_administracao: false })).toHaveProperty(
		"com_administracao",
		false,
	);
	expect(campos({ ...venda(), com_administracao: true })).toHaveProperty("com_administracao");
	expect(campos({ ...dados, com_administracao: "sim" })).toHaveProperty("com_administracao");
});

test("venda sem cidade de assinatura usa a cidade da imobiliária", () => {
	const cidade = (cidadeAssinatura: string) => {
		const validado = validarContrato({ ...venda(), cidade_assinatura: cidadeAssinatura });
		if (validado.modalidade !== "venda" || validado.externo) throw new Error("Tipo inesperado.");
		return validado.cidade_assinatura;
	};
	expect(cidade("")).toBe(AGREEMENT_SIGNING_CITY);
	expect(cidade("Recife")).toBe("Recife");
});

test("venda preserva comissão e datas operacionais, recusando finalização anterior", () => {
	const dados = venda();
	expect(
		validarContrato({
			...dados,
			financeiro: {
				comissao_percentual: "5",
				comissao_valor: (Number(dados.aluguel) * 0.05).toFixed(2),
				pagamento: "2027-01-02",
				finalizacao: "2027-02-03",
			},
		}),
	).toHaveProperty("financeiro.finalizacao", "2027-02-03");
	expect(
		campos({
			...dados,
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
	const dados = { ...locacao(), com_administracao: true, pagamento: "boleto" };
	expect(validarContrato({ ...dados, repasse_metodo: "pix" })).not.toHaveProperty("repasse_metodo");
	expect(validarContrato(dados)).toHaveProperty("pagamento", "boleto");
});
