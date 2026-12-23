import { ehPerfil } from "@crm/shared";

/**
 * Valida credenciais de login, os dados de uma conta criada com senha (`cadastro`, o primeiro
 * administrador) ou os de um convite, em que a pessoa cria a própria senha depois.
 *
 * @param corpo - Corpo recebido.
 * @param uso - Para que servem os dados.
 *
 * @returns Uma mensagem por problema encontrado.
 */
function validarCredenciais(
	corpo: unknown,
	uso: "login" | "cadastro" | "convite" = "login",
): string[] {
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
	if (
		uso !== "convite" &&
		(typeof body.senha !== "string" || !body.senha.length || Buffer.byteLength(body.senha) > 72)
	)
		erros.push("Informe uma senha de até 72 bytes.");
	if (uso !== "login") {
		if (
			typeof body.nome !== "string" ||
			body.nome.trim().length < 2 ||
			body.nome.trim().length > 150
		)
			erros.push("Nome deve ter entre 2 e 150 caracteres.");
		if (uso === "cadastro" && typeof body.senha === "string" && body.senha.length < 8)
			erros.push("A senha precisa ter pelo menos 8 caracteres.");
		if (body.perfil !== undefined && !ehPerfil(body.perfil)) erros.push("Perfil inválido.");
	}
	return erros;
}
export { validarCredenciais };
