// src/controllers/usuarioController.js
import jwt from "jsonwebtoken";

import pool from "@crm/domain/comum/pool";
import { OPCOES_SENHA } from "@crm/domain/usuarios/senhas";
import { validarCredenciais } from "@crm/domain/usuarios/validacaoUsuario";

import { segredoJwt } from "../configuracao";

import { comoErro } from "./erros";

import type { Request, Response } from "express";

const HASH_INEXISTENTE = await Bun.password.hash("conta-inexistente", OPCOES_SENHA);

// POST /api/usuarios — cria um usuário novo (senha nunca é salva em texto puro)

/** POST /usuarios: cadastra um usuário (somente administradores). */
async function criarUsuario(req: Request, res: Response) {
	try {
		const erros = validarCredenciais(req.body, true);
		if (erros.length) return res.status(400).json({ sucesso: false, erros });
		const { nome, email, senha, perfil } = req.body;
		const existente = await pool.query("SELECT id FROM usuarios WHERE lower(trim(email)) = $1", [
			email.trim().toLowerCase(),
		]);
		if (existente.rows.length)
			return res
				.status(409)
				.json({ sucesso: false, mensagem: "Já existe um usuário com esse e-mail." });

		const senhaHash = await Bun.password.hash(senha, OPCOES_SENHA);
		const { rows } = await pool.query(
			`INSERT INTO usuarios (nome, email, senha_hash, perfil)
       VALUES ($1, $2, $3, COALESCE($4, 'corretor'))
       RETURNING id, nome, email, perfil, criado_em`,
			[nome.trim(), email.trim().toLowerCase(), senhaHash, perfil],
		);

		return res.status(201).json({ sucesso: true, dados: rows[0] });
	} catch (erro) {
		const { code, name } = comoErro(erro);
		if (code === "23505") {
			// violação de e-mail único
			return res
				.status(409)
				.json({ sucesso: false, mensagem: "Já existe um usuário com esse e-mail." });
		}
		console.error("Erro ao criar usuário:", code || name);
		return res.status(500).json({ sucesso: false, mensagem: "Erro ao criar usuário." });
	}
}

// POST /api/login — verifica e-mail/senha e devolve um token

/** POST /login: autentica e emite o JWT com a versão atual da sessão. */
async function login(req: Request, res: Response) {
	try {
		const erros = validarCredenciais(req.body);
		if (erros.length) return res.status(400).json({ sucesso: false, erros });
		const { email, senha } = req.body;

		const { rows } = await pool.query(
			"SELECT id, nome, email, senha_hash, perfil, ativo, versao_sessao FROM usuarios WHERE lower(trim(email)) = $1",
			[email.trim().toLowerCase()],
		);

		// Mesma mensagem genérica pros dois casos (usuário não existe OU senha errada) —
		// isso evita que alguém descubra quais e-mails estão cadastrados por tentativa e erro.
		const mensagemErro = "E-mail ou senha incorretos.";

		if (rows.length !== 1) {
			await Bun.password.verify(senha, HASH_INEXISTENTE);
			return res.status(401).json({ sucesso: false, mensagem: mensagemErro });
		}

		const usuario = rows[0];

		const senhaCorreta = await Bun.password.verify(senha, usuario.senha_hash);
		if (!senhaCorreta || !usuario.ativo) {
			return res.status(401).json({ sucesso: false, mensagem: mensagemErro });
		}

		const token = jwt.sign(
			{ id: usuario.id, perfil: usuario.perfil, versao_sessao: usuario.versao_sessao },
			segredoJwt(),
			{ expiresIn: "8h" }, // token expira depois de um turno de trabalho
		);

		return res.json({
			sucesso: true,
			token,
			usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil },
		});
	} catch (erro) {
		const { code, name } = comoErro(erro);
		console.error("Erro ao fazer login:", code || name);
		return res.status(500).json({ sucesso: false, mensagem: "Erro ao fazer login." });
	}
}

export { criarUsuario, login };
