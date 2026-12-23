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

import type { Banco } from "@crm/database";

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

/** Recusa enviar links de senha quando o servidor não tem e-mail configurado. */
function exigirEmail() {
	if (!email.configurado())
		throw new ErroDominio(
			"O envio de e-mails não está configurado no servidor. Fale com quem mantém o sistema.",
			503,
		);
}

/** Dados de quem recebe um link de senha. */
interface Destinatario {
	id: string;
	nome: string;
	email: string;
}

/**
 * Envia um link de senha já gravado e o apaga se o envio falhar.
 *
 * @param token - Token do link.
 * @param enviar - Envio do e-mail.
 *
 * @returns Se o e-mail foi enviado.
 */
async function enviarOuApagar(token: string, enviar: () => Promise<void>): Promise<boolean> {
	try {
		await enviar();
		return true;
	} catch {
		await repositorio.apagarRecuperacao(conexaoPadrao().banco, hashToken(token));
		// Não registrar endereço, link, token ou erro SMTP contendo credenciais.
		console.error("Falha no envio de um link de senha. Verifique a configuração SMTP.");
		return false;
	}
}

/**
 * Convida uma pessoa: cria a conta sem senha e envia por e-mail um link de 7 dias para ela criar a
 * própria. Recusa e-mail já usado. Se o e-mail falhar, a conta fica pendente para reenviar.
 *
 * @param usuario - Administrador que convida.
 * @param entrada - Corpo com nome, e-mail e perfil.
 *
 * @returns A conta criada e se o convite foi enviado.
 */
export async function criarUsuario(usuario: Usuario, entrada: unknown) {
	exigirPerfil(usuario, "administrador");
	const erros = validarCredenciais(entrada, "convite");
	if (erros.length) throw new ErroCredenciais(erros);
	exigirEmail();
	const corpo = corpoDe(entrada);
	const nome = String(corpo.nome).trim(),
		endereco = String(corpo.email).trim().toLowerCase();
	const jaExiste = () => new ErroDominio("Já existe um usuário com esse e-mail.", 409);
	if (await repositorio.emailEmUso(conexaoPadrao().banco, endereco)) throw jaExiste();
	const token = randomBytes(32).toString("hex");
	const criar = async () => {
		try {
			return await emTransacao(async ({ banco }) => {
				const criada = await repositorio.inserirUsuario(banco, {
					nome,
					email: endereco,
					perfil: ehPerfil(corpo.perfil) ? corpo.perfil : "corretor",
				});
				await repositorio.emitirRecuperacao(banco, criada.id, hashToken(token), "7 days");
				return criada;
			});
		} catch (erro) {
			// Duas criações simultâneas com o mesmo e-mail: o índice único decide.
			if (restricaoUnicaViolada(erro)) throw jaExiste();
			throw erro;
		}
	};
	const conta = await criar();
	const enviado = await enviarOuApagar(token, () =>
		email.enviarConvite(conta, token, usuario.nome),
	);
	return { ...conta, convite_enviado: enviado };
}

/** Resposta de um e-mail que o administrador pediu e o servidor de e-mail recusou. */
const erroDeEnvio = () =>
	new ErroDominio("O e-mail não foi enviado. Tente de novo em alguns minutos.", 502);

/**
 * Trava a conta e confere se ela pode receber o link pedido.
 *
 * @param banco - Transação.
 * @param id - Id da conta.
 * @param pendente - Se o link é de convite (conta sem senha) ou de nova senha.
 *
 * @returns Quem recebe o e-mail.
 */
async function contaParaLink(banco: Banco, id: string, pendente: boolean): Promise<Destinatario> {
	const conta = await repositorio.travarConta(banco, id);
	if (!conta) throw new ErroDominio("Usuário não encontrado.", 404);
	if (conta.convite_pendente !== pendente)
		throw new ErroDominio(
			pendente ?
				"Esta pessoa já criou a senha."
			:	"Esta pessoa ainda não aceitou o convite. Reenvie o convite.",
			409,
		);
	if (!conta.ativo) throw new ErroDominio("A conta está inativa. Ative-a antes.", 409);
	return conta;
}

/**
 * Reenvia o convite de uma conta pendente; o link anterior deixa de valer.
 *
 * @param usuario - Administrador que reenvia.
 * @param id - Id da conta.
 */
export async function reenviarConvite(usuario: Usuario, id: string) {
	exigirPerfil(usuario, "administrador");
	exigirEmail();
	const token = randomBytes(32).toString("hex");
	const conta = await emTransacao(async ({ banco }) => {
		const pendente = await contaParaLink(banco, id, true);
		await repositorio.emitirRecuperacao(banco, id, hashToken(token), "7 days");
		return pendente;
	});
	if (!(await enviarOuApagar(token, () => email.enviarConvite(conta, token, usuario.nome))))
		throw erroDeEnvio();
}

/**
 * Cancela um convite pendente: apaga a conta, que ninguém usou, e o link dela.
 *
 * @param usuario - Administrador que cancela.
 * @param id - Id da conta.
 */
export async function cancelarConvite(usuario: Usuario, id: string) {
	exigirPerfil(usuario, "administrador");
	await emTransacao(async ({ banco }) => {
		const conta = await repositorio.travarConta(banco, id);
		if (!conta) throw new ErroDominio("Usuário não encontrado.", 404);
		if (!conta.convite_pendente)
			throw new ErroDominio("Esta pessoa já criou a senha. Desative a conta.", 409);
		await repositorio.apagarContaPendente(banco, id);
	});
}

/**
 * Envia a um colega o link comum de nova senha. A senha atual vale até ele criar outra.
 *
 * @param usuario - Administrador que envia.
 * @param id - Id da conta.
 */
export async function enviarNovaSenha(usuario: Usuario, id: string) {
	exigirPerfil(usuario, "administrador");
	exigirEmail();
	const token = randomBytes(32).toString("hex");
	const conta = await emTransacao(async ({ banco }) => {
		const ativa = await contaParaLink(banco, id, false);
		await repositorio.emitirRecuperacao(banco, id, hashToken(token), "30 minutes");
		return ativa;
	});
	if (!(await enviarOuApagar(token, () => email.enviarRecuperacao(conta.email, token))))
		throw erroDeEnvio();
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
	if (contas.length !== 1 || !conta?.senha_hash) {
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
		if (encontrada)
			await repositorio.emitirRecuperacao(banco, encontrada.id, hashToken(token), "30 minutes");
		return encontrada;
	});
	if (!conta) return;
	await enviarOuApagar(token, () => email.enviarRecuperacao(conta.email, token));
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
