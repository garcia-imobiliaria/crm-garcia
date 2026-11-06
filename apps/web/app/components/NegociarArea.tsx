"use client";

import { useEffect, useState } from "react";

import { formOptions, propertyDetailResponse } from "@crm/shared";

import { equipeMapeamento, erroMapeamento, imoveisMapeamento } from "@/lib/mapeamento-client";

import SeletorBusca from "./SeletorBusca";

import type { FichaArea } from "@crm/shared";

/** Registra os valores efetivos da venda da área e de cada imóvel. */
export default function NegociarArea({ area }: { area: FichaArea }) {
	const [permitido, permitir] = useState(false),
		[aberto, abrir] = useState(false),
		[contatos, listar] = useState<{ id: string; nome: string }[]>([]),
		[itens, definir] = useState<
			{ id: string; nome: string; valor: string; atualizado_em: string }[]
		>([]),
		[comprador, selecionar] = useState(""),
		[data, alterarData] = useState(""),
		[erro, avisar] = useState(""),
		[ocupado, ocupar] = useState(false);
	useEffect(() => {
		const abort = new AbortController();
		async function carregar() {
			try {
				const resposta = await fetch("/api/mapeamento/equipe", { signal: abort.signal });
				if (!resposta.ok) return;
				const equipe = equipeMapeamento.parse(await resposta.json());
				const perfil = equipe.usuarios.find((item) => item.id === equipe.usuario)?.perfil;
				if (!abort.signal.aborted)
					permitir(area.editavel && ["administrador", "gerente"].includes(perfil ?? ""));
			} catch {
				/* O card permanece somente informativo. */
			}
		}
		void carregar();
		return () => abort.abort();
	}, [area.editavel]);
	async function preparar() {
		ocupar(true);
		avisar("");
		try {
			const [pessoas, resposta] = await Promise.all([
				fetch("/api/opcoes-cadastro"),
				fetch(`/api/mapeamento/${area.id}/imoveis`),
			]);
			if (!pessoas.ok || !resposta.ok)
				throw new Error("Não foi possível consultar os dados da venda.");
			listar(formOptions.parse(await pessoas.json()).contatos);
			const links = imoveisMapeamento
				.parse(await resposta.json())
				.dados.filter((item) => item.vinculado);
			if (!links.length) throw new Error("Vincule os imóveis antes de registrar a venda.");
			const detalhes = await Promise.all(
				links.map(async (item) => {
					const resposta = await fetch(`/api/imoveis/${item.id}`);
					if (!resposta.ok) throw new Error("Imóvel indisponível.");
					const ficha = propertyDetailResponse.parse(await resposta.json()).dados;
					return {
						id: item.id,
						nome: item.nome,
						valor: "",
						atualizado_em: ficha.atualizado_em ?? "",
					};
				}),
			);
			definir(detalhes);
			abrir(true);
		} catch (falha) {
			avisar(String(falha));
		} finally {
			ocupar(false);
		}
	}
	async function salvar(evento: React.SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		if (ocupado) return;
		ocupar(true);
		avisar("");
		try {
			const resposta = await fetch(`/api/mapeamento/${area.id}/venda`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					versao: area.versao,
					data,
					comprador,
					imoveis: itens.map((item) => ({
						...item,
						valor: Number(item.valor.replaceAll(/\D/g, "")) / 100,
					})),
				}),
			});
			if (!resposta.ok)
				throw new Error(await erroMapeamento(resposta, "Não foi possível registrar a venda."));
			location.assign(`/mapeamento?area=${area.id}`);
		} catch (falha) {
			avisar(String(falha));
		} finally {
			ocupar(false);
		}
	}
	return (
		<section className="crm-sheet">
			<h3>Negociação da área</h3>
			{area.negociada ?
				<p>Área vendida. Os fechamentos dos imóveis estão no Arquivo.</p>
			:	<>
					<p>
						{area.id ?
							"Disponível para negociação"
						:	"Selecione uma área para consultar a negociação."}
					</p>
					{permitido && !aberto && (
						<button className="crm-primary" disabled={ocupado} onClick={() => void preparar()}>
							Registrar venda da área
						</button>
					)}
					{aberto && (
						<form onSubmit={salvar}>
							<label className="crm-field">
								Data da venda
								<input
									type="date"
									required
									value={data}
									onChange={(evento) => alterarData(evento.target.value)}
								/>
							</label>
							<SeletorBusca
								label="Comprador"
								valor={comprador}
								opcoes={contatos.map((item) => ({ value: item.id, label: item.nome }))}
								onChange={selecionar}
							/>
							{itens.map((item) => (
								<label className="crm-field" key={item.id}>
									Valor da venda · {item.nome}
									<span className="crm-money-field">
										<span>R$</span>
										<input
											required
											inputMode="numeric"
											value={item.valor}
											onChange={(evento) => {
												const numero = Number(evento.target.value.replaceAll(/\D/g, "")) / 100;
												definir(
													itens.map((atual) =>
														atual.id === item.id ?
															{
																...atual,
																valor: numero.toLocaleString("pt-BR", {
																	minimumFractionDigits: 2,
																	maximumFractionDigits: 2,
																}),
															}
														:	atual,
													),
												);
											}}
										/>
									</span>
								</label>
							))}
							<p>Ao confirmar, todos os imóveis vinculados serão vendidos e enviados ao Arquivo.</p>
							<button type="submit" className="crm-primary" disabled={ocupado || !comprador}>
								Confirmar venda
							</button>{" "}
							<button type="button" onClick={() => abrir(false)} disabled={ocupado}>
								Cancelar
							</button>
						</form>
					)}
				</>
			}
			{erro && <p role="alert">{erro}</p>}
		</section>
	);
}
