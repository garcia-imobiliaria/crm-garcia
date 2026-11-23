"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { loginResponse } from "@crm/shared";

import { chamarApi } from "@/lib/api-client";

import styles from "./AutenticacaoLayout.module.css";

import type { SubmitEvent } from "react";

import type { LoginConfig } from "@crm/shared";

/**
 * Login form with field validation and the links to the terms and privacy policy.
 *
 * @param props - Component props.
 * @param props.config - Links to the legal documents.
 *
 * @returns The rendered element.
 */
export default function LoginForm({
	config,
}: {
	config: Pick<LoginConfig, "termos" | "privacidade">;
}) {
	const router = useRouter();
	const [email, setEmail] = useState("");
	const [senha, setSenha] = useState("");
	const [tocados, setTocados] = useState({ email: false, senha: false });
	const [erro, setErro] = useState<string | null>(null);
	const [entrando, setEntrando] = useState(false);
	const [mostrarSenha, setMostrarSenha] = useState(false);
	const [documento, setDocumento] = useState<string | null>(null);
	const erroEmail =
		!email.trim() ? "E-mail é obrigatório."
		: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "Informe um e-mail válido."
		: "";
	const erroSenha = !senha ? "Senha é obrigatória." : "";
	const tocar = (campo: "email" | "senha") => setTocados((atual) => ({ ...atual, [campo]: true }));

	async function entrar(evento: SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		if (entrando) return;
		setTocados({ email: true, senha: true });
		setErro(null);
		if (erroEmail || erroSenha) {
			const alvo = evento.currentTarget.elements.namedItem(erroEmail ? "email" : "senha");
			if (alvo instanceof HTMLInputElement) alvo.focus();
			return;
		}
		setEntrando(true);
		try {
			const resultado = await chamarApi("/login", loginResponse, {
				body: { email: email.trim(), senha },
				timeoutMs: 15000,
			});
			if (!resultado.ok) {
				setErro(resultado.mensagem || "Não foi possível entrar.");
				setEntrando(false);
				return;
			}
			try {
				localStorage.removeItem("token");
				localStorage.removeItem("usuario");
			} catch {
				/* Armazenamento indisponível. */
			}
			router.replace("/");
			router.refresh();
		} catch {
			setErro("Não foi possível entrar agora. Verifique sua conexão e tente novamente.");
			setEntrando(false);
		}
	}

	return (
		<main className={styles.page}>
			<section aria-labelledby="titulo-login" className={styles.card}>
				<Image
					src="/garcia-logo-simples.png"
					alt="Garcia Negócios Imobiliários Ltda"
					width={8000}
					height={4500}
					preload
					sizes="(max-width: 480px) 65vw, 276px"
					className={styles.logo}
				/>
				<h1 id="titulo-login" className={styles.titulo}>
					Acesse sua conta
				</h1>
				<p className={styles.subtitulo}>Bem-vindo ao painel da Garcia.</p>

				<form onSubmit={entrar} noValidate aria-busy={entrando}>
					{erro && (
						<div role="alert" className={styles.erro}>
							{erro}
						</div>
					)}
					<div className={styles.grupo}>
						<label htmlFor="email" className="sr-only">
							E-mail
						</label>
						<input
							type="email"
							id="email"
							name="email"
							autoComplete="username"
							placeholder="E-mail"
							maxLength={150}
							autoCapitalize="none"
							spellCheck={false}
							readOnly={entrando}
							required
							value={email}
							onChange={(evento) => setEmail(evento.target.value)}
							onBlur={() => tocar("email")}
							aria-invalid={tocados.email && Boolean(erroEmail)}
							aria-describedby={tocados.email && erroEmail ? "erro-email" : undefined}
							className={styles.campo}
						/>
						{tocados.email && erroEmail && (
							<p id="erro-email" role="alert" className={styles.erroCampo}>
								{erroEmail}
							</p>
						)}
					</div>

					<div className={styles.grupo}>
						<label htmlFor="senha" className="sr-only">
							Senha
						</label>
						<div className={styles.senha}>
							<input
								type={mostrarSenha ? "text" : "password"}
								id="senha"
								name="senha"
								placeholder="Senha"
								autoComplete="current-password"
								readOnly={entrando}
								required
								value={senha}
								onChange={(evento) => setSenha(evento.target.value)}
								onBlur={() => tocar("senha")}
								aria-invalid={tocados.senha && Boolean(erroSenha)}
								aria-describedby={tocados.senha && erroSenha ? "erro-senha" : undefined}
								className={styles.campo}
							/>
							<button
								type="button"
								onClick={() => setMostrarSenha((valor) => !valor)}
								aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
								title={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
								aria-pressed={mostrarSenha}
								aria-controls="senha"
								className={styles.olho}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2"
									strokeLinecap="round"
									strokeLinejoin="round"
									aria-hidden="true"
								>
									<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
									<circle cx="12" cy="12" r="3" />
									{mostrarSenha && <path d="m3 3 18 18" />}
								</svg>
							</button>
						</div>
						{tocados.senha && erroSenha && (
							<p id="erro-senha" role="alert" className={styles.erroCampo}>
								{erroSenha}
							</p>
						)}
					</div>

					<div className={styles.recuperar}>
						<Link href="/esqueci-senha" className={styles.link}>
							Esqueceu a senha?
						</Link>
					</div>
					<button type="submit" disabled={entrando} className={styles.entrar}>
						{entrando ? "ENTRANDO..." : "ENTRAR"}
					</button>
				</form>

				<footer className={styles.rodape}>
					<p>© 2026 Garcia Negócios Imobiliários — Todos os direitos reservados.</p>
					<p>
						{config.termos ?
							<a
								href={config.termos}
								target="_blank"
								rel="noopener noreferrer"
								className={styles.link}
							>
								Termos e condições de uso
							</a>
						:	<a
								href="#documento-login"
								onClick={() => setDocumento("Termos e condições de uso")}
								className={styles.link}
							>
								Termos e condições de uso
							</a>
						}
						{" | "}
						{config.privacidade ?
							<a
								href={config.privacidade}
								target="_blank"
								rel="noopener noreferrer"
								className={styles.link}
							>
								Política de Privacidade
							</a>
						:	<a
								href="#documento-login"
								onClick={() => setDocumento("Política de Privacidade")}
								className={styles.link}
							>
								Política de Privacidade
							</a>
						}
					</p>
				</footer>
				{documento && (
					<section id="documento-login" role="status" className={styles.documento}>
						<h2 className="font-medium">{documento}</h2>
						<p>Conteúdo pendente de publicação pela Garcia.</p>
						<button type="button" onClick={() => setDocumento(null)} className={styles.link}>
							Fechar
						</button>
					</section>
				)}
			</section>
		</main>
	);
}
