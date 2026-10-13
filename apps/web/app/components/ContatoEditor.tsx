"use client";
import type { ContactSaved } from "@crm/shared";
import { useState } from "react";
import { enviarApi } from "@/lib/api-client";
import type { Contato } from "@/lib/tipos";
import { mensagemDeErro } from "./tipos";
import { contactWriteResponse } from "@crm/shared";

type ContatoEditavel = Partial<Omit<Contato, "papeis">> & {
	tipo_pessoa: "fisica" | "juridica";
	papeis: string[];
};
type CampoTexto = "nome" | "telefone" | "email" | "cpf" | "cnpj" | "rg";
export const papeisContato: Record<string, string> = {
	lead: "Lead",
	proprietario: "Proprietário",
	inquilino: "Inquilino",
	fiador: "Fiador",
	comprador: "Comprador",
	corretor: "Corretor",
	captador: "Captador",
	outro: "Outro",
};

/**
 * Create or edit form for a contact, with roles and documents.
 *
 * @param props - Component props.
 * @param props.inicial - Initial values; empty for a new contact.
 * @param props.compacto - Compact layout for use inside another form.
 * @param props.onSalvar - Called with the saved contact.
 * @param props.onCancelar - Called when the user cancels.
 *
 * @returns The rendered element.
 */
export default function ContatoEditor({
	inicial = {},
	compacto = false,
	onSalvar,
	onCancelar,
}: {
	inicial?: Partial<Contato>;
	compacto?: boolean;
	onSalvar: (contato: ContactSaved) => void;
	onCancelar: () => void;
}) {
	const [d, setD] = useState<ContatoEditavel>({
			...inicial,
			tipo_pessoa: inicial.tipo_pessoa || "fisica",
			papeis: inicial.papeis ?? [],
		}),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	const campo = (k: CampoTexto, n: string, t = "text", max = 160) => (
		<label className="crm-field" key={k}>
			<span>{n}</span>
			<input
				type={t}
				maxLength={max}
				value={String(d[k] ?? "")}
				onChange={(e) => setD((a) => ({ ...a, [k]: e.target.value }))}
			/>
		</label>
	);
	async function salvar() {
		setBusy(true);
		setErro("");
		try {
			const campos = [
				"nome",
				"telefone",
				"email",
				"tipo_pessoa",
				...(!compacto ? ["cpf", "cnpj", "rg", "papeis"] : []),
			];
			const fonte: Record<string, unknown> = d;
			const body = Object.fromEntries(campos.map((k) => [k, fonte[k] ?? null]));
			const r = await enviarApi(d.id ? `/contatos/${d.id}` : "/contatos", contactWriteResponse, {
				method: d.id ? "PUT" : "POST",
				body,
			});
			if (r?.dados) onSalvar(r.dados);
		} catch (e) {
			setErro(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="crm-inline-contact" aria-label={d.id ? "Editar contato" : "Novo contato"}>
			<h2>{d.id ? "Editar contato" : "Novo contato"}</h2>
			<div className="crm-form-grid">
				<label className="crm-field">
					<span>Pessoa</span>
					<select
						value={d.tipo_pessoa}
						onChange={(e) =>
							setD((a) => ({ ...a, tipo_pessoa: e.target.value as ContatoEditavel["tipo_pessoa"] }))
						}
					>
						<option value="fisica">Física</option>
						<option value="juridica">Jurídica</option>
					</select>
				</label>
				{campo("nome", "Nome")}
				{campo("telefone", "Telefone", "tel", 30)}
				{campo("email", "E-mail", "email", 150)}
			</div>
			{!compacto && (
				<>
					<div className="crm-form-grid">
						{d.tipo_pessoa === "fisica" ? (
							<>
								{campo("cpf", "CPF", "text", 20)}
								{campo("rg", "RG", "text", 30)}
							</>
						) : (
							campo("cnpj", "CNPJ", "text", 20)
						)}
					</div>
					<fieldset className="crm-contact-roles">
						<legend>Relação com a imobiliária</legend>
						{Object.entries(papeisContato).map(([k, n]) => (
							<label key={k}>
								<input
									type="checkbox"
									checked={d.papeis.includes(k)}
									onChange={(e) =>
										setD((a) => ({
											...a,
											papeis: e.target.checked ? [...a.papeis, k] : a.papeis.filter((p) => p !== k),
										}))
									}
								/>
								{n}
							</label>
						))}
					</fieldset>
					<p className="crm-muted">
						Vínculos com imóveis também identificam os papéis deste contato automaticamente.
					</p>
				</>
			)}
			{erro && (
				<p className="crm-notice" role="alert">
					{erro}
				</p>
			)}
			<div className="crm-contact-editor-actions">
				<button type="button" className="crm-primary" disabled={busy} onClick={salvar}>
					{busy ? "Salvando…" : "Salvar contato"}
				</button>
				<button type="button" className="crm-secondary" disabled={busy} onClick={onCancelar}>
					Cancelar
				</button>
			</div>
		</section>
	);
}
