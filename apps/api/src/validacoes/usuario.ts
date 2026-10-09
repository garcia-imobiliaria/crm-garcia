const PERFIS = ["administrador", "corretor", "gerente", "financeiro", "marketing"];

/** Valida credenciais de login ou, com `cadastro`, os dados de um novo usuário. */
function validarCredenciais(corpo: unknown, cadastro = false): string[] {
	const erros: string[] = [];
	if (!corpo || typeof corpo !== "object" || Array.isArray(corpo))
		return ["Informe os dados em um objeto JSON."];
	const body = corpo as Record<string, unknown>;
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
		if (body.perfil !== undefined && !PERFIS.includes(body.perfil as string))
			erros.push("Perfil inválido.");
	}
	return erros;
}
export { validarCredenciais };
