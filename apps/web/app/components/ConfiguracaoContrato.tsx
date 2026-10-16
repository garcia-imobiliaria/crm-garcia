"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { agreementSettingsResponse, LEASE_INDEXES } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import { mensagemDeErro } from "./tipos";

import type { AgreementSettings, AgreementSettingsData } from "@crm/shared";

type CampoNumero = "prazo_meses" | "multa_atraso" | "juros_mensal" | "multa_rescisao";
type CampoClausula = "clausula_fiador" | "clausula_seguro" | "clausula_caucao";

const NUMEROS: [CampoNumero, string][] = [
	["prazo_meses", "Prazo em meses"],
	["multa_atraso", "Multa por atraso (%)"],
	["juros_mensal", "Juros ao mês (%)"],
	["multa_rescisao", "Multa rescisória (quantidade de aluguéis)"],
];
const CLAUSULAS: [CampoClausula, string][] = [
	["clausula_fiador", "Fiador"],
	["clausula_seguro", "Seguro-fiança"],
	["clausula_caucao", "Caução"],
];

/**
 * Default terms and guarantee clauses of the rental contracts. Saved versions of contracts keep
 * the terms they used; only new contracts take the new defaults.
 *
 * @param props - Component props.
 * @param props.inicial - Current settings and their version.
 * @param props.modalidade - Modality to return to after saving.
 *
 * @returns The rendered element.
 */
export default function ConfiguracaoContrato({
	inicial,
	modalidade,
}: {
	inicial: AgreementSettings;
	modalidade?: string | undefined;
}) {
	const router = useRouter();
	const [d, setD] = useState<AgreementSettingsData>(inicial.dados),
		[versao, setVersao] = useState(inicial.versao),
		[erro, setErro] = useState(""),
		[msg, setMsg] = useState(""),
		[busy, setBusy] = useState(false);
	const voltar = `/contratos${modalidade && ["venda", "locacao", "temporada"].includes(modalidade) ? `?modalidade=${modalidade}` : ""}`;
	async function salvar() {
		setBusy(true);
		setErro("");
		try {
			const r = await enviarApi("/contratos/configuracao", agreementSettingsResponse, {
				method: "PUT",
				body: { dados: d, versao },
			});
			if (r) setVersao(r.dados.versao);
			setMsg("Configuração salva. Os contratos existentes mantêm os padrões de suas versões.");
			router.push(voltar);
			router.refresh();
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			<Link className="crm-secondary" href={voltar}>
				← Voltar aos contratos
			</Link>
			<h1 className="text-2xl font-bold mt-4 mb-6">Configuração padrão</h1>
			{erro && (
				<p role="alert" className="crm-error-banner">
					{erro}
				</p>
			)}
			{msg && (
				<p role="status" className="crm-notice">
					{msg}
				</p>
			)}
			<div className="crm-property-form">
				<section className="crm-form-card">
					<h2>Prazos e valores padrão</h2>
					<p className="crm-muted">
						Aplicados aos novos contratos. Preencha multa e juros conforme as condições adotadas
						pela imobiliária.
					</p>
					<div className="crm-form-grid">
						<label className="crm-field">
							Índice de reajuste
							<select
								value={d.indice_reajuste}
								onChange={(e) => {
									const v = LEASE_INDEXES.find((i) => i === e.target.value);
									if (v) setD((a) => ({ ...a, indice_reajuste: v }));
								}}
							>
								{LEASE_INDEXES.map((v) => (
									<option key={v}>{v}</option>
								))}
							</select>
						</label>
						{NUMEROS.map(([k, n]) => (
							<label className="crm-field" key={k}>
								{n}
								<input
									type="number"
									min="0"
									step={k === "prazo_meses" ? "1" : "0.01"}
									value={d[k]}
									onChange={(e) => {
										const v = e.target.value;
										setD((a) => ({ ...a, [k]: k === "prazo_meses" ? Number(v) : v }));
										setMsg("");
									}}
								/>
							</label>
						))}
					</div>
				</section>
				<section className="crm-form-card">
					<h2>Cláusulas de garantia</h2>
					<p className="crm-muted">
						A garantia selecionada no cadastro determina a cláusula usada. Campos disponíveis:{" "}
						{"{garantia_valor}"}, {"{garantia_descricao}"} e {"{fiadores}"}.
					</p>
					{CLAUSULAS.map(([k, n]) => (
						<label className="crm-field crm-contract-clause" key={k}>
							{n}
							<textarea
								rows={6}
								maxLength={10000}
								value={d[k]}
								onChange={(e) => {
									setD((a) => ({ ...a, [k]: e.target.value }));
									setMsg("");
								}}
							/>
						</label>
					))}
				</section>
				<footer className="crm-form-save">
					<span>Alterações passam a valer nos próximos contratos.</span>
					<button disabled={busy} className="crm-primary" onClick={() => void salvar()}>
						{busy ? "Salvando…" : "Salvar configuração"}
					</button>
				</footer>
			</div>
		</>
	);
}
