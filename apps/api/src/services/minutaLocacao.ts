// Locação gerada pelos modelos originais (fiador, seguro-fiança LOFT e caução): substitui os
// parágrafos de qualificação, imóvel, valores, prazo e garantia, e ajusta a concordância dos papéis.
import type { AgreementParty, LeaseData } from "@crm/shared";
import * as extenso from "./extensoContrato";
import { assinaturas, concordancia, type Assinante, type Papel } from "./participantesContrato";
import { modeloLocacao } from "./modelosContrato";
import type { ConteudoDocumento } from "./preenchimentoDocx";
import { cpf, qualificar } from "./qualificacaoContrato";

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
 * @param v - Valor como `1234.56`.
 *
 * @returns O valor com número e extenso.
 */
const moeda = (v: string) => extenso.dinheiro(v || "0");

/**
 * Gera as substituições do modelo de locação.
 *
 * @param d - Dados da versão, sem pendências.
 *
 * @returns O conteúdo a preencher no Word.
 */
export function gerarLocacao(d: LeaseData): ConteudoDocumento {
	const base = modeloLocacao(d.garantia);
	const grupos: Record<"locador" | "locatario" | "fiador", AgreementParty[]> = {
		locador: d.locadores,
		locatario: d.locatarios,
		fiador: d.fiadores,
	};
	// O locador não informa endereço nem contatos; o locatário não informa endereço.
	const pessoas = (grupo: keyof typeof grupos) =>
		grupos[grupo]
			.map((p) => {
				const limpar = <T extends Omit<AgreementParty, "conjuge">>(q: T): T => ({
					...q,
					...(grupo !== "fiador" ? { endereco: "" } : {}),
					...(grupo === "locador" ? { telefone: "", email: "" } : {}),
				});
				return qualificar({ ...limpar(p), conjuge: p.conjuge ? limpar(p.conjuge) : null });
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
		const locatario = concordancia("locatario", d.locatarios);
		let t = texto
			.replace(/deste contrato conterão/g, "deste contrato, conterão")
			.replace(/providencias/g, "providências")
			.replace(/junto as cessionárias/g, "junto às cessionárias")
			.replace(/debito/g, "débito")
			.replace(/vigentes a época/g, "vigentes à época")
			.replace(/por escrito a LOCATÁRIA/g, "por escrito à LOCATÁRIA")
			.replace(/(LOCAT[ÁA]RI[OA]S?) findo/g, "$1, findo")
			.replace(
				/utilização inadequada praticados/g,
				`utilização inadequada praticad${locatario.artigo}`,
			)
			.replace(/ficando responsabilizado por/g, `ficando responsabilizad${locatario.artigo} por`);
		for (const papel of ["locador", "locatario", "fiador"] as const) {
			const lista = grupos[papel];
			if (!lista.length) continue;
			const c = concordancia(papel, lista),
				raiz = RAIZES[papel],
				nome = c.termo.toUpperCase();
			t = t.replace(
				new RegExp(
					`(^|\\s)(pelos|pelas|pelo|pela|dos|das|do|da|aos|às|ao|à|os|as|o|a) (${raiz})\\b`,
					"gi",
				),
				(_todo: string, espaco: string, artigo: string) => {
					const low = artigo.toLowerCase();
					const novo = low.startsWith("pel")
						? `pel${c.artigo}`
						: low.startsWith("d")
							? c.de
							: /^(aos|às|ao|à)$/.test(low)
								? c.a
								: c.artigo;
					const inicial = artigo.slice(0, 1);
					const maiuscula = inicial === inicial.toUpperCase();
					return `${espaco}${maiuscula ? novo.charAt(0).toUpperCase() + novo.slice(1) : novo} ${nome}`;
				},
			);
			t = t.replace(new RegExp(`\\b${raiz}\\b`, "gi"), nome);
		}
		const [fiador] = d.fiadores;
		if (d.fiadores.length === 1 && fiador) {
			const a = fiador.tratamento === "feminino" ? "a" : "";
			t = t
				.replace("Concordam com os termos", "Concorda com os termos")
				.replace("já qualificados acima", `já qualificad${a || "o"} acima`)
				.replace(
					"que se configuram também como principais pagadores",
					`que se configura também como principal pagador${a}`,
				);
		}
		return t
			.replace(/(?:O|A|Os|As) FIADOR(?:A|ES|AS)? renuncia(?:m)?/g, "Os FIADORES renunciam")
			.replace(
				/(?:O|A|Os|As) FIADOR(?:A|ES|AS)? não se eximir(?:á|ão)/g,
				"Os FIADORES não se eximirão",
			);
	}

	const substituicoes: Record<number, string> = {};
	const clausula = d.clausula_garantia
		.replaceAll("{garantia_valor}", moeda(d.garantia_valor))
		.replaceAll("{garantia_descricao}", d.garantia_descricao)
		.replaceAll("{fiadores}", pessoas("fiador"));
	// A cláusula configurada ocupa os parágrafos da garantia do modelo; o último recebe o restante.
	const [inicioGarantia, fimGarantia] = d.garantia === "seguro" ? [98, 130] : [102, 108];
	const paragrafosGarantia = base.filter(
		(p) => p.indice > inicioGarantia && p.indice < fimGarantia,
	);
	const textosGarantia = clausula.split(/\n\s*\n/);
	paragrafosGarantia.forEach((p, i) => {
		const t =
			i === paragrafosGarantia.length - 1
				? textosGarantia.slice(i).join("\n")
				: (textosGarantia[i] ?? "");
		substituicoes[p.indice] = tratamento(t);
	});
	let pulaGarantia = false;
	for (const { indice, texto: original } of base) {
		let t = original;
		if (t.startsWith("CONTRATO DE")) continue;
		if (
			/declara receber uma Tag do portão|Parágrafo Único: Fica autorizado pelo LOCADOR o remanejamento/i.test(
				t,
			)
		) {
			substituicoes[indice] = "";
			continue;
		}
		if (/^I\s*[–-]\s*LOCADOR/.test(t))
			t = `I – ${termo("locador", d.locadores)}: ${pessoas("locador")}.`;
		if (/^III\s*[–-]\s*LOCAT/.test(t))
			t = `III – ${termo("locatario", d.locatarios)}: ${pessoas("locatario")}.`;
		if (/^IV\s*[–-]\s*FIADOR/.test(t)) {
			if (d.garantia !== "fiador") {
				substituicoes[indice] = "";
				continue;
			}
			t = `IV – ${termo("fiador", d.fiadores)}: ${pessoas("fiador")}.`;
		}
		if (t.startsWith("Endereço do Imóvel:"))
			t = `Endereço do Imóvel: ${d.endereco_imovel}${d.descricao_imovel ? ". " + d.descricao_imovel : ""}`;
		if (t.startsWith("Como aluguel mensal")) {
			const condominio = d.condominio_incluso
				? "já incluso o condomínio"
				: `não incluso o condomínio, no valor de ${moeda(d.condominio)}`;
			const inclusos = [
				d.agua_inclusa ? "Água inclusa" : "",
				d.gas_incluso ? "gás incluso" : "",
			].filter(Boolean);
			const consumo = inclusos.length ? ` (${inclusos.join(" e ")})` : "";
			t = `Como aluguel mensal, a LOCATÁRIA se obrigará a pagar, no dia ${String(d.dia_pagamento ?? Number(d.vencimento.slice(-2)))} de todo mês mediante ${PAGAMENTOS[d.pagamento]}, o valor de ${moeda(d.aluguel)}, ${condominio}${consumo}. Caso o condomínio sofra algum reajuste, o valor será repassado a LOCATÁRIA.`;
		}
		// O índice escolhido substitui a lista de exemplos do modelo. "Sem reajuste" mantém o texto
		// original até a imobiliária definir a redação.
		if (d.indice_reajuste !== "Sem reajuste" && d.indice_reajuste !== "Todos")
			t = t.replace("(IGPM ou IGP ou IPC, etc.)", d.indice_reajuste);
		if (d.padroes.multa_atraso) t = t.replace("2% (dois)", `${d.padroes.multa_atraso}%`);
		if (d.padroes.juros_mensal) t = t.replace("1% (um por cento)", `${d.padroes.juros_mensal}%`);
		if (d.padroes.multa_rescisao)
			t = t.replace("03 (três) aluguéis", `${d.padroes.multa_rescisao.padStart(2, "0")} aluguéis`);
		t = t.replace("03 (três) aluguéis", "03 aluguéis");
		if (t.startsWith("A presente locação terá o lapso temporal"))
			t = `A presente locação terá o lapso temporal de validade de ${extenso.prazo(d.inicio, d.fim).texto}, com início em ${extenso.data(d.inicio)} e término em ${extenso.data(d.fim)}, data a qual o imóvel deverá ser devolvido nas condições previstas no contrato, efetivando-se com a entrega das chaves, independentemente de aviso ou qualquer outra medida judicial ou extrajudicial.`;
		if (t.includes("CLÁUSULA DÉCIMA SETIMA")) {
			substituicoes[indice] =
				d.garantia === "caucao"
					? "CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO"
					: t.replace("SETIMA", "SÉTIMA");
			pulaGarantia = true;
			continue;
		}
		if (pulaGarantia) {
			if (t.includes("CLÁUSULA DÉCIMA OITAVA")) pulaGarantia = false;
			else continue;
		}
		substituicoes[indice] = tratamento(t);
	}
	const testemunhas: Assinante[] = d.testemunhas
		.filter((p) => p.nome)
		.map((p) => ({
			nome: p.nome,
			papel: "Testemunha",
			documento: p.cpf ? `CPF: ${cpf(p.cpf)}` : "CPF:",
		}));
	const pares = [
		...assinaturas("locatario", d.locatarios),
		...(d.fiadores.length ? assinaturas("fiador", d.fiadores) : []),
		testemunhas.length
			? testemunhas
			: [
					{ nome: "", papel: "Testemunha", documento: "CPF:" },
					{ nome: "", papel: "Testemunha", documento: "CPF:" },
				],
	];
	return {
		substituicoes,
		titulo:
			d.garantia === "caucao"
				? "CONTRATO DE LOCAÇÃO RESIDENCIAL, COM CAUÇÃO"
				: (base[0]?.texto ?? "CONTRATO DE LOCAÇÃO"),
		local: `${d.cidade_assinatura}, ${new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d.assinatura}T12:00:00Z`))}.`,
		pares,
		nomes: [...d.locadores, ...d.locatarios, ...d.fiadores].flatMap((p) =>
			[p.nome, p.conjuge?.nome ?? ""].filter(Boolean),
		),
		enderecoImovel: d.endereco_imovel,
		dataIndice: d.garantia === "seguro" ? 142 : 118,
		semAdministradora: false,
		adicionais: [d.encargos, d.clausulas].filter(Boolean).join("\n\n"),
		modeloBase: false,
	};
}
