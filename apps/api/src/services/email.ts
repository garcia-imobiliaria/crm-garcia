import nodemailer from "nodemailer";

/** Indica se o SMTP e a URL do painel permitem enviar e-mails de recuperação. */
function configurado() {
	try {
		const url = new URL(process.env.WEB_APP_URL!);
		const local = ["localhost", "127.0.0.1"].includes(url.hostname);
		return Boolean(
			process.env.SMTP_HOST &&
			process.env.SMTP_USER &&
			process.env.SMTP_PASS &&
			/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.SMTP_FROM || "") &&
			["465", "587"].includes(process.env.SMTP_PORT || "587") &&
			!url.username &&
			!url.password &&
			(url.protocol === "https:" || (local && url.protocol === "http:")),
		);
	} catch {
		return false;
	}
}

/** Envia o e-mail com o link de redefinição de senha. */
async function enviarRecuperacao(destinatario: string, token: string): Promise<void> {
	if (!configurado()) throw new Error("SMTP não configurado");
	const port = Number(process.env.SMTP_PORT || 587);
	const transporte = nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port,
		secure: port === 465,
		requireTLS: port !== 465,
		auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
		connectionTimeout: 8000,
		greetingTimeout: 8000,
		socketTimeout: 10000,
		disableFileAccess: true,
		disableUrlAccess: true,
	});
	const link = new URL("/redefinir-senha", process.env.WEB_APP_URL);
	link.hash = `token=${token}`;
	try {
		await transporte.sendMail({
			from: { name: "Garcia Negócios Imobiliários", address: process.env.SMTP_FROM! },
			to: destinatario,
			subject: "Redefinição de senha — Garcia",
			text: `Foi solicitada uma nova senha para seu acesso à Garcia.\n\nAbra o link abaixo, válido por 30 minutos e para um único uso:\n${link.href}\n\nSe você não fez esta solicitação, ignore esta mensagem. Sua senha não foi alterada.`,
		});
	} finally {
		transporte.close();
	}
}
// Objeto default para que testes possam substituir métodos (namespaces ESM são imutáveis).
const email = { configurado, enviarRecuperacao };
export default email;
