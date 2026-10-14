"use client";
import { useState } from "react";
import type { Contato, ContatoOpcao } from "@/lib/tipos";
import ContatoEditor from "./ContatoEditor";
import type { DadosComplementaresForm, OpcoesVinculos, VinculoProprietario } from "./tipos";

function Pesquisa({
	titulo,
	contatos,
	escolher,
	excluir = [],
}: {
	titulo: string;
	contatos: ContatoOpcao[];
	escolher: (contato: ContatoOpcao) => void;
	excluir?: string[];
}) {
	const [busca, setBusca] = useState("");
	const normal = (s: string) =>
		s
			.normalize("NFD")
			.replace(/[\u0300-\u036f]/g, "")
			.toLowerCase();
	const resultados = busca.trim()
		? contatos
				.filter((c) => !excluir.includes(c.id) && normal(c.nome).includes(normal(busca.trim())))
				.slice(0, 12)
		: [];
	return (
		<div className="crm-contact-search">
			<label className="crm-field">
				<span>{titulo}</span>
				<input
					type="search"
					value={busca}
					placeholder="Pesquisar contato pelo nome"
					onChange={(e) => setBusca(e.target.value)}
				/>
			</label>
			{busca.trim() && (
				<ul aria-label={`Resultados: ${titulo}`}>
					{resultados.map((c) => (
						<li key={c.id}>
							<button
								type="button"
								onClick={() => {
									escolher(c);
									setBusca("");
								}}
							>
								{c.nome}
							</button>
						</li>
					))}
					{!resultados.length && <li>Nenhum contato encontrado.</li>}
				</ul>
			)}
		</div>
	);
}
const dividir = (ids: string[]) =>
	ids.map((id, n) => ({
		id,
		percentual: (Math.floor(10000 / ids.length) + (n < 10000 % ids.length ? 1 : 0)) / 100,
	}));

/**
 * Owner, broker and capturer links of the property form, with inline contact creation.
 *
 * @param props - Component props.
 * @param props.dados - Complementary data being edited.
 * @param props.extra - Sets a complementary field.
 * @param props.proprietarios - Owners linked to the property, with their shares.
 * @param props.alterarProprietarios - Replaces the owner list.
 * @param props.opcoes - Contacts offered.
 * @param props.legados - Broker and capturer from the old single-name fields.
 * @param props.legados.captador - Old capturer name.
 * @param props.legados.corretor - Old broker name.
 *
 * @returns The rendered element.
 */
export default function VinculosContatos({
	dados,
	extra,
	proprietarios,
	alterarProprietarios,
	opcoes,
	legados = {},
}: {
	dados: DadosComplementaresForm;
	extra: (campo: string, valor: unknown) => void;
	proprietarios: VinculoProprietario[];
	alterarProprietarios: (lista: VinculoProprietario[]) => void;
	opcoes: OpcoesVinculos;
	legados?: { captador?: string | null; corretor?: string | null };
}) {
	const [contatos, setContatos] = useState<ContatoOpcao[]>(opcoes.contatos ?? []),
		[editor, setEditor] = useState<Partial<Contato> | null>(null);
	const corretores = dados.corretores ?? [];
	const nome = (id?: string | null) =>
		contatos.find((c) => c.id === id)?.nome || "Contato vinculado";
	const editar = (id?: string | null) => {
		const c = contatos.find((x) => x.id === id);
		if (c) setEditor({ ...c });
	};
	return (
		<div className="crm-contact-links">
			<div className="crm-contact-editor">
				<button
					type="button"
					className="crm-text-button crm-new-contact"
					onClick={() => setEditor({ nome: "", telefone: "", email: "", tipo_pessoa: "fisica" })}
				>
					+ Novo contato
				</button>
				{editor && (
					<ContatoEditor
						key={editor.id || "novo"}
						compacto
						inicial={editor}
						onCancelar={() => setEditor(null)}
						onSalvar={(c) => {
							// A gravação não muda o cônjuge: um contato novo não tem, um editado mantém o seu.
							setContatos((a) => [
								...a.filter((x) => x.id !== c.id),
								{ ...c, possui_conjuge: a.some((x) => x.id === c.id && x.possui_conjuge) },
							]);
							setEditor(null);
						}}
					/>
				)}
			</div>
			<div className="crm-owner-links">
				<Pesquisa
					titulo="Proprietários"
					contatos={contatos}
					excluir={proprietarios.map((p) => p.id)}
					escolher={(c) => alterarProprietarios(dividir([...proprietarios.map((p) => p.id), c.id]))}
				/>
				{proprietarios.map((p) => (
					<div className="crm-contact-item" key={p.id}>
						<button type="button" className="crm-contact-name" onClick={() => editar(p.id)}>
							{nome(p.id)} ✎
						</button>
						<label>
							<span>Participação %</span>
							<input
								aria-label={`Participação de ${nome(p.id)}`}
								type="number"
								min="0.01"
								max="100"
								step="0.01"
								value={p.percentual ?? ""}
								onChange={(e) =>
									alterarProprietarios(
										proprietarios.map((x) =>
											x.id === p.id
												? {
														...x,
														percentual: e.target.value === "" ? null : Number(e.target.value),
													}
												: x,
										),
									)
								}
							/>
						</label>
						<button
							type="button"
							aria-label={`Remover vínculo de ${nome(p.id)}`}
							onClick={() =>
								alterarProprietarios(
									dividir(proprietarios.filter((x) => x.id !== p.id).map((x) => x.id)),
								)
							}
						>
							×
						</button>
					</div>
				))}
				{!!proprietarios.length && (
					<small>
						Total:{" "}
						{proprietarios
							.reduce((n, p) => n + Number(p.percentual || 0), 0)
							.toLocaleString("pt-BR")}
						% · deve somar 100%
					</small>
				)}
			</div>
			<div>
				<Pesquisa
					titulo="Captador"
					contatos={contatos}
					escolher={(c) => extra("captador_contato_id", c.id)}
				/>
				{dados.captador_contato_id ? (
					<div className="crm-contact-item">
						<button type="button" onClick={() => editar(dados.captador_contato_id)}>
							{nome(dados.captador_contato_id)} ✎
						</button>
						<button
							type="button"
							aria-label="Remover captador"
							onClick={() => extra("captador_contato_id", null)}
						>
							×
						</button>
					</div>
				) : (
					legados.captador &&
					dados.captador_contato_id === undefined && (
						<p className="crm-muted">
							Cadastro anterior: {legados.captador}. Selecione um contato para substituir.
						</p>
					)
				)}
			</div>
			<div>
				<Pesquisa
					titulo="Corretores responsáveis"
					contatos={contatos}
					excluir={corretores}
					escolher={(c) => extra("corretores", [...corretores, c.id])}
				/>
				{corretores.map((id) => (
					<div className="crm-contact-item" key={id}>
						<button type="button" onClick={() => editar(id)}>
							{nome(id)} ✎
						</button>
						<button
							type="button"
							aria-label={`Remover corretor ${nome(id)}`}
							onClick={() =>
								extra(
									"corretores",
									corretores.filter((x) => x !== id),
								)
							}
						>
							×
						</button>
					</div>
				))}
				{dados.corretores === undefined && legados.corretor && (
					<p className="crm-muted">
						Cadastro anterior: {legados.corretor}. Selecione um contato para substituir.
					</p>
				)}
			</div>
		</div>
	);
}
