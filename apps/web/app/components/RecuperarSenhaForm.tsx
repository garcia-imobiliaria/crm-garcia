"use client";
import { useState, type FormEvent } from "react";
import type { Resposta } from "@/lib/tipos";
import Image from "next/image";
import Link from "next/link";
import styles from "./AutenticacaoLayout.module.css";
import { mensagemDeErro } from "./tipos";

export default function RecuperarSenhaForm({ redefinir = false }: { redefinir?: boolean }) {
	const [email, setEmail] = useState("");
	const [senha, setSenha] = useState("");
	const [confirmacao, setConfirmacao] = useState("");
	const [mostrar, setMostrar] = useState(false);
	const [enviando, setEnviando] = useState(false);
	const [erro, setErro] = useState("");
	const [mensagem, setMensagem] = useState("");

	async function enviar(evento: FormEvent<HTMLFormElement>) {
		evento.preventDefault();
		if (enviando) return;
		setErro("");
		if (redefinir && senha !== confirmacao) {
			setErro("As senhas precisam ser iguais.");
			return;
		}
		const token = redefinir
			? new URLSearchParams(window.location.hash.slice(1)).get("token")
			: null;
		if (redefinir && !token) {
			setErro("Link inválido. Abra o link recebido por e-mail ou solicite um novo.");
			return;
		}
		setEnviando(true);
		try {
			const resposta = await fetch(redefinir ? "/api/redefinir-senha" : "/api/esqueci-senha", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				signal: AbortSignal.timeout(20000),
				body: JSON.stringify(redefinir ? { token, senha } : { email: email.trim() }),
			});
			const dados: Resposta<unknown> = await resposta.json();
			if (!resposta.ok)
				throw new Error(dados.mensagem || "Não foi possível concluir. Tente novamente.");
			setMensagem(dados.mensagem ?? "");
			if (redefinir) {
				setSenha("");
				setConfirmacao("");
				window.history.replaceState(null, "", "/redefinir-senha");
			}
		} catch (e) {
			setErro(
				e instanceof Error && e.name === "TimeoutError"
					? "O serviço demorou a responder. Tente novamente."
					: mensagemDeErro(e, "Verifique sua conexão e tente novamente."),
			);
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
					width={8000}
					height={4500}
					sizes="(max-width: 480px) 65vw, 276px"
					priority
					className={styles.logo}
				/>
				<h1 className={styles.titulo}>
					{redefinir ? "Crie sua nova senha" : "Esqueceu sua senha?"}
				</h1>
				<p className={styles.subtitulo}>
					{redefinir
						? "Use pelo menos 8 caracteres."
						: "Informe o e-mail usado para acessar o painel."}
				</p>

				{erro && (
					<p role="alert" className={styles.erro}>
						{erro}
					</p>
				)}

				{mensagem ? (
					<p role="status" className={styles.mensagem}>
						{mensagem}
					</p>
				) : (
					<form onSubmit={enviar} aria-busy={enviando}>
						{redefinir ? (
							<>
								<div className={styles.grupo}>
									<label htmlFor="senha" className={styles.rotulo}>
										Nova senha
									</label>
									<input
										id="senha"
										autoComplete="new-password"
										type={mostrar ? "text" : "password"}
										required
										minLength={8}
										value={senha}
										onChange={(e) => setSenha(e.target.value)}
										readOnly={enviando}
										className={styles.campo}
									/>
								</div>
								<div className={styles.grupo}>
									<label htmlFor="confirmacao" className={styles.rotulo}>
										Confirmar nova senha
									</label>
									<input
										id="confirmacao"
										autoComplete="new-password"
										type={mostrar ? "text" : "password"}
										required
										minLength={8}
										value={confirmacao}
										onChange={(e) => setConfirmacao(e.target.value)}
										readOnly={enviando}
										className={styles.campo}
									/>
								</div>
								<button
									type="button"
									aria-pressed={mostrar}
									onClick={() => setMostrar((v) => !v)}
									className={styles.link}
									style={{ display: "block", marginBottom: 20 }}
								>
									{mostrar ? "Ocultar senhas" : "Mostrar senhas"}
								</button>
							</>
						) : (
							<div className={styles.grupo}>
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
									onChange={(e) => setEmail(e.target.value)}
									readOnly={enviando}
									className={styles.campo}
								/>
							</div>
						)}
						<button disabled={enviando} className={styles.entrar}>
							{enviando ? "AGUARDE..." : redefinir ? "SALVAR NOVA SENHA" : "ENVIAR LINK"}
						</button>
					</form>
				)}

				<div className={styles.rodapeLinks}>
					<Link href="/login" className={styles.link}>
						Voltar ao login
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
