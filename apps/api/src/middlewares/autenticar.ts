const jwt = require("jsonwebtoken");
const pool = require("../db/pool");

async function autenticar(req, res, next) {
	const cabecalho = req.headers.authorization;
	if (typeof cabecalho !== "string" || !/^Bearer \S+$/i.test(cabecalho)) {
		return res.status(401).json({ sucesso: false, mensagem: "Faça login para continuar." });
	}
	let dados;
	try {
		dados = jwt.verify(cabecalho.split(" ")[1], process.env.JWT_SECRET, { algorithms: ["HS256"] });
		if (
			typeof dados !== "object" ||
			!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(dados.id)
		)
			throw new Error("Token inválido");
	} catch {
		return res
			.status(401)
			.json({ sucesso: false, mensagem: "Sessão inválida ou expirada. Entre novamente." });
	}
	try {
		// O perfil atual e a desativação passam a valer mesmo para tokens já emitidos.
		const { rows } = await pool.query(
			"SELECT id, nome, email, perfil, versao_sessao FROM usuarios WHERE id = $1 AND ativo = TRUE",
			[dados.id],
		);
		if (!rows[0] || (dados.versao_sessao ?? 0) !== rows[0].versao_sessao)
			return res
				.status(401)
				.json({ sucesso: false, mensagem: "Sessão inválida ou expirada. Entre novamente." });
		const { versao_sessao, ...usuario } = rows[0];
		req.usuario = usuario;
		return next();
	} catch (erro) {
		return next(erro);
	}
}
module.exports = autenticar;
