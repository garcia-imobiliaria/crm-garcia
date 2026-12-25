"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { acknowledgement } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { confirmacaoFechamento } from "@/lib/avisos";

import { mensagemDeErro } from "./tipos";

import type { SubmitEvent } from "react";

import type { Imovel } from "@/lib/tipos";

/**
 * Registro do negócio fechado (venda ou locação) na ficha do imóvel, só para a gestão.
 *
 * A ficha remonta este componente quando o status muda, então a confirmação não pode viver no
 * estado dele: a modalidade registrada vai para a URL (`?fechamento=venda`) e a confirmação por
 * escrito aparece enquanto o status do imóvel a comprovar, inclusive depois de recarregar.
 *
 * @param props - Propriedades do componente.
 * @param props.imovel - Imóvel da ficha.
 * @param props.onRefresh - Recarrega a ficha depois do registro.
 *
 * @returns O botão, o formulário e a confirmação do fechamento.
 */
export default function RegistrarFechamento({
	imovel,
	onRefresh,
}: {
	imovel: Imovel;
	onRefresh: () => Promise<void>;
}) {
	const [aberto, setAberto] = useState(false),
		[modalidade, setModalidade] = useState(
			imovel.finalidade
				?.split("_")
				.find((modalidade) => ["venda", "aluguel"].includes(modalidade)) || "venda",
		);
	const [data, setData] = useState(""),
		[valor, setValor] = useState(""),
		[comissao, setComissao] = useState(""),
		[ocupado, setOcupado] = useState(false),
		[erro, setErro] = useState(""),
		[concluido, setConcluido] = useState(false);
	const confirmacao = confirmacaoFechamento(useSearchParams().get("fechamento"), imovel.status);
	const disponivel =
		(imovel.status === "disponivel" || imovel.status === "reservado") && imovel.ativo !== false;
	async function salvar(evento: SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		setOcupado(true);
		setErro("");
		try {
			await enviarApi(`/imoveis/${imovel.id}/fechamento`, acknowledgement, {
				body: {
					modalidade,
					data_evento: data,
					valor: Number(valor.replaceAll(".", "").replace(",", ".")),
					comissao: comissao === "" ? null : Number(comissao.replaceAll(".", "").replace(",", ".")),
					atualizado_em: imovel.atualizado_em,
				},
			});
			setConcluido(true);
			setAberto(false);
			const endereco = new URL(window.location.href);
			endereco.searchParams.set("fechamento", modalidade);
			window.history.replaceState(null, "", endereco);
			try {
				await onRefresh();
			} catch {
				setErro("Fechamento salvo. Recarregue a página para ver os dados atualizados.");
			}
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setOcupado(false);
		}
	}
	return (
		<div className="crm-closing">
			{confirmacao && <p role="status">✓ {confirmacao}</p>}
			{disponivel && !concluido && (
				<button className="crm-secondary" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
					Registrar fechamento {aberto ? "⌃" : "⌄"}
				</button>
			)}
			{aberto && disponivel && (
				<form onSubmit={salvar} className="crm-closing-form">
					<h3>Confirmar negócio fechado</h3>
					<p>
						Confirme os dados efetivos. O histórico será salvo no Arquivo e a divulgação local será
						desativada.
					</p>
					<label className="crm-field">
						<span>Modalidade</span>
						<select
							value={modalidade}
							disabled={ocupado}
							onChange={(evento) => setModalidade(evento.target.value)}
						>
							{imovel.finalidade
								?.split("_")
								.filter((modalidade) => ["venda", "aluguel"].includes(modalidade))
								.map((modalidade) => (
									<option key={modalidade} value={modalidade}>
										{modalidade === "venda" ? "Venda" : "Locação"}
									</option>
								))}
						</select>
					</label>
					<label className="crm-field">
						<span>Data do fechamento</span>
						<input
							type="date"
							required
							value={data}
							disabled={ocupado}
							onChange={(evento) => setData(evento.target.value)}
						/>
					</label>
					<label className="crm-field">
						<span>
							{modalidade === "venda" ? "Valor efetivo da venda" : "Aluguel mensal acordado"} (R$)
						</span>
						<input
							inputMode="numeric"
							required
							maxLength={20}
							placeholder="0,00"
							value={valor}
							disabled={ocupado}
							onChange={(evento) => {
								const digitos = evento.target.value.replaceAll(/\D/g, "");
								setValor(
									digitos ?
										(Number(digitos) / 100).toLocaleString("pt-BR", {
											minimumFractionDigits: 2,
											maximumFractionDigits: 2,
										})
									:	"",
								);
							}}
						/>
					</label>
					<label className="crm-field">
						<span>Comissão acordada (R$, opcional)</span>
						<input
							inputMode="numeric"
							value={comissao}
							disabled={ocupado}
							maxLength={20}
							onChange={(evento) => {
								const digitos = evento.target.value.replaceAll(/\D/g, "");
								setComissao(
									digitos ?
										(Number(digitos) / 100).toLocaleString("pt-BR", {
											minimumFractionDigits: 2,
											maximumFractionDigits: 2,
										})
									:	"",
								);
							}}
						/>
					</label>
					<small>
						O preço anunciado será preservado. A retirada dos portais deve ser feita manualmente
						enquanto a integração estiver pendente.
					</small>
					<button className="crm-primary" disabled={ocupado}>
						{ocupado ? "Registrando…" : "Confirmar fechamento"}
					</button>
					<button
						type="button"
						className="crm-text-button"
						disabled={ocupado}
						onClick={() => setAberto(false)}
					>
						Cancelar
					</button>
				</form>
			)}
			{erro && <p role="alert">{erro}</p>}
		</div>
	);
}
