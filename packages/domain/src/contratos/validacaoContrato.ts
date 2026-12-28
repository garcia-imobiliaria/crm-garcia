import {
	AGREEMENT_KINDS,
	AGREEMENT_PARTIES_MAX,
	AGREEMENT_PERSON_LABELS,
	AGREEMENT_SIGNING_CITY,
	errosDoContrato,
	LEASE_GUARANTEES,
	LEASE_INDEXES,
	LEASE_PAYMENTS,
	numerosACorrigir,
	SALE_FIELDS,
} from "@crm/shared";

import { ErroDominio } from "../comum/erros";

import { centavos } from "./extensoContrato";

import type {
	AgreementData,
	AgreementParty,
	AgreementSpouse,
	ExternalData,
	LeaseData,
	SaleData,
} from "@crm/shared";

// Validação dos dados de uma versão de contrato: locação gerada pelos modelos originais, compra e
// venda de herdeiros e contratos externos (só metadados e arquivo anexado).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALOR = /^\d{1,10}(\.\d{1,2})?$/;
const PERCENTUAL = /^\d{1,3}(\.\d{1,2})?$/;

/** Erro de validação ou de regra do contrato: um erro de domínio com nome próprio. */
export class ErroContrato extends ErroDominio {}

/**
 * Lança o erro com as mensagens por campo, quando há alguma.
 *
 * @param campos - Mensagem por campo.
 */
function recusar(campos: Record<string, string>) {
	if (Object.keys(campos).length)
		throw new ErroContrato(Object.values(campos).join(" "), 400, { campos });
}

/**
 * Objeto simples recebido no corpo.
 *
 * @param valor - Valor recebido.
 *
 * @returns Verdadeiro para objetos que não são listas.
 */
function objeto(valor: unknown): valor is Record<string, unknown> {
	return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/**
 * Texto opcional aparado.
 *
 * @param valor - Valor recebido.
 * @param max - Tamanho máximo.
 *
 * @returns O texto, ou vazio quando ausente.
 */
function texto(valor: unknown, max = 200): string {
	if (valor == null) return "";
	if (typeof valor !== "string" || valor.length > max)
		throw new ErroContrato("Texto inválido ou muito longo.");
	return valor.trim();
}

/**
 * Data `AAAA-MM-DD` que existe no calendário.
 *
 * @param iso - Texto recebido.
 *
 * @returns Verdadeiro para datas válidas.
 */
export function dataValida(iso: string): boolean {
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(iso) &&
		Number.isFinite(Date.parse(iso)) &&
		new Date(iso).toISOString().slice(0, 10) === iso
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
	const normalizado = valor
		.toLowerCase()
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036f]/g, "");
	if (normalizado.includes("uniao")) return "união estável";
	const raiz = ["solteir", "casad", "divorciad", "separad", "viuv"].find((prefixo) =>
		normalizado.startsWith(prefixo),
	);
	if (!raiz) return valor;
	return (raiz === "viuv" ? "viúv" : raiz) + (tratamento === "feminino" ? "a" : "o");
}

/**
 * Dados de uma pessoa de um contrato gerado. A nacionalidade padrão segue o tratamento.
 *
 * @param recebido - Participante recebido.
 * @param campo - Prefixo do campo no formulário, para a mensagem.
 *
 * @returns O participante normalizado.
 */
function dadosPessoa(recebido: unknown, campo: string): AgreementSpouse {
	if (!objeto(recebido))
		throw new ErroContrato("Participante inválido.", 400, {
			campos: { [campo]: "Participante inválido." },
		});
	const tratamento =
		recebido.tratamento === "masculino" || recebido.tratamento === "feminino" ?
			recebido.tratamento
		:	"";
	const nacionalidade =
		texto(recebido.nacionalidade) ||
		(tratamento ?
			tratamento === "feminino" ?
				"Brasileira"
			:	"Brasileiro"
		:	"");
	const contato = recebido.contato_id ?? null;
	if (contato !== null && (typeof contato !== "string" || !UUID.test(contato)))
		throw new ErroContrato("Contato inválido.", 400, {
			campos: { [`${campo}.nome`]: "Contato inválido." },
		});
	return {
		contato_id: contato,
		nome: texto(recebido.nome),
		tipo_pessoa: recebido.tipo_pessoa === "juridica" ? ("juridica" as const) : ("fisica" as const),
		tratamento,
		cpf: texto(recebido.cpf),
		rg: texto(recebido.rg),
		orgao_expedidor: texto(recebido.orgao_expedidor),
		cnpj: texto(recebido.cnpj),
		representante: texto(recebido.representante),
		nacionalidade,
		estado_civil: estadoCivil(texto(recebido.estado_civil), tratamento),
		profissao: texto(recebido.profissao),
		telefone: texto(recebido.telefone, 30),
		email: texto(recebido.email, 150),
		endereco: texto(recebido.endereco, 700),
	};
}

/**
 * Participante com o cônjuge, se houver. Pessoa jurídica não tem cônjuge.
 *
 * @param recebido - Participante recebido.
 * @param campo - Prefixo do campo no formulário, para a mensagem.
 *
 * @returns O participante normalizado.
 */
export function pessoa(recebido: unknown, campo: string): AgreementParty {
	const base = dadosPessoa(recebido, campo);
	if (!objeto(recebido) || recebido.conjuge == null) return { ...base, conjuge: null };
	if (base.tipo_pessoa === "juridica")
		throw new ErroContrato(
			"Informe o representante da empresa; não inclua cônjuge da pessoa jurídica.",
			400,
			{ campos: { [`${campo}.conjuge`]: "Pessoa jurídica não tem cônjuge." } },
		);
	return { ...base, conjuge: dadosPessoa(recebido.conjuge, `${campo}.conjuge`) };
}

/**
 * Lista de participantes de um papel.
 *
 * @param recebidos - Lista recebida.
 * @param grupo - Nome do papel no formulário.
 *
 * @returns Os participantes normalizados.
 */
function participantes(recebidos: unknown, grupo: string): AgreementParty[] {
	if (!Array.isArray(recebidos) || recebidos.length > AGREEMENT_PARTIES_MAX)
		throw new ErroContrato("Informe até dez participantes por papel.", 400, {
			campos: { [grupo]: "Informe até dez participantes." },
		});
	const lista: unknown[] = recebidos;
	return lista.map((participante, posicao) => pessoa(participante, `${grupo}.${String(posicao)}`));
}

/**
 * Recusa a mesma pessoa em dois lugares do contrato, pelo contato, CPF ou CNPJ.
 *
 * @param grupos - Papéis e seus participantes.
 */
function semRepetidos(grupos: [string, AgreementParty[]][]) {
	const vistos = new Set<string>();
	for (const [grupo, lista] of grupos)
		for (const [posicao, participante] of lista.entries())
			for (const pessoa of participante.conjuge ?
				[participante, participante.conjuge]
			:	[participante]) {
				const chaves = [
					pessoa.contato_id ? `id:${pessoa.contato_id}` : "",
					pessoa.cpf ? `doc:${pessoa.cpf.replaceAll(/\D/g, "")}` : "",
					pessoa.cnpj ? `doc:${pessoa.cnpj.replaceAll(/[^a-z0-9]/gi, "").toUpperCase()}` : "",
				].filter(Boolean);
				if (chaves.some((chave) => vistos.has(chave)))
					throw new ErroContrato("Uma pessoa só pode participar uma vez no contrato.", 400, {
						campos: {
							[`${grupo}.${String(posicao)}.nome`]: "Pessoa já selecionada em outro campo.",
						},
					});
				chaves.forEach((chave) => vistos.add(chave));
			}
}

/**
 * Valor de uma lista fechada.
 *
 * @param lista - Valores aceitos.
 * @param valor - Valor recebido.
 *
 * @returns O valor, quando aceito.
 */
function opcao<T extends string>(lista: readonly T[], valor: unknown): T | undefined {
	return lista.find((item) => item === valor);
}

/**
 * Locação gerada pelos modelos originais. Rascunhos podem ficar sem datas, endereço ou
 * participantes (as pendências bloqueiam a geração), mas garantia, pagamento, índice e as
 * inclusões são obrigatórios.
 *
 * @param corpo - Dados recebidos.
 *
 * @returns Os dados da versão.
 */
function validarLocacao(corpo: Record<string, unknown>): LeaseData {
	const campos: Record<string, string> = {};
	const imovel =
		typeof corpo.imovel_id === "string" && UUID.test(corpo.imovel_id) ? corpo.imovel_id : "";
	if (!imovel) campos.imovel_id = "Selecione o imóvel.";
	const garantia = opcao(LEASE_GUARANTEES, corpo.garantia);
	if (!garantia) campos.garantia = "Selecione a garantia.";
	const pagamento = opcao(LEASE_PAYMENTS, corpo.pagamento);
	if (!pagamento) campos.pagamento = "Selecione a forma de pagamento.";
	const indice = opcao(LEASE_INDEXES, corpo.indice_reajuste);
	if (!indice) campos.indice_reajuste = "Selecione o índice.";
	const inclusoes = { condominio_incluso: false, agua_inclusa: false, gas_incluso: false };
	for (const campo of Object.keys(inclusoes) as (keyof typeof inclusoes)[]) {
		if (typeof corpo[campo] !== "boolean") campos[campo] = "Informe se está incluso.";
		inclusoes[campo] = corpo[campo] === true;
	}
	const datas = { inicio: "", fim: "", assinatura: "", vencimento: "" };
	for (const campo of Object.keys(datas) as (keyof typeof datas)[]) {
		datas[campo] = texto(corpo[campo], 10);
		if (datas[campo] && !dataValida(datas[campo])) campos[campo] = "Informe uma data válida.";
	}
	// O dia de pagamento define o primeiro vencimento: esse dia no mês seguinte ao início.
	const dia = corpo.dia_pagamento;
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
	for (const campo of Object.keys(valores) as (keyof typeof valores)[]) {
		valores[campo] = texto(corpo[campo], 18);
		if (valores[campo] && !VALOR.test(valores[campo])) campos[campo] = "Valor monetário inválido.";
	}
	if (inclusoes.condominio_incluso) valores.condominio = "";
	const padroesRecebidos = objeto(corpo.padroes) ? corpo.padroes : {};
	const padroes = { multa_atraso: "", juros_mensal: "", multa_rescisao: "" };
	for (const campo of Object.keys(padroes) as (keyof typeof padroes)[]) {
		padroes[campo] = texto(padroesRecebidos[campo], 10);
		if (padroes[campo] && !PERCENTUAL.test(padroes[campo]))
			campos[campo] = "Valor padrão inválido.";
	}
	const grupos = {
		locadores: participantes(corpo.locadores, "locadores"),
		locatarios: participantes(corpo.locatarios, "locatarios"),
		fiadores: participantes(corpo.fiadores, "fiadores"),
	};
	if (garantia !== "fiador" && grupos.fiadores.length)
		campos.fiadores = "Fiadores são permitidos somente com garantia de fiança.";
	if (!Array.isArray(corpo.testemunhas) || corpo.testemunhas.length > 2)
		campos.testemunhas = "Informe até duas testemunhas.";
	const testemunhas = (
		Array.isArray(corpo.testemunhas) ?
			(corpo.testemunhas as unknown[])
		:	[]).map((testemunha) => ({
		nome: texto(objeto(testemunha) ? testemunha.nome : ""),
		cpf: texto(objeto(testemunha) ? testemunha.cpf : "", 20),
	}));
	recusar(campos);
	semRepetidos(Object.entries(grupos));
	if (!imovel || !garantia || !pagamento || !indice) throw new ErroContrato("Dados incompletos.");
	const versaoConfig = corpo.configuracao_versao;
	return {
		modalidade: "locacao",
		externo: false,
		imovel_id: imovel,
		titulo: texto(corpo.titulo) || "Contrato de locação",
		garantia,
		...grupos,
		testemunhas,
		endereco_imovel: texto(corpo.endereco_imovel, 2000),
		descricao_imovel: texto(corpo.descricao_imovel, 2000),
		uso: texto(corpo.uso),
		encargos: texto(corpo.encargos, 2000),
		pagamento,
		indice_reajuste: indice,
		garantia_descricao: texto(corpo.garantia_descricao, 2000),
		garantia_valor: valores.garantia_valor,
		clausula_garantia: texto(corpo.clausula_garantia, 10000),
		clausulas: texto(corpo.clausulas, 20000),
		cidade_assinatura: texto(corpo.cidade_assinatura),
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
 * @param corpo - Dados recebidos.
 * @param modalidade - Modalidade, quando já definida (venda gerada).
 * @param aceitaDigitados - Aceita pessoa sem contato (locação com garantia, que a cadastra ao
 * salvar), com o nome conferido no campo dela.
 *
 * @returns Os metadados do contrato externo.
 */
function validarExterno(
	corpo: Record<string, unknown>,
	modalidade?: ExternalData["modalidade"],
	aceitaDigitados = false,
): ExternalData {
	const campos: Record<string, string> = {};
	const modalidadeEfetiva = modalidade ?? opcao(AGREEMENT_KINDS, corpo.modalidade);
	if (!modalidadeEfetiva) campos.modalidade = "Selecione a modalidade.";
	const titulo = typeof corpo.titulo === "string" ? corpo.titulo.trim() : "";
	if (!titulo || titulo.length > 200) campos.titulo = "Informe o título (até 200 caracteres).";
	const imovel =
		typeof corpo.imovel_id === "string" && UUID.test(corpo.imovel_id) ? corpo.imovel_id : "";
	if (!imovel) campos.imovel_id = "Selecione o imóvel.";
	const grupo = (papel: "locadores" | "locatarios") => {
		const lista: unknown[] = Array.isArray(corpo[papel]) ? (corpo[papel] as unknown[]) : [];
		const normalizados = lista.map((participante) => ({
			contato_id:
				objeto(participante) && typeof participante.contato_id === "string" ?
					participante.contato_id
				:	"",
			nome:
				objeto(participante) && typeof participante.nome === "string" ?
					participante.nome.trim()
				:	"",
			tipo_pessoa:
				objeto(participante) && participante.tipo_pessoa === "juridica" ?
					("juridica" as const)
				:	("fisica" as const),
		}));
		if (
			!normalizados.length ||
			normalizados.length > AGREEMENT_PARTIES_MAX ||
			normalizados.some(
				(participante) =>
					(!UUID.test(participante.contato_id) && !(aceitaDigitados && !participante.contato_id)) ||
					(!participante.nome && !aceitaDigitados) ||
					participante.nome.length > 200,
			)
		)
			campos[papel] = "Selecione os participantes.";
		else
			for (const [posicao, participante] of normalizados.entries())
				if (!participante.nome)
					campos[`${papel}.${String(posicao)}.nome`] = "Informe o nome do participante.";
		return normalizados;
	};
	const locadores = grupo("locadores"),
		locatarios = grupo("locatarios");
	const ids = [...locadores, ...locatarios]
		.map((participante) => participante.contato_id)
		.filter(Boolean);
	if (new Set(ids).size !== ids.length)
		campos.locatarios = "Uma pessoa não pode participar em dois papéis.";
	const aluguel = typeof corpo.aluguel === "string" ? corpo.aluguel : "";
	if (!VALOR.test(aluguel) || !(Number(aluguel) > 0)) campos.aluguel = "Informe o valor.";
	const inicio = typeof corpo.inicio === "string" ? corpo.inicio : "";
	if (!dataValida(inicio)) campos.inicio = "Informe uma data válida.";
	let fim = "";
	if (modalidadeEfetiva !== "venda") {
		fim = typeof corpo.fim === "string" ? corpo.fim : "";
		if (!dataValida(fim)) campos.fim = "Informe uma data válida.";
		else if (fim <= inicio) campos.fim = "O término deve ser posterior ao início.";
	}
	recusar(campos);
	if (!modalidadeEfetiva) throw new ErroContrato("Selecione a modalidade.");
	return {
		modalidade: modalidadeEfetiva,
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
 * @param corpo - Dados recebidos.
 *
 * @returns Os dados da versão.
 */
function validarVenda(corpo: Record<string, unknown>): SaleData {
	const base = validarExterno(corpo, "venda");
	const campos: Record<string, string> = {};
	const recebido = objeto(corpo.venda) ? corpo.venda : {};
	const venda = Object.fromEntries(SALE_FIELDS.map((campo) => [campo, ""])) as SaleData["venda"];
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
	for (const campo of SALE_FIELDS) {
		const valor = typeof recebido[campo] === "string" ? recebido[campo].trim() : "";
		if (!valor || valor.length > 4000) campos[campo] = `Preencha ${nomes[campo]}.`;
		else if (
			["sinal", "comissao", "comissao_vendedores", "saldo"].includes(campo) &&
			!VALOR.test(valor)
		)
			campos[campo] = `Informe um valor válido em ${nomes[campo]}.`;
		venda[campo] = valor;
	}
	if (venda.prazo_posse && !/^\d{1,4}$/.test(venda.prazo_posse))
		campos.prazo_posse = "Informe o prazo em dias.";
	const valores = ["sinal", "saldo", "comissao", "comissao_vendedores"] as const;
	if (valores.every((campo) => VALOR.test(venda[campo]))) {
		const [sinal, saldo, comissao, comissaoVendedores] = valores.map((campo) =>
			centavos(venda[campo]),
		);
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
	const locadores = participantes(corpo.locadores, "locadores"),
		locatarios = participantes(corpo.locatarios, "locatarios");
	const documentos = new Set<string>();
	for (const pessoa of [...locadores, ...locatarios].flatMap((participante) =>
		participante.conjuge ? [participante, participante.conjuge] : [participante],
	)) {
		const completo =
			pessoa.nome &&
			pessoa.endereco &&
			pessoa.tratamento &&
			(pessoa.tipo_pessoa === "juridica" ?
				pessoa.cnpj && pessoa.representante
			:	pessoa.cpf && pessoa.nacionalidade && pessoa.estado_civil && pessoa.profissao);
		if (!completo)
			campos.participantes = "Complete a qualificação dos participantes no cadastro de contatos.";
		const numeroDocumento = (
			pessoa.tipo_pessoa === "juridica" ?
				pessoa.cnpj
			:	pessoa.cpf).replaceAll(/\D/g, "");
		if (numeroDocumento && documentos.has(numeroDocumento))
			campos.participantes = "Participante repetido pelo CPF/CNPJ.";
		documentos.add(numeroDocumento);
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
		cidade_assinatura: texto(corpo.cidade_assinatura) || AGREEMENT_SIGNING_CITY,
		venda,
	};
}

/**
 * Comissão, pagamento e finalização de uma venda. Sem dados próprios, a comissão vem do valor já
 * informado na venda ou é 5% do preço.
 *
 * @param corpo - Dados recebidos.
 *
 * @returns Os dados financeiros normalizados.
 */
function financeiroVenda(corpo: Record<string, unknown>) {
	const recebido = objeto(corpo.financeiro) ? corpo.financeiro : {};
	const campos: Record<string, string> = {};
	const preco = Number(corpo.aluguel);
	const anterior = objeto(corpo.venda) ? corpo.venda.comissao : undefined;
	const percentual = texto(
		recebido.comissao_percentual ??
			(anterior !== undefined && preco > 0 ? String((Number(anterior) / preco) * 100) : "5"),
		30,
	);
	const valor = texto(
		recebido.comissao_valor ?? anterior ?? ((preco * Number(percentual)) / 100).toFixed(2),
		30,
	);
	if (!/^\d+(\.\d+)?$/.test(percentual) || Number(percentual) > 100)
		campos["financeiro.comissao_percentual"] = "Informe uma comissão entre 0% e 100%.";
	if (!VALOR.test(valor) || Number(valor) > preco)
		campos["financeiro.comissao_valor"] = "Informe um valor válido para a comissão.";
	if (Math.abs(Math.round(preco * Number(percentual)) - Math.round(Number(valor) * 100)) > 1)
		campos["financeiro.comissao_valor"] = "Valor e percentual da comissão não correspondem.";
	const pagamento = texto(recebido.pagamento, 10),
		finalizacao = texto(recebido.finalizacao ?? corpo.fim, 10);
	if (pagamento && !dataValida(pagamento))
		campos["financeiro.pagamento"] = "Informe uma data de pagamento válida.";
	if (finalizacao && (!dataValida(finalizacao) || finalizacao < String(corpo.inicio)))
		campos["financeiro.finalizacao"] =
			"Finalização deve ser válida e não pode anteceder o fechamento.";
	recusar(campos);
	return { comissao_percentual: percentual, comissao_valor: valor, pagamento, finalizacao };
}

/**
 * Valida os dados de uma versão, pela modalidade e por ser externa ou gerada.
 *
 * @param corpo - Dados recebidos (`dados` do corpo).
 *
 * @returns Os dados normalizados da versão.
 */
export function validarContrato(corpo: unknown): AgreementData {
	if (!objeto(corpo)) throw new ErroContrato("Dados do contrato inválidos.");
	if (corpo.com_administracao !== undefined && typeof corpo.com_administracao !== "boolean")
		throw new ErroContrato("Revise a administração.", 400, {
			campos: { com_administracao: "Selecione com ou sem administração." },
		});
	if (corpo.com_administracao === true && corpo.modalidade !== "locacao")
		throw new ErroContrato("Administração automática disponível apenas em locação.", 400, {
			campos: { com_administracao: "Disponível apenas em locação." },
		});
	const financeiro = corpo.modalidade === "venda" ? financeiroVenda(corpo) : undefined;
	const entrada =
		financeiro && corpo.externo !== true ?
			{
				...corpo,
				venda: { ...(objeto(corpo.venda) ? corpo.venda : {}), comissao: financeiro.comissao_valor },
			}
		:	corpo;
	let dados: AgreementData;
	if (corpo.externo === true) {
		// Locação externa com garantia: os dados completos da locação, para gerar a administração.
		const comGarantia = corpo.modalidade === "locacao" && corpo.garantia !== undefined;
		dados = validarExterno(corpo, undefined, comGarantia);
		if (comGarantia) dados = { ...validarLocacao(corpo), externo: true };
	} else if (corpo.modalidade === "venda") dados = validarVenda(entrada);
	else if (corpo.modalidade === "locacao") dados = validarLocacao(corpo);
	else
		throw new ErroContrato("Temporada usa somente contratos externos.", 400, {
			campos: { modalidade: "Selecione a modalidade." },
		});
	// Never accept a client-supplied snapshot: the server captures it after access checks.
	if (corpo.com_administracao !== undefined) dados.com_administracao = corpo.com_administracao;
	if (corpo.administracao_valor !== undefined) {
		if (
			corpo.administracao_valor !== null &&
			(corpo.modalidade !== "locacao" ||
				typeof corpo.administracao_valor !== "string" ||
				!VALOR.test(corpo.administracao_valor))
		)
			throw new ErroContrato("Revise o valor da administração.", 400, {
				campos: {
					administracao_valor: "Informe um valor monetário válido, maior ou igual a zero.",
				},
			});
		dados.administracao_valor =
			corpo.administracao_valor === null ? null : Number(corpo.administracao_valor).toFixed(2);
	}
	if (financeiro) dados.financeiro = financeiro;
	if (dados.externo && dados.modalidade !== "venda" && corpo.dia_pagamento !== undefined) {
		if (
			typeof corpo.dia_pagamento !== "number" ||
			!Number.isInteger(corpo.dia_pagamento) ||
			corpo.dia_pagamento < 1 ||
			corpo.dia_pagamento > 31
		)
			throw new ErroContrato("Informe um dia de pagamento entre 1 e 31.", 400, {
				campos: { dia_pagamento: "Dia inválido." },
			});
		dados.dia_pagamento = corpo.dia_pagamento;
	}
	return dados;
}

/**
 * Recusa CPF, CNPJ e telefone novos ou alterados que não passam na conferência, no campo de cada
 * pessoa. O que a versão atual já tinha é aceito.
 *
 * @param dados - Dados validados.
 * @param gravados - Dados da versão atual, ao editar.
 */
export function conferirNumeros(dados: AgreementData, gravados?: AgreementData) {
	recusar(errosDoContrato(dados, gravados));
}

/**
 * O que ainda impede gerar o Word e o PDF da versão atual: o que falta e os CPFs e CNPJs errados de
 * contratos salvos antes da conferência. O documento de um contrato externo não é gerado.
 *
 * @param dados - Dados da versão atual.
 *
 * @returns As pendências, vazio quando pronto.
 */
export function pendencias(dados: AgreementData): string[] {
	return dados.externo ? [] : [...faltasParaGerar(dados), ...numerosACorrigir(dados)];
}

/** Dados que o documento usa de cada tipo de pessoa, na ordem do formulário. */
const CAMPOS_DO_DOCUMENTO = {
	fisica: ["nome", "tratamento", "cpf", "nacionalidade", "estado_civil", "profissao", "endereco"],
	juridica: ["nome", "tratamento", "cnpj", "representante", "endereco"],
} as const;

const enumerar = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/**
 * O que falta de uma pessoa para gerar o documento.
 *
 * @param pessoa - Participante ou cônjuge.
 * @param nome - Como a mensagem a chama.
 * @param semEndereco - O documento não precisa do endereço dela.
 *
 * @returns Uma mensagem com os campos que faltam, ou nenhuma.
 */
function faltaDaPessoa(pessoa: AgreementSpouse, nome: string, semEndereco: boolean): string[] {
	const vazios = CAMPOS_DO_DOCUMENTO[pessoa.tipo_pessoa].filter(
		(campo) => !pessoa[campo] && !(semEndereco && campo === "endereco"),
	);
	if (!vazios.length) return [];
	return [
		`Complete ${enumerar.format(vazios.map((campo) => AGREEMENT_PERSON_LABELS[campo]))} de ${nome}.`,
	];
}

/**
 * Os dados que faltam para gerar o Word e o PDF de uma locação. Venda e externos são validados por
 * completo ao salvar.
 *
 * @param dados - Dados da versão.
 *
 * @returns O que falta, vazio quando completo.
 */
export function faltasParaGerar(dados: AgreementData): string[] {
	if (dados.externo || dados.modalidade !== "locacao") return [];
	const faltas: string[] = [];
	for (const [campo, rotulo] of [
		["endereco_imovel", "o endereço do imóvel"],
		["inicio", "o início"],
		["fim", "o término"],
		["assinatura", "a data de assinatura"],
		["cidade_assinatura", "a cidade da assinatura"],
		["vencimento", "a data de vencimento"],
	] as const)
		if (!dados[campo]) faltas.push(`Informe ${rotulo}.`);
	if (!dados.clausula_garantia) faltas.push("Configure a cláusula da garantia.");
	if (dados.garantia === "caucao" && !(Number(dados.garantia_valor) > 0))
		faltas.push("Informe o valor da caução.");
	if (!dados.condominio_incluso && dados.condominio === "")
		faltas.push("Informe o condomínio (zero quando não houver).");
	if (!(Number(dados.aluguel) > 0)) faltas.push("Informe o aluguel.");
	for (const [campo, rotulo] of [
		["locadores", "proprietário"],
		["locatarios", "inquilino"],
		...(dados.garantia === "fiador" ? ([["fiadores", "fiador"]] as const) : []),
	] as const)
		if (!dados[campo].length) faltas.push(`Adicione ${rotulo}.`);
	for (const [grupo, papel] of [
		["locadores", "proprietário"],
		["locatarios", "inquilino"],
		["fiadores", "fiador"],
	] as const)
		for (const [posicao, participante] of dados[grupo].entries()) {
			const nome = participante.nome || `${papel} ${String(posicao + 1)}`;
			// O documento usa um só endereço para o casal, o do participante.
			const semEndereco = grupo === "locatarios";
			faltas.push(...faltaDaPessoa(participante, nome, semEndereco));
			if (participante.conjuge)
				faltas.push(
					...faltaDaPessoa(
						participante.conjuge,
						participante.conjuge.nome || `cônjuge de ${nome}`,
						true,
					),
				);
		}
	return faltas;
}
