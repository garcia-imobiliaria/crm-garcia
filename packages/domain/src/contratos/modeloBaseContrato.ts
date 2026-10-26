// Modelos editáveis para download: os modelos originais com campos descritivos em maiúsculas
// (pintados de vermelho no Word), sem dados de contatos, imóveis ou da configuração.
import { modeloLocacao, modeloVenda } from "./modelosContrato";
import { ErroContrato } from "./validacaoContrato";

import type { ArquivoModelo } from "./modelosContrato";
import type { ConteudoDocumento } from "./preenchimentoDocx";

const campo = (nome: string) => `[${nome}]`;
const pessoa = (papel: string) =>
	`${campo(`NOME COMPLETO ${papel}`)}, ${campo(`NACIONALIDADE ${papel}`)}, ${campo(`ESTADO CIVIL ${papel}`)}, ${campo(`PROFISSÃO ${papel}`)}, RG nº ${campo(`RG ${papel} — SE HOUVER`)} ${campo("ÓRGÃO EXPEDIDOR — SE HOUVER")}, CPF/CNPJ nº ${campo(`CPF OU CNPJ ${papel}`)}, ${campo("QUALIFICAÇÃO DO CÔNJUGE OU REPRESENTANTE — SE APLICÁVEL")}`;
const contato = (papel: string) =>
	`, residente(s) à ${campo(`ENDEREÇO COMPLETO ${papel}`)}, telefone ${campo(`TELEFONE ${papel}`)}, e-mail ${campo(`E-MAIL ${papel}`)}`;
const dinheiro = (nome: string) => `R$ ${campo(nome)} (${campo(`${nome} POR EXTENSO`)})`;
const assinatura = (papel: string, conjuge = true) => [
	{
		nome: campo(`NOME COMPLETO ${papel}`),
		papel: papel.replace(/^DO |^DA /, ""),
		documento: `CPF/CNPJ: ${campo(`CPF OU CNPJ ${papel}`)}`,
	},
	...(conjuge ?
		[
			{
				nome: campo("NOME DO CÔNJUGE — SE HOUVER"),
				papel: "Cônjuge",
				documento: `CPF: ${campo("CPF DO CÔNJUGE — SE HOUVER")}`,
			},
		]
	:	[]),
];

/** Modelo base pronto para preencher: conteúdo, arquivo Word e nome do download. */
export interface ModeloBase {
	conteudo: ConteudoDocumento;
	modelo: ArquivoModelo;
	nome: string;
}

/**
 * Monta o modelo base de uma modalidade.
 *
 * @param modalidade - `locacao` ou `venda`; temporada usa somente arquivos externos.
 * @param garantia - Garantia da locação: `fiador`, `seguro` ou `caucao`.
 *
 * @returns O conteúdo, o arquivo Word e o nome do download.
 */
export function prepararModeloBase(modalidade: unknown, garantia: unknown): ModeloBase {
	const venda = modalidade === "venda";
	if (
		!venda &&
		(modalidade !== "locacao" ||
			!(garantia === "fiador" || garantia === "seguro" || garantia === "caucao"))
	)
		throw new ErroContrato(
			"Selecione Locação (Fiador, Seguro-fiança ou Caução) ou Venda (Herdeiros). Temporada usa somente arquivos externos.",
		);
	const seguro = garantia === "seguro",
		caucao = garantia === "caucao";
	const base = venda ? modeloVenda() : modeloLocacao(seguro ? "seguro" : "fiador");
	const substituicoes: Record<number, string> = Object.fromEntries(
		base.map((paragrafo) => [paragrafo.indice, paragrafo.texto]),
	);
	const de = (numero: number) => substituicoes[numero] ?? "";
	const conteudo: ConteudoDocumento = {
		substituicoes,
		titulo: base[0]?.texto ?? "",
		local: `${campo("CIDADE DE ASSINATURA")}, ${campo("DATA DE ASSINATURA")} (${campo("DATA DE ASSINATURA POR EXTENSO")})`,
		pares: [],
		modeloBase: true,
		nomes: [],
		dataIndice:
			venda ? 61
			: seguro ? 142
			: 118,
		semAdministradora: venda,
		enderecoImovel: "",
		adicionais: "",
	};
	if (venda) {
		Object.assign(substituicoes, {
			4: `${pessoa("DO VENDEDOR")}${contato("DO VENDEDOR")}. ${campo("ADICIONAR DEMAIS VENDEDORES E RESPECTIVOS CÔNJUGES, SE HOUVER")}`,
			5: "",
			7: pessoa("DO COMPRADOR") + contato("DO COMPRADOR"),
			8: "",
			13: `IMÓVEL: ${campo("ENDEREÇO COMPLETO E DADOS DA CERTIDÃO DO IMÓVEL")}`,
			19: campo("NOMES, PERCENTUAIS E VALORES NUMÉRICOS E POR EXTENSO DA DIVISÃO DO SINAL"),
			20: "",
			21: "",
			27: campo("TITULARES, BANCOS, AGÊNCIAS, CONTAS E CHAVES PIX DOS VENDEDORES"),
			28: "",
			29: "",
			37: campo("NOMES, PERCENTUAIS E VALORES NUMÉRICOS E POR EXTENSO DA DIVISÃO DO SALDO"),
			38: "",
			39: "",
		});
		substituicoes[12] = de(12).replace(
			"do Sr. nome completo portador do CPF sob nº xxx e sua esposa, Sra. nome completo, portadora do CPF sob nº xxx",
			`de ${campo("NOMES COMPLETOS E CPF DOS FALECIDOS — ESPÓLIO")}`,
		);
		for (const numero of [15, 41])
			substituicoes[numero] = de(numero).replaceAll(
				/R\$\s*xxx \(xxx (?:por )?extenso\)/g,
				dinheiro("VALOR TOTAL DA VENDA"),
			);
		substituicoes[17] = de(17).replace("R$ xxx (xxx por extenso)", dinheiro("VALOR DO SINAL"));
		for (const numero of [
			"VALOR LÍQUIDO DO SINAL AOS VENDEDORES",
			"VALOR TOTAL DA COMISSÃO",
			"COMISSÃO DOS VENDEDORES",
		])
			substituicoes[18] = de(18).replace("R$ xxx (xxx por extenso)", dinheiro(numero));
		substituicoes[23] = de(23).replace(
			"xxx (xxx por extenso)",
			dinheiro("VALOR TOTAL DA COMISSÃO"),
		);
		substituicoes[31] = de(31)
			.replace("R$xxx (xxx por extenso)", dinheiro("VALOR DO SALDO"))
			.replace(
				"do Sr. nome completo e de sua esposa, a Sra. nome completo",
				`de ${campo("NOMES COMPLETOS DOS FALECIDOS — ESPÓLIO")}`,
			);
		substituicoes[43] = de(43).replace(
			"R$ xxx (xxx por extenso)",
			dinheiro("VALOR TOTAL DA COMISSÃO"),
		);
		const posse = `${campo("PRAZO DA POSSE EM DIAS")} (${campo("PRAZO DA POSSE POR EXTENSO")})`;
		substituicoes[47] = de(47).replace("xxx (xxx por extenso)", posse);
		substituicoes[58] = de(58).replace("xx dias", `${posse} dias`);
		conteudo.pares = [assinatura("DO VENDEDOR"), assinatura("DO COMPRADOR")];
	} else {
		for (const paragrafo of base) {
			let texto = paragrafo.texto;
			if (/^I\s*[–-]\s*LOCADOR/.test(texto)) texto = `I – LOCADOR: ${pessoa("DO LOCADOR")}.`;
			if (/^III\s*[–-]\s*LOCAT/.test(texto))
				texto = `III – LOCATÁRIO: ${pessoa("DO LOCATÁRIO")}, telefone ${campo("TELEFONE DO LOCATÁRIO")}, e-mail ${campo("E-MAIL DO LOCATÁRIO")}.`;
			if (/^IV\s*[–-]\s*FIADOR/.test(texto))
				texto =
					garantia === "fiador" ?
						`IV – FIADOR: ${pessoa("DO FIADOR")}${contato("DO FIADOR")}.`
					:	"";
			if (
				/declara receber uma Tag do portão|Parágrafo Único: Fica autorizado pelo LOCADOR o remanejamento/i.test(
					texto,
				)
			)
				texto = "";
			if (texto.startsWith("Endereço do Imóvel:"))
				texto = `Endereço do Imóvel: ${campo("ENDEREÇO COMPLETO DO IMÓVEL")}. ${campo("DESCRIÇÃO COMPLEMENTAR DO IMÓVEL — SE HOUVER")}`;
			if (texto.startsWith("Como aluguel mensal"))
				texto = `Como aluguel mensal, o LOCATÁRIO se obrigará a pagar, no dia ${campo("DIA DO VENCIMENTO")} de todo mês mediante ${campo("FORMA DE PAGAMENTO")}, o valor de ${dinheiro("VALOR DO ALUGUEL")}. Condomínio: ${campo("INCLUSO OU NÃO INCLUSO")}, valor ${dinheiro("VALOR DO CONDOMÍNIO — SE APLICÁVEL")}. Água: ${campo("INCLUSA OU NÃO INCLUSA")}. Gás: ${campo("INCLUSO OU NÃO INCLUSO")}. Caso o condomínio sofra algum reajuste, o valor será repassado ao LOCATÁRIO.`;
			if (texto.startsWith("A presente locação terá"))
				texto = `A presente locação terá o lapso temporal de validade de ${campo("PRAZO EM MESES E DIAS")} (${campo("PRAZO POR EXTENSO")}), com início em ${campo("DATA DE INÍCIO")} (${campo("DATA DE INÍCIO POR EXTENSO")}) e término em ${campo("DATA DE TÉRMINO")} (${campo("DATA DE TÉRMINO POR EXTENSO")}), data a qual o imóvel deverá ser devolvido nas condições previstas no contrato, efetivando-se com a entrega das chaves, independentemente de aviso ou qualquer outra medida judicial ou extrajudicial.`;
			texto = texto
				.replace("(IGPM ou IGP ou IPC, etc.)", campo("ÍNDICE DE REAJUSTE"))
				.replace("2% (dois)", campo("PERCENTUAL DA MULTA POR ATRASO"))
				.replace("1% (um por cento)", campo("PERCENTUAL DOS JUROS MENSAIS"))
				.replace("03 (três) aluguéis", campo("MULTA RESCISÓRIA EM ALUGUÉIS"));
			substituicoes[paragrafo.indice] = texto;
		}
		if (caucao) {
			conteudo.titulo = "CONTRATO DE LOCAÇÃO RESIDENCIAL, COM CAUÇÃO";
			substituicoes[102] = "CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO";
			for (const paragrafo of base.filter((item) => item.indice > 102 && item.indice < 108))
				substituicoes[paragrafo.indice] = "";
			substituicoes[104] = `${campo("TEXTO DA CLÁUSULA DE CAUÇÃO")} Valor: ${dinheiro("VALOR DA CAUÇÃO")}. ${campo("CONDIÇÕES DA CAUÇÃO")}`;
		}
		conteudo.enderecoImovel = campo("ENDEREÇO COMPLETO DO IMÓVEL");
		conteudo.pares = [
			assinatura("DO LOCATÁRIO"),
			...(garantia === "fiador" ? [assinatura("DO FIADOR")] : []),
		];
	}
	conteudo.pares.push([
		{
			nome: campo("NOME COMPLETO DA TESTEMUNHA 1"),
			papel: "Testemunha",
			documento: `CPF: ${campo("CPF DA TESTEMUNHA 1")}`,
		},
		{
			nome: campo("NOME COMPLETO DA TESTEMUNHA 2"),
			papel: "Testemunha",
			documento: `CPF: ${campo("CPF DA TESTEMUNHA 2")}`,
		},
	]);
	conteudo.nomes = conteudo.pares.flat().map((pessoa) => pessoa.nome);
	// Nenhum "xxx" ou exemplo do arquivo original pode sobreviver no modelo para download.
	if (Object.values(substituicoes).some((texto) => /\bxxx?\b|nome completo pessoa/i.test(texto)))
		throw new Error("Modelo base contém variável não mapeada.");
	const nome =
		venda ? "Venda herdeiros"
		: seguro ? "Locação seguro-fiança"
		: caucao ? "Locação caução"
		: "Locação fiador";
	return {
		conteudo,
		modelo:
			venda ? "venda"
			: seguro ? "seguro"
			: "fiador",
		nome: `Contrato base - ${nome}.docx`,
	};
}
