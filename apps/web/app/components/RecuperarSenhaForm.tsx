"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { messageResponse } from "@crm/shared";

import { chamarApi } from "@/lib/api-client";

import styles from "./AutenticacaoLayout.module.css";

import type { SubmitEvent } from "react";

/** Which step the page shows: ask for a link, or set a password from a reset or invitation link. */
type Etapa = "pedir" | "redefinir" | "convite";

/** Texts of each step. */
const TEXTOS: Record<
	Etapa,
	{ titulo: string; subtitulo: string; botao: string; campo: string; confirmacao: string }
> = {
	pedir: {
		titulo: "Esqueceu sua senha?",
		subtitulo: "Informe o e-mail usado para acessar o painel.",
		botao: "ENVIAR LINK",
		campo: "",
		confirmacao: "",
	},
	redefinir: {
		titulo: "Crie sua nova senha",
		subtitulo: "Use pelo menos 8 caracteres.",
		botao: "SALVAR NOVA SENHA",
		campo: "Nova senha",
		confirmacao: "Confirmar nova senha",
	},
	convite: {
		titulo: "Crie sua senha",
		subtitulo: "Ela será seu acesso ao CRM da Garcia. Use pelo menos 8 caracteres.",
		botao: "CRIAR SENHA",
		campo: "Senha",
		confirmacao: "Confirmar senha",
	},
};

/**
 * Password pages outside the panel: asks for the reset e-mail, or sets the password from the link
 * of a reset or of an invitation.
 *
 * @param props - Component props.
 * @param props.etapa - Step shown.
 *
 * @returns The rendered element.
 */
export default function RecuperarSenhaForm({ etapa = "pedir" }: { etapa?: Etapa }) {
	const redefinir = etapa !== "pedir";
	const textos = TEXTOS[etapa];
	const [email, setEmail] = useState("");
	const [senha, setSenha] = useState("");
	const [confirmacao, setConfirmacao] = useState("");
	const [mostrar, setMostrar] = useState(false);
	const [enviando, setEnviando] = useState(false);
	const [erro, setErro] = useState("");
	const [mensagem, setMensagem] = useState("");

	async function enviar(evento: SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		if (enviando) return;
		setErro("");
		if (redefinir && senha !== confirmacao) {
			setErro("As senhas precisam ser iguais.");
			return;
		}
		const token =
			redefinir ? new URLSearchParams(window.location.hash.slice(1)).get("token") : null;
		if (redefinir && !token) {
			setErro("Link inválido. Abra o link recebido por e-mail ou solicite um novo.");
			return;
		}
		setEnviando(true);
		try {
			const resultado = await chamarApi(
				redefinir ? "/redefinir-senha" : "/esqueci-senha",
				messageResponse,
				{ body: redefinir ? { token, senha } : { email: email.trim() } },
			);
			if (!resultado.ok) {
				setErro(resultado.mensagem);
				return;
			}
			setMensagem(
				etapa === "convite" ?
					"Senha criada. Entre com seu e-mail e a senha que você criou."
				:	resultado.dados.mensagem,
			);
			if (redefinir) {
				setSenha("");
				setConfirmacao("");
				window.history.replaceState(null, "", window.location.pathname);
			}
		} finally {
			setEnviando(false);
		}
	}

	return (
		<main className={styles.page}>
			<section className={styles.card}>
				<Image
					src="/garcia-logo-simples.png"
					alt="Garcia Negócios Imobiliários"
					width={640}
					height={360}
					sizes="(max-width: 480px) 65vw, 276px"
					preload
					className={styles.logo}
				/>
				<h1 className={styles.titulo}>{textos.titulo}</h1>
				<p className={styles.subtitulo}>{textos.subtitulo}</p>

				{erro && (
					<p role="alert" className={styles.erro}>
						{erro}
					</p>
				)}

				{mensagem ?
					<p role="status" className={styles.mensagem}>
						{mensagem}
					</p>
				:	<form onSubmit={enviar} aria-busy={enviando}>
						{redefinir ?
							<>
								<div className={styles.grupo}>
									<label htmlFor="senha" className={styles.rotulo}>
										{textos.campo}
									</label>
									<input
										id="senha"
										autoComplete="new-password"
										type={mostrar ? "text" : "password"}
										required
										minLength={8}
										value={senha}
										onChange={(evento) => setSenha(evento.target.value)}
										readOnly={enviando}
										className={styles.campo}
									/>
								</div>
								<div className={styles.grupo}>
									<label htmlFor="confirmacao" className={styles.rotulo}>
										{textos.confirmacao}
									</label>
									<input
										id="confirmacao"
										autoComplete="new-password"
										type={mostrar ? "text" : "password"}
										required
										minLength={8}
										value={confirmacao}
										onChange={(evento) => setConfirmacao(evento.target.value)}
										readOnly={enviando}
										className={styles.campo}
									/>
								</div>
								<button
									type="button"
									aria-pressed={mostrar}
									onClick={() => setMostrar((atual) => !atual)}
									className={styles.link}
									style={{ display: "block", marginBottom: 20 }}
								>
									{mostrar ? "Ocultar senhas" : "Mostrar senhas"}
								</button>
							</>
						:	<div className={styles.grupo}>
								<label htmlFor="email" className={styles.rotulo}>
									E-mail
								</label>
								<input
									id="email"
									type="email"
									autoComplete="email"
									autoCapitalize="none"
									spellCheck={false}
									required
									maxLength={150}
									value={email}
									onChange={(evento) => setEmail(evento.target.value)}
									readOnly={enviando}
									className={styles.campo}
								/>
							</div>
						}
						<button disabled={enviando} className={styles.entrar}>
							{enviando ? "AGUARDE..." : textos.botao}
						</button>
					</form>
				}

				<div className={styles.rodapeLinks}>
					<Link href="/login" className={styles.link}>
						{etapa === "convite" && mensagem ? "Ir para o login" : "Voltar ao login"}
					</Link>
					{redefinir && !mensagem && (
						<div style={{ marginTop: 12 }}>
							<Link href="/esqueci-senha" className={styles.link}>
								Solicitar novo link
							</Link>
						</div>
					)}
				</div>
			</section>
		</main>
	);
}
