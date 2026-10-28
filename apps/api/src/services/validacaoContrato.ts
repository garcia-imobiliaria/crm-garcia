// Validação dos dados de uma versão de contrato: locação gerada pelos modelos originais, compra e
// venda de herdeiros e contratos externos (só metadados e arquivo anexado).
import {
	AGREEMENT_KINDS,
	AGREEMENT_PARTIES_MAX,
	LEASE_GUARANTEES,
	LEASE_INDEXES,
	LEASE_PAYMENTS,
	SALE_FIELDS,
	type AgreementData,
	type AgreementParty,
	type AgreementSpouse,
	type ExternalData,
	type LeaseData,
	type SaleData,
} from "@crm/shared";
import { centavos } from "./extensoContrato";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALOR = /^\d{1,10}(\.\d{1,2})?$/;
const PERCENTUAL = /^\d{1,3}(\.\d{1,2})?$/;

/** Erro de validação ou de regra do contrato, com o status HTTP e as mensagens por campo. */
export class ErroContrato extends Error {
	/**
	 * @param message - Mensagem para a pessoa.
	 * @param status - Status HTTP da resposta.
	 * @param campos - Mensagem por campo do formulário.
	 * @param options - Causa original, quando houver.
	 */
	constructor(
		message: string,
		readonly status = 400,
		readonly campos?: Record<string, string>,
		options?: ErrorOptions,
	) {
		super(message, options);
	}
}

/**
 * Lança o erro com as mensagens por campo, quando há alguma.
 *
 * @param campos - Mensagem por campo.
 */
function recusar(campos: Record<string, string>) {
	if (Object.keys(campos).length)
		throw new ErroContrato(Object.values(campos).join(" "), 400, campos);
}

/**
 * Objeto simples recebido no corpo.
 *
 * @param v - Valor recebido.
 *
 * @returns Verdadeiro para objetos que não são listas.
 */
function objeto(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Texto opcional aparado.
 *
 * @param v - Valor recebido.
 * @param max - Tamanho máximo.
 *
 * @returns O texto, ou vazio quando ausente.
 */
function texto(v: unknown, max = 200): string {
	if (v == null) return "";
	if (typeof v !== "string" || v.length > max)
		throw new ErroContrato("Texto inválido ou muito longo.");
	return v.trim();
}

/**
 * Data `AAAA-MM-DD` que existe no calendário.
 *
 * @param v - Texto recebido.
 *
 * @returns Verdadeiro para datas válidas.
 */
export function dataValida(v: string): boolean {
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(v) &&
		Number.isFinite(Date.parse(v)) &&
		new Date(v).toISOString().slice(0, 10) === v
	);
}

/**
 * Estado civil no gênero do tratamento ("casado" vira "casada" para o feminino).
 *
 * @param valor - Estado civil informado.
 * @param tratamento - Tratamento da pessoa.
 *
 * @returns O estado civil normalizado, ou o valor original quando não é reconhecido.
 */
function estadoCivil(valor: string, tratamento: string): string {
	if (!valor) return "";
	const v = valor
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "");
	if (v.includes("uniao")) return "união estável";
	const raiz = ["solteir", "casad", "divorciad", "separad", "viuv"].find((k) => v.startsWith(k));
	if (!raiz) return valor;
	return (raiz === "viuv" ? "viúv" : raiz) + (tratamento === "feminino" ? "a" : "o");
}

/**
 * Dados de uma pessoa de um contrato gerado. A nacionalidade padrão segue o tratamento.
 *
 * @param p - Participante recebido.
 * @param campo - Prefixo do campo no formulário, para a mensagem.
 *
 * @returns O participante normalizado.
 */
function dadosPessoa(p: unknown, campo: string): AgreementSpouse {
	if (!objeto(p))
		throw new ErroContrato("Participante inválido.", 400, { [campo]: "Participante inválido." });
	const tratamento =
		p.tratamento === "masculino" || p.tratamento === "feminino" ? p.tratamento : "";
	const nacionalidade =
		texto(p.nacionalidade) ||
		(tratamento ? (tratamento === "feminino" ? "Brasileira" : "Brasileiro") : "");
	const contato = p.contato_id ?? null;
	if (contato !== null && (typeof contato !== "string" || !UUID.test(contato)))
		throw new ErroContrato("Contato inválido.", 400, { [`${campo}.nome`]: "Contato inválido." });
	return {
		contato_id: contato,
		nome: texto(p.nome),
		tipo_pessoa: p.tipo_pessoa === "juridica" ? ("juridica" as const) : ("fisica" as const),
		tratamento,
		cpf: texto(p.cpf),
		rg: texto(p.rg),
		orgao_expedidor: texto(p.orgao_expedidor),
		cnpj: texto(p.cnpj),
		representante: texto(p.representante),
		nacionalidade,
		estado_civil: estadoCivil(texto(p.estado_civil), tratamento),
		profissao: texto(p.profissao),
		telefone: texto(p.telefone, 30),
		email: texto(p.email, 150),
		endereco: texto(p.endereco, 700),
	};
}

/**
 * Participante com o cônjuge, se houver. Pessoa jurídica não tem cônjuge.
 *
 * @param p - Participante recebido.
 * @param campo - Prefixo do campo no formulário, para a mensagem.
 *
 * @returns O participante normalizado.
 */
export function pessoa(p: unknown, campo: string): AgreementParty {
	const base = dadosPessoa(p, campo);
	if (!objeto(p) || p.conjuge == null) return { ...base, conjuge: null };
	if (base.tipo_pessoa === "juridica")
		throw new ErroContrato(
			"Informe o representante da empresa; não inclua cônjuge da pessoa jurídica.",
			400,
			{ [`${campo}.conjuge`]: "Pessoa jurídica não tem cônjuge." },
		);
	return { ...base, conjuge: dadosPessoa(p.conjuge, `${campo}.conjuge`) };
}

/**
 * Lista de participantes de um papel.
 *
 * @param v - Lista recebida.
 * @param grupo - Nome do papel no formulário.
 *
 * @returns Os participantes normalizados.
 */
function participantes(v: unknown, grupo: string): AgreementParty[] {
	if (!Array.isArray(v) || v.length > AGREEMENT_PARTIES_MAX)
		throw new ErroContrato("Informe até dez participantes por papel.", 400, {
			[grupo]: "Informe até dez participantes.",
		});
	const lista: unknown[] = v;
	return lista.map((p, i) => pessoa(p, `${grupo}.${String(i)}`));
}

/**
 * Recusa a mesma pessoa em dois lugares do contrato, pelo contato, CPF ou CNPJ.
 *
 * @param grupos - Papéis e seus participantes.
 */
function semRepetidos(grupos: [string, AgreementParty[]][]) {
	const vistos = new Set<string>();
	for (const [grupo, lista] of grupos)
		for (const [i, p] of lista.entries())
			for (const q of p.conjuge ? [p, p.conjuge] : [p]) {
				const chaves = [
					q.contato_id ? `id:${q.contato_id}` : "",
					q.cpf ? `doc:${q.cpf.replace(/\D/g, "")}` : "",
					q.cnpj ? `doc:${q.cnpj.replace(/[^a-z0-9]/gi, "").toUpperCase()}` : "",
				].filter(Boolean);
				if (chaves.some((k) => vistos.has(k)))
					throw new ErroContrato("Uma pessoa só pode participar uma vez no contrato.", 400, {
						[`${grupo}.${String(i)}.nome`]: "Pessoa já selecionada em outro campo.",
					});
				chaves.forEach((k) => vistos.add(k));
			}
}

/**
 * Valor de uma lista fechada.
 *
 * @param lista - Valores aceitos.
 * @param v - Valor recebido.
 *
 * @returns O valor, quando aceito.
 */
function opcao<T extends string>(lista: readonly T[], v: unknown): T | undefined {
	return lista.find((x) => x === v);
}

/**
 * Locação gerada pelos modelos originais. Rascunhos podem ficar sem datas, endereço ou
 * participantes (as pendências bloqueiam a geração), mas garantia, pagamento, índice e as
 * inclusões são obrigatórios.
 *
 * @param b - Dados recebidos.
 *
 * @returns Os dados da versão.
 */
function validarLocacao(b: Record<string, unknown>): LeaseData {
	const campos: Record<string, string> = {};
	const imovel = typeof b.imovel_id === "string" && UUID.test(b.imovel_id) ? b.imovel_id : "";
	if (!imovel) campos.imovel_id = "Selecione o imóvel.";
	const garantia = opcao(LEASE_GUARANTEES, b.garantia);
	if (!garantia) campos.garantia = "Selecione a garantia.";
	const pagamento = opcao(LEASE_PAYMENTS, b.pagamento);
	if (!pagamento) campos.pagamento = "Selecione a forma de pagamento.";
	const indice = opcao(LEASE_INDEXES, b.indice_reajuste);
	if (!indice) campos.indice_reajuste = "Selecione o índice.";
	const inclusoes = { condominio_incluso: false, agua_inclusa: false, gas_incluso: false };
	for (const k of Object.keys(inclusoes) as (keyof typeof inclusoes)[]) {
		if (typeof b[k] !== "boolean") campos[k] = "Informe se está incluso.";
		inclusoes[k] = b[k] === true;
	}
	const datas = { inicio: "", fim: "", assinatura: "", vencimento: "" };
	for (const k of Object.keys(datas) as (keyof typeof datas)[]) {
		datas[k] = texto(b[k], 10);
		if (datas[k] && !dataValida(datas[k])) campos[k] = "Informe uma data válida.";
	}

	const dia = b.dia_pagamento;
	if (dia !== undefined) {
		if (typeof dia !== "number" || !Number.isInteger(dia) || dia < 1 || dia > 31)
			campos.dia_pagamento = "Informe um dia de pagamento entre 1 e 31.";
		else if (dataValida(datas.inicio)) {
			const ano = Number(datas.inicio.slice(0, 4)),
				mes = Number(datas.inicio.slice(5, 7));
			const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
			datas.vencimento = new Date(Date.UTC(ano, mes, Math.min(dia, ultimo)))
				.toISOString()
				.slice(0, 10);
		}
	}
	if (datas.inicio && datas.fim && datas.fim <= datas.inicio)
		campos.fim = "O término deve ser posterior ao início.";
	if (datas.vencimento && datas.inicio && datas.vencimento < datas.inicio)
		campos.vencimento = "Vencimento não pode anteceder o início.";
	if (datas.vencimento && datas.fim && datas.vencimento > datas.fim)
		campos.vencimento = "Vencimento deve ocorrer durante a locação.";
	const valores = { aluguel: "", condominio: "", garantia_valor: "" };
	for (const k of Object.keys(valores) as (keyof typeof valores)[]) {
		valores[k] = texto(b[k], 18);
		if (valores[k] && !VALOR.test(valores[k])) campos[k] = "Valor monetário inválido.";
	}
	if (inclusoes.condominio_incluso) valores.condominio = "";
	const padroesRecebidos = objeto(b.padroes) ? b.padroes : {};
	const padroes = { multa_atraso: "", juros_mensal: "", multa_rescisao: "" };
	for (const k of Object.keys(padroes) as (keyof typeof padroes)[]) {
		padroes[k] = texto(padroesRecebidos[k], 10);
		if (padroes[k] && !PERCENTUAL.test(padroes[k])) campos[k] = "Valor padrão inválido.";
	}
	const grupos = {
		locadores: participantes(b.locadores, "locadores"),
		locatarios: participantes(b.locatarios, "locatarios"),
		fiadores: participantes(b.fiadores, "fiadores"),
	};
	if (garantia !== "fiador" && grupos.fiadores.length)
		campos.fiadores = "Fiadores são permitidos somente com garantia de fiança.";
	if (!Array.isArray(b.testemunhas) || b.testemunhas.length > 2)
		campos.testemunhas = "Informe até duas testemunhas.";
	const testemunhas = (Array.isArray(b.testemunhas) ? (b.testemunhas as unknown[]) : []).map(
		(t) => ({ nome: texto(objeto(t) ? t.nome : ""), cpf: texto(objeto(t) ? t.cpf : "", 20) }),
	);
	recusar(campos);
	semRepetidos(Object.entries(grupos));
	if (!imovel || !garantia || !pagamento || !indice) throw new ErroContrato("Dados incompletos.");
	const versaoConfig = b.configuracao_versao;
	return {
		modalidade: "locacao",
		externo: false,
		imovel_id: imovel,
		titulo: texto(b.titulo) || "Contrato de locação",
		garantia,
		...grupos,
		testemunhas,
		endereco_imovel: texto(b.endereco_imovel, 2000),
		descricao_imovel: texto(b.descricao_imovel, 2000),
		uso: texto(b.uso),
		encargos: texto(b.encargos, 2000),
		pagamento,
		indice_reajuste: indice,
		garantia_descricao: texto(b.garantia_descricao, 2000),
		garantia_valor: valores.garantia_valor,
		clausula_garantia: texto(b.clausula_garantia, 10000),
		clausulas: texto(b.clausulas, 20000),
		cidade_assinatura: texto(b.cidade_assinatura),
		...datas,
		...(typeof dia === "number" ? { dia_pagamento: dia } : {}),
		aluguel: valores.aluguel,
		condominio: valores.condominio,
		...inclusoes,
		padroes,
		configuracao_versao: Number.isInteger(versaoConfig) ? Number(versaoConfig) : null,
	};
}

/**
 * Contrato feito fora do CRM: título, imóvel, participantes (contatos), valor e datas.
 *
 * @param b - Dados recebidos.
 * @param modalidade - Modalidade, quando já definida (venda gerada).
 *
 * @returns Os metadados do contrato externo.
 */
function validarExterno(
	b: Record<string, unknown>,
	modalidade?: ExternalData["modalidade"],
): ExternalData {
	const campos: Record<string, string> = {};
	const mod = modalidade ?? opcao(AGREEMENT_KINDS, b.modalidade);
	if (!mod) campos.modalidade = "Selecione a modalidade.";
	const titulo = typeof b.titulo === "string" ? b.titulo.trim() : "";
	if (!titulo || titulo.length > 200) campos.titulo = "Informe o título (até 200 caracteres).";
	const imovel = typeof b.imovel_id === "string" && UUID.test(b.imovel_id) ? b.imovel_id : "";
	if (!imovel) campos.imovel_id = "Selecione o imóvel.";
	const grupo = (k: "locadores" | "locatarios") => {
		const lista: unknown[] = Array.isArray(b[k]) ? (b[k] as unknown[]) : [];
		const r = lista.map((p) => ({
			contato_id: objeto(p) && typeof p.contato_id === "string" ? p.contato_id : "",
			nome: objeto(p) && typeof p.nome === "string" ? p.nome.trim() : "",
			tipo_pessoa:
				objeto(p) && p.tipo_pessoa === "juridica" ? ("juridica" as const) : ("fisica" as const),
		}));
		if (
			!r.length ||
			r.length > AGREEMENT_PARTIES_MAX ||
			r.some((p) => !UUID.test(p.contato_id) || !p.nome || p.nome.length > 200)
		)
			campos[k] = "Selecione os participantes.";
		return r;
	};
	const locadores = grupo("locadores"),
		locatarios = grupo("locatarios");
	const ids = [...locadores, ...locatarios].map((p) => p.contato_id);
	if (new Set(ids).size !== ids.length)
		campos.locatarios = "Uma pessoa não pode participar em dois papéis.";
	const aluguel = typeof b.aluguel === "string" ? b.aluguel : "";
	if (!VALOR.test(aluguel) || !(Number(aluguel) > 0)) campos.aluguel = "Informe o valor.";
	const inicio = typeof b.inicio === "string" ? b.inicio : "";
	if (!dataValida(inicio)) campos.inicio = "Informe uma data válida.";
	let fim = "";
	if (mod !== "venda") {
		fim = typeof b.fim === "string" ? b.fim : "";
		if (!dataValida(fim)) campos.fim = "Informe uma data válida.";
		else if (fim <= inicio) campos.fim = "O término deve ser posterior ao início.";
	}
	recusar(campos);
	if (!mod) throw new ErroContrato("Selecione a modalidade.");
	return {
		modalidade: mod,
		externo: true,
		imovel_id: imovel,
		titulo,
		locadores,
		locatarios,
		aluguel,
		inicio,
		fim,
	};
}

/**
 * Compra e venda de herdeiros gerada pelo modelo: metadados, qualificação completa das partes e
 * os campos do modelo, com sinal + saldo igual ao preço.
 *
 * @param b - Dados recebidos.
 *
 * @returns Os dados da versão.
 */
function validarVenda(b: Record<string, unknown>): SaleData {
	const base = validarExterno(b, "venda");
	const campos: Record<string, string> = {};
	const recebido = objeto(b.venda) ? b.venda : {};
	const venda = Object.fromEntries(SALE_FIELDS.map((k) => [k, ""])) as SaleData["venda"];
	const nomes: Record<(typeof SALE_FIELDS)[number], string> = {
		falecidos: "Pessoas falecidas e CPF (espólio)",
		descricao_imovel: "Endereço e dados da certidão de inteiro teor",
		sinal: "Valor do sinal",
		comissao: "Comissão total",
		comissao_vendedores: "Comissão de responsabilidade dos vendedores",
		distribuicao_sinal: "Divisão do sinal: nome, percentual e valor de cada vendedor",
		contas: "Contas bancárias e Pix de cada vendedor",
		saldo: "Saldo a pagar na escritura",
		distribuicao_saldo: "Divisão do saldo: nome, percentual e valor",
		prazo_posse: "Prazo de entrega da posse (dias)",
	};
	for (const k of SALE_FIELDS) {
		const v = typeof recebido[k] === "string" ? recebido[k].trim() : "";
		if (!v || v.length > 4000) campos[k] = `Preencha ${nomes[k]}.`;
		else if (["sinal", "comissao", "comissao_vendedores", "saldo"].includes(k) && !VALOR.test(v))
			campos[k] = `Informe um valor válido em ${nomes[k]}.`;
		venda[k] = v;
	}
	if (venda.prazo_posse && !/^\d{1,4}$/.test(venda.prazo_posse))
		campos.prazo_posse = "Informe o prazo em dias.";
	const valores = ["sinal", "saldo", "comissao", "comissao_vendedores"] as const;
	if (valores.every((k) => VALOR.test(venda[k]))) {
		const [sinal, saldo, comissao, comissaoVendedores] = valores.map((k) => centavos(venda[k]));
		if (sinal !== undefined && saldo !== undefined && sinal + saldo !== centavos(base.aluguel))
			campos.saldo = "Sinal + saldo devem corresponder ao preço total.";
		if (
			comissao !== undefined &&
			comissaoVendedores !== undefined &&
			sinal !== undefined &&
			(comissao > sinal || comissaoVendedores > comissao)
		)
			campos.comissao = "Revise a comissão e sua divisão no sinal.";
	}
	const locadores = participantes(b.locadores, "locadores"),
		locatarios = participantes(b.locatarios, "locatarios");
	const documentos = new Set<string>();
	for (const p of [...locadores, ...locatarios].flatMap((p) =>
		p.conjuge ? [p, p.conjuge] : [p],
	)) {
		const completo =
			p.nome &&
			p.endereco &&
			p.tratamento &&
			(p.tipo_pessoa === "juridica"
				? p.cnpj && p.representante
				: p.cpf && p.nacionalidade && p.estado_civil && p.profissao);
		if (!completo)
			campos.participantes = "Complete a qualificação dos participantes no cadastro de contatos.";
		const doc = (p.tipo_pessoa === "juridica" ? p.cnpj : p.cpf).replace(/\D/g, "");
		if (doc && documentos.has(doc)) campos.participantes = "Participante repetido pelo CPF/CNPJ.";
		documentos.add(doc);
	}
	recusar(campos);
	semRepetidos([
		["locadores", locadores],
		["locatarios", locatarios],
	]);
	return {
		modalidade: "venda",
		externo: false,
		imovel_id: base.imovel_id,
		titulo: base.titulo,
		locadores,
		locatarios,
		aluguel: base.aluguel,
		inicio: base.inicio,
		assinatura: base.inicio,
		cidade_assinatura: texto(b.cidade_assinatura) || "João Pessoa",
		venda,
	};
}

/**
 * Valida os dados de uma versão, pela modalidade e por ser externa ou gerada.
 *
 * @param b - Dados recebidos (`dados` do corpo).
 *
 * @returns Os dados normalizados da versão.
 */
function financeiroVenda(b: Record<string, unknown>) {
	const r = objeto(b.financeiro) ? b.financeiro : {};
	const campos: Record<string, string> = {};
	const preco = Number(b.aluguel);
	const anterior = objeto(b.venda) ? b.venda.comissao : undefined;
	const percentual = texto(
		r.comissao_percentual ??
			(anterior !== undefined && preco > 0 ? String((Number(anterior) / preco) * 100) : "5"),
		30,
	);
	const valor = texto(
		r.comissao_valor ?? anterior ?? ((preco * Number(percentual)) / 100).toFixed(2),
		30,
	);
	if (!/^\d+(\.\d+)?$/.test(percentual) || Number(percentual) > 100)
		campos["financeiro.comissao_percentual"] = "Informe uma comissão entre 0% e 100%.";
	if (!VALOR.test(valor) || Number(valor) > preco)
		campos["financeiro.comissao_valor"] = "Informe um valor válido para a comissão.";
	if (Math.abs(Math.round(preco * Number(percentual)) - Math.round(Number(valor) * 100)) > 1)
		campos["financeiro.comissao_valor"] = "Valor e percentual da comissão não correspondem.";
	const pagamento = texto(r.pagamento, 10),
		finalizacao = texto(r.finalizacao ?? b.fim, 10);
	if (pagamento && !dataValida(pagamento))
		campos["financeiro.pagamento"] = "Informe uma data de pagamento válida.";
	if (finalizacao && (!dataValida(finalizacao) || finalizacao < String(b.inicio)))
		campos["financeiro.finalizacao"] =
			"Finalização deve ser válida e não pode anteceder o fechamento.";
	recusar(campos);
	return { comissao_percentual: percentual, comissao_valor: valor, pagamento, finalizacao };
}

/** Validate and normalize one agreement version without accepting imported metadata from clients. */
export function validarContrato(b: unknown): AgreementData {
	if (!objeto(b)) throw new ErroContrato("Dados do contrato inválidos.");
	if (b.com_administracao !== undefined && typeof b.com_administracao !== "boolean")
		throw new ErroContrato("Revise a administração.", 400, {
			com_administracao: "Selecione com ou sem administração.",
		});
	if (b.com_administracao === true && b.modalidade !== "locacao")
		throw new ErroContrato("Administração automática disponível apenas em locação.", 400, {
			com_administracao: "Disponível apenas em locação.",
		});
	const financeiro = b.modalidade === "venda" ? financeiroVenda(b) : undefined;
	const entrada =
		financeiro && b.externo !== true
			? {
					...b,
					venda: { ...(objeto(b.venda) ? b.venda : {}), comissao: financeiro.comissao_valor },
				}
			: b;
	let dados: AgreementData;
	if (b.externo === true) {
		dados = validarExterno(b);
		if (b.modalidade === "locacao" && b.garantia !== undefined)
			dados = { ...validarLocacao(b), externo: true };
	} else if (b.modalidade === "venda") dados = validarVenda(entrada);
	else if (b.modalidade === "locacao") dados = validarLocacao(b);
	else
		throw new ErroContrato("Temporada usa somente contratos externos.", 400, {
			modalidade: "Selecione a modalidade.",
		});
	// Never accept a client-supplied snapshot: the server captures it after access checks.
	if (b.com_administracao !== undefined) dados.com_administracao = b.com_administracao;

	if (b.administracao_valor !== undefined) {
		if (
			b.administracao_valor !== null &&
			(b.modalidade !== "locacao" ||
				typeof b.administracao_valor !== "string" ||
				!VALOR.test(b.administracao_valor))
		)
			throw new ErroContrato("Revise o valor da administração.", 400, {
				administracao_valor: "Informe um valor monetário válido, maior ou igual a zero.",
			});
		dados.administracao_valor =
			b.administracao_valor === null ? null : Number(b.administracao_valor).toFixed(2);
	}
	if (financeiro) dados.financeiro = financeiro;
	if (dados.externo && dados.modalidade !== "venda" && b.dia_pagamento !== undefined) {
		if (
			typeof b.dia_pagamento !== "number" ||
			!Number.isInteger(b.dia_pagamento) ||
			b.dia_pagamento < 1 ||
			b.dia_pagamento > 31
		)
			throw new ErroContrato("Informe um dia de pagamento entre 1 e 31.", 400, {
				dia_pagamento: "Dia inválido.",
			});
		dados.dia_pagamento = b.dia_pagamento;
	}
	return dados;
}

/**
 * O que ainda impede gerar o Word e o PDF de uma locação. Venda e externos são validados por
 * completo ao salvar.
 *
 * @param d - Dados da versão.
 *
 * @returns As pendências, vazio quando pronto.
 */
export function pendencias(d: AgreementData): string[] {
	if (d.externo || d.modalidade !== "locacao") return [];
	const e: string[] = [];
	for (const [k, n] of [
		["endereco_imovel", "o endereço do imóvel"],
		["inicio", "o início"],
		["fim", "o término"],
		["assinatura", "a data de assinatura"],
		["cidade_assinatura", "a cidade da assinatura"],
		["vencimento", "a data de vencimento"],
	] as const)
		if (!d[k]) e.push(`Informe ${n}.`);
	if (!d.clausula_garantia) e.push("Configure a cláusula da garantia.");
	if (d.garantia === "caucao" && !(Number(d.garantia_valor) > 0))
		e.push("Informe o valor da caução.");
	if (!d.condominio_incluso && d.condominio === "")
		e.push("Informe o condomínio (zero quando não houver).");
	if (!(Number(d.aluguel) > 0)) e.push("Informe o aluguel.");
	for (const [k, n] of [
		["locadores", "proprietário"],
		["locatarios", "inquilino"],
		...(d.garantia === "fiador" ? ([["fiadores", "fiador"]] as const) : []),
	] as const)
		if (!d[k].length) e.push(`Adicione ${n}.`);
	for (const grupo of ["locadores", "locatarios", "fiadores"] as const)
		for (const p of d[grupo].flatMap((p) => (p.conjuge ? [p, p.conjuge] : [p]))) {
			const nome = p.nome || "participante";
			if (p.tipo_pessoa !== "juridica" && (!p.nacionalidade || !p.estado_civil || !p.profissao))
				e.push(`Complete nacionalidade, estado civil e profissão: ${nome}.`);
			if (
				!p.nome ||
				!p.tratamento ||
				(grupo !== "locatarios" && !p.endereco) ||
				!(p.tipo_pessoa === "juridica" ? p.cnpj && p.representante : p.cpf)
			)
				e.push(
					`Complete nome, tratamento, documento, endereço e representante quando PJ: ${nome}.`,
				);
		}
	return e;
}
