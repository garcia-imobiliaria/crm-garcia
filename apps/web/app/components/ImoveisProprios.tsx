"use client";
import Image from "next/image";
import { useState } from "react";
import { ownedPropertyResponse, type OwnedPropertyData } from "@crm/shared";
import { enviarApi } from "@/lib/api-client";
import { mensagemDeErro } from "./tipos";
import SeletorBusca from "./SeletorBusca";

/** A small owner directory with property selection in the adjacent detail panel. */
export default function ImoveisProprios({ inicial }: { inicial: OwnedPropertyData }) {
	const [dados, setDados] = useState(inicial);
	const [busca, setBusca] = useState("");
	const [selecionado, setSelecionado] = useState("");
	const [erro, setErro] = useState("");
	const [mensagem, setMensagem] = useState("");
	const [busy, setBusy] = useState(false);
	const [regras, setRegras] = useState<OwnedPropertyData["regras"]>(() =>
		inicial.proprietarios.flatMap((p) => {
			const r = inicial.regras.find((x) => x.contato_id === p.id);
			if (r?.adicionado === false) return [r];
			if (!p.padrao && !r?.adicionado && !r?.todos && !r?.imoveis.length) return [];
			return [{ ...(r ?? { contato_id: p.id, todos: p.padrao, imoveis: [] }), adicionado: true }];
		}),
	);
	const owner = dados.proprietarios.find((p) => p.id === selecionado);
	const regra = regras.find((r) => r.contato_id === selecionado);
	const alterar = (todos: boolean, imoveis: string[]) => {
		setMensagem("");
		setErro("");
		setRegras((a) => a.map((r) => (r.contato_id === selecionado ? { ...r, todos, imoveis } : r)));
	};
	async function salvar() {
		setBusy(true);
		setErro("");
		setMensagem("");
		try {
			const r = await enviarApi("/contratos/proprios", ownedPropertyResponse, {
				method: "PUT",
				body: { versao: dados.versao, regras },
			});
			if (r) {
				setDados(r.dados);
				setMensagem("Configuração salva. Os totais dos contratos já usam esta seleção.");
			}
		} catch (e) {
			setErro(mensagemDeErro(e));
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
						<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
					</label>
					<SeletorBusca
						label="Adicionar contato"
						valor=""
						opcoes={dados.proprietarios
							.filter((p) => !regras.some((r) => r.contato_id === p.id && r.adicionado !== false))
							.map((p) => ({ value: p.id, label: p.nome }))}
						onChange={(id) => {
							setRegras((a) => [
								...a.filter((r) => r.contato_id !== id),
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
					<div className="crm-owned-list" aria-label="Contatos de imóveis próprios">
						{dados.proprietarios
							.filter(
								(p) =>
									regras.some((r) => r.contato_id === p.id && r.adicionado !== false) &&
									p.nome.toLocaleLowerCase("pt-BR").includes(busca.toLocaleLowerCase("pt-BR")),
							)
							.map((p) => {
								const r = regras.find((r) => r.contato_id === p.id && r.adicionado !== false);
								if (!r) return null;
								const count = r.todos ? p.imoveis.length : r.imoveis.length;
								return (
									<button
										key={p.id}
										aria-pressed={p.id === selecionado}
										className="crm-owned-contact"
										onClick={() => setSelecionado(p.id)}
									>
										<span className="crm-owned-avatar" aria-hidden="true">
											{p.nome
												.trim()
												.split(/\s+/)
												.map((n) => n[0])
												.slice(0, 2)
												.join("")}
										</span>
										<span>
											<strong>{p.nome}</strong>
											<small>
												{count} de {p.imoveis.length} imóveis próprios
											</small>
										</span>
									</button>
								);
							})}
					</div>
					{owner && regra ? (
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
										setRegras((a) =>
											a.map((r) => (r.contato_id === owner.id ? { ...r, adicionado: false } : r)),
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
									onChange={(e) => alterar(e.target.checked, [])}
								/>
								Todos os imóveis
							</label>
							<p className="crm-muted">
								Selecionar todos inclui também os futuros imóveis deste contato.
							</p>
							<div className="crm-owned-units">
								{owner.imoveis.map((i) => (
									<div className="crm-owned-unit" key={i.id}>
										{i.foto ? (
											<Image
												src={i.foto}
												alt="Foto principal do imóvel"
												width={120}
												height={90}
												unoptimized
											/>
										) : (
											<span className="crm-owned-no-photo">Sem foto</span>
										)}
										<div className="crm-owned-unit-info">
											<strong>{i.endereco || "Imóvel sem endereço"}</strong>
											<small>
												{i.inquilinos.length
													? `Inquilino: ${i.inquilinos.join("; ")}`
													: "Sem inquilino vinculado"}
											</small>
										</div>
										<label className="crm-private-switch">
											<input
												type="checkbox"
												aria-label={i.endereco || "Imóvel sem endereço"}
												checked={regra.todos || regra.imoveis.includes(i.id)}
												onChange={(e) => {
													const ids = regra.todos ? owner.imoveis.map((p) => p.id) : regra.imoveis;
													alterar(
														false,
														e.target.checked
															? [...new Set([...ids, i.id])]
															: ids.filter((id) => id !== i.id),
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
					) : (
						<div className="crm-sheet crm-owned-empty">Nenhum contato selecionado</div>
					)}
				</div>
			</fieldset>
		</section>
	);
}
