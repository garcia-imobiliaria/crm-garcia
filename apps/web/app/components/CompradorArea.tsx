"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

import ContatoEditor from "./ContatoEditor";
import SeletorBusca from "./SeletorBusca";

/** Seleção e cadastro de comprador sem abandonar os dados da negociação. */
export default function CompradorArea({
	label,
	valor,
	contatos,
	selecionar,
	adicionar,
}: {
	label: string;
	valor: string;
	contatos: { id: string; nome: string }[];
	selecionar: (id: string) => void;
	adicionar: (contato: { id: string; nome: string }) => void;
}) {
	const [criando, criar] = useState(false);
	return (
		<div className="crm-comprador-campo">
			<SeletorBusca
				label={label}
				valor={valor}
				opcoes={contatos.map((item) => ({ value: item.id, label: item.nome }))}
				onChange={selecionar}
			/>
			<button
				type="button"
				className="crm-comprador-adicionar"
				aria-label={
					label === "Comprador" ? "Adicionar comprador" : `Adicionar ${label.toLowerCase()}`
				}
				title="Cadastrar comprador"
				onClick={() => criar(true)}
			>
				+
			</button>
			{criando &&
				createPortal(
					<dialog
						className="crm-comprador-dialogo"
						aria-label="Novo comprador"
						ref={(elemento) => {
							if (elemento && !elemento.open) elemento.showModal();
						}}
						onCancel={() => criar(false)}
					>
						<ContatoEditor
							compacto
							onCancelar={() => criar(false)}
							onSalvar={(contato) => {
								adicionar(contato);
								selecionar(contato.id);
								criar(false);
							}}
						/>
					</dialog>,
					document.body,
				)}
		</div>
	);
}
