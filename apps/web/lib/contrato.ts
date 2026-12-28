import { AGREEMENT_PERSON_LABELS, errosDoContrato, LEASE_INDEXES } from "@crm/shared";

import { mascaraTelefone } from "./contato";
import { ajustarNacionalidade } from "./nacionalidade";

import type { AgreementParty, ContactDetail, ContratoConferido, LeaseData } from "@crm/shared";

/** Índices de reajuste, como a API os aceita. */
export { LEASE_INDEXES as INDICES } from "@crm/shared";

/**
 * O que o contrato vai dizer quando a escolha não é um índice só (`minutaLocacao.ts` do domínio).
 *
 * @param indice - Índice escolhido no formulário.
 *
 * @returns A explicação, ou null quando o documento sai só com o índice escolhido.
 */
export const explicacaoDoIndice = (indice: string): string | null =>
	indice === "Todos" ?
		"O contrato aceitará qualquer índice (IGPM, IGP, IPC etc.) ou a livre negociação pelo preço de mercado."
	:	null;

/**
 * Índice com que o formulário abre: o gravado, ou vazio, para escolher de novo, quando a opção não
 * existe mais ("Sem reajuste").
 *
 * @param indice - Índice gravado.
 *
 * @returns O índice, ou vazio.
 */
export const indiceEscolhido = (indice: string): string =>
	LEASE_INDEXES.find((opcao) => opcao === indice) ?? "";

/** Estados civis do formulário: valor guardado e texto exibido (a API ajusta o gênero). */
export const ESTADOS_CIVIS = [
	["solteiro", "Solteiro(a)"],
	["casado", "Casado(a)"],
	["divorciado", "Divorciado(a)"],
	["separado", "Separado(a)"],
	["viuvo", "Viúvo(a)"],
	["uniao_estavel", "União estável"],
] as const;

/** Pessoa do formulário de contrato; o cônjuge não tem cônjuge. */
export type PessoaForm = Omit<AgreementParty, "conjuge"> & { conjuge?: PessoaForm | null };

/** Dados do formulário de locação que a validação do cliente confere. */
export interface FormularioLocacao {
	imovel_id: string;
	garantia: string;
	endereco_imovel: string;
	cidade_assinatura: string;
	pagamento: string;
	indice_reajuste: string;
	inicio: string;
	fim: string;
	vencimento: string;
	dia_pagamento?: number;
	assinatura: string;
	aluguel: string;
	condominio: string;
	condominio_incluso: boolean;
	garantia_valor: string;
	clausula_garantia: string;
	locadores: PessoaForm[];
	locatarios: PessoaForm[];
	fiadores: PessoaForm[];
	testemunhas: { nome: string; cpf: string }[];
}

/**
 * Data de hoje em São Paulo, `AAAA-MM-DD`.
 *
 * @returns A data.
 */
export function hoje(): string {
	const partes = new Intl.DateTimeFormat("en-CA", {
		timeZone: "America/Sao_Paulo",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(new Date());
	return (["year", "month", "day"] as const)
		.map((tipo) => partes.find((parte) => parte.type === tipo)?.value ?? "")
		.join("-");
}

/**
 * Data ISO em formato brasileiro.
 *
 * @param valor - Data `AAAA-MM-DD`.
 *
 * @returns `DD/MM/AAAA`, ou vazio quando não é uma data ISO.
 */
export function dataBR(valor: string | null | undefined): string {
	return /^\d{4}-\d{2}-\d{2}$/.test(valor ?? "") ?
			(valor ?? "").split("-").reverse().join("/")
		:	"";
}

/**
 * Data brasileira completa em ISO, só quando existe no calendário.
 *
 * @param valor - `DD/MM/AAAA`.
 *
 * @returns `AAAA-MM-DD`, ou vazio quando incompleta ou inválida.
 */
export function dataISO(valor: string): string {
	if (!/^\d{2}\/\d{2}\/\d{4}$/.test(valor)) return "";
	const [dia = "", mes = "", anoTexto = ""] = valor.split("/");
	const iso = `${anoTexto}-${mes}-${dia}`;
	const ano = Number(anoTexto);
	return (
			ano >= 1900 &&
				ano <= 2200 &&
				Number.isFinite(Date.parse(iso)) &&
				new Date(iso).toISOString().slice(0, 10) === iso
		) ?
			iso
		:	"";
}

/**
 * Máscara `DD/MM/AAAA` enquanto digita.
 *
 * @param valor - Texto digitado.
 *
 * @returns O texto mascarado.
 */
export function mascaraData(valor: string): string {
	return valor
		.replaceAll(/\D/g, "")
		.slice(0, 8)
		.replace(/^(\d{2})(\d)/, "$1/$2")
		.replace(/^(\d{2}\/\d{2})(\d)/, "$1/$2");
}

/**
 * Soma meses a uma data, ajustando ao último dia do mês quando o dia não existe.
 *
 * @param iso - Data `AAAA-MM-DD`.
 * @param meses - Meses a somar.
 *
 * @returns A nova data, ou vazio quando `iso` é vazio.
 */
export function somarMeses(iso: string, meses = 12): string {
	if (!iso) return "";
	const [ano = 0, mes = 1, dia = 1] = iso.split("-").map(Number);
	const base = new Date(Date.UTC(ano, mes - 1 + meses, 1));
	const ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
	return [
		String(base.getUTCFullYear()),
		String(base.getUTCMonth() + 1).padStart(2, "0"),
		String(Math.min(dia, ultimo)).padStart(2, "0"),
	].join("-");
}

/**
 * Valor decimal em reais para exibição.
 *
 * @param valor - Texto decimal, como `1500.50`.
 *
 * @returns `R$ 1.500,50`, ou vazio quando não há valor.
 */
export function moeda(valor: string | null | undefined): string {
	return valor ?
			Number(valor)
				.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
				.replaceAll("\u00a0", " ")
		:	"";
}

/**
 * Texto decimal a partir do que se digita num campo de reais (os dígitos são os centavos).
 *
 * @param valor - Texto digitado.
 *
 * @returns O valor como `1000.00`, ou vazio.
 */
export function valorMoeda(valor: string): string {
	const digitos = valor.replaceAll(/\D/g, "").slice(0, 12);
	return digitos ? (Number(digitos) / 100).toFixed(2) : "";
}

/**
 * Máscara de CPF enquanto digita.
 *
 * @param valor - Texto digitado.
 *
 * @returns O CPF mascarado.
 */
export function mascaraCPF(valor: string): string {
	return valor
		.replaceAll(/\D/g, "")
		.slice(0, 11)
		.replace(/^(\d{3})(\d)/, "$1.$2")
		.replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
		.replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, "$1-$2");
}

/**
 * Valor da lista de estados civis para o que está gravado no contato ("Viúva" vira `viuvo`).
 *
 * @param valor - Estado civil gravado.
 *
 * @returns O valor da lista, ou vazio quando não é reconhecido.
 */
export function estadoCivilValor(valor: string): string {
	const normalizado = valor.toLowerCase().normalize("NFD").replaceAll(/[̀-ͯ]/g, "").trim();
	return (
		ESTADOS_CIVIS.find(([chave]) =>
			chave === "uniao_estavel" ?
				normalizado.includes("uniao")
			:	normalizado.startsWith(chave.slice(0, -1)),
		)?.[0] ?? ""
	);
}

/**
 * Pessoa em branco do formulário.
 *
 * @returns Uma pessoa física sem dados.
 */
export function pessoaVazia(): PessoaForm {
	return {
		contato_id: null,
		nome: "",
		tipo_pessoa: "fisica",
		tratamento: "",
		cpf: "",
		rg: "",
		orgao_expedidor: "",
		cnpj: "",
		representante: "",
		nacionalidade: "",
		estado_civil: "",
		profissao: "",
		telefone: "",
		email: "",
		endereco: "",
		conjuge: null,
	};
}

/**
 * Pessoa do formulário a partir de um contato. O tratamento vem do sexo cadastrado (empresas
 * usam o feminino de "pessoa jurídica") e a nacionalidade padrão acompanha o tratamento.
 *
 * @param contato - Contato da ficha.
 *
 * @returns A pessoa preenchida.
 */
export function pessoaDoContato(
	contato: Pick<ContactDetail, "id" | "nome" | "tipo_pessoa"> & Partial<ContactDetail>,
): PessoaForm {
	const tratamento =
		contato.sexo === "feminino" || contato.tipo_pessoa === "juridica" ? "feminino"
		: contato.sexo === "masculino" ? "masculino"
		: "";
	const endereco = contato.endereco ?? {};
	const telefone = (contato.telefone ?? "").replace(/^\+55/, "");
	return {
		...pessoaVazia(),
		contato_id: contato.id,
		nome: contato.nome,
		tipo_pessoa: contato.tipo_pessoa ?? "fisica",
		tratamento,
		cpf: contato.cpf ?? "",
		cnpj: contato.cnpj ?? "",
		rg: contato.rg ?? "",
		orgao_expedidor: contato.orgao_expedidor ?? "",
		telefone:
			contato.telefone?.startsWith("+") && !contato.telefone.startsWith("+55") ?
				contato.telefone
			:	mascaraTelefone(telefone, "55"),
		email: contato.email ?? "",
		nacionalidade: ajustarNacionalidade(contato.nacionalidade ?? "", tratamento),
		estado_civil: estadoCivilValor(contato.estado_civil ?? ""),
		profissao: contato.profissao ?? "",
		endereco: [
			endereco.logradouro,
			endereco.numero,
			endereco.complemento,
			endereco.bairro,
			endereco.cidade,
			endereco.estado,
			endereco.cep,
		]
			.filter(Boolean)
			.join(", "),
	};
}

/**
 * Confere a locação antes de enviar, para marcar cada campo errado. A API repete as regras.
 *
 * @param dados - Dados do formulário.
 * @param externo - Permite qualificação parcial para documentos anexados.
 * @param gravado - Versão salva: o número errado que ela já tem continua aceito.
 *
 * @returns Mensagem por campo (`locadores.0.profissao`, ...); vazio quando válido.
 */
export function validarLocacao(
	dados: FormularioLocacao,
	externo = false,
	gravado?: ContratoConferido,
): Record<string, string> {
	const erros = errosDoContrato(dados, gravado);
	if (
		dados.dia_pagamento !== undefined &&
		(!Number.isInteger(dados.dia_pagamento) || dados.dia_pagamento < 1 || dados.dia_pagamento > 31)
	)
		erros.dia_pagamento = "Informe um dia de pagamento entre 1 e 31.";
	for (const [campo, rotulo] of [
		["imovel_id", "Imóvel"],
		["garantia", "Garantia"],
		["endereco_imovel", "Endereço do imóvel"],
		["cidade_assinatura", "Cidade da assinatura"],
		["pagamento", "Forma de pagamento"],
		["indice_reajuste", "Índice de reajuste"],
	] as const)
		if (!dados[campo]) erros[campo] = `${rotulo}: preenchimento obrigatório.`;
	for (const [campo, rotulo] of [
		["inicio", "início"],
		["fim", "término"],
		["vencimento", "vencimento"],
		["assinatura", "assinatura"],
	] as const)
		if (!dados[campo]) erros[campo] = `Informe uma data válida em ${rotulo}.`;
	if (dados.inicio && dados.fim && dados.fim <= dados.inicio)
		erros.fim = "Término deve ser posterior ao início.";
	if (
		dados.vencimento &&
		((dados.inicio && dados.vencimento < dados.inicio) ||
			(dados.fim && dados.vencimento > dados.fim))
	)
		erros.vencimento = "Vencimento deve estar dentro do período da locação.";
	if (!(Number(dados.aluguel) > 0)) erros.aluguel = "Informe o valor do aluguel.";
	if (!dados.condominio_incluso && dados.condominio === "")
		erros.condominio = "Informe o condomínio (zero se não houver).";
	if (dados.garantia === "caucao" && !(Number(dados.garantia_valor) > 0))
		erros.garantia_valor = "Informe o valor da caução.";
	if (dados.garantia && !dados.clausula_garantia)
		erros.garantia = "A cláusula desta garantia precisa ser configurada.";
	const usados = new Set<string>();
	const grupos = [
		["locadores", "proprietário"],
		["locatarios", "inquilino"],
		...(dados.garantia === "fiador" ? ([["fiadores", "fiador"]] as const) : []),
	] as const;
	for (const [grupo, nome] of grupos) {
		if (!dados[grupo].length) erros[grupo] = `Adicione ${nome}.`;
		dados[grupo].forEach((pessoa, posicao) => {
			for (const [participante, prefixo] of [
				[pessoa, `${grupo}.${String(posicao)}`],
				...(pessoa.conjuge ?
					([[pessoa.conjuge, `${grupo}.${String(posicao)}.conjuge`]] as const)
				:	[]),
			] as const) {
				const obrigatorios =
					participante.tipo_pessoa === "juridica" ?
						(["nome", "tratamento", "endereco", "cnpj", "representante"] as const)
					:	([
							"nome",
							"tratamento",
							// O documento usa um só endereço para o casal, o do participante.
							...(grupo === "locatarios" || participante !== pessoa ? [] : (["endereco"] as const)),
							"cpf",
							"nacionalidade",
							"estado_civil",
							"profissao",
						] as const);
				for (const campo of externo ? (["nome"] as const) : obrigatorios)
					if (!participante[campo].trim())
						erros[`${prefixo}.${campo}`] =
							`Complete ${AGREEMENT_PERSON_LABELS[campo]} de ${participante.nome || "participante"}.`;
				const numeroDocumento =
					participante.tipo_pessoa === "juridica" ? participante.cnpj : participante.cpf;
				const ids = [
					participante.contato_id ? `id:${participante.contato_id}` : "",
					numeroDocumento ?
						`doc:${numeroDocumento.replaceAll(/[^a-z0-9]/gi, "").toUpperCase()}`
					:	"",
				].filter(Boolean);
				if (ids.some((id) => usados.has(id)))
					erros[`${prefixo}.nome`] = "Pessoa já selecionada no contrato.";
				ids.forEach((id) => usados.add(id));
			}
		});
	}
	return erros;
}

/** Dados da locação como o formulário os edita, sem o que só a API conhece. */
export type LocacaoForm = Omit<LeaseData, "locadores" | "locatarios" | "fiadores"> & {
	locadores: PessoaForm[];
	locatarios: PessoaForm[];
	fiadores: PessoaForm[];
};
