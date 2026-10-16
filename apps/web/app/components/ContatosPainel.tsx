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
			const [r, o] = await Promise.all([
				enviarApi(`/contatos/${id}`, contactDetailResponse, { method: "GET" }),
				enviarApi("/opcoes-cadastro", formOptionsResponse, { method: "GET" }),
			]);
			if (seq !== sequencia.current) return;
			setContato(r?.dados ?? null);
			setOpcoes(o?.imoveis ?? []);
		} catch (e) {
			if (seq === sequencia.current) setErro(mensagemDeErro(e));
		} finally {
			if (seq === sequencia.current) setBusy(false);
		}
	}
	return (
		<div className="crm-contacts-split">
			<div className="crm-contacts-grid">
				{contatos.map((c) => (
					<article
						key={c.id}
						className="crm-sheet crm-contact-card"
						aria-current={selecionado === c.id ? "true" : undefined}
					>
						<div className="crm-contact-card-title">
							<span className="crm-contact-avatar">
								{c.tem_foto ?
									<Image
										unoptimized
										src={`/api/contatos/${c.id}/foto`}
										alt=""
										width={38}
										height={38}
									/>
								:	c.nome.slice(0, 2).toUpperCase()}
							</span>
							<div>
								<h2>
									{/* O botão cobre o cartão inteiro (CSS), mantendo o nome como título. */}
									<button
										type="button"
										aria-pressed={selecionado === c.id}
										onClick={() => void selecionar(c.id)}
									>
										{c.nome}
									</button>
								</h2>
								<small>{c.tipo_pessoa === "juridica" ? "PJ" : "PF"}</small>
							</div>
						</div>
						<p className="crm-contact-channel">
							{c.telefone || c.email || "Telefone e e-mail não cadastrados"}
						</p>
						<div className="crm-contact-tags">
							{c.papeis.map((t) => (
								<span key={t}>{papeisContato[t] || t}</span>
							))}
						</div>
						{!!c.conflitos.length && (
							<p className="crm-conflict-label">
								Revisar dados repetidos: {c.conflitos.join(", ")}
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
