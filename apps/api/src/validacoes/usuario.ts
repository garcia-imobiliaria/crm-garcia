const PERFIS = ["administrador", "corretor", "gerente", "financeiro", "marketing"];
function validarCredenciais(body, cadastro = false) {
	const erros = [];
	if (!body || typeof body !== "object" || Array.isArray(body))
		return ["Informe os dados em um objeto JSON."];
	if (
		typeof body.email !== "string" ||
		body.email.trim().length > 150 ||
		!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
	)
		erros.push("Informe um e-mail válido.");
	if (typeof body.senha !== "string" || !body.senha.length || Buffer.byteLength(body.senha) > 72)
		erros.push("Informe uma senha de até 72 bytes.");
	if (cadastro) {
		if (
			typeof body.nome !== "string" ||
			body.nome.trim().length < 2 ||
			body.nome.trim().length > 150
		)
			erros.push("Nome deve ter entre 2 e 150 caracteres.");
		if (typeof body.senha === "string" && body.senha.length < 8)
			erros.push("A senha precisa ter pelo menos 8 caracteres.");
		if (body.perfil !== undefined && !PERFIS.includes(body.perfil)) erros.push("Perfil inválido.");
	}
	return erros;
}
module.exports = { validarCredenciais };
