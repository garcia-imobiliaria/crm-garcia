// Dados de contratos para os testes unitários: participantes completos e uma locação pronta.
import { modeloLocacao } from "../../src/contratos/modelosContrato";

import type { AgreementParty, LeaseData, SaleData } from "@crm/shared";

/**
 * Pessoa física completa, tratada no feminino.
 *
 * @param nome - Nome.
 * @param cpf - CPF, só dígitos.
 *
 * @returns O participante.
 */
export function pessoa(nome: string, cpf: string): AgreementParty {
	return {
		contato_id: null,
		nome,
		tipo_pessoa: "fisica",
		tratamento: "feminino",
		cpf,
		rg: "",
		orgao_expedidor: "",
		cnpj: "",
		representante: "",
		nacionalidade: "brasileira",
		estado_civil: "solteira",
		profissao: "professora",
		telefone: "",
		email: "",
		endereco: "Rua de Teste, 10",
		conjuge: null,
	};
}

/**
 * Cláusula de garantia como a configuração padrão a oferece: a do próprio modelo para fiança e
 * seguro-fiança, a padrão para caução.
 *
 * @param garantia - Garantia da locação.
 *
 * @returns Os parágrafos da cláusula, separados por linha em branco.
 */
export function clausulaDoModelo(garantia: LeaseData["garantia"]): string {
	if (garantia === "caucao")
		return "A garantia desta locação é a caução no valor de {garantia_valor}. Condições de constituição e restituição: {garantia_descricao}.";
	const [inicio, fim] = garantia === "seguro" ? [98, 130] : [102, 108];
	return modeloLocacao(garantia)
		.filter((paragrafo) => paragrafo.indice > inicio && paragrafo.indice < fim)
		.map((paragrafo) => paragrafo.texto)
		.join("\n\n");
}

/**
 * Locação completa, pronta para gerar o documento.
 *
 * @param garantia - Garantia da locação.
 *
 * @returns Os dados da versão.
 */
export function locacao(garantia: LeaseData["garantia"] = "fiador"): LeaseData {
	return {
		modalidade: "locacao",
		externo: false,
		imovel_id: "11111111-1111-4111-8111-111111111111",
		titulo: "Locação QA",
		garantia,
		locadores: [pessoa("Pessoa A", "99122233344")],
		locatarios: [pessoa("Pessoa B", "99222233344")],
		fiadores: garantia === "fiador" ? [pessoa("Pessoa C", "99322233344")] : [],
		testemunhas: [],
		endereco_imovel: "Rua Exemplo, 20",
		descricao_imovel: "",
		uso: "Residencial",
		encargos: "",
		pagamento: "pix",
		indice_reajuste: "IGP-M",
		garantia_descricao: "",
		garantia_valor: garantia === "caucao" ? "2000.00" : "",
		clausula_garantia: clausulaDoModelo(garantia),
		clausulas: "",
		cidade_assinatura: "João Pessoa",
		inicio: "2026-05-22",
		fim: "2027-05-22",
		assinatura: "2026-05-20",
		vencimento: "2026-06-01",
		aluguel: "1000.00",
		condominio: "0",
		condominio_incluso: false,
		agua_inclusa: false,
		gas_incluso: false,
		padroes: { multa_atraso: "", juros_mensal: "", multa_rescisao: "" },
		configuracao_versao: 1,
	};
}

/**
 * Venda de herdeiros completa.
 *
 * @returns Os dados da versão.
 */
export function venda(): SaleData {
	return {
		modalidade: "venda",
		externo: false,
		imovel_id: "11111111-1111-4111-8111-111111111111",
		titulo: "Compra e venda QA",
		locadores: [
			{ ...pessoa("Pessoa A", "99122233344"), contato_id: "11111111-1111-4111-8111-111111111112" },
		],
		locatarios: [
			{ ...pessoa("Pessoa B", "99222233344"), contato_id: "11111111-1111-4111-8111-111111111113" },
		],
		aluguel: "500000.00",
		inicio: "2026-10-11",
		assinatura: "2026-10-11",
		cidade_assinatura: "João Pessoa",
		venda: {
			falecidos: "Pessoas de exemplo, CPF 123.456.789-01",
			descricao_imovel: "Rua Exemplo, 20, matrícula 1234",
			sinal: "100000.00",
			comissao: "25000.00",
			comissao_vendedores: "25000.00",
			distribuicao_sinal: "Pessoa A — 100% — R$ 75.000,00",
			contas: "Pessoa A — Banco de exemplo, agência 1234, conta 56789",
			saldo: "400000.00",
			distribuicao_saldo: "Pessoa A — 100% — R$ 400.000,00",
			prazo_posse: "30",
		},
	};
}
