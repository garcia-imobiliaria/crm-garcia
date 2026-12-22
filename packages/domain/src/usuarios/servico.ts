// Contas do painel: cadastro, login, sessão e recuperação de senha. O token de sessão (JWT) é da
// camada de transporte; aqui ficam as regras de conta e senha.
import { createHash, randomBytes } from "node:crypto";

import { ehPerfil, updateUserInput } from "@crm/shared";

import { exigirPerfil } from "../acesso/perfis";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import email from "../comum/email";
import { ErroDominio, restricaoUnicaViolada } from "../comum/erros";

import * as repositorio from "./repositorio";
import { OPCOES_SENHA } from "./senhas";
import { validarCredenciais } from "./validacaoUsuario";

import type { Usuario } from "../comum/tipos";

/** Credenciais ou cadastro inválidos: a lista de mensagens que o formulário mostra. */
export class ErroCredenciais extends ErroDominio {
	/**
	 * @param erros - Uma mensagem por problema encontrado.
	 */
	constructor(erros: string[]) {
		super(erros.join(" "), 400, { erros });
	}
}

/** Hash usado quando o e-mail não existe, para que a resposta leve o mesmo tempo. */
const HASH_INEXISTENTE = await Bun.password.hash("conta-inexistente", OPCOES_SENHA);

/** Resposta da recuperação, igual com ou sem conta, para não revelar quais e-mails existem. */
export const RESPOSTA_RECUPERACAO =
	"Se o e-mail estiver vinculado a uma conta ativa, você receberá um link para redefinir a senha. Confira também a caixa de spam.";

/**
 * Hash do token de recuperação: o banco nunca guarda o token.
 *
 * @param token - Token enviado por e-mail.
 *
 * @returns SHA-256 em hexadecimal.
 */
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Lê os campos de texto de um corpo já validado.
 *
 * @param entrada - Corpo da requisição.
 *
 * @returns Os campos como registro.
 */
function corpoDe(entrada: unknown): Record<string, unknown> {
	return typeof entrada === "object" && entrada !== null ? { ...entrada } : {};
}

/**
 * Cadastra uma conta (a senha nunca é guardada em texto). Recusa e-mail já usado.
 *
 * @param usuario - Administrador que cadastra.
 * @param entrada - Corpo com nome, e-mail, senha e perfil.
 *
 * @returns A conta criada, sem a senha.
 */
export async function criarUsuario(usuario: Usuario, entrada: unknown) {
	exigirPerfil(usuario, "administrador");
	const erros = validarCredenciais(entrada, true);
	if (erros.length) throw new ErroCredenciais(erros);
	const corpo = corpoDe(entrada);
	const nome = String(corpo.nome).trim(),
		endereco = String(corpo.email).trim().toLowerCase();
	const { banco } = conexaoPadrao();
	const jaExiste = () => new ErroDominio("Já existe um usuário com esse e-mail.", 409);
	if (await repositorio.emailEmUso(banco, endereco)) throw jaExiste();
	try {
		return await repositorio.inserirUsuario(banco, {
			nome,
			email: endereco,
			senha_hash: await Bun.password.hash(String(corpo.senha), OPCOES_SENHA),
			perfil: ehPerfil(corpo.perfil) ? corpo.perfil : "corretor",
		});
	} catch (erro) {
		// Duas criações simultâneas com o mesmo e-mail: o índice único decide.
		if (restricaoUnicaViolada(erro)) throw jaExiste();
		throw erro;
	}
}

/**
 * Confere e-mail e senha. A mesma resposta para conta inexistente, senha errada e conta inativa
 * impede descobrir quais e-mails estão cadastrados.
 *
 * @param entrada - Corpo com e-mail e senha.
 *
 * @returns A conta e a versão da sessão, ou `null` quando as credenciais não valem.
 */
export async function autenticar(entrada: unknown) {
	const erros = validarCredenciais(entrada);
	if (erros.length) throw new ErroCredenciais(erros);
	const corpo = corpoDe(entrada);
	const senha = String(corpo.senha);
	const contas = await repositorio.contasPorEmail(
		conexaoPadrao().banco,
		String(corpo.email).trim().toLowerCase(),
	);
	const [conta] = contas;
	if (contas.length !== 1 || !conta) {
		await Bun.password.verify(senha, HASH_INEXISTENTE);
		return null;
	}
	if (!(await Bun.password.verify(senha, conta.senha_hash)) || !conta.ativo) return null;
	return {
		usuario: { id: conta.id, nome: conta.nome, email: conta.email, perfil: conta.perfil },
		versao_sessao: conta.versao_sessao,
	};
}

/**
 * Conta de uma sessão ainda válida: ativa e com a mesma versão de sessão (trocar a senha revoga as
 * sessões anteriores). O perfil atual vale mesmo para sessões já emitidas.
 *
 * @param id - Id da conta no token.
 * @param versaoSessao - Versão da sessão no token.
 *
 * @returns A conta, ou `undefined` quando a sessão não vale mais.
 */
export async function contaDaSessao(id: string, versaoSessao: number) {
	const conta = await repositorio.contaAtiva(conexaoPadrao().banco, id);
	if (conta?.versao_sessao !== versaoSessao) return undefined;
	const { versao_sessao: _versao, ...usuario } = conta;
	return usuario;
}

/**
 * Envia um link de recuperação, sem revelar se o e-mail tem conta.
 *
 * @param endereco - E-mail informado.
 */
export async function solicitarRecuperacao(endereco: unknown) {
	if (
		typeof endereco !== "string" ||
		endereco.length > 150 ||
		!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(endereco.trim())
	)
		throw new ErroDominio("Informe um e-mail válido.");
	if (!email.configurado())
		throw new ErroDominio(
			"A recuperação por e-mail ainda não está disponível. Contate o administrador.",
			503,
		);
	const token = randomBytes(32).toString("hex");
	const conta = await emTransacao(async ({ banco }) => {
		const encontrada = await repositorio.travarContaAtivaPorEmail(
			banco,
			endereco.trim().toLowerCase(),
		);
		if (encontrada) await repositorio.emitirRecuperacao(banco, encontrada.id, hashToken(token));
		return encontrada;
	});
	if (!conta) return;
	try {
		await email.enviarRecuperacao(conta.email, token);
	} catch {
		await repositorio.apagarRecuperacao(conexaoPadrao().banco, hashToken(token));
		// Não registrar endereço, link, token ou erro SMTP contendo credenciais.
		console.error("Falha no envio de recuperação de senha. Verifique a configuração SMTP.");
	}
}

/**
 * Troca a senha com um token de uso único e invalida as sessões anteriores.
 *
 * @param entrada - Corpo com o token e a senha nova.
 */
export async function redefinirSenha(entrada: unknown) {
	const { token, senha } = corpoDe(entrada);
	const linkInvalido = () => new ErroDominio("Link inválido ou expirado. Solicite um novo link.");
	if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw linkInvalido();
	if (typeof senha !== "string" || senha.length < 8 || Buffer.byteLength(senha) > 72)
		throw new ErroDominio("Use uma senha com pelo menos 8 caracteres e até 72 bytes.");
	const senhaHash = await Bun.password.hash(senha, OPCOES_SENHA);
	const alterada = await emTransacao(({ banco }) =>
		repositorio.trocarSenhaComToken(banco, hashToken(token), senhaHash),
	);
	if (!alterada) throw linkInvalido();
}

/**
 * Contas do painel para o administrador.
 *
 * @param usuario - Quem pede.
 *
 * @returns Todas as contas, ativas ou não, sem senha.
 */
export function listarUsuarios(usuario: Usuario) {
	exigirPerfil(usuario, "administrador");
	return repositorio.listarContas(conexaoPadrao().banco);
}

/**
 * Altera nome, perfil e situação de uma conta. Desativar encerra as sessões dela. O administrador
 * não desativa nem rebaixa a própria conta, então sempre resta um administrador ativo, mesmo com
 * dois administradores desativando um ao outro ao mesmo tempo (as duas contas ficam travadas).
 *
 * @param usuario - Administrador que altera.
 * @param id - Id da conta.
 * @param entrada - Corpo com nome, perfil e ativo.
 *
 * @returns A conta gravada.
 */
export async function alterarUsuario(usuario: Usuario, id: string, entrada: unknown) {
	exigirPerfil(usuario, "administrador");
	const validado = updateUserInput.safeParse(entrada);
	if (!validado.success)
		throw new ErroDominio(
			"Informe nome (2 a 150 letras), um perfil válido e se a conta está ativa.",
		);
	const dados = validado.data;
	const propria = id === usuario.id;
	if (propria && (!dados.ativo || dados.perfil !== "administrador"))
		throw new ErroDominio("Você não pode desativar nem trocar o perfil da sua própria conta.", 409);
	return emTransacao(async ({ banco }) => {
		const contas = await repositorio.travarContas(banco, [...new Set([usuario.id, id])]);
		const quemPede = contas.find((conta) => conta.id === usuario.id);
		if (!quemPede?.ativo) throw new ErroDominio("Sua sessão terminou. Entre de novo.", 401);
		exigirPerfil(quemPede, "administrador");
		const alvo = contas.find((conta) => conta.id === id);
		if (!alvo) throw new ErroDominio("Usuário não encontrado.", 404);
		return repositorio.gravarConta(banco, id, dados, alvo.ativo && !dados.ativo);
	});
}
