"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { acknowledgement, contactDetailResponse, contactListResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "./tipos";
import VinculoConjuge from "./VinculoConjuge";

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

const ehTipo = (valor: string): valor is ContactRelation["tipo"] => valor in TIPOS;

/**
 * Text of a link from the point of view of the open contact, making the direction explicit.
 *
 * @param relacao - Link as the API returns it.
 * @param contatoId - Contact whose file is open.
 *
 * @returns E.g. "Este contato é pai de Ana" or "Ana é mãe deste contato".
 */
export function descreverRelacao(relacao: ContactRelation, contatoId: string): string {
	const tipo = TIPOS[relacao.tipo].toLowerCase();
	return relacao.origem === contatoId ?
			`Este contato é ${tipo} de ${relacao.nome}`
		:	`${relacao.nome} é ${tipo} deste contato`;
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
		if (!editar || !tipo || tipo === "conjuge" || busca.trim().length < 2) return;
		let ativo = true;
		const temporizador = setTimeout(() => {
			const buscarContatos = async () => {
				try {
					const resposta = await enviarApi(
						`/contatos?busca=${encodeURIComponent(busca)}`,
						contactListResponse,
						{ method: "GET" },
					);
					if (ativo)
						setOpcoes((resposta?.dados ?? []).filter((contato) => contato.id !== contatoId));
				} catch (erro) {
					if (ativo) setErro(mensagemDeErro(erro));
				}
			};
			void buscarContatos();
		}, 250);
		return () => {
			ativo = false;
			clearTimeout(temporizador);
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
			const resposta = await enviarApi(`/contatos/${contatoId}`, contactDetailResponse, {
				method: "GET",
			});
			setRelacoes(resposta?.dados.relacoes ?? []);
			setSelecionado("");
			setBusca("");
			setOpcoes([]);
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="crm-sheet crm-contact-section">
			<h3>Vínculos pessoais e empresas</h3>
			{!relacoes.length && <p className="crm-muted">Nenhum vínculo cadastrado.</p>}
			<ul className="crm-person-links">
				{relacoes.map((relacao) => (
					<li key={relacao.id}>
						<Link href={`/contatos/${relacao.contato_id}`}>{relacao.nome}</Link>
						<span>{descreverRelacao(relacao, contatoId)}</span>
						{editar && (
							<button
								type="button"
								className="crm-text-button"
								disabled={busy}
								aria-label={`Remover vínculo com ${relacao.nome}`}
								onClick={() => void salvar(relacao.contato_id, relacao.tipo, true)}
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
								onChange={(evento) => {
									setTipo(ehTipo(evento.target.value) ? evento.target.value : "");
									setSelecionado("");
								}}
							>
								<option value="">Selecione o vínculo</option>
								{Object.entries(TIPOS).map(([chave, rotulo]) => (
									<option key={chave} value={chave}>
										{rotulo}
									</option>
								))}
							</select>
						</label>
						{tipo === "conjuge" ?
							<VinculoConjuge
								contatoId={contatoId}
								relacoes={relacoes}
								ocupado={busy}
								vincular={(conjugeId) => salvar(conjugeId, "conjuge")}
							/>
						: tipo ?
							<>
								<label className="crm-field">
									Buscar pessoa ou empresa
									<input
										value={busca}
										placeholder="Digite pelo menos 2 letras"
										onChange={(evento) => {
											setBusca(evento.target.value);
											setSelecionado("");
										}}
									/>
								</label>
								<label className="crm-field">
									Vincular com
									<select
										value={selecionado}
										onChange={(evento) => setSelecionado(evento.target.value)}
									>
										<option value="">Selecione um contato</option>
										{opcoes.map((contato) => (
											<option value={contato.id} key={contato.id}>
												{contato.nome}
											</option>
										))}
									</select>
								</label>
							</>
						:	null}
					</div>
					<button
						type="button"
						className="crm-secondary"
						disabled={busy || !tipo || tipo === "conjuge" || !selecionado}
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
