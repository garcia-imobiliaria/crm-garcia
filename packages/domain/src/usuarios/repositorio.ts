// Consultas das contas do painel e da recuperação de senha. E-mails são comparados já
// normalizados (`lower(trim(email))`), como o índice único da tabela.
import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm";

import { schema } from "@crm/database";

import type { Banco } from "@crm/database";
import type { Perfil, UpdateUserInput } from "@crm/shared";

const { usuario_recuperacoes, usuarios } = schema;

/**
 * Condição de e-mail igual, ignorando caixa e espaços.
 *
 * @param endereco - E-mail já normalizado.
 *
 * @returns A condição.
 */
const mesmoEmail = (endereco: string) => sql`lower(trim(${usuarios.email})) = ${endereco}`;

/**
 * Se já existe conta com o e-mail.
 *
 * @param banco - Conexão.
 * @param endereco - E-mail normalizado.
 *
 * @returns Verdadeiro quando existe.
 */
export async function emailEmUso(banco: Banco, endereco: string) {
	const linhas = await banco.select({ id: usuarios.id }).from(usuarios).where(mesmoEmail(endereco));
	return linhas.length > 0;
}

/**
 * Cria uma conta.
 *
 * @param banco - Conexão.
 * @param conta - Dados da conta.
 * @param conta.nome - Nome.
 * @param conta.email - E-mail normalizado.
 * @param conta.senha_hash - Hash da senha.
 * @param conta.perfil - Perfil de acesso.
 *
 * @returns A conta criada, sem o hash.
 */
export async function inserirUsuario(
	banco: Banco,
	conta: { nome: string; email: string; senha_hash: string; perfil: Perfil },
) {
	const [criado] = await banco.insert(usuarios).values(conta).returning({
		id: usuarios.id,
		nome: usuarios.nome,
		email: usuarios.email,
		perfil: usuarios.perfil,
		criado_em: usuarios.criado_em,
	});
	if (!criado) throw new Error("Usuário não gravado.");
	return criado;
}

/**
 * Conta pelo e-mail, com o que o login confere.
 *
 * @param banco - Conexão.
 * @param endereco - E-mail normalizado.
 *
 * @returns As contas encontradas (no máximo uma, pelo índice único).
 */
export function contasPorEmail(banco: Banco, endereco: string) {
	return banco
		.select({
			id: usuarios.id,
			nome: usuarios.nome,
			email: usuarios.email,
			senha_hash: usuarios.senha_hash,
			perfil: usuarios.perfil,
			ativo: usuarios.ativo,
			versao_sessao: usuarios.versao_sessao,
		})
		.from(usuarios)
		.where(mesmoEmail(endereco));
}

/**
 * Conta ativa pelo id, com a versão da sessão.
 *
 * @param banco - Conexão.
 * @param id - Id da conta.
 *
 * @returns A conta, ou `undefined` se não existe ou está inativa.
 */
export async function contaAtiva(banco: Banco, id: string) {
	const [conta] = await banco
		.select({
			id: usuarios.id,
			nome: usuarios.nome,
			email: usuarios.email,
			perfil: usuarios.perfil,
			versao_sessao: usuarios.versao_sessao,
		})
		.from(usuarios)
		.where(and(eq(usuarios.id, id), eq(usuarios.ativo, true)));
	return conta;
}

/**
 * Conta ativa pelo e-mail, travada para emitir um link de recuperação.
 *
 * @param banco - Transação.
 * @param endereco - E-mail normalizado.
 *
 * @returns Id e e-mail, ou `undefined`.
 */
export async function travarContaAtivaPorEmail(banco: Banco, endereco: string) {
	const [conta] = await banco
		.select({ id: usuarios.id, email: usuarios.email })
		.from(usuarios)
		.where(and(mesmoEmail(endereco), eq(usuarios.ativo, true)))
		.for("update");
	return conta;
}

/**
 * Troca os links de recuperação da conta por um novo, válido por 30 minutos.
 *
 * @param banco - Transação.
 * @param usuarioId - Id da conta.
 * @param tokenHash - Hash do token enviado por e-mail.
 */
export async function emitirRecuperacao(banco: Banco, usuarioId: string, tokenHash: string) {
	await banco.delete(usuario_recuperacoes).where(eq(usuario_recuperacoes.usuario_id, usuarioId));
	await banco.insert(usuario_recuperacoes).values({
		usuario_id: usuarioId,
		token_hash: tokenHash,
		expira_em: sql`now() + interval '30 minutes'`,
	});
}

/**
 * Apaga um link de recuperação (quando o e-mail não pôde ser enviado).
 *
 * @param banco - Conexão.
 * @param tokenHash - Hash do token.
 */
export async function apagarRecuperacao(banco: Banco, tokenHash: string) {
	await banco.delete(usuario_recuperacoes).where(eq(usuario_recuperacoes.token_hash, tokenHash));
}

/**
 * Troca a senha com um token de uso único. Trava a conta antes do token, na mesma ordem usada ao
 * emitir novos links, e invalida as sessões anteriores.
 *
 * @param banco - Transação.
 * @param tokenHash - Hash do token recebido.
 * @param senhaHash - Hash da senha nova.
 *
 * @returns Verdadeiro quando a senha foi trocada.
 */
export async function trocarSenhaComToken(banco: Banco, tokenHash: string, senhaHash: string) {
	const [candidato] = await banco
		.select({ usuario_id: usuario_recuperacoes.usuario_id })
		.from(usuario_recuperacoes)
		.where(eq(usuario_recuperacoes.token_hash, tokenHash));
	if (!candidato) return false;
	const [conta] = await banco
		.select({ id: usuarios.id })
		.from(usuarios)
		.where(and(eq(usuarios.id, candidato.usuario_id), eq(usuarios.ativo, true)))
		.for("update");
	if (!conta) return false;
	const [valido] = await banco
		.select({ id: usuario_recuperacoes.id })
		.from(usuario_recuperacoes)
		.where(
			and(
				eq(usuario_recuperacoes.token_hash, tokenHash),
				isNull(usuario_recuperacoes.usado_em),
				gt(usuario_recuperacoes.expira_em, sql`now()`),
			),
		)
		.for("update");
	if (!valido) return false;
	await banco
		.update(usuarios)
		.set({ senha_hash: senhaHash, versao_sessao: sql`${usuarios.versao_sessao} + 1` })
		.where(eq(usuarios.id, conta.id));
	await banco
		.update(usuario_recuperacoes)
		.set({ usado_em: sql`now()` })
		.where(
			and(eq(usuario_recuperacoes.usuario_id, conta.id), isNull(usuario_recuperacoes.usado_em)),
		);
	return true;
}

/** Colunas de uma conta como o administrador a vê, sem senha nem versão de sessão. */
const colunasGestao = {
	id: usuarios.id,
	nome: usuarios.nome,
	email: usuarios.email,
	perfil: usuarios.perfil,
	ativo: usuarios.ativo,
	criado_em: usuarios.criado_em,
};

/**
 * Todas as contas, ativas ou não, por nome.
 *
 * @param banco - Conexão.
 *
 * @returns As contas, sem senha.
 */
export function listarContas(banco: Banco) {
	return banco
		.select(colunasGestao)
		.from(usuarios)
		.orderBy(asc(usuarios.nome), asc(usuarios.email));
}

/**
 * Trava as contas na ordem dos ids, para que duas edições cruzadas não se bloqueiem.
 *
 * @param banco - Transação.
 * @param ids - Ids das contas.
 *
 * @returns Perfil e situação de cada conta encontrada.
 */
export function travarContas(banco: Banco, ids: string[]) {
	return banco
		.select({ id: usuarios.id, perfil: usuarios.perfil, ativo: usuarios.ativo })
		.from(usuarios)
		.where(inArray(usuarios.id, ids))
		.orderBy(asc(usuarios.id))
		.for("update");
}

/**
 * Grava nome, perfil e situação de uma conta. Desativar troca a versão da sessão, para que reativar
 * não reviva sessões anteriores.
 *
 * @param banco - Transação.
 * @param id - Id da conta.
 * @param dados - Campos editados.
 * @param encerrarSessoes - Se as sessões abertas deixam de valer.
 *
 * @returns A conta gravada.
 */
export async function gravarConta(
	banco: Banco,
	id: string,
	dados: UpdateUserInput,
	encerrarSessoes: boolean,
) {
	const [conta] = await banco
		.update(usuarios)
		.set({
			...dados,
			atualizado_em: sql`now()`,
			...(encerrarSessoes ? { versao_sessao: sql`${usuarios.versao_sessao} + 1` } : {}),
		})
		.where(eq(usuarios.id, id))
		.returning(colunasGestao);
	if (!conta) throw new Error("Usuário não gravado.");
	return conta;
}
