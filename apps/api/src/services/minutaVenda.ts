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
 * @param d - Dados da versão.
 *
 * @returns O conteúdo a preencher no Word.
 */
export function gerarVenda(d: SaleData): ConteudoDocumento {
	const base = modeloVenda(),
		v = d.venda;
	const s: Record<number, string> = Object.fromEntries(base.map((p) => [p.indice, p.texto]));
	const de = (i: number) => s[i] ?? "";
	const valor = extenso.dinheiro(d.aluguel);
	Object.assign(s, {
		4: d.locadores.map((p) => qualificar(p)).join("; "),
		5: "",
		7: d.locatarios.map((p) => qualificar(p)).join("; "),
		8: "",
		13: `IMÓVEL: ${v.descricao_imovel}`,
		19: v.distribuicao_sinal,
		20: "",
		21: "",
		27: v.contas,
		28: "",
		29: "",
		37: v.distribuicao_saldo,
		38: "",
		39: "",
	});
	for (const i of [15, 41]) s[i] = de(i).replace(/R\$\s*xxx \(xxx (?:por )?extenso\)/g, valor);
	s[12] = de(12).replace(
		"do Sr. nome completo portador do CPF sob nº xxx e sua esposa, Sra. nome completo, portadora do CPF sob nº xxx",
		`de ${v.falecidos}`,
	);
	s[17] = de(17).replace(EXTENSO, extenso.dinheiro(v.sinal));
	s[18] = de(18)
		.replace(
			EXTENSO,
			extenso.dinheiro(extenso.decimal(extenso.centavos(v.sinal) - extenso.centavos(v.comissao))),
		)
		.replace(EXTENSO, extenso.dinheiro(v.comissao))
		.replace(EXTENSO, extenso.dinheiro(v.comissao_vendedores));
	s[23] = de(23).replace("xxx (xxx por extenso)", extenso.dinheiro(v.comissao));
	s[31] = de(31)
		.replace("R$xxx (xxx por extenso)", extenso.dinheiro(v.saldo))
		.replace("do Sr. nome completo e de sua esposa, a Sra. nome completo", `de ${v.falecidos}`);
	s[43] = de(43).replace(EXTENSO, extenso.dinheiro(v.comissao));
	const posse = extenso.quantidade(v.prazo_posse, "dia", "dias");
	s[47] = de(47).replace(/xxx \(xxx por extenso\)\s+dias/, posse);
	s[58] = de(58).replace("xx dias", posse);
	for (const i of [19, 37]) s[i] = extenso.valoresNoTexto(de(i));
	return {
		substituicoes: s,
		titulo: base[0]?.texto ?? "CONTRATO DE COMPRA E VENDA",
		local: `${d.cidade_assinatura}, ${extenso.data(d.assinatura)}`,
		pares: [...assinaturas("vendedor", d.locadores), ...assinaturas("comprador", d.locatarios)],
		nomes: [...d.locadores, ...d.locatarios].flatMap((p) =>
			[p.nome, p.conjuge?.nome ?? ""].filter(Boolean),
		),
		enderecoImovel: "",
		dataIndice: 61,
		semAdministradora: true,
		adicionais: "",
		modeloBase: false,
	};
}
