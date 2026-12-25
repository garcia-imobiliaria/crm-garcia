"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { agreementSettingsResponse, LEASE_INDEXES } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { indiceEscolhido } from "@/lib/contrato";
import { useAvisoDeSaida } from "@/lib/saida";

import ExplicacaoIndice from "./ExplicacaoIndice";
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
	const [dados, setDados] = useState<AgreementSettingsData>(inicial.dados),
		[versao, setVersao] = useState(inicial.versao),
		[erro, setErro] = useState(""),
		[mensagem, setMensagem] = useState(""),
		[salvo, setSalvo] = useState(false),
		[busy, setBusy] = useState(false);
	useAvisoDeSaida(!salvo && JSON.stringify(dados) !== JSON.stringify(inicial.dados));
	const voltar = `/contratos${modalidade && ["venda", "locacao", "temporada"].includes(modalidade) ? `?modalidade=${modalidade}` : ""}`;
	async function salvar() {
		setBusy(true);
		setErro("");
		try {
			const resposta = await enviarApi("/contratos/configuracao", agreementSettingsResponse, {
				method: "PUT",
				body: { dados, versao },
			});
			if (resposta) setVersao(resposta.dados.versao);
			setMensagem("Configuração salva. Os contratos existentes mantêm os padrões de suas versões.");
			// O botão segue desativado até a página trocar.
			setSalvo(true);
			router.push(voltar);
			router.refresh();
		} catch (falha) {
			setErro(mensagemDeErro(falha));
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
			{mensagem && (
				<p role="status" className="crm-notice">
					{mensagem}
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
						<div>
							<label className="crm-field">
								Índice de reajuste
								<select
									value={indiceEscolhido(dados.indice_reajuste)}
									aria-describedby="configuracao-explicacao-indice"
									onChange={(evento) => {
										const indice = LEASE_INDEXES.find((opcao) => opcao === evento.target.value);
										if (indice) setDados((atual) => ({ ...atual, indice_reajuste: indice }));
									}}
								>
									{!indiceEscolhido(dados.indice_reajuste) && <option value="">Selecione</option>}
									{LEASE_INDEXES.map((indice) => (
										<option key={indice}>{indice}</option>
									))}
								</select>
							</label>
							<ExplicacaoIndice
								id="configuracao-explicacao-indice"
								indice={dados.indice_reajuste}
							/>
						</div>
						{NUMEROS.map(([campo, rotulo]) => (
							<label className="crm-field" key={campo}>
								{rotulo}
								<input
									type="number"
									min="0"
									step={campo === "prazo_meses" ? "1" : "0.01"}
									value={dados[campo]}
									onChange={(evento) => {
										const valor = evento.target.value;
										setDados((atual) => ({
											...atual,
											[campo]: campo === "prazo_meses" ? Number(valor) : valor,
										}));
										setMensagem("");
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
					{CLAUSULAS.map(([campo, rotulo]) => (
						<label className="crm-field crm-contract-clause" key={campo}>
							{rotulo}
							<textarea
								rows={6}
								maxLength={10000}
								value={dados[campo]}
								onChange={(evento) => {
									setDados((atual) => ({ ...atual, [campo]: evento.target.value }));
									setMensagem("");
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
