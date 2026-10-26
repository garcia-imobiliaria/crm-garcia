// Compra e venda de imóvel de herdeiros, gerada pelo modelo enviado pela imobiliária.
import * as extenso from "./extensoContrato";
import { modeloVenda } from "./modelosContrato";
import { assinaturas } from "./participantesContrato";
import { qualificar } from "./qualificacaoContrato";

import type { SaleData } from "@crm/shared";

import type { ConteudoDocumento } from "./preenchimentoDocx";

const EXTENSO = "R$ xxx (xxx por extenso)";

/**
 * Gera as substituições do modelo de herdeiros. Vendedores são `locadores` e compradores,
 * `locatarios`; o preço total é `aluguel`.
 *
 * @param dados - Dados da versão.
 *
 * @returns O conteúdo a preencher no Word.
 */
export function gerarVenda(dados: SaleData): ConteudoDocumento {
	const base = modeloVenda(),
		venda = dados.venda;
	const substituicoes: Record<number, string> = Object.fromEntries(
		base.map((paragrafo) => [paragrafo.indice, paragrafo.texto]),
	);
	const de = (numero: number) => substituicoes[numero] ?? "";
	const valor = extenso.dinheiro(dados.aluguel);
	Object.assign(substituicoes, {
		4: dados.locadores.map((pessoa) => qualificar(pessoa)).join("; "),
		5: "",
		7: dados.locatarios.map((pessoa) => qualificar(pessoa)).join("; "),
		8: "",
		13: `IMÓVEL: ${venda.descricao_imovel}`,
		19: venda.distribuicao_sinal,
		20: "",
		21: "",
		27: venda.contas,
		28: "",
		29: "",
		37: venda.distribuicao_saldo,
		38: "",
		39: "",
	});
	for (const numero of [15, 41])
		substituicoes[numero] = de(numero).replaceAll(/R\$\s*xxx \(xxx (?:por )?extenso\)/g, valor);
	substituicoes[12] = de(12).replace(
		"do Sr. nome completo portador do CPF sob nº xxx e sua esposa, Sra. nome completo, portadora do CPF sob nº xxx",
		`de ${venda.falecidos}`,
	);
	substituicoes[17] = de(17).replace(EXTENSO, extenso.dinheiro(venda.sinal));
	substituicoes[18] = de(18)
		.replace(
			EXTENSO,
			extenso.dinheiro(
				extenso.decimal(extenso.centavos(venda.sinal) - extenso.centavos(venda.comissao)),
			),
		)
		.replace(EXTENSO, extenso.dinheiro(venda.comissao))
		.replace(EXTENSO, extenso.dinheiro(venda.comissao_vendedores));
	substituicoes[23] = de(23).replace("xxx (xxx por extenso)", extenso.dinheiro(venda.comissao));
	substituicoes[31] = de(31)
		.replace("R$xxx (xxx por extenso)", extenso.dinheiro(venda.saldo))
		.replace("do Sr. nome completo e de sua esposa, a Sra. nome completo", `de ${venda.falecidos}`);
	substituicoes[43] = de(43).replace(EXTENSO, extenso.dinheiro(venda.comissao));
	const posse = extenso.quantidade(venda.prazo_posse, "dia", "dias");
	substituicoes[47] = de(47).replace(/xxx \(xxx por extenso\)\s+dias/, posse);
	substituicoes[58] = de(58).replace("xx dias", posse);
	for (const numero of [19, 37]) substituicoes[numero] = extenso.valoresNoTexto(de(numero));
	return {
		substituicoes,
		titulo: base[0]?.texto ?? "CONTRATO DE COMPRA E VENDA",
		local: `${dados.cidade_assinatura}, ${extenso.data(dados.assinatura)}`,
		pares: [
			...assinaturas("vendedor", dados.locadores),
			...assinaturas("comprador", dados.locatarios),
		],
		nomes: [...dados.locadores, ...dados.locatarios].flatMap((pessoa) =>
			[pessoa.nome, pessoa.conjuge?.nome ?? ""].filter(Boolean),
		),
		enderecoImovel: "",
		dataIndice: 61,
		semAdministradora: true,
		adicionais: "",
		modeloBase: false,
	};
}
