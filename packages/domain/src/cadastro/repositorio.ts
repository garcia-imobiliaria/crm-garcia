// Consultas da ficha cadastral: links de ficha, envios, documentos anexados e os contatos que
// coincidem com um envio. Os arquivos ficam no armazenamento; aqui só as linhas.
import { and, desc, eq, gt, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { schema } from "@crm/database";

import { contatoVisivel } from "../acesso/acessoContatos";

import type { SQL } from "drizzle-orm";

import type { Banco } from "@crm/database";

import type { Usuario } from "../comum/tipos";

const { cadastro_documentos, cadastro_envios, cadastro_links, contato_chaves, contatos } = schema;

/** Prazo, em minutos, em que uma aprovação iniciada e não concluída ainda bloqueia outra. */
const MINUTOS_DA_APROVACAO = 10;

/** Nome do locatário a que um link de fiador está ligado: o do contato ou o do envio. */
const contatoDoLink = alias(contatos, "contato_do_link");
const envioDoLocatario = alias(cadastro_envios, "envio_do_locatario");
const nomeDoLocatario = sql<
	string | null
>`COALESCE(${contatos.nome}, ${envioDoLocatario.dados}->>'nome')`;

/**
 * Insere um link de ficha.
 *
 * @param banco - Conexão.
 * @param dados - Colunas do link, com o hash do token.
 *
 * @returns O id do link criado.
 */
export async function inserirLink(banco: Banco, dados: typeof cadastro_links.$inferInsert) {
	const [link] = await banco.insert(cadastro_links).values(dados).returning({
		id: cadastro_links.id,
	});
	return link?.id;
}

/**
 * Link de ficha, visível ao usuário, com o nome do locatário e o envio dele.
 *
 * @param banco - Conexão.
 * @param escopo - Condição de acesso e de filtro.
 *
 * @returns Os links, do mais novo ao mais antigo, com o token cifrado.
 */
function selecionarLinks(banco: Banco, escopo: SQL | undefined) {
	return banco
		.select({
			id: cadastro_links.id,
			papel: cadastro_links.papel,
			modalidade: cadastro_links.modalidade,
			contato_id: cadastro_links.contato_id,
			contato_nome: contatoDoLink.nome,
			token_cifrado: cadastro_links.token_cifrado,
			locatario_nome: nomeDoLocatario,
			locatario_contato_id: cadastro_links.locatario_contato_id,
			locatario_envio_id: cadastro_links.locatario_envio_id,
			expira_em: cadastro_links.expira_em,
			revogado_em: cadastro_links.revogado_em,
			criado_em: cadastro_links.criado_em,
			criado_por: cadastro_links.criado_por,
			envio_id: cadastro_envios.id,
			envio_status: cadastro_envios.status,
		})
		.from(cadastro_links)
		.leftJoin(contatos, eq(contatos.id, cadastro_links.locatario_contato_id))
		.leftJoin(envioDoLocatario, eq(envioDoLocatario.id, cadastro_links.locatario_envio_id))
		.leftJoin(contatoDoLink, eq(contatoDoLink.id, cadastro_links.contato_id))
		.leftJoin(cadastro_envios, eq(cadastro_envios.link_id, cadastro_links.id))
		.where(escopo)
		.orderBy(desc(cadastro_links.criado_em));
}

/**
 * Links que o usuário pode ver: todos para a gestão, os próprios para o corretor.
 *
 * @param banco - Conexão.
 * @param usuario - Usuário autenticado.
 * @param gestao - Se o usuário é da gestão.
 * @param contatoId - Só os links deste contato: a ficha dele e a do fiador dele.
 *
 * @returns Os links.
 */
export function listarLinks(banco: Banco, usuario: Usuario, gestao: boolean, contatoId?: string) {
	return selecionarLinks(
		banco,
		and(
			gestao ? undefined : eq(cadastro_links.criado_por, usuario.id),
			contatoId ?
				or(
					eq(cadastro_links.contato_id, contatoId),
					eq(cadastro_links.locatario_contato_id, contatoId),
				)
			:	undefined,
		),
	);
}

/**
 * Um link pelo id, dentro do escopo do usuário.
 *
 * @param banco - Conexão.
 * @param id - Id do link.
 * @param usuario - Usuário autenticado.
 * @param gestao - Se o usuário é da gestão.
 *
 * @returns O link, ou `undefined`.
 */
export async function buscarLink(banco: Banco, id: string, usuario: Usuario, gestao: boolean) {
	const [link] = await selecionarLinks(
		banco,
		and(eq(cadastro_links.id, id), gestao ? undefined : eq(cadastro_links.criado_por, usuario.id)),
	);
	return link;
}

/**
 * Revoga um link ainda válido do escopo do usuário.
 *
 * @param banco - Conexão.
 * @param id - Id do link.
 * @param usuario - Usuário autenticado.
 * @param gestao - Se o usuário é da gestão.
 *
 * @returns Se um link foi revogado.
 */
export async function revogarLink(banco: Banco, id: string, usuario: Usuario, gestao: boolean) {
	const [link] = await banco
		.update(cadastro_links)
		.set({ revogado_em: new Date() })
		.where(
			and(
				eq(cadastro_links.id, id),
				isNull(cadastro_links.revogado_em),
				gestao ? undefined : eq(cadastro_links.criado_por, usuario.id),
			),
		)
		.returning({ id: cadastro_links.id });
	return link !== undefined;
}

/**
 * Contato que o usuário pode ver, para ligar um link a ele.
 *
 * @param banco - Conexão.
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns O contato, ou `undefined` quando não existe ou o usuário não o vê.
 */
export async function contatoAcessivel(banco: Banco, usuario: Usuario, id: string) {
	const [contato] = await banco
		.select({ id: contatos.id, nome: contatos.nome, tipo_pessoa: contatos.tipo_pessoa })
		.from(contatos)
		.where(and(eq(contatos.id, id), contatoVisivel(usuario)));
	return contato;
}

/**
 * Envio de locatário enviado e não rejeitado que o usuário pode ver, para ligar um link de fiador.
 *
 * @param banco - Conexão.
 * @param id - Id do envio.
 * @param usuario - Usuário autenticado.
 * @param gestao - Se o usuário é da gestão.
 *
 * @returns O envio, ou `undefined`.
 */
export async function envioDeLocatarioAcessivel(
	banco: Banco,
	id: string,
	usuario: Usuario,
	gestao: boolean,
) {
	const [envio] = await banco
		.select({ id: cadastro_envios.id })
		.from(cadastro_envios)
		.innerJoin(cadastro_links, eq(cadastro_links.id, cadastro_envios.link_id))
		.where(
			and(
				eq(cadastro_envios.id, id),
				eq(cadastro_links.papel, "locatario"),
				inArray(cadastro_envios.status, ["pendente", "aprovado"]),
				gestao ? undefined : eq(cadastro_links.criado_por, usuario.id),
			),
		);
	return envio;
}

/**
 * Link válido (não expirado nem revogado) pelo hash do token, com o que o formulário público mostra.
 *
 * @param banco - Conexão.
 * @param tokenHash - Hash do token.
 *
 * @returns O link, ou `undefined`.
 */
export async function buscarLinkPublico(banco: Banco, tokenHash: string) {
	const [link] = await banco
		.select({
			id: cadastro_links.id,
			papel: cadastro_links.papel,
			modalidade: cadastro_links.modalidade,
			contato_nome: contatoDoLink.nome,
			locatario_nome: nomeDoLocatario,
			expira_em: cadastro_links.expira_em,
		})
		.from(cadastro_links)
		.leftJoin(contatos, eq(contatos.id, cadastro_links.locatario_contato_id))
		.leftJoin(envioDoLocatario, eq(envioDoLocatario.id, cadastro_links.locatario_envio_id))
		.leftJoin(contatoDoLink, eq(contatoDoLink.id, cadastro_links.contato_id))
		.where(
			and(
				eq(cadastro_links.token_hash, tokenHash),
				gt(cadastro_links.expira_em, new Date()),
				isNull(cadastro_links.revogado_em),
			),
		);
	return link;
}

/**
 * Envio de um link, se já existe.
 *
 * @param banco - Conexão.
 * @param linkId - Id do link.
 *
 * @returns O envio, ou `undefined`.
 */
export async function envioDoLink(banco: Banco, linkId: string) {
	const [envio] = await banco
		.select({
			id: cadastro_envios.id,
			status: cadastro_envios.status,
			dados: cadastro_envios.dados,
		})
		.from(cadastro_envios)
		.where(eq(cadastro_envios.link_id, linkId));
	return envio;
}

/**
 * Cria o envio (rascunho) do link, se ainda não existe, e o devolve travado até o fim da
 * transação: gravar o rascunho, anexar um documento e enviar se enfileiram.
 *
 * @param banco - Transação em curso.
 * @param linkId - Id do link.
 *
 * @returns O envio.
 */
export async function travarEnvioDoLink(banco: Banco, linkId: string) {
	await banco.insert(cadastro_envios).values({ link_id: linkId }).onConflictDoNothing();
	const [envio] = await banco
		.select({
			id: cadastro_envios.id,
			status: cadastro_envios.status,
			dados: cadastro_envios.dados,
		})
		.from(cadastro_envios)
		.where(eq(cadastro_envios.link_id, linkId))
		.for("update");
	return envio;
}

/**
 * Grava o rascunho.
 *
 * @param banco - Transação em curso.
 * @param envioId - Id do envio.
 * @param dados - Dados já validados.
 */
export async function gravarRascunho(
	banco: Banco,
	envioId: string,
	dados: typeof cadastro_envios.$inferInsert.dados,
) {
	await banco.update(cadastro_envios).set({ dados }).where(eq(cadastro_envios.id, envioId));
}

/**
 * Documento já anexado a uma pessoa de um envio, de um tipo.
 *
 * @param banco - Transação em curso.
 * @param envioId - Id do envio.
 * @param pessoa - `principal` ou `conjuge`.
 * @param tipo - Tipo do documento.
 *
 * @returns O objeto que ele aponta, ou `undefined`.
 */
export async function objetoDoDocumento(
	banco: Banco,
	envioId: string,
	pessoa: string,
	tipo: string,
) {
	const [documento] = await banco
		.select({ objeto_id: cadastro_documentos.objeto_id })
		.from(cadastro_documentos)
		.where(
			and(
				eq(cadastro_documentos.envio_id, envioId),
				eq(cadastro_documentos.pessoa, pessoa),
				eq(cadastro_documentos.tipo, tipo),
			),
		);
	return documento?.objeto_id;
}

/**
 * Grava o documento, trocando o que a pessoa já tinha desse tipo.
 *
 * @param banco - Transação em curso.
 * @param dados - Colunas do documento.
 *
 * @returns O documento gravado.
 */
export async function gravarDocumento(
	banco: Banco,
	dados: typeof cadastro_documentos.$inferInsert,
) {
	const [documento] = await banco
		.insert(cadastro_documentos)
		.values(dados)
		.onConflictDoUpdate({
			target: [cadastro_documentos.envio_id, cadastro_documentos.pessoa, cadastro_documentos.tipo],
			set: {
				nome: dados.nome,
				mime: dados.mime,
				objeto_id: dados.objeto_id,
				criado_em: new Date(),
			},
		})
		.returning({
			id: cadastro_documentos.id,
			pessoa: cadastro_documentos.pessoa,
			tipo: cadastro_documentos.tipo,
			nome: cadastro_documentos.nome,
		});
	return documento;
}

/**
 * Documentos de um envio, sem o conteúdo.
 *
 * @param banco - Conexão.
 * @param envioIds - Ids dos envios.
 *
 * @returns Os documentos, com o envio a que pertencem.
 */
export function documentosDosEnvios(banco: Banco, envioIds: string[]) {
	if (!envioIds.length) return Promise.resolve([]);
	return banco
		.select({
			id: cadastro_documentos.id,
			envio_id: cadastro_documentos.envio_id,
			pessoa: cadastro_documentos.pessoa,
			tipo: cadastro_documentos.tipo,
			nome: cadastro_documentos.nome,
			mime: cadastro_documentos.mime,
		})
		.from(cadastro_documentos)
		.where(inArray(cadastro_documentos.envio_id, envioIds))
		.orderBy(cadastro_documentos.criado_em, cadastro_documentos.id);
}

/**
 * Passa o envio de rascunho a pendente.
 *
 * @param banco - Transação em curso, com o envio travado.
 * @param envioId - Id do envio.
 * @param termoVersao - Versão do termo que o cliente aceitou.
 */
export async function enviarRascunho(banco: Banco, envioId: string, termoVersao: string) {
	await banco
		.update(cadastro_envios)
		.set({ status: "pendente", enviado_em: new Date(), termo_versao: termoVersao })
		.where(and(eq(cadastro_envios.id, envioId), eq(cadastro_envios.status, "rascunho")));
}

/**
 * Colunas de um envio na fila de revisão, com o link e o locatário.
 *
 * @param banco - Conexão.
 * @param escopo - Condição sobre o envio e o link.
 *
 * @returns Os envios enviados, do mais novo ao mais antigo.
 */
function selecionarEnvios(banco: Banco, escopo: SQL | undefined) {
	return banco
		.select({
			id: cadastro_envios.id,
			papel: cadastro_links.papel,
			modalidade: cadastro_links.modalidade,
			locatario_nome: nomeDoLocatario,
			dados: cadastro_envios.dados,
			status: cadastro_envios.status,
			enviado_em: cadastro_envios.enviado_em,
			termo_versao: cadastro_envios.termo_versao,
			criado_por: cadastro_links.criado_por,
			contato_id: cadastro_envios.contato_id,
			link_contato_id: cadastro_links.contato_id,
			link_contato_nome: contatoDoLink.nome,
		})
		.from(cadastro_envios)
		.innerJoin(cadastro_links, eq(cadastro_links.id, cadastro_envios.link_id))
		.leftJoin(contatos, eq(contatos.id, cadastro_links.locatario_contato_id))
		.leftJoin(envioDoLocatario, eq(envioDoLocatario.id, cadastro_links.locatario_envio_id))
		.leftJoin(contatoDoLink, eq(contatoDoLink.id, cadastro_links.contato_id))
		.where(and(ne(cadastro_envios.status, "rascunho"), escopo))
		.orderBy(desc(cadastro_envios.enviado_em), cadastro_envios.id);
}

/**
 * Envios enviados que o usuário pode ver: todos para a gestão, os dos próprios links para o corretor.
 *
 * @param banco - Conexão.
 * @param usuario - Usuário autenticado.
 * @param gestao - Se o usuário é da gestão.
 *
 * @returns Os envios.
 */
export function listarEnvios(banco: Banco, usuario: Usuario, gestao: boolean) {
	return selecionarEnvios(banco, gestao ? undefined : eq(cadastro_links.criado_por, usuario.id));
}

/**
 * Um envio enviado, dentro do escopo do usuário.
 *
 * @param banco - Conexão.
 * @param id - Id do envio.
 * @param usuario - Usuário autenticado.
 * @param gestao - Se o usuário é da gestão.
 *
 * @returns O envio, ou `undefined`.
 */
export async function buscarEnvio(banco: Banco, id: string, usuario: Usuario, gestao: boolean) {
	const [envio] = await selecionarEnvios(
		banco,
		and(eq(cadastro_envios.id, id), gestao ? undefined : eq(cadastro_links.criado_por, usuario.id)),
	);
	return envio;
}

/** Dados de um contato que a revisão compara com a ficha. */
const COLUNAS_DA_REVISAO = {
	id: contatos.id,
	nome: contatos.nome,
	cpf: contatos.cpf,
	cnpj: contatos.cnpj,
	rg: contatos.rg,
	sexo: contatos.sexo,
	nacionalidade: contatos.nacionalidade,
	estado_civil: contatos.estado_civil,
	profissao: contatos.profissao,
	telefone: contatos.telefone,
	email: contatos.email,
	endereco: contatos.endereco,
};

/**
 * Contato de um link, com o que a revisão compara.
 *
 * @param banco - Conexão.
 * @param id - Id do contato, ou `null` quando o link não tem um.
 *
 * @returns O contato, ou `null`.
 */
export async function contatoParaRevisao(banco: Banco, id: string | null) {
	if (!id) return null;
	const [contato] = await banco
		.select(COLUNAS_DA_REVISAO)
		.from(contatos)
		.where(eq(contatos.id, id));
	return contato ?? null;
}

/**
 * Contatos que coincidem com identificadores, pela mesma normalização que bloqueia duplicados.
 *
 * @param banco - Conexão.
 * @param chaves - Tipo (`cpf`, `cnpj`, `telefone`, `email`) e valor de cada identificador.
 *
 * @returns Até cinco contatos.
 */
export async function contatosComChaves(
	banco: Banco,
	chaves: readonly { tipo: "cpf" | "cnpj" | "telefone" | "email"; valor: string }[],
) {
	const condicoes = chaves
		.filter((chave) => chave.valor.trim() !== "")
		.map((chave) =>
			and(
				eq(contato_chaves.tipo, chave.tipo),
				sql`${contato_chaves.valor} = contato_chave(${chave.tipo}, ${chave.valor})`,
			),
		);
	if (!condicoes.length) return [];
	return banco
		.select(COLUNAS_DA_REVISAO)
		.from(contatos)
		.where(
			sql`${contatos.id} IN (SELECT ${contato_chaves.contato_id} FROM ${contato_chaves} WHERE ${or(...condicoes)})`,
		)
		.orderBy(contatos.nome, contatos.id)
		.limit(5);
}

/**
 * Reserva a aprovação de um envio pendente: só uma por vez, e uma reserva abandonada vence depois
 * de alguns minutos.
 *
 * @param banco - Conexão.
 * @param envioId - Id do envio.
 *
 * @returns Se a reserva foi feita.
 */
export async function reservarAprovacao(banco: Banco, envioId: string) {
	const [envio] = await banco
		.update(cadastro_envios)
		.set({ em_aprovacao_desde: new Date() })
		.where(
			and(
				eq(cadastro_envios.id, envioId),
				eq(cadastro_envios.status, "pendente"),
				or(
					isNull(cadastro_envios.em_aprovacao_desde),
					lte(
						cadastro_envios.em_aprovacao_desde,
						sql`now() - make_interval(mins => ${MINUTOS_DA_APROVACAO})`,
					),
				),
			),
		)
		.returning({ id: cadastro_envios.id });
	return envio !== undefined;
}

/**
 * Desfaz a reserva da aprovação, quando ela não pôde ser concluída.
 *
 * @param banco - Conexão.
 * @param envioId - Id do envio.
 */
export async function liberarAprovacao(banco: Banco, envioId: string) {
	await banco
		.update(cadastro_envios)
		.set({ em_aprovacao_desde: null })
		.where(eq(cadastro_envios.id, envioId));
}

/**
 * Conclui a revisão de um envio pendente, uma única vez. Rejeitar não passa por cima de uma
 * aprovação em andamento.
 *
 * @param banco - Conexão.
 * @param envioId - Id do envio.
 * @param dados - Resultado da revisão.
 * @param dados.status - `aprovado` ou `rejeitado`.
 * @param dados.usuarioId - Quem revisou.
 * @param dados.contatoId - Contato criado ou atualizado, na aprovação.
 * @param dados.aprovando - Se quem chama é a aprovação que reservou o envio.
 *
 * @returns Se o envio foi concluído.
 */
export async function concluirRevisao(
	banco: Banco,
	envioId: string,
	dados: {
		status: "aprovado" | "rejeitado";
		usuarioId: string;
		contatoId?: string;
		aprovando: boolean;
	},
) {
	const [envio] = await banco
		.update(cadastro_envios)
		.set({
			status: dados.status,
			revisado_por: dados.usuarioId,
			revisado_em: new Date(),
			em_aprovacao_desde: null,
			...(dados.contatoId ? { contato_id: dados.contatoId } : {}),
		})
		.where(
			and(
				eq(cadastro_envios.id, envioId),
				eq(cadastro_envios.status, "pendente"),
				dados.aprovando ? undefined : (
					or(
						isNull(cadastro_envios.em_aprovacao_desde),
						lte(
							cadastro_envios.em_aprovacao_desde,
							sql`now() - make_interval(mins => ${MINUTOS_DA_APROVACAO})`,
						),
					)
				),
			),
		)
		.returning({ id: cadastro_envios.id });
	return envio !== undefined;
}

/**
 * Documento de um envio dentro do escopo do usuário, com o objeto guardado.
 *
 * @param banco - Conexão.
 * @param envioId - Id do envio.
 * @param documentoId - Id do documento.
 * @param usuario - Usuário autenticado.
 * @param gestao - Se o usuário é da gestão.
 *
 * @returns O documento, ou `undefined`.
 */
export async function lerDocumento(
	banco: Banco,
	envioId: string,
	documentoId: string,
	usuario: Usuario,
	gestao: boolean,
) {
	const [documento] = await banco
		.select({
			nome: cadastro_documentos.nome,
			mime: cadastro_documentos.mime,
			objeto_id: cadastro_documentos.objeto_id,
		})
		.from(cadastro_documentos)
		.innerJoin(cadastro_envios, eq(cadastro_envios.id, cadastro_documentos.envio_id))
		.innerJoin(cadastro_links, eq(cadastro_links.id, cadastro_envios.link_id))
		.where(
			and(
				eq(cadastro_documentos.id, documentoId),
				eq(cadastro_envios.id, envioId),
				ne(cadastro_envios.status, "rascunho"),
				gestao ? undefined : eq(cadastro_links.criado_por, usuario.id),
			),
		);
	return documento;
}

/**
 * Apaga um documento do envio, depois de levado ao contato.
 *
 * @param banco - Conexão.
 * @param documentoId - Id do documento.
 *
 * @returns O objeto que ele apontava, ou `undefined` se já tinha sido apagado.
 */
export async function removerDocumento(banco: Banco, documentoId: string) {
	const [documento] = await banco
		.delete(cadastro_documentos)
		.where(eq(cadastro_documentos.id, documentoId))
		.returning({ objeto_id: cadastro_documentos.objeto_id });
	return documento?.objeto_id;
}

/**
 * Tenta a trava da retenção: só uma exclusão por vez, mesmo com várias instâncias.
 *
 * @param banco - Transação em curso.
 * @param trava - Número da trava consultiva.
 *
 * @returns `true` quando esta execução ficou com a trava.
 */
export async function travarRetencao(banco: Banco, trava: number) {
	const { rows } = await banco.execute<{ ok: boolean }>(
		sql`SELECT pg_try_advisory_xact_lock(${trava}) AS ok`,
	);
	return rows[0]?.ok === true;
}

/**
 * Ids dos envios cujo prazo de retenção acabou: rejeitados e aprovados, a contar da revisão, e
 * rascunhos nunca enviados, a contar do fim do link (a data em que expirou ou foi revogado).
 * Envios pendentes nunca vencem.
 *
 * @param banco - Conexão.
 * @param dias - Prazo, em dias.
 *
 * @returns A consulta dos ids, para usar em `inArray`.
 */
function enviosVencidos(banco: Banco, dias: number) {
	const limite = sql`now() - make_interval(days => ${dias})`;
	return banco
		.select({ id: cadastro_envios.id })
		.from(cadastro_envios)
		.innerJoin(cadastro_links, eq(cadastro_links.id, cadastro_envios.link_id))
		.where(
			or(
				and(
					inArray(cadastro_envios.status, ["rejeitado", "aprovado"]),
					lte(cadastro_envios.revisado_em, limite),
				),
				and(
					eq(cadastro_envios.status, "rascunho"),
					lte(
						sql`LEAST(${cadastro_links.expira_em}, COALESCE(${cadastro_links.revogado_em}, ${cadastro_links.expira_em}))`,
						limite,
					),
				),
			),
		);
}

/**
 * Exclui os documentos dos envios vencidos.
 *
 * @param banco - Transação em curso, com a trava de retenção.
 * @param dias - Prazo, em dias.
 *
 * @returns Os objetos dos documentos excluídos.
 */
export async function excluirDocumentosVencidos(banco: Banco, dias: number) {
	const excluidos = await banco
		.delete(cadastro_documentos)
		.where(inArray(cadastro_documentos.envio_id, enviosVencidos(banco, dias)))
		.returning({ objeto_id: cadastro_documentos.objeto_id });
	return excluidos.map((documento) => documento.objeto_id);
}

/**
 * Apaga os dados pessoais digitados dos envios vencidos: `dados` volta a `{}` e a linha mantém o
 * estado, as datas e quem revisou.
 *
 * @param banco - Transação em curso, com a trava de retenção.
 * @param dias - Prazo, em dias.
 *
 * @returns Quantos envios tiveram os dados apagados.
 */
export async function apagarDadosVencidos(banco: Banco, dias: number) {
	const apagados = await banco
		.update(cadastro_envios)
		.set({ dados: {} })
		.where(
			and(inArray(cadastro_envios.id, enviosVencidos(banco, dias)), ne(cadastro_envios.dados, {})),
		)
		.returning({ id: cadastro_envios.id });
	return apagados.length;
}
