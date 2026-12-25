// Operações dos contatos: busca, ficha, cadastro, histórico, vínculos com imóveis, vínculos
// pessoais, cônjuge e controle de acesso. A camada HTTP só lê a requisição e escreve a resposta.
import { contactRelationInput, errosDeIdentificadores } from "@crm/shared";

import { gerenciaAcesso } from "../acesso/acessoContatos";
import { gestao, podeVer } from "../acesso/acessoImoveis";
import { EQUIPE, exigirPerfil } from "../acesso/perfis";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio, restricaoUnicaViolada } from "../comum/erros";

import { alteraRestritos, semRestritos, UUID, validarExtras } from "./cadastroContato";
import * as repositorio from "./repositorio";

import type { Identificadores } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

import type { CamposContato, ContatoGravado } from "./repositorio";

/** Papéis que filtram a lista de contatos. */
const PAPEIS = [
	"lead",
	"proprietario",
	"inquilino",
	"fiador",
	"comprador",
	"corretor",
	"captador",
	"outro",
];

/** Tamanho máximo dos campos de texto simples do formulário. */
const TAMANHO_MAXIMO = {
	telefone: 30,
	email: 150,
	cpf: 20,
	cnpj: 20,
	rg: 30,
	conjuge_nome: 160,
} as const;

/**
 * O contato sem dados bancários e listas de acesso, para quem não é da gestão nem o criador.
 *
 * @param usuario - Usuário autenticado.
 * @param contato - Linha do contato.
 *
 * @returns O que o usuário pode ver.
 */
function visivel(usuario: Usuario, contato: ContatoGravado) {
	return gerenciaAcesso(usuario, contato.criado_por) ? contato : semRestritos(contato);
}

/**
 * Contato que o usuário pode ver, ou erro 404.
 *
 * @param banco - Conexão ou transação.
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns O contato.
 */
async function acessivelOu404(
	banco: Parameters<typeof repositorio.buscarAcessivel>[0],
	usuario: Usuario,
	id: string,
) {
	const contato = await repositorio.buscarAcessivel(banco, usuario, id);
	if (!contato) throw new ErroDominio("Contato não encontrado.", 404);
	return contato;
}

/**
 * Busca paginada de contatos que o usuário pode ver.
 *
 * @param usuario - Usuário autenticado.
 * @param consulta - Parâmetros recebidos (`tipo`, `busca`, `page`).
 * @param consulta.tipo - Recorte: `recentes`, `duplicados` ou um papel.
 * @param consulta.busca - Texto procurado em nome, e-mail, telefone ou CPF/CNPJ.
 * @param consulta.page - Página, a partir de 1.
 *
 * @returns As linhas, o total e a paginação.
 */
export async function listarContatos(
	usuario: Usuario,
	consulta: { tipo?: unknown; busca?: unknown; page?: unknown },
) {
	exigirPerfil(usuario, ...EQUIPE);
	const tipo = String(consulta.tipo || ""),
		busca = String(consulta.busca || "").trim(),
		pagina = Number(consulta.page || 1);
	if (
		busca.length > 150 ||
		!Number.isInteger(pagina) ||
		pagina < 1 ||
		pagina > 10000 ||
		(tipo && !["recentes", "duplicados", ...PAPEIS].includes(tipo))
	)
		throw new ErroDominio("Filtro de contatos inválido.");
	const { linhas, total } = await repositorio.listarContatos(conexaoPadrao().banco, usuario, {
		busca,
		tipo,
		pagina,
	});
	return { dados: linhas, total, page: pagina, total_paginas: Math.ceil(total / 50) };
}

/**
 * Ficha do contato com papéis, imóveis, histórico e vínculos pessoais. Dados bancários e listas de
 * acesso só vão para a gestão e para o criador.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns A ficha.
 */
export async function detalharContato(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	const { banco } = conexaoPadrao();
	const contato = await acessivelOu404(banco, usuario, id);
	const imoveis = (await repositorio.imoveisDoContato(banco, contato.id))
		.filter((imovel) => podeVer(usuario, imovel))
		.map(({ criado_por, visivel_corretores, ...publico }) => publico);
	return {
		...visivel(usuario, contato),
		...(await repositorio.papeisEConflitos(banco, contato.id)),
		imoveis,
		historico: await repositorio.historicoDoContato(banco, contato.id),
		relacoes: await repositorio.relacoesDoContato(banco, usuario, contato.id),
		gerenciar_acesso: gerenciaAcesso(usuario, contato.criado_por),
		tem_foto: await repositorio.temFoto(banco, contato.id),
	};
}

/** Identificadores que nenhum contato repete, como a recusa os chama. */
const ROTULO_IDENTIFICADOR = {
	telefone: "telefone",
	email: "e-mail",
	cpf: "CPF",
	cnpj: "CNPJ",
	rg: "RG",
} as const;

type Identificador = keyof typeof ROTULO_IDENTIFICADOR;

/**
 * Texto de um valor recebido.
 *
 * @param valor - Valor do corpo da requisição.
 *
 * @returns O texto, ou vazio para o que não é texto.
 */
function textoDe(valor: unknown): string {
	return typeof valor === "string" ? valor : "";
}

/**
 * Recusa CPF, CNPJ, telefone e CEP novos ou alterados que não passam na conferência.
 *
 * @param corpo - Corpo da requisição.
 * @param atual - Contato editado; sem ele, tudo é novo.
 */
function conferirIdentificadores(corpo: Record<string, unknown>, atual?: ContatoGravado) {
	const telefones: unknown[] = Array.isArray(corpo.telefones) ? corpo.telefones : [];
	const { endereco } = corpo;
	const novo: Identificadores = {
		cpf: textoDe(corpo.cpf),
		cnpj: textoDe(corpo.cnpj),
		cep:
			typeof endereco === "object" && endereco !== null && "cep" in endereco ?
				textoDe(endereco.cep)
			:	"",
		telefones:
			Array.isArray(corpo.telefones) ?
				telefones.map((telefone) =>
					typeof telefone === "object" && telefone !== null && "numero" in telefone ?
						textoDe(telefone.numero)
					:	"",
				)
			:	[textoDe(corpo.telefone)],
	};
	const erros = errosDeIdentificadores(
		novo,
		atual && {
			cpf: atual.cpf,
			cnpj: atual.cnpj,
			cep: atual.endereco.cep,
			telefones: [atual.telefone ?? "", ...atual.telefones.map((telefone) => telefone.numero)],
		},
	);
	if (Object.keys(erros).length)
		throw new ErroDominio(Object.values(erros).join(" "), 400, { campos: erros });
}

/**
 * Lê e valida os campos do formulário de contato.
 *
 * @param entrada - Corpo da requisição.
 * @param atual - Contato editado, cujos valores antigos continuam aceitos.
 *
 * @returns As colunas a gravar.
 */
function validarContato(
	entrada: unknown,
	atual?: ContatoGravado,
): CamposContato & { nome: string } {
	if (typeof entrada !== "object" || entrada === null || Array.isArray(entrada))
		throw new ErroDominio("Dados inválidos.");
	const corpo: Record<string, unknown> = { ...entrada };
	const nome = corpo.nome;
	if (typeof nome !== "string" || nome.trim().length < 2 || nome.length > 160)
		throw new ErroDominio("Informe um nome entre 2 e 160 caracteres.");
	const campos: CamposContato & { nome: string } = { nome: nome.trim() };
	for (const campo of Object.keys(TAMANHO_MAXIMO) as (keyof typeof TAMANHO_MAXIMO)[]) {
		if (!Object.hasOwn(corpo, campo)) continue;
		const valor = corpo[campo];
		if (valor != null && typeof valor !== "string")
			throw new ErroDominio(`${campo}: texto inválido.`);
		const texto = valor?.trim() || null;
		if ((texto?.length ?? 0) > TAMANHO_MAXIMO[campo])
			throw new ErroDominio(`${campo}: texto muito longo.`);
		campos[campo] = texto;
	}
	conferirIdentificadores(corpo, atual);
	if (
		(campos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campos.email)) ||
		(campos.rg && !/^[A-Z0-9]{2,20}$/i.test(campos.rg.replaceAll(/[.\s-]/g, "")))
	)
		throw new ErroDominio("Revise e-mail e RG.");
	if (Object.hasOwn(corpo, "tipo_pessoa")) {
		const tipoPessoa = corpo.tipo_pessoa;
		if (tipoPessoa !== "fisica" && tipoPessoa !== "juridica")
			throw new ErroDominio("Tipo de pessoa ou perfil inválido.");
		campos.tipo_pessoa = tipoPessoa;
	}
	const extras = validarExtras(corpo, atual?.telefones);
	if (!extras.ok) throw new ErroDominio(extras.mensagem);
	Object.assign(campos, extras.dados);
	return campos;
}

/**
 * Valida o formulário contra o contato que será editado, sem gravar. Quem grava mais de um
 * contato confere todos antes, para uma recusa não deixar o primeiro gravado.
 *
 * @param usuario - Usuário autenticado.
 * @param entrada - Corpo da requisição.
 * @param id - Contato a editar; sem ele, novo.
 *
 * @returns As colunas a gravar.
 */
export async function conferirContato(usuario: Usuario, entrada: unknown, id?: string) {
	exigirPerfil(usuario, ...EQUIPE);
	const atual = id ? await acessivelOu404(conexaoPadrao().banco, usuario, id) : undefined;
	return validarContato(entrada, atual);
}

/**
 * Recusa de um identificador repetido. Diz qual é o outro contato só a quem pode vê-lo.
 *
 * @param usuario - Usuário autenticado.
 * @param identificador - Campo repetido.
 * @param campos - O que se tentou gravar.
 * @param id - Contato em edição, se houver.
 * @param cause - Erro do banco.
 *
 * @returns O erro a lançar.
 */
async function recusaDeRepetido(
	usuario: Usuario,
	identificador: Identificador,
	campos: CamposContato,
	id: string | undefined,
	cause: unknown,
) {
	// A transação que falhou já foi desfeita: a busca é feita fora dela.
	const { banco } = conexaoPadrao();
	const valores = (
		identificador === "telefone" ?
			[campos.telefone, ...(campos.telefones ?? []).map((telefone) => telefone.numero)]
		:	[campos[identificador]]).filter((valor): valor is string => typeof valor === "string");
	let existente: ContatoGravado | undefined;
	for (const outro of await repositorio.donosDoIdentificador(banco, identificador, valores)) {
		if (outro === id) continue;
		existente = await repositorio.buscarAcessivel(banco, usuario, outro);
		if (existente) break;
	}
	const repetido = `Já existe um contato com este ${ROTULO_IDENTIFICADOR[identificador]}`;
	const mensagem = existente ? `${repetido}: ${existente.nome}.` : `${repetido}. Procure a gestão.`;
	return new ErroDominio(mensagem, 409, {
		campos: { [identificador]: mensagem },
		...(existente ? { contatoExistente: { id: existente.id, nome: existente.nome } } : {}),
		cause,
	});
}

/**
 * Cria ou edita um contato, recusando duplicidades normalizadas. Privacidade, acessos e dados
 * bancários só mudam pela gestão ou pelo criador.
 *
 * @param usuario - Usuário autenticado.
 * @param entrada - Corpo da requisição.
 * @param id - Contato a editar; sem ele, cria.
 * @param novoId - Id do contato a criar, quando o formulário o escolhe.
 *
 * @returns O contato gravado, com o que o usuário pode ver.
 */
export async function salvarContato(
	usuario: Usuario,
	entrada: unknown,
	id?: string,
	novoId?: string,
) {
	const campos = await conferirContato(usuario, entrada, id);
	try {
		const gravado = await emTransacao(async ({ banco }) => {
			const atual = id ? await acessivelOu404(banco, usuario, id) : undefined;
			if (atual && !gerenciaAcesso(usuario, atual.criado_por) && alteraRestritos(campos, atual))
				throw new ErroDominio(
					"Somente o responsável ou a gestão altera privacidade e dados bancários.",
					403,
				);
			const ids = [...(campos.acesso_usuarios ?? []), ...(campos.bloqueados ?? [])];
			if (
				ids.length &&
				(await repositorio.contarUsuariosDeEquipe(banco, ids)) !== new Set(ids).size
			)
				throw new ErroDominio("Usuário de acesso inválido.");
			return atual ?
					repositorio.atualizarContato(banco, atual.id, campos)
				:	repositorio.inserirContato(banco, { ...campos, id: novoId }, usuario.id);
		});
		return visivel(usuario, gravado);
	} catch (erro) {
		const restricao = restricaoUnicaViolada(erro);
		const repetido = Object.keys(ROTULO_IDENTIFICADOR).find(
			(identificador): identificador is Identificador =>
				restricao === `contatos_duplicado_${identificador}`,
		);
		if (repetido) throw await recusaDeRepetido(usuario, repetido, campos, id, erro);
		throw erro;
	}
}

/**
 * Resposta de um cadastro repetido: o contato que o mesmo formulário já gravou.
 *
 * @param usuario - Quem cadastra.
 * @param id - Id que o formulário escolheu.
 *
 * @returns O contato, ou `undefined` se o id ainda está livre.
 */
async function jaCadastrado(usuario: Usuario, id: string) {
	const contato = await repositorio.buscarContato(conexaoPadrao().banco, id);
	if (!contato) return undefined;
	if (contato.criado_por !== usuario.id)
		throw new ErroDominio("Não foi possível cadastrar. Recarregue a página e tente de novo.", 409);
	return { dados: visivel(usuario, contato), repetido: true as const };
}

/**
 * Cadastra um contato. Quando o formulário escolhe o id, repetir o envio devolve o contato já
 * gravado, sem alterá-lo.
 *
 * @param usuario - Quem cadastra.
 * @param entrada - Corpo da requisição.
 *
 * @returns O contato, com o que o usuário pode ver, e se ele já existia.
 */
export async function criarContato(usuario: Usuario, entrada: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	const escolhido =
		typeof entrada === "object" && entrada !== null && "id" in entrada ? entrada.id : undefined;
	if (escolhido !== undefined && !(typeof escolhido === "string" && UUID.test(escolhido)))
		throw new ErroDominio("Identificador do cadastro inválido.");
	const novoId = escolhido?.toLowerCase();
	const anterior = novoId && (await jaCadastrado(usuario, novoId));
	if (anterior) return anterior;
	try {
		const dados = await salvarContato(usuario, entrada, undefined, novoId);
		return { dados, repetido: false as const };
	} catch (erro) {
		// O mesmo envio chegou duas vezes ao mesmo tempo e o outro gravou primeiro: a recusa pode ser
		// pelo id ou pelo telefone, e-mail ou documento que ele acabou de gravar.
		const gravado = novoId && (await jaCadastrado(usuario, novoId));
		if (gravado) return gravado;
		throw erro;
	}
}

/**
 * Registra uma anotação no histórico do contato.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 * @param texto - Texto recebido.
 */
export async function anotarHistorico(usuario: Usuario, id: string, texto: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	if (typeof texto !== "string" || !texto.trim() || texto.length > 2000)
		throw new ErroDominio("Escreva uma atividade com até 2.000 caracteres.");
	const { banco } = conexaoPadrao();
	const contato = await acessivelOu404(banco, usuario, id);
	await repositorio.anotarHistorico(banco, [contato.id], texto.trim(), usuario.id);
}

/**
 * Vincula ou desvincula o contato de um imóvel num papel, com anotação no histórico.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 * @param entrada - Corpo da requisição (`imovel_id`, `papel`, `remover`).
 *
 * @returns Se o vínculo mudou; falso quando o contato ou o imóvel não são acessíveis.
 */
export async function alterarVinculoImovel(usuario: Usuario, id: string, entrada: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	const corpo: Record<string, unknown> =
		typeof entrada === "object" && entrada !== null ? { ...entrada } : {};
	const { imovel_id, papel } = corpo;
	if (
		typeof imovel_id !== "string" ||
		!/^[a-f0-9-]{36}$/i.test(imovel_id) ||
		typeof papel !== "string" ||
		!["inquilino", "fiador", "interessado", "comprador"].includes(papel)
	)
		throw new ErroDominio("Vínculo inválido.");
	const remover = corpo.remover === true;
	return emTransacao(async ({ banco }) => {
		if (!(await repositorio.buscarAcessivel(banco, usuario, id))) return false;
		const imovel = await repositorio.imovelParaVinculo(banco, imovel_id);
		if (!imovel || (!gestao(usuario) && imovel.criado_por !== usuario.id)) return false;
		await repositorio.alterarVinculoImovel(banco, { contato_id: id, imovel_id, papel }, remover);
		await repositorio.anotarHistorico(
			banco,
			[id],
			`${remover ? "Remoção" : "Inclusão"} de vínculo ${papel} · imóvel ${String(imovel.codigo_referencia)}`,
			usuario.id,
		);
		return true;
	});
}

/**
 * Usuários ativos do painel que podem ver contatos, para o controle de acesso.
 *
 * @param usuario - Usuário autenticado.
 *
 * @returns Os usuários, marcando o atual.
 */
export async function usuariosParaAcesso(usuario: Usuario) {
	exigirPerfil(usuario, ...EQUIPE);
	const usuarios = await repositorio.usuariosDeEquipe(conexaoPadrao().banco);
	return usuarios.map((listado) => ({ ...listado, atual: listado.id === usuario.id }));
}

/**
 * Inclui ou remove um vínculo pessoal ou empresarial entre dois contatos. O vínculo é único para
 * o par e o tipo, aparece nas duas fichas e entra no histórico de ambos.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 * @param entrada - Corpo da requisição (contrato `contactRelationInput`).
 *
 * @returns Se o vínculo mudou; falso quando um dos contatos não é acessível.
 */
export async function alterarRelacao(usuario: Usuario, id: string, entrada: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	const corpo = contactRelationInput.safeParse(entrada);
	if (!corpo.success || corpo.data.contato_id === id) throw new ErroDominio("Vínculo inválido.");
	const { contato_id, tipo, remover } = corpo.data;
	try {
		return await emTransacao(async ({ banco }) => {
			const origem = await repositorio.buscarAcessivel(banco, usuario, id);
			const destino = await repositorio.buscarAcessivel(banco, usuario, contato_id);
			if (!origem || !destino) return false;
			if (
				tipo === "conjuge" &&
				!remover &&
				[origem, destino].some((par) => par.tipo_pessoa !== "fisica")
			)
				throw new ErroDominio("O vínculo de cônjuge é só entre pessoas físicas.");
			await repositorio.alterarRelacao(
				banco,
				{ origem: id, destino: contato_id, tipo },
				remover === true,
			);
			await repositorio.anotarHistorico(
				banco,
				[id, contato_id],
				`${remover ? "Remoção" : "Inclusão"} de vínculo pessoal: ${tipo}`,
				usuario.id,
			);
			return true;
		});
	} catch (erro) {
		if (restricaoUnicaViolada(erro) === "contato_conjuges_pkey")
			throw new ErroDominio("Uma das pessoas já possui cônjuge vinculado.", 409, {
				cause: erro,
			});
		throw erro;
	}
}

/**
 * O cônjuge do contato ou, se não houver, as pessoas físicas acessíveis que ainda não têm cônjuge.
 * Um cônjuge que o usuário não acessa não é revelado.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns O cônjuge visível e as opções.
 */
export async function conjugeDoContato(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	const { banco } = conexaoPadrao();
	const contato = await acessivelOu404(banco, usuario, id);
	const parceiro = await repositorio.conjugeDe(banco, contato.id);
	const visivelAoUsuario =
		parceiro ? await repositorio.buscarAcessivel(banco, usuario, parceiro) : undefined;
	return {
		conjuge_id: visivelAoUsuario?.id ?? null,
		possui_conjuge: parceiro !== undefined,
		sem_acesso: parceiro !== undefined && !visivelAoUsuario,
		opcoes: parceiro ? [] : await repositorio.candidatosAConjuge(banco, usuario, contato.id),
	};
}
