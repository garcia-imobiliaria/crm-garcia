// Operações dos contratos de locação, venda e temporada: quem pode o quê, versões, anexos e
// documentos. A camada HTTP só lê a requisição e escreve a resposta.
import { isDeepStrictEqual } from "node:util";

import { AGREEMENT_DOCUMENTS_MAX, AGREEMENT_KINDS, agreementDocumentCategory } from "@crm/shared";

import { gestao } from "../acesso/acessoImoveis";
import { EQUIPE, exigirPerfil, GESTAO } from "../acesso/perfis";
import * as armazenamento from "../armazenamento/servico";
import { documentoBaseCadastro, ehDocumentoBaseCadastro } from "../cadastro/documentos";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { restricaoUnicaViolada } from "../comum/erros";
import { buscarCaracteristicas } from "../imoveis/caracteristicas";
import * as imoveisRepositorio from "../imoveis/repositorio";

import {
	capturarAdministracao,
	wordAdministracao,
	wordAdministracaoBase,
} from "./administracaoContrato";
import { validarConfiguracao } from "./configuracaoContrato";
import { conferirAcesso, conferirCasaisVendedores, sincronizarContatos } from "./contatosContrato";
import { pdfDePlanilha, pdfDeWord } from "./conversaoPdf";
import * as documentos from "./documentoContrato";
import { documentoValido, nomeArquivo } from "./documentosAnexados";
import { carregarProprios, idsProprios } from "./imoveisProprios";
import { prepararModeloBase } from "./modeloBaseContrato";
import { reconhecerPessoas } from "./pessoasGravadas";
import { renderizar } from "./preenchimentoDocx";
import * as repositorio from "./repositorio";
import {
	conferirNumeros,
	ErroContrato,
	faltasParaGerar,
	pendencias,
	validarContrato,
} from "./validacaoContrato";
import { planejarVistoria, planilhaVistoria } from "./vistoria";

import type { AgreementData } from "@crm/shared";

import type { Conexao } from "../comum/conexao";
import type { Usuario } from "../comum/tipos";

import type { Contrato } from "./repositorio";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tipo MIME do Word (`.docx`). */
export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Tipo MIME da planilha do Excel (`.xlsx`). */
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Arquivo pronto para enviar: bytes, tipo e nome do download. */
export interface Documento {
	conteudo: Buffer;
	mime: string;
	nome: string;
}

/**
 * Esconde o retrato da administração (dados bancários de repasse) de quem não é da gestão.
 *
 * @param usuario - Usuário autenticado.
 * @param dados - Dados de uma versão.
 *
 * @returns Os dados que o usuário pode ver.
 */
function dadosVisiveis(usuario: Usuario, dados: AgreementData): AgreementData {
	return gestao(usuario) ? dados : { ...dados, administracao: null };
}

/**
 * Contrato ativo que o usuário pode ver: a gestão vê todos, o corretor os que criou, e todos
 * precisam acessar o imóvel e os contatos citados.
 *
 * @param conexao - Conexão ou transação.
 * @param usuario - Usuário autenticado.
 * @param id - Id do contrato.
 * @param travar - Trava a linha até o fim da transação.
 *
 * @returns O contrato.
 */
async function obter(
	conexao: Conexao,
	usuario: Usuario,
	id: string,
	travar = false,
): Promise<Contrato> {
	const contrato = await repositorio.buscarContrato(conexao.banco, id, travar);
	if (!contrato || (!gestao(usuario) && contrato.criado_por !== usuario.id))
		throw new ErroContrato("Contrato não encontrado.", 404);
	await conferirAcesso(conexao.banco, usuario, contrato.dados);
	return contrato;
}

/**
 * Contrato como a gravação o devolve: o que o usuário pode ver e as pendências.
 *
 * @param usuario - Usuário autenticado.
 * @param contrato - Contrato gravado.
 *
 * @returns A resposta.
 */
function respostaDe(usuario: Usuario, contrato: Contrato) {
	return {
		...contrato,
		dados: dadosVisiveis(usuario, contrato.dados),
		pendencias: pendencias(contrato.dados),
	};
}

/**
 * Contrato ativo de um imóvel, se o usuário pode vê-lo. Quem não pode não deve saber que ele existe.
 *
 * @param conexao - Conexão ou transação.
 * @param usuario - Usuário autenticado.
 * @param imovelId - Id do imóvel.
 *
 * @returns O contrato, ou `undefined` sem contrato ativo ou sem acesso a ele.
 */
export async function contratoVisivelDoImovel(
	conexao: Conexao,
	usuario: Usuario,
	imovelId: string,
): Promise<Contrato | undefined> {
	const ocupante = await repositorio.contratoDoImovel(conexao.banco, imovelId);
	if (!ocupante) return undefined;
	try {
		return await obter(conexao, usuario, ocupante.id);
	} catch (erro) {
		if (erro instanceof ErroContrato && erro.status === 404) return undefined;
		throw erro;
	}
}

/**
 * Recusa de um imóvel que já tem contrato. Diz qual é só a quem pode vê-lo.
 *
 * @param usuario - Usuário autenticado.
 * @param imovelId - Imóvel ocupado.
 * @param cause - Erro do banco.
 *
 * @returns O erro a lançar.
 */
async function recusaDeImovelOcupado(usuario: Usuario, imovelId: string, cause: unknown) {
	// A transação que falhou já foi desfeita: a busca é feita fora dela.
	const existente = await contratoVisivelDoImovel(conexaoPadrao(), usuario, imovelId);
	return new ErroContrato(
		existente ?
			`Este imóvel já possui um contrato: ${existente.titulo}.`
		:	"Este imóvel já possui um contrato. Procure a gestão.",
		409,
		{
			campos: { imovel_id: "Imóvel já possui contrato." },
			...(existente ? { contratoExistente: { id: existente.id, titulo: existente.titulo } } : {}),
			cause,
		},
	);
}

/**
 * Traduz as restrições de unicidade que a gravação pode violar em mensagens para a pessoa.
 *
 * @param usuario - Usuário autenticado.
 * @param imovelId - Imóvel do contrato.
 * @param erro - Erro capturado.
 *
 * @returns O erro de contrato correspondente, ou o erro original.
 */
async function erroDeGravacao(usuario: Usuario, imovelId: string, erro: unknown): Promise<unknown> {
	const restricao = restricaoUnicaViolada(erro);
	if (restricao === "contratos_imovel_ativo") return recusaDeImovelOcupado(usuario, imovelId, erro);
	if (restricao === "contato_conjuges_pkey")
		return new ErroContrato("Uma das pessoas já possui cônjuge.", 409, { cause: erro });
	return erro;
}

/**
 * Se os dados são os já gravados, sem diferenças que o JSON do banco não guarda (ordem dos campos e
 * campos ausentes).
 *
 * @param novos - Dados validados.
 * @param gravados - Dados da versão atual.
 *
 * @returns Verdadeiro quando não há o que gravar.
 */
function semMudancas(novos: AgreementData, gravados: AgreementData): boolean {
	return isDeepStrictEqual(JSON.parse(JSON.stringify(novos)), gravados);
}

/**
 * Grava uma versão nova: valida, completa os contatos, captura a administração e guarda a cópia
 * da versão. Salvar o que já está gravado não cria versão.
 *
 * @param usuario - Usuário autenticado.
 * @param entrada - Dados recebidos.
 * @param id - Contrato a editar; sem ele, cria.
 * @param versao - Versão que o editor viu, obrigatória ao editar.
 * @param novoId - Id do contrato a criar, quando o formulário o escolhe.
 *
 * @returns O contrato gravado, com o que o usuário pode ver e as pendências.
 */
export async function salvarContrato(
	usuario: Usuario,
	entrada: unknown,
	id?: string,
	versao?: unknown,
	novoId?: string,
) {
	exigirPerfil(usuario, ...EQUIPE);
	if (id && !Number.isInteger(versao)) throw new ErroContrato("Informe a versão do contrato.");
	const validado = validarContrato(entrada);
	try {
		const gravado = await emTransacao(async (conexao) => {
			await conferirAcesso(conexao.banco, usuario, validado);
			const atual = id ? await obter(conexao, usuario, id, true) : undefined;
			conferirNumeros(validado, atual?.dados);
			if (atual) reconhecerPessoas(validado, atual.dados);
			// Os dados importados do sistema de origem não mudam por este formulário.
			if (atual?.dados.gestao) validado.gestao = atual.dados.gestao;
			await sincronizarContatos(conexao.banco, usuario, validado);
			await conferirCasaisVendedores(conexao.banco, validado);
			if (validado.com_administracao) {
				validado.administracao = await capturarAdministracao(conexao.banco, validado);
				await conferirAcesso(conexao.banco, usuario, validado);
			}
			// Antes de conferir a versão: a resposta de uma edição pode se perder, e repeti-la não é
			// disputar com outra pessoa.
			if (atual && semMudancas(validado, atual.dados)) return atual;
			if (atual && versao !== atual.versao)
				throw new ErroContrato("Este contrato foi atualizado. Reabra a versão mais recente.", 409);
			const campos = { imovel_id: validado.imovel_id, titulo: validado.titulo, dados: validado };
			const contrato =
				atual ?
					await repositorio.atualizarContrato(conexao.banco, atual.id, campos)
				:	await repositorio.inserirContrato(conexao.banco, {
						...campos,
						...(novoId ? { id: novoId } : {}),
						criado_por: usuario.id,
					});
			await repositorio.inserirVersao(conexao.banco, {
				contrato_id: contrato.id,
				versao: contrato.versao,
				dados: validado,
				criado_por: usuario.id,
			});
			return contrato;
		});
		return respostaDe(usuario, gravado);
	} catch (erro) {
		throw await erroDeGravacao(usuario, validado.imovel_id, erro);
	}
}

/**
 * Resposta de um cadastro repetido: o contrato que o mesmo formulário já gravou.
 *
 * @param usuario - Quem cadastra.
 * @param id - Id que o formulário escolheu.
 *
 * @returns O contrato, ou `undefined` se o id ainda está livre.
 */
async function jaCriado(usuario: Usuario, id: string) {
	const conexao = conexaoPadrao();
	const origem = await repositorio.origemDoContrato(conexao.banco, id);
	if (!origem) return undefined;
	if (!origem.ativo || origem.criado_por !== usuario.id)
		throw new ErroContrato(
			"Não foi possível salvar o contrato. Recarregue a página e tente de novo.",
			409,
		);
	return {
		dados: respostaDe(usuario, await obter(conexao, usuario, id)),
		repetido: true as const,
	};
}

/**
 * Cria um contrato. Quando o formulário escolhe o id, repetir o envio devolve o contrato já
 * gravado, sem alterá-lo.
 *
 * @param usuario - Quem cadastra.
 * @param corpo - Corpo da requisição (`dados` e, opcional, `id`).
 *
 * @returns O contrato, com o que o usuário pode ver, e se ele já existia.
 */
export async function criarContrato(usuario: Usuario, corpo: Record<string, unknown>) {
	exigirPerfil(usuario, ...EQUIPE);
	const escolhido = corpo.id;
	if (escolhido !== undefined && !(typeof escolhido === "string" && UUID.test(escolhido)))
		throw new ErroContrato("Identificador do contrato inválido.");
	const novoId = escolhido?.toLowerCase();
	const anterior = novoId && (await jaCriado(usuario, novoId));
	if (anterior) return anterior;
	try {
		const dados = await salvarContrato(usuario, corpo.dados, undefined, undefined, novoId);
		return { dados, repetido: false as const };
	} catch (erro) {
		// O mesmo envio chegou duas vezes ao mesmo tempo e o outro gravou primeiro: a recusa pode ser
		// pelo id, pelo imóvel ou pelo documento de uma pessoa que ele acabou de cadastrar.
		const gravado = novoId && (await jaCriado(usuario, novoId));
		if (gravado) return gravado;
		throw erro;
	}
}

/**
 * Contratos de uma modalidade que o usuário pode ver, com o documento atual de cada um.
 *
 * @param usuario - Usuário autenticado.
 * @param modalidade - Filtro opcional (`locacao`, `venda`, `temporada`).
 *
 * @returns As linhas da lista.
 */
export async function listarContratos(usuario: Usuario, modalidade?: string) {
	exigirPerfil(usuario, ...EQUIPE);
	if (modalidade && !AGREEMENT_KINDS.some((tipo) => tipo === modalidade))
		throw new ErroContrato("Modalidade inválida.");
	const conexao = conexaoPadrao();
	const contratos = await repositorio.listarContratos(conexao.banco, {
		...(modalidade ? { modalidade } : {}),
		...(gestao(usuario) ? {} : { criadoPor: usuario.id }),
	});
	const proprios = idsProprios(await carregarProprios(conexao.banco));
	const linhas = [];
	for (const contrato of contratos) {
		try {
			await conferirAcesso(conexao.banco, usuario, contrato.dados);
		} catch (erro) {
			if (erro instanceof ErroContrato && erro.status === 404) continue;
			throw erro;
		}
		const conteudo = contrato.dados;
		const locacaoCompleta = "garantia" in conteudo && conteudo.modalidade === "locacao";
		const gestaoDaLinha = {
			...conteudo.gestao,
			...(conteudo.dia_pagamento ? { dia_pagamento: conteudo.dia_pagamento } : {}),
			...(locacaoCompleta ?
				{
					vencimento: conteudo.vencimento,
					dia_pagamento: conteudo.dia_pagamento,
					uso: conteudo.uso,
				}
			:	{}),
			// Sem dados importados, a administração usa a taxa padrão da imobiliária.
			...(conteudo.gestao?.administracao_percentual === undefined && conteudo.com_administracao ?
				{ administracao_percentual: "10" }
			:	{}),
			...(conteudo.administracao_valor != null ?
				{ administracao_valor: conteudo.administracao_valor }
			:	{}),
		};
		const fimPadrao = "fim" in conteudo ? conteudo.fim : "";
		linhas.push({
			proprio: proprios.has(contrato.imovel_id),
			imovel: await repositorio.resumoDoImovel(conexao.banco, contrato.imovel_id),
			gestao: gestaoDaLinha,
			id: contrato.id,
			titulo: contrato.titulo,
			versao: contrato.versao,
			atualizado_em: contrato.atualizado_em,
			modalidade: conteudo.modalidade,
			locadores: conteudo.locadores.map((parte) => parte.nome),
			locatarios: conteudo.locatarios.map((parte) => parte.nome),
			valor: conteudo.aluguel,
			inicio: conteudo.inicio,
			fim:
				conteudo.modalidade === "venda" ?
					(conteudo.financeiro?.finalizacao ?? fimPadrao)
				:	fimPadrao,
			externo: conteudo.externo,
			com_administracao: !!conteudo.com_administracao,
			documento: await repositorio.documentoAtual(conexao.banco, contrato, conteudo.externo),
		});
	}
	return linhas;
}

/**
 * Contrato com documentos, histórico de versões e pendências.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contrato.
 *
 * @returns O detalhe.
 */
export async function detalharContrato(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	const conexao = conexaoPadrao();
	const contrato = await obter(conexao, usuario, id);
	return {
		...contrato,
		dados: dadosVisiveis(usuario, contrato.dados),
		documentos: await repositorio.listarDocumentos(conexao.banco, contrato.id),
		versoes: await repositorio.listarVersoes(conexao.banco, contrato.id),
		pendencias: pendencias(contrato.dados),
		pode_baixar: gestao(usuario),
	};
}

/**
 * Configuração padrão dos novos contratos de locação.
 *
 * @param usuario - Usuário autenticado.
 *
 * @returns A configuração.
 */
export function lerConfiguracao(usuario: Usuario) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.lerConfiguracao(conexaoPadrao().banco);
}

/**
 * Grava a configuração padrão, recusando a versão desatualizada.
 *
 * @param usuario - Usuário autenticado.
 * @param entrada - Corpo recebido (`dados` e `versao`).
 *
 * @returns A configuração gravada.
 */
export async function gravarConfiguracao(usuario: Usuario, entrada: unknown) {
	exigirPerfil(usuario, ...GESTAO);
	const corpo: Record<string, unknown> =
		typeof entrada === "object" && entrada !== null ? { ...entrada } : {};
	const versao = corpo.versao;
	if (typeof versao !== "number" || !Number.isInteger(versao))
		throw new ErroContrato("Informe a versão da configuração.");
	const dados = validarConfiguracao(corpo.dados);
	const gravada = await repositorio.gravarConfiguracao(
		conexaoPadrao().banco,
		dados,
		usuario.id,
		versao,
	);
	if (!gravada)
		throw new ErroContrato("Configuração alterada por outra pessoa. Reabra a tela.", 409);
	return gravada;
}

/**
 * Word ou PDF de uma versão gerada (a atual, ou a pedida), ou o contrato de administração dela.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contrato.
 * @param pedido - O que baixar.
 * @param pedido.formato - `docx` ou `pdf`.
 * @param pedido.versao - Número da versão; sem ele, a atual.
 * @param pedido.tipo - `administracao` para o contrato de administração.
 *
 * @returns O documento.
 */
export async function documentoDaVersao(
	usuario: Usuario,
	id: string,
	pedido: { formato: string; versao?: string; tipo?: unknown },
): Promise<Documento> {
	exigirPerfil(usuario, ...GESTAO);
	const conexao = conexaoPadrao();
	const contrato = await obter(conexao, usuario, id);
	const versao = pedido.versao === undefined ? contrato.versao : Number(pedido.versao);
	if (!Number.isInteger(versao) || versao < 1) throw new ErroContrato("Versão inválida.");
	const { formato } = pedido;
	if (formato !== "pdf" && formato !== "docx") throw new ErroContrato("Formato inválido.");
	const conteudo = await repositorio.dadosDaVersao(conexao.banco, contrato.id, versao);
	if (!conteudo) throw new ErroContrato("Versão não encontrada.", 404);
	await conferirAcesso(conexao.banco, usuario, conteudo);
	if (pedido.tipo && pedido.tipo !== "administracao")
		throw new ErroContrato("Tipo de documento inválido.");
	if (pedido.tipo === "administracao") {
		if (conteudo.modalidade !== "locacao" || !conteudo.com_administracao || !conteudo.administracao)
			throw new ErroContrato("Esta versão não possui contrato de administração.", 404);
		// O download é a minuta: dados de repasse que faltam saem como campos em vermelho.
		const word = await wordAdministracao(conteudo.administracao, { minuta: true });
		return {
			conteudo: formato === "pdf" ? await pdfDeWord(word) : word,
			mime: formato === "pdf" ? "application/pdf" : DOCX,
			nome: nomeArquivo(`Administração - ${contrato.titulo}`, formato),
		};
	}
	if (conteudo.externo)
		throw new ErroContrato("Esta versão é externa. Use o arquivo anexado.", 422);
	// Uma versão anterior abre como era; o número errado só impede o documento da atual.
	const faltas = versao === contrato.versao ? pendencias(conteudo) : faltasParaGerar(conteudo);
	if (faltas.length) throw new ErroContrato(faltas.join(" "), 422);
	const nome = nomeArquivo(contrato.titulo, formato);
	return formato === "pdf" ?
			{ conteudo: await documentos.pdf(conteudo), mime: "application/pdf", nome }
		:	{ conteudo: await documentos.word(conteudo), mime: DOCX, nome };
}

/**
 * Anexa um PDF ou Word (até 10 MB, 20 por contrato) à versão atual.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contrato.
 * @param arquivo - Arquivo recebido.
 * @param arquivo.mime - Tipo informado (já conferido contra os aceitos).
 * @param arquivo.conteudo - Bytes recebidos.
 * @param arquivo.nome - Nome informado, ainda codificado para URL.
 * @param arquivo.categoria - Tipo do documento (`contrato` quando ausente).
 *
 * @returns Id, nome e versão do anexo.
 */
export async function anexarDocumento(
	usuario: Usuario,
	id: string,
	arquivo: { mime: string; conteudo: unknown; nome: string | undefined; categoria?: unknown },
) {
	exigirPerfil(usuario, ...EQUIPE);
	const categoria = agreementDocumentCategory.safeParse(arquivo.categoria ?? "contrato");
	if (!categoria.success) throw new ErroContrato("Selecione um tipo de documento válido.");
	const { mime, conteudo } = arquivo;
	if (!Buffer.isBuffer(conteudo) || !(await documentoValido(conteudo, mime)))
		throw new ErroContrato("Arquivo inválido: envie um PDF ou DOCX íntegro de até 10 MB.");
	let nome: string;
	try {
		nome = decodeURIComponent(arquivo.nome ?? "Contrato");
	} catch {
		throw new ErroContrato("Nome de arquivo inválido.");
	}
	nome = nome.replaceAll(/[\\/\p{Cc}]/gu, "_").slice(0, 180) || "Contrato";
	const vaga = async (conexao: Conexao) => {
		const contrato = await obter(conexao, usuario, id, true);
		if (contrato.dados.modalidade === "venda" && categoria.data !== "contrato")
			throw new ErroContrato("Venda permite somente arquivo de contrato.");
		if ((await repositorio.contarDocumentos(conexao.banco, contrato.id)) >= AGREEMENT_DOCUMENTS_MAX)
			throw new ErroContrato(
				`Limite de ${String(AGREEMENT_DOCUMENTS_MAX)} documentos por contrato.`,
				409,
			);
		return contrato;
	};
	// Acesso e vaga são conferidos antes de guardar e de novo ao gravar o documento, que fica na
	// versão atual no momento da gravação.
	await emTransacao(vaga);
	const objetoId = await armazenamento.guardar(conteudo, mime);
	try {
		return await emTransacao(async (conexao) => {
			const contrato = await vaga(conexao);
			return repositorio.inserirDocumento(conexao.banco, {
				contrato_id: contrato.id,
				versao: contrato.versao,
				nome,
				mime,
				objeto_id: objetoId,
				criado_por: usuario.id,
				categoria: categoria.data,
			});
		});
	} catch (erro) {
		await armazenamento.soltar([objetoId]);
		throw erro;
	}
}

/**
 * Arquivo anexado ao contrato, ou o PDF dele quando é Word e `formato` pede PDF.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contrato.
 * @param documentoId - Id do arquivo.
 * @param formato - `pdf` para converter um Word.
 *
 * @returns O documento.
 */
export async function documentoDoContrato(
	usuario: Usuario,
	id: string,
	documentoId: string,
	formato?: unknown,
): Promise<Documento> {
	exigirPerfil(usuario, ...GESTAO);
	const conexao = conexaoPadrao();
	const contrato = await obter(conexao, usuario, id);
	if (!UUID.test(documentoId)) throw new ErroContrato("Arquivo não encontrado.", 404);
	const documento = await repositorio.lerDocumento(conexao.banco, contrato.id, documentoId);
	const conteudo = documento && (await armazenamento.lerBytes(documento.objeto_id));
	if (!documento || !conteudo) throw new ErroContrato("Arquivo não encontrado.", 404);
	if (formato === "pdf" && documento.mime !== "application/pdf")
		return {
			conteudo: await pdfDeWord(conteudo),
			mime: "application/pdf",
			nome: nomeArquivo(contrato.titulo, "pdf"),
		};
	return {
		conteudo,
		mime: documento.mime,
		nome: nomeArquivo(contrato.titulo, documento.mime === "application/pdf" ? "pdf" : "docx"),
	};
}

/**
 * Exclui o contrato e libera o imóvel; versões e anexos ficam.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contrato.
 * @param versao - Versão que a pessoa viu, para confirmar a exclusão.
 */
export async function excluirContrato(usuario: Usuario, id: string, versao: unknown) {
	exigirPerfil(usuario, ...GESTAO);
	const numero = Number(versao);
	if (!Number.isInteger(numero))
		throw new ErroContrato("Informe a versão do contrato para confirmar a exclusão.");
	await emTransacao(async (conexao) => {
		const contrato = await obter(conexao, usuario, id, true);
		if (contrato.versao !== numero)
			throw new ErroContrato("O contrato foi alterado. Atualize a lista antes de excluir.", 409);
		await repositorio.marcarExcluido(conexao.banco, contrato.id, usuario.id);
	});
}

/**
 * Modelo Word editável, sem dados de cadastros.
 *
 * @param usuario - Usuário autenticado.
 * @param modalidade - Modalidade pedida.
 * @param garantia - Garantia pedida (locação).
 * @param tipo - `administracao` para o contrato de administração da locação, ou `autorizacao_venda`
 *   e `ficha_locacao` para os documentos base de cadastro.
 * @param formato - `docx` ou `pdf`, só para os documentos de cadastro; os contratos são Word.
 *
 * @returns O documento.
 */
export async function documentoModeloBase(
	usuario: Usuario,
	modalidade: unknown,
	garantia: unknown,
	tipo?: unknown,
	formato?: unknown,
): Promise<Documento> {
	exigirPerfil(usuario, ...GESTAO);
	if (ehDocumentoBaseCadastro(tipo)) return documentoBaseCadastro(tipo, modalidade, formato);
	if (tipo === "administracao") {
		if (modalidade !== "locacao")
			throw new ErroContrato("Administração disponível apenas para locação.");
		return {
			conteudo: await wordAdministracaoBase(),
			mime: DOCX,
			nome: "Contrato base - Administração.docx",
		};
	}
	if (tipo !== undefined) throw new ErroContrato("Tipo de modelo inválido.");
	const modelo = prepararModeloBase(modalidade, garantia);
	return {
		conteudo: await renderizar(modelo.conteudo, modelo.modelo),
		mime: DOCX,
		nome: modelo.nome,
	};
}

/**
 * Planilha de vistoria em branco, a mesma para entrada e saída, montada com os ambientes e
 * características atuais do imóvel.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contrato.
 * @param formato - `xlsx` ou `pdf`.
 *
 * @returns O documento.
 */
export async function documentoVistoria(
	usuario: Usuario,
	id: string,
	formato: string,
): Promise<Documento> {
	exigirPerfil(usuario, ...GESTAO);
	if (formato !== "xlsx" && formato !== "pdf") throw new ErroContrato("Formato inválido.");
	const conexao = conexaoPadrao();
	const contrato = await obter(conexao, usuario, id);
	if (contrato.dados.modalidade === "venda")
		throw new ErroContrato("Vistoria disponível para locação e temporada.");
	const imovel = await imoveisRepositorio.buscarImovel(conexao.banco, contrato.imovel_id);
	if (!imovel) throw new ErroContrato("Imóvel não encontrado.", 404);
	const plano = planejarVistoria({
		...imovel,
		caracteristicas: await buscarCaracteristicas(conexao.banco, imovel.id),
	});
	const planilha = await planilhaVistoria(plano, {
		endereco: [
			imovel.logradouro,
			imovel.numero,
			imovel.complemento,
			imovel.bairro,
			imovel.cidade,
			imovel.estado,
			imovel.cep,
		]
			.filter(Boolean)
			.join(", "),
		locadores: contrato.dados.locadores.map((parte) => parte.nome).join("; "),
		locatarios: contrato.dados.locatarios.map((parte) => parte.nome).join("; "),
	});
	return formato === "pdf" ?
			{ conteudo: await pdfDePlanilha(planilha), mime: "application/pdf", nome: "Vistoria.pdf" }
		:	{ conteudo: planilha, mime: XLSX, nome: "Vistoria.xlsx" };
}

/**
 * Exclui um anexo confirmado, com o arquivo dele, serializando a operação com os envios do
 * mesmo contrato.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Contrato.
 * @param documentoId - Anexo a excluir.
 * @param confirmado - Confirmação explícita da exclusão.
 */
export async function excluirDocumento(
	usuario: Usuario,
	id: string,
	documentoId: string,
	confirmado: boolean,
): Promise<void> {
	exigirPerfil(usuario, ...GESTAO);
	if (!confirmado) throw new ErroContrato("Confirme a exclusão do documento.");
	if (!UUID.test(documentoId)) throw new ErroContrato("Arquivo não encontrado.", 404);
	const objetoId = await emTransacao(async (conexao) => {
		const contrato = await obter(conexao, usuario, id, true);
		const removido = await repositorio.excluirDocumento(conexao.banco, contrato.id, documentoId);
		if (!removido) throw new ErroContrato("Arquivo não encontrado.", 404);
		return removido;
	});
	await armazenamento.soltarELimpar([objetoId]);
}
