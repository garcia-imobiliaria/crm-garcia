import { createHash, randomBytes } from "node:crypto";

import email from "@crm/domain/comum/email";
import pool from "@crm/domain/comum/pool";
import transacao from "@crm/domain/comum/transacao";
import { OPCOES_SENHA } from "@crm/domain/usuarios/senhas";

import type { NextFunction, Request, Response } from "express";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const respostaGenerica = {
	sucesso: true,
	mensagem:
		"Se o e-mail estiver vinculado a uma conta ativa, você receberá um link para redefinir a senha. Confira também a caixa de spam.",
};

/** POST /esqueci-senha: envia um link de recuperação sem revelar se o e-mail tem conta. */
async function solicitar(req: Request, res: Response, next: NextFunction) {
	const endereco = req.body?.email;
	if (
		typeof endereco !== "string" ||
		endereco.length > 150 ||
		!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(endereco.trim())
	)
		return res.status(400).json({ sucesso: false, mensagem: "Informe um e-mail válido." });
	if (!email.configurado())
		return res.status(503).json({
			sucesso: false,
			mensagem: "A recuperação por e-mail ainda não está disponível. Contate o administrador.",
		});
	try {
		const token = randomBytes(32).toString("hex");
		const usuario = await transacao(async (client) => {
			const { rows } = await client.query(
				"SELECT id, email FROM usuarios WHERE lower(trim(email))=$1 AND ativo=TRUE FOR UPDATE",
				[endereco.trim().toLowerCase()],
			);
			if (!rows[0]) return null;
			await client.query("DELETE FROM usuario_recuperacoes WHERE usuario_id=$1", [rows[0].id]);
			await client.query(
				"INSERT INTO usuario_recuperacoes (usuario_id, token_hash, expira_em) VALUES ($1, $2, now() + interval '30 minutes')",
				[rows[0].id, hash(token)],
			);
			return rows[0];
		});
		if (usuario) {
			try {
				await email.enviarRecuperacao(usuario.email, token);
			} catch {
				await pool.query("DELETE FROM usuario_recuperacoes WHERE token_hash=$1", [hash(token)]);
				// Não registrar endereço, link, token ou erro SMTP contendo credenciais.
				console.error("Falha no envio de recuperação de senha. Verifique a configuração SMTP.");
			}
		}
		return res.json(respostaGenerica);
	} catch (erro) {
		next(erro);
		return;
	}
}

/** POST /redefinir-senha: troca a senha com um token de uso único e invalida as sessões anteriores. */
async function redefinir(req: Request, res: Response, next: NextFunction) {
	const { token, senha } = req.body || {};
	if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
		return res
			.status(400)
			.json({ sucesso: false, mensagem: "Link inválido ou expirado. Solicite um novo link." });
	if (typeof senha !== "string" || senha.length < 8 || Buffer.byteLength(senha) > 72)
		return res.status(400).json({
			sucesso: false,
			mensagem: "Use uma senha com pelo menos 8 caracteres e até 72 bytes.",
		});
	try {
		const senhaHash = await Bun.password.hash(senha, OPCOES_SENHA);
		const alterado = await transacao(async (client) => {
			// Lock do usuário antes do token: mesma ordem usada ao emitir novos links.
			const candidato = await client.query(
				"SELECT usuario_id FROM usuario_recuperacoes WHERE token_hash=$1",
				[hash(token)],
			);
			if (!candidato.rows[0]) return false;
			const usuario = await client.query(
				"SELECT id FROM usuarios WHERE id=$1 AND ativo=TRUE FOR UPDATE",
				[candidato.rows[0].usuario_id],
			);
			if (!usuario.rows[0]) return false;
			const valido = await client.query(
				"SELECT id FROM usuario_recuperacoes WHERE token_hash=$1 AND usado_em IS NULL AND expira_em > now() FOR UPDATE",
				[hash(token)],
			);
			if (!valido.rows[0]) return false;
			await client.query(
				"UPDATE usuarios SET senha_hash=$2, versao_sessao=versao_sessao+1 WHERE id=$1",
				[usuario.rows[0].id, senhaHash],
			);
			await client.query(
				"UPDATE usuario_recuperacoes SET usado_em=now() WHERE usuario_id=$1 AND usado_em IS NULL",
				[usuario.rows[0].id],
			);
			return true;
		});
		if (!alterado)
			return res
				.status(400)
				.json({ sucesso: false, mensagem: "Link inválido ou expirado. Solicite um novo link." });
		return res.json({ sucesso: true, mensagem: "Senha alterada. Entre com sua nova senha." });
	} catch (erro) {
		next(erro);
		return;
	}
}
export { solicitar, redefinir };
