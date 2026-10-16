"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { acknowledgement, contactDetailResponse, contactListResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "./tipos";

import type { ContactRelation } from "@crm/shared";

/** Names of the link types, read as "this contact is <tipo> of the other". */
const TIPOS: Record<ContactRelation["tipo"], string> = {
	irmao: "Irmão",
	irma: "Irmã",
	pai: "Pai",
	mae: "Mãe",
	filho: "Filho",
	filha: "Filha",
	avo: "Avô",
	avo_feminina: "Avó",
	neto: "Neto",
	neta: "Neta",
	conjuge: "Cônjuge",
	namoro: "Namorado(a)",
	empresa: "Empresa",
	socio: "Sócio(a)",
	outro: "Outro",
};

const ehTipo = (v: string): v is ContactRelation["tipo"] => v in TIPOS;

/**
 * Text of a link from the point of view of the open contact, making the direction explicit.
 *
 * @param r - Link as the API returns it.
 * @param contatoId - Contact whose file is open.
 *
 * @returns E.g. "Este contato é pai de Ana" or "Ana é mãe deste contato".
 */
export function descreverRelacao(r: ContactRelation, contatoId: string): string {
	const tipo = TIPOS[r.tipo].toLowerCase();
	return r.origem === contatoId ?
			`Este contato é ${tipo} de ${r.nome}`
		:	`${r.nome} é ${tipo} deste contato`;
}

/**
 * Personal and business links of a contact. Links are shown on both contacts and removed from
 * both; in edit mode a link is added or removed right away and recorded in both histories.
 *
 * @param props - Component props.
 * @param props.contatoId - Contact id.
 * @param props.relacoes - Links already loaded with the contact.
 * @param props.editar - Allows adding and removing links.
 *
 * @returns The rendered element.
 */
export default function RelacoesContato({
	contatoId,
	relacoes: iniciais,
	editar = false,
}: {
	contatoId: string;
	relacoes: ContactRelation[];
	editar?: boolean;
}) {
	const [relacoes, setRelacoes] = useState(iniciais),
		[tipo, setTipo] = useState<ContactRelation["tipo"] | "">(""),
		[busca, setBusca] = useState(""),
		[opcoes, setOpcoes] = useState<{ id: string; nome: string }[]>([]),
		[selecionado, setSelecionado] = useState(""),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	useEffect(() => {
		if (!editar || !tipo || busca.trim().length < 2) return;
		let ativo = true;
		const t = setTimeout(() => {
			enviarApi(`/contatos?busca=${encodeURIComponent(busca)}`, contactListResponse, {
				method: "GET",
			})
				.then((r) => {
					// Cada pessoa tem um único cônjuge: quem já tem não é oferecido.
					if (ativo)
						setOpcoes(
							(r?.dados ?? []).filter(
								(c) => c.id !== contatoId && (tipo !== "conjuge" || !c.possui_conjuge),
							),
						);
				})
				.catch((e: unknown) => {
					if (ativo) setErro(mensagemDeErro(e));
				});
		}, 250);
		return () => {
			ativo = false;
			clearTimeout(t);
		};
	}, [busca, tipo, contatoId, editar]);
	async function salvar(outro: string, tipoVinculo: ContactRelation["tipo"], remover = false) {
		if (remover && !window.confirm("Remover este vínculo dos dois contatos?")) return;
		setBusy(true);
		setErro("");
		try {
			await enviarApi(`/contatos/${contatoId}/relacoes`, acknowledgement, {
				body: { contato_id: outro, tipo: tipoVinculo, remover },
			});
			const r = await enviarApi(`/contatos/${contatoId}`, contactDetailResponse, { method: "GET" });
			setRelacoes(r?.dados.relacoes ?? []);
			setSelecionado("");
			setBusca("");
			setOpcoes([]);
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="crm-sheet crm-contact-section">
			<h3>Vínculos pessoais e empresas</h3>
			{!relacoes.length && <p className="crm-muted">Nenhum vínculo cadastrado.</p>}
			<ul className="crm-person-links">
				{relacoes.map((r) => (
					<li key={r.id}>
						<Link href={`/contatos/${r.contato_id}`}>{r.nome}</Link>
						<span>{descreverRelacao(r, contatoId)}</span>
						{editar && (
							<button
								type="button"
								className="crm-text-button"
								disabled={busy}
								aria-label={`Remover vínculo com ${r.nome}`}
								onClick={() => void salvar(r.contato_id, r.tipo, true)}
							>
								Remover
							</button>
						)}
					</li>
				))}
			</ul>
			{editar && (
				<>
					<div className="crm-form-grid">
						<label className="crm-field">
							Este contato é
							<select
								value={tipo}
								onChange={(e) => {
									setTipo(ehTipo(e.target.value) ? e.target.value : "");
									setSelecionado("");
								}}
							>
								<option value="">Selecione o vínculo</option>
								{Object.entries(TIPOS).map(([k, n]) => (
									<option key={k} value={k}>
										{n}
									</option>
								))}
							</select>
						</label>
						{tipo && (
							<>
								<label className="crm-field">
									Buscar pessoa ou empresa
									<input
										value={busca}
										placeholder="Digite pelo menos 2 letras"
										onChange={(e) => {
											setBusca(e.target.value);
											setSelecionado("");
										}}
									/>
								</label>
								<label className="crm-field">
									Vincular com
									<select value={selecionado} onChange={(e) => setSelecionado(e.target.value)}>
										<option value="">Selecione um contato</option>
										{opcoes.map((c) => (
											<option value={c.id} key={c.id}>
												{c.nome}
											</option>
										))}
									</select>
								</label>
							</>
						)}
					</div>
					<button
						type="button"
						className="crm-secondary"
						disabled={busy || !tipo || !selecionado}
						onClick={() => {
							if (tipo) void salvar(selecionado, tipo);
						}}
					>
						Adicionar vínculo
					</button>
				</>
			)}
			{erro && (
				<p role="alert" className="crm-notice">
					{erro}
				</p>
			)}
		</section>
	);
}
