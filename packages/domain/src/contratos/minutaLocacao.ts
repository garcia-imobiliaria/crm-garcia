// Locação gerada pelos modelos originais (fiador, seguro-fiança LOFT e caução): substitui os
// parágrafos de qualificação, imóvel, valores, prazo e garantia, e ajusta a concordância dos papéis.
import * as extenso from "./extensoContrato";
import { modeloLocacao } from "./modelosContrato";
import { assinaturas, concordancia } from "./participantesContrato";
import { cpf, qualificar } from "./qualificacaoContrato";

import type { AgreementParty, LeaseData } from "@crm/shared";

import type { Assinante, Papel } from "./participantesContrato";
import type { ConteudoDocumento } from "./preenchimentoDocx";

const PAGAMENTOS: Record<LeaseData["pagamento"], string> = {
	pix: "Pix",
	dinheiro: "dinheiro",
	boleto: "boleto bancário",
	cheque: "cheque",
	transferencia: "transferência bancária",
};

/** Raiz de cada papel no texto dos modelos, em qualquer gênero e número. */
const RAIZES: Record<"locador" | "locatario" | "fiador", string> = {
	locador: "LOCADOR(?:A|ES|AS)?",
	locatario: "LOCAT[ÁA]RI[OA]S?",
	fiador: "FIADOR(?:A|ES|AS)?",
};

/**
 * Valor por extenso; vazio conta como zero.
 *
 * @param valor - Valor como `1234.56`.
 *
 * @returns O valor com número e extenso.
 */
const moeda = (valor: string) => extenso.dinheiro(valor || "0");

/**
 * Gera as substituições do modelo de locação.
 *
 * @param dados - Dados da versão, sem pendências.
 *
 * @returns O conteúdo a preencher no Word.
 */
export function gerarLocacao(dados: LeaseData): ConteudoDocumento {
	const base = modeloLocacao(dados.garantia);
	const grupos: Record<"locador" | "locatario" | "fiador", AgreementParty[]> = {
		locador: dados.locadores,
		locatario: dados.locatarios,
		fiador: dados.fiadores,
	};
	// O locador não informa endereço nem contatos; o locatário não informa endereço.
	const pessoas = (grupo: keyof typeof grupos) =>
		grupos[grupo]
			.map((pessoa) => {
				const limpar = <T extends Omit<AgreementParty, "conjuge">>(participante: T): T => ({
					...participante,
					...(grupo !== "fiador" ? { endereco: "" } : {}),
					...(grupo === "locador" ? { telefone: "", email: "" } : {}),
				});
				return qualificar({
					...limpar(pessoa),
					conjuge: pessoa.conjuge ? limpar(pessoa.conjuge) : null,
				});
			})
			.join("; ");
	const termo = (papel: Papel, lista: AgreementParty[]) =>
		concordancia(papel, lista).termo.toUpperCase();

	/**
	 * Concorda "o LOCADOR", "pela LOCATÁRIA" etc. com os participantes de cada papel. As linhas de
	 * qualificação já vêm prontas.
	 *
	 * @param texto - Parágrafo do modelo.
	 *
	 * @returns O parágrafo concordado.
	 */
	function tratamento(texto: string): string {
		if (/^(?:I|III|IV)\s*[–-]/.test(texto)) return texto;
		const locatario = concordancia("locatario", dados.locatarios);
		let resultado = texto
			.replaceAll("deste contrato conterão", "deste contrato, conterão")
			.replaceAll("providencias", "providências")
			.replaceAll("junto as cessionárias", "junto às cessionárias")
			.replaceAll("debito", "débito")
			.replaceAll("vigentes a época", "vigentes à época")
			.replaceAll("por escrito a LOCATÁRIA", "por escrito à LOCATÁRIA")
			.replaceAll(/(LOCAT[ÁA]RI[OA]S?) findo/g, "$1, findo")
			.replaceAll(
				"utilização inadequada praticados",
				`utilização inadequada praticad${locatario.artigo}`,
			)
			.replaceAll("ficando responsabilizado por", `ficando responsabilizad${locatario.artigo} por`);
		for (const papel of ["locador", "locatario", "fiador"] as const) {
			const lista = grupos[papel];
			if (!lista.length) continue;
			const forma = concordancia(papel, lista),
				raiz = RAIZES[papel],
				nome = forma.termo.toUpperCase();
			resultado = resultado.replaceAll(
				new RegExp(
					`(^|\\s)(pelos|pelas|pelo|pela|dos|das|do|da|aos|às|ao|à|os|as|o|a) (${raiz})\\b`,
					"gi",
				),
				(_todo: string, espaco: string, artigo: string) => {
					const low = artigo.toLowerCase();
					const novo =
						low.startsWith("pel") ? `pel${forma.artigo}`
						: low.startsWith("d") ? forma.de
						: /^(aos|às|ao|à)$/.test(low) ? forma.a
						: forma.artigo;
					const inicial = artigo.slice(0, 1);
					const maiuscula = inicial === inicial.toUpperCase();
					return `${espaco}${maiuscula ? novo.charAt(0).toUpperCase() + novo.slice(1) : novo} ${nome}`;
				},
			);
			resultado = resultado.replaceAll(new RegExp(`\\b${raiz}\\b`, "gi"), nome);
		}
		const [fiador] = dados.fiadores;
		if (dados.fiadores.length === 1 && fiador) {
			const sufixo = fiador.tratamento === "feminino" ? "a" : "";
			resultado = resultado
				.replace("Concordam com os termos", "Concorda com os termos")
				.replace("já qualificados acima", `já qualificad${sufixo || "o"} acima`)
				.replace(
					"que se configuram também como principais pagadores",
					`que se configura também como principal pagador${sufixo}`,
				);
		}
		return resultado
			.replaceAll(/(?:O|A|Os|As) FIADOR(?:A|ES|AS)? renuncia(?:m)?/g, "Os FIADORES renunciam")
			.replaceAll(
				/(?:O|A|Os|As) FIADOR(?:A|ES|AS)? não se eximir(?:á|ão)/g,
				"Os FIADORES não se eximirão",
			);
	}

	const substituicoes: Record<number, string> = {};
	const clausula = dados.clausula_garantia
		.replaceAll("{garantia_valor}", moeda(dados.garantia_valor))
		.replaceAll("{garantia_descricao}", dados.garantia_descricao)
		.replaceAll("{fiadores}", pessoas("fiador"));
	// A cláusula configurada ocupa os parágrafos da garantia do modelo; o último recebe o restante.
	const [inicioGarantia, fimGarantia] = dados.garantia === "seguro" ? [98, 130] : [102, 108];
	const paragrafosGarantia = base.filter(
		(paragrafo) => paragrafo.indice > inicioGarantia && paragrafo.indice < fimGarantia,
	);
	const textosGarantia = clausula.split(/\n\s*\n/);
	paragrafosGarantia.forEach((paragrafo, posicao) => {
		const conteudo =
			posicao === paragrafosGarantia.length - 1 ?
				textosGarantia.slice(posicao).join("\n")
			:	(textosGarantia[posicao] ?? "");
		substituicoes[paragrafo.indice] = tratamento(conteudo);
	});
	let pulaGarantia = false;
	for (const { indice, texto: original } of base) {
		let conteudo = original;
		if (conteudo.startsWith("CONTRATO DE")) continue;
		if (
			/declara receber uma Tag do portão|Parágrafo Único: Fica autorizado pelo LOCADOR o remanejamento/i.test(
				conteudo,
			)
		) {
			substituicoes[indice] = "";
			continue;
		}
		if (/^I\s*[–-]\s*LOCADOR/.test(conteudo))
			conteudo = `I – ${termo("locador", dados.locadores)}: ${pessoas("locador")}.`;
		if (/^III\s*[–-]\s*LOCAT/.test(conteudo))
			conteudo = `III – ${termo("locatario", dados.locatarios)}: ${pessoas("locatario")}.`;
		if (/^IV\s*[–-]\s*FIADOR/.test(conteudo)) {
			if (dados.garantia !== "fiador") {
				substituicoes[indice] = "";
				continue;
			}
			conteudo = `IV – ${termo("fiador", dados.fiadores)}: ${pessoas("fiador")}.`;
		}
		if (conteudo.startsWith("Endereço do Imóvel:"))
			conteudo = `Endereço do Imóvel: ${dados.endereco_imovel}${dados.descricao_imovel ? `. ${dados.descricao_imovel}` : ""}`;
		if (conteudo.startsWith("Como aluguel mensal")) {
			const condominio =
				dados.condominio_incluso ? "já incluso o condomínio" : (
					`não incluso o condomínio, no valor de ${moeda(dados.condominio)}`
				);
			const inclusos = [
				dados.agua_inclusa ? "Água inclusa" : "",
				dados.gas_incluso ? "gás incluso" : "",
			].filter(Boolean);
			const consumo = inclusos.length > 0 ? ` (${inclusos.join(" e ")})` : "";
			conteudo = `Como aluguel mensal, a LOCATÁRIA se obrigará a pagar, no dia ${String(dados.dia_pagamento ?? Number(dados.vencimento.slice(-2)))} de todo mês mediante ${PAGAMENTOS[dados.pagamento]}, o valor de ${moeda(dados.aluguel)}, ${condominio}${consumo}. Caso o condomínio sofra algum reajuste, o valor será repassado a LOCATÁRIA.`;
		}
		// O índice escolhido substitui a lista de exemplos do modelo. "Todos" mantém a lista: qualquer
		// índice vale, como o proprietário acordar com o inquilino. "Sem reajuste" só existe em versões
		// antigas, que continuam saindo como foram geradas.
		if (dados.indice_reajuste !== "Sem reajuste" && dados.indice_reajuste !== "Todos")
			conteudo = conteudo.replace("(IGPM ou IGP ou IPC, etc.)", dados.indice_reajuste);
		if (dados.padroes.multa_atraso)
			conteudo = conteudo.replace("2% (dois)", `${dados.padroes.multa_atraso}%`);
		if (dados.padroes.juros_mensal)
			conteudo = conteudo.replace("1% (um por cento)", `${dados.padroes.juros_mensal}%`);
		if (dados.padroes.multa_rescisao)
			conteudo = conteudo.replace(
				"03 (três) aluguéis",
				`${dados.padroes.multa_rescisao.padStart(2, "0")} aluguéis`,
			);
		conteudo = conteudo.replace("03 (três) aluguéis", "03 aluguéis");
		if (conteudo.startsWith("A presente locação terá o lapso temporal"))
			conteudo = `A presente locação terá o lapso temporal de validade de ${extenso.prazo(dados.inicio, dados.fim).texto}, com início em ${extenso.data(dados.inicio)} e término em ${extenso.data(dados.fim)}, data a qual o imóvel deverá ser devolvido nas condições previstas no contrato, efetivando-se com a entrega das chaves, independentemente de aviso ou qualquer outra medida judicial ou extrajudicial.`;
		if (conteudo.includes("CLÁUSULA DÉCIMA SETIMA")) {
			substituicoes[indice] =
				dados.garantia === "caucao" ?
					"CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO"
				:	conteudo.replace("SETIMA", "SÉTIMA");
			pulaGarantia = true;
			continue;
		}
		if (pulaGarantia) {
			if (conteudo.includes("CLÁUSULA DÉCIMA OITAVA")) pulaGarantia = false;
			else continue;
		}
		substituicoes[indice] = tratamento(conteudo);
	}
	const testemunhas: Assinante[] = dados.testemunhas
		.filter((pessoa) => pessoa.nome)
		.map((pessoa) => ({
			nome: pessoa.nome,
			papel: "Testemunha",
			documento: pessoa.cpf ? `CPF: ${cpf(pessoa.cpf)}` : "CPF:",
		}));
	const pares = [
		...assinaturas("locatario", dados.locatarios),
		...(dados.fiadores.length ? assinaturas("fiador", dados.fiadores) : []),
		testemunhas.length ? testemunhas : (
			[
				{ nome: "", papel: "Testemunha", documento: "CPF:" },
				{ nome: "", papel: "Testemunha", documento: "CPF:" },
			]
		),
	];
	return {
		substituicoes,
		titulo:
			dados.garantia === "caucao" ?
				"CONTRATO DE LOCAÇÃO RESIDENCIAL, COM CAUÇÃO"
			:	(base[0]?.texto ?? "CONTRATO DE LOCAÇÃO"),
		local: `${dados.cidade_assinatura}, ${extenso.dataLonga(dados.assinatura)}.`,
		pares,
		nomes: [...dados.locadores, ...dados.locatarios, ...dados.fiadores].flatMap((pessoa) =>
			[pessoa.nome, pessoa.conjuge?.nome ?? ""].filter(Boolean),
		),
		enderecoImovel: dados.endereco_imovel,
		dataIndice: dados.garantia === "seguro" ? 142 : 118,
		semAdministradora: false,
		adicionais: [dados.encargos, dados.clausulas].filter(Boolean).join("\n\n"),
		modeloBase: false,
	};
}
