"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { contactSpouseResponse, contactWriteResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

import type { ContactRelation, ContactSpouse } from "@crm/shared";

/**
 * Spouse link of a contact in the editor, with the same select-or-register flow as the contracts:
 * pick a registered person without a spouse, or register a new one by name and link them at once.
 * A contact has at most one spouse, so with one already linked the screen only says who it is.
 *
 * @param props - Component props.
 * @param props.contatoId - Contact being edited.
 * @param props.relacoes - Links of the contact; the spouse is read again when they change.
 * @param props.ocupado - Another change is in progress.
 * @param props.vincular - Links the contact to the given person as spouse.
 *
 * @returns The rendered element.
 */
export default function VinculoConjuge({
	contatoId,
	relacoes,
	ocupado,
	vincular,
}: {
	contatoId: string;
	relacoes: ContactRelation[];
	ocupado: boolean;
	vincular: (conjugeId: string) => Promise<void>;
}) {
	const [conjuge, setConjuge] = useState<ContactSpouse | null>(null),
		[novoNome, setNovoNome] = useState(""),
		[cadastrando, setCadastrando] = useState(false),
		[erro, setErro] = useState("");
	useEffect(() => {
		let ativo = true;
		const carregar = async () => {
			try {
				const resposta = await enviarApi(`/contatos/${contatoId}/conjuges`, contactSpouseResponse, {
					method: "GET",
				});
				if (ativo) setConjuge(resposta?.dados ?? null);
			} catch (falha) {
				if (ativo) setErro(mensagemDeErro(falha));
			}
		};
		void carregar();
		return () => {
			ativo = false;
		};
	}, [contatoId, relacoes]);
	async function cadastrar() {
		setCadastrando(true);
		setErro("");
		try {
			const resposta = await enviarApi("/contatos", contactWriteResponse, {
				body: { nome: novoNome.trim(), tipo_pessoa: "fisica", privado: true },
			});
			if (resposta) {
				await vincular(resposta.dados.id);
				setNovoNome("");
			}
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setCadastrando(false);
		}
	}
	const atual = relacoes.find((relacao) => relacao.tipo === "conjuge");
	const aviso =
		conjuge?.sem_acesso ?
			<p className="crm-muted">
				Este contato tem cônjuge cadastrado sem acesso para o seu usuário. Solicite à gestão.
			</p>
		: conjuge?.possui_conjuge || atual ?
			<p className="crm-muted">
				Este contato já tem cônjuge
				{atual && (
					<>
						: <Link href={`/contatos/${atual.contato_id}`}>{atual.nome}</Link>
					</>
				)}
				. Remova o vínculo para trocar.
			</p>
		:	null;
	return (
		<div className="crm-form-grid">
			{aviso ??
				(conjuge && (
					<>
						<SeletorBusca
							label="Selecionar cônjuge cadastrado"
							valor=""
							opcoes={conjuge.opcoes.map((opcao) => ({ value: opcao.id, label: opcao.nome }))}
							onChange={(id) => void vincular(id)}
						/>
						<label className="crm-field">
							Nome do novo cônjuge
							<input
								maxLength={200}
								value={novoNome}
								onChange={(evento) => setNovoNome(evento.target.value)}
							/>
						</label>
						<button
							type="button"
							className="crm-secondary"
							disabled={ocupado || cadastrando || !novoNome.trim()}
							onClick={() => void cadastrar()}
						>
							Cadastrar e vincular
						</button>
					</>
				))}
			{erro && (
				<p role="alert" className="crm-notice">
					{erro}
				</p>
			)}
		</div>
	);
}
