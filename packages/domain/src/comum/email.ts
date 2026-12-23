import nodemailer from "nodemailer";

const HOSTS_LOCAIS = ["localhost", "127.0.0.1"];

/**
 * SMTP sem TLS nem autenticação, para um servidor de e-mail de desenvolvimento (Mailpit).
 * Só vale quando `SMTP_INSECURE_LOCAL=true` e o servidor está na própria máquina, de modo
 * que nenhuma credencial ou mensagem trafega sem proteção por rede.
 *
 * @returns Verdadeiro quando o modo local está ativo.
 */
function smtpLocal(): boolean {
	return (
		process.env.SMTP_INSECURE_LOCAL === "true" &&
		HOSTS_LOCAIS.includes(process.env.SMTP_HOST ?? "") &&
		Number.isInteger(Number(process.env.SMTP_PORT))
	);
}

/**
 * Indica se o SMTP e a URL do painel permitem enviar e-mails de recuperação.
 *
 * @returns Verdadeiro quando o envio está configurado de forma segura.
 */
function configurado(): boolean {
	try {
		const url = new URL(process.env.WEB_APP_URL ?? "");
		const local = HOSTS_LOCAIS.includes(url.hostname);
		const servidorValido =
			smtpLocal() ? true : (
				Boolean(
					process.env.SMTP_HOST &&
					process.env.SMTP_USER &&
					process.env.SMTP_PASS &&
					["465", "587"].includes(process.env.SMTP_PORT || "587"),
				)
			);
		return Boolean(
			servidorValido &&
			/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.SMTP_FROM || "") &&
			!url.username &&
			!url.password &&
			(url.protocol === "https:" || (local && url.protocol === "http:")),
		);
	} catch {
		return false;
	}
}

/**
 * Envia uma mensagem de texto pelo SMTP configurado.
 *
 * @param destinatario - Endereço de quem recebe.
 * @param assunto - Assunto.
 * @param texto - Corpo.
 */
async function enviar(destinatario: string, assunto: string, texto: string): Promise<void> {
	if (!configurado()) throw new Error("SMTP não configurado");
	const port = Number(process.env.SMTP_PORT || 587);
	const transporte = nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port,
		...(smtpLocal() ?
			{ secure: false, ignoreTLS: true }
		:	{
				secure: port === 465,
				requireTLS: port !== 465,
				auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
			}),
		connectionTimeout: 8000,
		greetingTimeout: 8000,
		socketTimeout: 10000,
		disableFileAccess: true,
		disableUrlAccess: true,
	});
	try {
		await transporte.sendMail({
			from: { name: "Garcia Negócios Imobiliários", address: process.env.SMTP_FROM ?? "" },
			to: destinatario,
			subject: assunto,
			text: texto,
		});
	} finally {
		transporte.close();
	}
}

/**
 * Endereço do painel com o token no fragmento, que o navegador não envia a nenhum servidor.
 *
 * @param caminho - Página do painel.
 * @param token - Token do link.
 *
 * @returns O endereço completo.
 */
function linkComToken(caminho: string, token: string): string {
	const link = new URL(caminho, process.env.WEB_APP_URL);
	link.hash = `token=${token}`;
	return link.href;
}

/**
 * Envia o e-mail com o link de redefinição de senha.
 *
 * @param destinatario - Endereço de e-mail do usuário.
 * @param token - Token de redefinição incluído no link.
 */
async function enviarRecuperacao(destinatario: string, token: string): Promise<void> {
	await enviar(
		destinatario,
		"Redefinição de senha — Garcia",
		`Foi solicitada uma nova senha para seu acesso à Garcia.\n\nAbra o link abaixo, válido por 30 minutos e para um único uso:\n${linkComToken("/redefinir-senha", token)}\n\nSe você não fez esta solicitação, ignore esta mensagem. Sua senha não foi alterada.`,
	);
}

/**
 * Envia o convite para a pessoa criar a senha do painel.
 *
 * @param convidado - Quem recebe.
 * @param convidado.nome - Nome da pessoa.
 * @param convidado.email - Endereço dela.
 * @param token - Token incluído no link.
 * @param quemConvida - Nome do administrador que convidou.
 */
async function enviarConvite(
	convidado: { nome: string; email: string },
	token: string,
	quemConvida: string,
): Promise<void> {
	const [primeiroNome] = convidado.nome.split(/\s+/);
	await enviar(
		convidado.email,
		"Seu acesso ao CRM da Garcia",
		`Olá, ${primeiroNome ?? convidado.nome}!\n\n${quemConvida} convidou você para o CRM da Garcia Negócios Imobiliários.\n\nAbra o link abaixo para criar sua senha. Ele vale por 7 dias e só pode ser usado uma vez:\n${linkComToken("/convite", token)}\n\nDepois, entre com este e-mail e a senha que você criou.\n\nSe você não esperava este convite, ignore esta mensagem.`,
	);
}
// Objeto default para que testes possam substituir métodos (namespaces ESM são imutáveis).
const email = { configurado, enviarConvite, enviarRecuperacao };
export default email;
