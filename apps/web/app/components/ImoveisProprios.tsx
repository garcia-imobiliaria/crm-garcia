"use client";

import Image from "next/image";
import { useState } from "react";

import { ownedPropertyResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

import type { OwnedPropertyData } from "@crm/shared";

/**
 * A small owner directory with property selection in the adjacent detail panel.
 *
 * @param props - Component props.
 * @param props.inicial - Saved rules, owners and their properties.
 *
 * @returns The rendered element.
 */
export default function ImoveisProprios({ inicial }: { inicial: OwnedPropertyData }) {
	const [dados, setDados] = useState(inicial);
	const [busca, setBusca] = useState("");
	const [selecionado, setSelecionado] = useState("");
	const [erro, setErro] = useState("");
	const [mensagem, setMensagem] = useState("");
	const [busy, setBusy] = useState(false);
	const [regras, setRegras] = useState<OwnedPropertyData["regras"]>(() =>
		inicial.proprietarios.flatMap((proprietario) => {
			const regraSalva = inicial.regras.find((item) => item.contato_id === proprietario.id);
			if (regraSalva?.adicionado === false) return [regraSalva];
			if (
				!proprietario.padrao &&
				!regraSalva?.adicionado &&
				!regraSalva?.todos &&
				!regraSalva?.imoveis.length
			)
				return [];
			return [
				{
					...(regraSalva ?? {
						contato_id: proprietario.id,
						todos: proprietario.padrao,
						imoveis: [],
					}),
					adicionado: true,
				},
			];
		}),
	);
	const owner = dados.proprietarios.find((proprietario) => proprietario.id === selecionado);
	const regra = regras.find((candidata) => candidata.contato_id === selecionado);
	const alterar = (todos: boolean, imoveis: string[]) => {
		setMensagem("");
		setErro("");
		setRegras((atuais) =>
			atuais.map((regra) =>
				regra.contato_id === selecionado ? { ...regra, todos, imoveis } : regra,
			),
		);
	};
	async function salvar() {
		setBusy(true);
		setErro("");
		setMensagem("");
		try {
			const resposta = await enviarApi("/contratos/proprios", ownedPropertyResponse, {
				method: "PUT",
				body: { versao: dados.versao, regras },
			});
			if (resposta) {
				setDados(resposta.dados);
				setMensagem("Configuração salva. Os totais dos contratos já usam esta seleção.");
			}
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="crm-owned-properties">
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
			{mensagem && (
				<p role="status" className="crm-success-banner">
					{mensagem}
				</p>
			)}
			<fieldset disabled={busy} className="crm-contract-fieldset">
				<legend className="sr-only">Configuração de imóveis próprios</legend>
				<div className="crm-owned-toolbar">
					<label className="crm-field">
						Pesquisar contato
						<input
							type="search"
							value={busca}
							onChange={(evento) => setBusca(evento.target.value)}
						/>
					</label>
					<SeletorBusca
						label="Adicionar contato"
						valor=""
						opcoes={dados.proprietarios
							.filter(
								(proprietario) =>
									!regras.some(
										(regra) => regra.contato_id === proprietario.id && regra.adicionado !== false,
									),
							)
							.map((proprietario) => ({ value: proprietario.id, label: proprietario.nome }))}
						onChange={(id) => {
							setRegras((atuais) => [
								...atuais.filter((regra) => regra.contato_id !== id),
								{ contato_id: id, adicionado: true, todos: false, imoveis: [] },
							]);
							setSelecionado(id);
							setMensagem("");
						}}
					/>
					<button className="crm-primary" onClick={() => void salvar()}>
						{busy ? "Salvando…" : "Salvar configuração"}
					</button>
				</div>
				<div className="crm-owned-layout">
					<div className="crm-owned-list" role="group" aria-label="Contatos de imóveis próprios">
						{dados.proprietarios
							.filter(
								(proprietario) =>
									regras.some(
										(regra) => regra.contato_id === proprietario.id && regra.adicionado !== false,
									) &&
									proprietario.nome
										.toLocaleLowerCase("pt-BR")
										.includes(busca.toLocaleLowerCase("pt-BR")),
							)
							.map((proprietario) => {
								const regraAtiva = regras.find(
									(regraAtiva) =>
										regraAtiva.contato_id === proprietario.id && regraAtiva.adicionado !== false,
								);
								if (!regraAtiva) return null;
								const count =
									regraAtiva.todos ? proprietario.imoveis.length : regraAtiva.imoveis.length;
								return (
									<button
										key={proprietario.id}
										aria-pressed={proprietario.id === selecionado}
										className="crm-owned-contact"
										onClick={() => setSelecionado(proprietario.id)}
									>
										<span className="crm-owned-avatar" aria-hidden="true">
											{proprietario.nome
												.trim()
												.split(/\s+/)
												.map((parte) => parte[0])
												.slice(0, 2)
												.join("")}
										</span>
										<span>
											<strong>{proprietario.nome}</strong>
											<small>
												{count} de {proprietario.imoveis.length} imóveis próprios
											</small>
										</span>
									</button>
								);
							})}
					</div>
					{owner && regra ?
						<section
							className="crm-sheet crm-owned-detail"
							aria-label="Imóveis do contato selecionado"
						>
							<header className="crm-owner-header">
								<div className="crm-owner-header__info">
									<span className="crm-eyebrow">IMÓVEIS PRÓPRIOS</span>
									<h2>{owner.nome}</h2>
								</div>
								<button
									type="button"
									className="crm-danger-button"
									onClick={() => {
										setMensagem("");
										if (regra.todos || regra.imoveis.length) {
											setErro(
												"Remova os imóveis próprios deste contato antes de removê-lo da lista.",
											);
											return;
										}
										setErro("");
										setRegras((atuais) =>
											atuais.map((regra) =>
												regra.contato_id === owner.id ? { ...regra, adicionado: false } : regra,
											),
										);
										setSelecionado("");
										setMensagem(
											"Contato removido desta lista. Salve a configuração para confirmar.",
										);
									}}
								>
									Remover contato
								</button>
							</header>
							<label className="crm-private-switch crm-owned-all">
								<input
									type="checkbox"
									checked={regra.todos}
									onChange={(evento) => alterar(evento.target.checked, [])}
								/>
								Todos os imóveis
							</label>
							<p className="crm-muted">
								Selecionar todos inclui também os futuros imóveis deste contato.
							</p>
							<div className="crm-owned-units">
								{owner.imoveis.map((imovel) => (
									<div className="crm-owned-unit" key={imovel.id}>
										{imovel.foto ?
											<Image
												src={imovel.foto}
												alt="Foto principal do imóvel"
												width={120}
												height={90}
												unoptimized
											/>
										:	<span className="crm-owned-no-photo">Sem foto</span>}
										<div className="crm-owned-unit-info">
											<strong>{imovel.endereco || "Imóvel sem endereço"}</strong>
											<small>
												{imovel.inquilinos.length ?
													`Inquilino: ${imovel.inquilinos.join("; ")}`
												:	"Sem inquilino vinculado"}
											</small>
										</div>
										<label className="crm-private-switch">
											<input
												type="checkbox"
												aria-label={imovel.endereco || "Imóvel sem endereço"}
												checked={regra.todos || regra.imoveis.includes(imovel.id)}
												onChange={(evento) => {
													const ids =
														regra.todos ? owner.imoveis.map((imovel) => imovel.id) : regra.imoveis;
													alterar(
														false,
														evento.target.checked ?
															[...new Set([...ids, imovel.id])]
														:	ids.filter((id) => id !== imovel.id),
													);
												}}
											/>
										</label>
									</div>
								))}
							</div>
							{!owner.imoveis.length && (
								<p className="crm-muted">Nenhum imóvel vinculado a este contato.</p>
							)}
						</section>
					:	<div className="crm-sheet crm-owned-empty">Nenhum contato selecionado</div>}
				</div>
			</fieldset>
		</section>
	);
}
