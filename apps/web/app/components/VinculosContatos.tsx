"use client";

import { useState } from "react";

import ContatoEditor from "./ContatoEditor";

import type { Contato, ContatoOpcao } from "@/lib/tipos";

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
	const normal = (texto: string) =>
		texto
			.normalize("NFD")
			.replaceAll(/[\u0300-\u036f]/g, "")
			.toLowerCase();
	const resultados =
		busca.trim() ?
			contatos
				.filter(
					(contato) =>
						!excluir.includes(contato.id) && normal(contato.nome).includes(normal(busca.trim())),
				)
				.slice(0, 12)
		:	[];
	return (
		<div className="crm-contact-search">
			<label className="crm-field">
				<span>{titulo}</span>
				<input
					type="search"
					value={busca}
					placeholder="Pesquisar contato pelo nome"
					onChange={(evento) => setBusca(evento.target.value)}
				/>
			</label>
			{busca.trim() && (
				<ul aria-label={`Resultados: ${titulo}`}>
					{resultados.map((contato) => (
						<li key={contato.id}>
							<button
								type="button"
								onClick={() => {
									escolher(contato);
									setBusca("");
								}}
							>
								{contato.nome}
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
	ids.map((id, posicao) => ({
		id,
		percentual: (Math.floor(10000 / ids.length) + (posicao < 10000 % ids.length ? 1 : 0)) / 100,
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
		contatos.find((contato) => contato.id === id)?.nome || "Contato vinculado";
	const editar = (id?: string | null) => {
		const contato = contatos.find((item) => item.id === id);
		if (contato) setEditor({ ...contato });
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
						onSalvar={(salvo) => {
							// A gravação não muda o cônjuge: um contato novo não tem, um editado mantém o seu.
							setContatos((atual) => [
								...atual.filter((item) => item.id !== salvo.id),
								{
									...salvo,
									possui_conjuge: atual.some((item) => item.id === salvo.id && item.possui_conjuge),
								},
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
					excluir={proprietarios.map((proprietario) => proprietario.id)}
					escolher={(contato) =>
						alterarProprietarios(
							dividir([...proprietarios.map((proprietario) => proprietario.id), contato.id]),
						)
					}
				/>
				{proprietarios.map((proprietario) => (
					<div className="crm-contact-item" key={proprietario.id}>
						<button
							type="button"
							className="crm-contact-name"
							onClick={() => editar(proprietario.id)}
						>
							{nome(proprietario.id)} ✎
						</button>
						<label>
							<span>Participação %</span>
							<input
								aria-label={`Participação de ${nome(proprietario.id)}`}
								type="number"
								min="0.01"
								max="100"
								step="0.01"
								value={proprietario.percentual ?? ""}
								onChange={(evento) =>
									alterarProprietarios(
										proprietarios.map((item) =>
											item.id === proprietario.id ?
												{
													...item,
													percentual:
														evento.target.value === "" ? null : Number(evento.target.value),
												}
											:	item,
										),
									)
								}
							/>
						</label>
						<button
							type="button"
							aria-label={`Remover vínculo de ${nome(proprietario.id)}`}
							onClick={() =>
								alterarProprietarios(
									dividir(
										proprietarios
											.filter((item) => item.id !== proprietario.id)
											.map((item) => item.id),
									),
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
							.reduce((soma, proprietario) => soma + Number(proprietario.percentual || 0), 0)
							.toLocaleString("pt-BR")}
						% · deve somar 100%
					</small>
				)}
			</div>
			<div>
				<Pesquisa
					titulo="Captador"
					contatos={contatos}
					escolher={(contato) => extra("captador_contato_id", contato.id)}
				/>
				{dados.captador_contato_id ?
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
				:	legados.captador &&
					dados.captador_contato_id === undefined && (
						<p className="crm-muted">
							Cadastro anterior: {legados.captador}. Selecione um contato para substituir.
						</p>
					)
				}
			</div>
			<div>
				<Pesquisa
					titulo="Corretores responsáveis"
					contatos={contatos}
					excluir={corretores}
					escolher={(contato) => extra("corretores", [...corretores, contato.id])}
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
									corretores.filter((item) => item !== id),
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
