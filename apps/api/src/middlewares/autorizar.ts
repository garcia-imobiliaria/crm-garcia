module.exports =
	(...perfis) =>
	(req, res, next) => {
		if (!req.usuario || !perfis.includes(req.usuario.perfil)) {
			return res
				.status(403)
				.json({ sucesso: false, mensagem: "Seu perfil não tem permissão para esta operação." });
		}
		next();
	};
