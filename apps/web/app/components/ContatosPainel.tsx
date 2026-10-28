"use client";

import Image from "next/image";
import { useRef, useState } from "react";

import { contactDetailResponse, formOptionsResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { papeisContato } from "./ContatoEditor";
import FichaContato from "./FichaContato";
import { mensagemDeErro } from "./tipos";

import type { ContactDetail } from "@crm/shared";

import type { ImovelOpcao } from "./tipos";

/** Contact card of the list, as `GET /api/contatos` returns it. */
export interface CartaoContato {
	id: string;
	nome: string;
	email: string | null;
	telefone: string | null;
	tipo_pessoa: "fisica" | "juridica";
	tem_foto: boolean;
	papeis: string[];
	conflitos: string[];
}

/**
 * Contact list in two columns of cards; choosing a card loads its file beside the list without
 * leaving the page. Answers that arrive after another card was chosen are discarded.
 *
 * @param props - Component props.
 * @param props.contatos - Cards of the current page.
 *
 * @returns The rendered element.
 */
export default function ContatosPainel({ contatos }: { contatos: CartaoContato[] }) {
	const [selecionado, setSelecionado] = useState<string | null>(null),
		[contato, setContato] = useState<ContactDetail | null>(null),
		[opcoes, setOpcoes] = useState<ImovelOpcao[]>([]),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	const sequencia = useRef(0);
	async function selecionar(id: string) {
		const seq = ++sequencia.current;
		setSelecionado(id);
		setContato(null);
		setErro("");
		setBusy(true);
		try {
			const [resposta, formulario] = await Promise.all([
				enviarApi(`/contatos/${id}`, contactDetailResponse, { method: "GET" }),
				enviarApi("/opcoes-cadastro", formOptionsResponse, { method: "GET" }),
			]);
			if (seq !== sequencia.current) return;
			setContato(resposta?.dados ?? null);
			setOpcoes(formulario?.imoveis ?? []);
		} catch (falha) {
			if (seq === sequencia.current) setErro(mensagemDeErro(falha));
		} finally {
			if (seq === sequencia.current) setBusy(false);
		}
	}
	return (
		<div className="crm-contacts-split">
			<div className="crm-contacts-grid">
				{contatos.map((contato) => (
					<article
						key={contato.id}
						className="crm-sheet crm-contact-card"
						aria-current={selecionado === contato.id ? "true" : undefined}
					>
						<div className="crm-contact-card-title">
							<span className="crm-contact-avatar">
								{contato.tem_foto ?
									<Image
										unoptimized
										src={`/api/contatos/${contato.id}/foto`}
										alt=""
										width={38}
										height={38}
									/>
								:	contato.nome.slice(0, 2).toUpperCase()}
							</span>
							<div>
								<h2>
									{/* O botão cobre o cartão inteiro (CSS), mantendo o nome como título. */}
									<button
										type="button"
										aria-pressed={selecionado === contato.id}
										onClick={() => void selecionar(contato.id)}
									>
										{contato.nome}
									</button>
								</h2>
								<small>{contato.tipo_pessoa === "juridica" ? "PJ" : "PF"}</small>
							</div>
						</div>
						<p className="crm-contact-channel">
							{contato.telefone || contato.email || "Telefone e e-mail não cadastrados"}
						</p>
						<div className="crm-contact-tags">
							{contato.papeis.map((papel) => (
								<span key={papel}>{papeisContato[papel] || papel}</span>
							))}
						</div>
						{!!contato.conflitos.length && (
							<p className="crm-conflict-label">
								Revisar dados repetidos: {contato.conflitos.join(", ")}
							</p>
						)}
					</article>
				))}
			</div>
			<section className="crm-contact-preview" aria-label="Detalhes do contato" aria-busy={busy}>
				{busy ?
					<p role="status">Carregando contato…</p>
				: erro ?
					<p role="alert">
						{erro}
						<button
							className="crm-secondary"
							onClick={() => {
								if (selecionado) void selecionar(selecionado);
							}}
						>
							Tentar novamente
						</button>
					</p>
				: contato ?
					<FichaContato
						key={contato.id}
						contato={contato}
						opcoes={opcoes}
						embutido
						onRefresh={() => void selecionar(contato.id)}
					/>
				:	<div className="crm-contact-placeholder">Nenhum contato selecionado</div>}
			</section>
		</div>
	);
}
