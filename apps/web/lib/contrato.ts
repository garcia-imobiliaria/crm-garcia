import type { AgreementParty, ContactDetail, LeaseData } from "@crm/shared";
import { mascaraTelefone } from "./contato";

/** Índices de reajuste, como a API os aceita. */
export { LEASE_INDEXES as INDICES } from "@crm/shared";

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
		.map((k) => partes.find((p) => p.type === k)?.value ?? "")
		.join("-");
}

/**
 * Data ISO em formato brasileiro.
 *
 * @param v - Data `AAAA-MM-DD`.
 *
 * @returns `DD/MM/AAAA`, ou vazio quando não é uma data ISO.
 */
export function dataBR(v: string | null | undefined): string {
	return /^\d{4}-\d{2}-\d{2}$/.test(v ?? "") ? (v ?? "").split("-").reverse().join("/") : "";
}

/**
 * Data brasileira completa em ISO, só quando existe no calendário.
 *
 * @param v - `DD/MM/AAAA`.
 *
 * @returns `AAAA-MM-DD`, ou vazio quando incompleta ou inválida.
 */
export function dataISO(v: string): string {
	if (!/^\d{2}\/\d{2}\/\d{4}$/.test(v)) return "";
	const [d = "", m = "", y = ""] = v.split("/");
	const iso = `${y}-${m}-${d}`;
	const ano = Number(y);
	return ano >= 1900 &&
		ano <= 2200 &&
		Number.isFinite(Date.parse(iso)) &&
		new Date(iso).toISOString().slice(0, 10) === iso
		? iso
		: "";
}

/**
 * Máscara `DD/MM/AAAA` enquanto digita.
 *
 * @param v - Texto digitado.
 *
 * @returns O texto mascarado.
 */
export function mascaraData(v: string): string {
	return v
		.replace(/\D/g, "")
		.slice(0, 8)
		.replace(/^(\d{2})(\d)/, "$1/$2")
		.replace(/^(\d{2}\/\d{2})(\d)/, "$1/$2");
}

/**
 * Soma meses a uma data, ajustando ao último dia do mês quando o dia não existe.
 *
 * @param iso - Data `AAAA-MM-DD`.
 * @param n - Meses a somar.
 *
 * @returns A nova data, ou vazio quando `iso` é vazio.
 */
export function somarMeses(iso: string, n = 12): string {
	if (!iso) return "";
	const [y = 0, m = 1, d = 1] = iso.split("-").map(Number);
	const base = new Date(Date.UTC(y, m - 1 + n, 1));
	const ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
	return [
		String(base.getUTCFullYear()),
		String(base.getUTCMonth() + 1).padStart(2, "0"),
		String(Math.min(d, ultimo)).padStart(2, "0"),
	].join("-");
}

/**
 * Valor decimal em reais para exibição.
 *
 * @param v - Texto decimal, como `1500.50`.
 *
 * @returns `R$ 1.500,50`, ou vazio quando não há valor.
 */
export function moeda(v: string | null | undefined): string {
	return v
		? Number(v)
				.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
				.replace(/\u00a0/g, " ")
		: "";
}

/**
 * Texto decimal a partir do que se digita num campo de reais (os dígitos são os centavos).
 *
 * @param v - Texto digitado.
 *
 * @returns O valor como `1000.00`, ou vazio.
 */
export function valorMoeda(v: string): string {
	const n = v.replace(/\D/g, "").slice(0, 12);
	return n ? (Number(n) / 100).toFixed(2) : "";
}

/**
 * Máscara de CPF enquanto digita.
 *
 * @param v - Texto digitado.
 *
 * @returns O CPF mascarado.
 */
export function mascaraCPF(v: string): string {
	return v
		.replace(/\D/g, "")
		.slice(0, 11)
		.replace(/^(\d{3})(\d)/, "$1.$2")
		.replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
		.replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, "$1-$2");
}

/**
 * Valor da lista de estados civis para o que está gravado no contato ("Viúva" vira `viuvo`).
 *
 * @param v - Estado civil gravado.
 *
 * @returns O valor da lista, ou vazio quando não é reconhecido.
 */
export function estadoCivilValor(v: string): string {
	const s = v.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
	return (
		ESTADOS_CIVIS.find(([k]) =>
			k === "uniao_estavel" ? s.includes("uniao") : s.startsWith(k.slice(0, -1)),
		)?.[0] ?? ""
	);
}

/**
 * Nacionalidade padrão do tratamento.
 *
 * @param tratamento - `masculino` ou `feminino`.
 *
 * @returns "Brasileiro", "Brasileira" ou vazio.
 */
function nacionalidadePadrao(tratamento: string): string {
	return tratamento === "feminino" ? "Brasileira" : tratamento === "masculino" ? "Brasileiro" : "";
}

/**
 * Ajusta a nacionalidade ao tratamento, sem sobrescrever outra digitada.
 *
 * @param valor - Nacionalidade atual.
 * @param tratamento - Tratamento escolhido.
 *
 * @returns A nacionalidade ajustada.
 */
export function ajustarNacionalidade(valor: string, tratamento: string): string {
	return !valor || /^brasileir[oa]$/i.test(valor.trim()) ? nacionalidadePadrao(tratamento) : valor;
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
 * @param c - Contato da ficha.
 *
 * @returns A pessoa preenchida.
 */
export function pessoaDoContato(
	c: Pick<ContactDetail, "id" | "nome" | "tipo_pessoa"> & Partial<ContactDetail>,
): PessoaForm {
	const tratamento =
		c.sexo === "feminino" || c.tipo_pessoa === "juridica"
			? "feminino"
			: c.sexo === "masculino"
				? "masculino"
				: "";
	const e = c.endereco ?? {};
	const telefone = (c.telefone ?? "").replace(/^\+55/, "");
	return {
		...pessoaVazia(),
		contato_id: c.id,
		nome: c.nome,
		tipo_pessoa: c.tipo_pessoa ?? "fisica",
		tratamento,
		cpf: c.cpf ?? "",
		cnpj: c.cnpj ?? "",
		rg: c.rg ?? "",
		orgao_expedidor: c.orgao_expedidor ?? "",
		telefone:
			c.telefone?.startsWith("+") && !c.telefone.startsWith("+55")
				? c.telefone
				: mascaraTelefone(telefone, "55"),
		email: c.email ?? "",
		nacionalidade: ajustarNacionalidade(c.nacionalidade ?? "", tratamento),
		estado_civil: estadoCivilValor(c.estado_civil ?? ""),
		profissao: c.profissao ?? "",
		endereco: [e.logradouro, e.numero, e.complemento, e.bairro, e.cidade, e.estado, e.cep]
			.filter(Boolean)
			.join(", "),
	};
}

/**
 * Confere a locação antes de enviar, para marcar cada campo errado. A API repete as regras.
 *
 * @param d - Dados do formulário.
 * @param externo - Permite qualificação parcial para documentos anexados.
 *
 * @returns Mensagem por campo (`locadores.0.profissao`, ...); vazio quando válido.
 */
export function validarLocacao(d: FormularioLocacao, externo = false): Record<string, string> {
	const e: Record<string, string> = {};
	if (
		d.dia_pagamento !== undefined &&
		(!Number.isInteger(d.dia_pagamento) || d.dia_pagamento < 1 || d.dia_pagamento > 31)
	)
		e.dia_pagamento = "Informe um dia de pagamento entre 1 e 31.";
	for (const [k, n] of [
		["imovel_id", "Imóvel"],
		["garantia", "Garantia"],
		["endereco_imovel", "Endereço do imóvel"],
		["cidade_assinatura", "Cidade da assinatura"],
		["pagamento", "Forma de pagamento"],
		["indice_reajuste", "Índice de reajuste"],
	] as const)
		if (!d[k]) e[k] = `${n}: preenchimento obrigatório.`;
	for (const [k, n] of [
		["inicio", "início"],
		["fim", "término"],
		["vencimento", "vencimento"],
		["assinatura", "assinatura"],
	] as const)
		if (!d[k]) e[k] = `Informe uma data válida em ${n}.`;
	if (d.inicio && d.fim && d.fim <= d.inicio) e.fim = "Término deve ser posterior ao início.";
	if (d.vencimento && ((d.inicio && d.vencimento < d.inicio) || (d.fim && d.vencimento > d.fim)))
		e.vencimento = "Vencimento deve estar dentro do período da locação.";
	if (!(Number(d.aluguel) > 0)) e.aluguel = "Informe o valor do aluguel.";
	if (!d.condominio_incluso && d.condominio === "")
		e.condominio = "Informe o condomínio (zero se não houver).";
	if (d.garantia === "caucao" && !(Number(d.garantia_valor) > 0))
		e.garantia_valor = "Informe o valor da caução.";
	if (d.garantia && !d.clausula_garantia)
		e.garantia = "A cláusula desta garantia precisa ser configurada.";
	const usados = new Set<string>();
	const grupos = [
		["locadores", "proprietário"],
		["locatarios", "inquilino"],
		...(d.garantia === "fiador" ? ([["fiadores", "fiador"]] as const) : []),
	] as const;
	for (const [grupo, nome] of grupos) {
		if (!d[grupo].length) e[grupo] = `Adicione ${nome}.`;
		d[grupo].forEach((p, i) => {
			for (const [q, prefixo] of [
				[p, `${grupo}.${String(i)}`],
				...(p.conjuge ? ([[p.conjuge, `${grupo}.${String(i)}.conjuge`]] as const) : []),
			] as const) {
				const obrigatorios =
					q.tipo_pessoa === "juridica"
						? ["nome", "tratamento", "endereco", "cnpj", "representante"]
						: [
								"nome",
								"tratamento",
								...(grupo === "locatarios" ? [] : ["endereco"]),
								"cpf",
								"nacionalidade",
								"estado_civil",
								"profissao",
							];
				for (const k of externo ? ["nome"] : obrigatorios)
					if (!(q as unknown as Partial<Record<string, string>>)[k]?.trim())
						e[`${prefixo}.${k}`] =
							`Complete ${k.replaceAll("_", " ")} de ${q.nome || "participante"}.`;
				const doc = q.tipo_pessoa === "juridica" ? q.cnpj : q.cpf;
				const ids = [
					q.contato_id ? `id:${q.contato_id}` : "",
					doc ? `doc:${doc.replace(/[^a-z0-9]/gi, "").toUpperCase()}` : "",
				].filter(Boolean);
				if (ids.some((id) => usados.has(id)))
					e[`${prefixo}.nome`] = "Pessoa já selecionada no contrato.";
				ids.forEach((id) => usados.add(id));
				if (q.cpf && q.cpf.replace(/\D/g, "").length !== 11)
					e[`${prefixo}.cpf`] = "CPF deve ter 11 dígitos.";
				if (q.cnpj && q.cnpj.replace(/[^a-z0-9]/gi, "").length !== 14)
					e[`${prefixo}.cnpj`] = "CNPJ deve ter 14 caracteres.";
			}
		});
	}
	return e;
}

/** Dados da locação como o formulário os edita, sem o que só a API conhece. */
export type LocacaoForm = Omit<LeaseData, "locadores" | "locatarios" | "fiadores"> & {
	locadores: PessoaForm[];
	locatarios: PessoaForm[];
	fiadores: PessoaForm[];
};
