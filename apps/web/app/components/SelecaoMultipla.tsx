"use client";

import Image from "next/image";

import SeletorBusca from "./SeletorBusca";

import type { ReactNode } from "react";

/** One selectable card, optionally mandatory. */
export interface ItemSelecao {
	id: string;
	nome: string;
	foto?: string | null;
	detalhe?: string;
	fixo?: boolean;
}

/** Search-and-add picker with removable selected cards. */
export default function SelecaoMultipla({
	titulo,
	itens,
	selecionados,
	alterar,
	ocupado = false,
	renderizar,
}: {
	titulo: string;
	itens: ItemSelecao[];
	selecionados: string[];
	alterar: (ids: string[]) => void;
	ocupado?: boolean;
	renderizar?: (item: ItemSelecao, remover: () => void) => ReactNode;
}) {
	const marcados = itens.filter((item) => selecionados.includes(item.id));
	const imagem = (item: ItemSelecao) =>
		item.foto ?
			<Image unoptimized src={item.foto} alt="" width={52} height={42} />
		:	<span className="crm-selecao-avatar" aria-hidden="true">
				{item.nome.slice(0, 1)}
			</span>;
	return (
		<fieldset disabled={ocupado} className="crm-selecao-multipla">
			<legend>{titulo}</legend>
			<div className="crm-selecao-escolhidos">
				{marcados.map((item) => (
					<div
						className={renderizar ? "crm-area-imovel-unificado" : "crm-selecao-item"}
						key={item.id}
					>
						{renderizar ?
							renderizar(item, () => alterar(selecionados.filter((id) => id !== item.id)))
						:	<>
								{imagem(item)}
								<span>
									<strong>{item.nome}</strong>
									{item.detalhe && <small>{item.detalhe}</small>}
								</span>
								{item.fixo ?
									<span className="crm-selecao-fixo">Obrigatório</span>
								:	<button
										type="button"
										aria-label={`Remover ${item.nome}`}
										onClick={() => alterar(selecionados.filter((id) => id !== item.id))}
									>
										×
									</button>
								}
							</>
						}
					</div>
				))}
			</div>
			<SeletorBusca
				label={`Adicionar · ${titulo}`}
				valor=""
				opcoes={itens
					.filter((item) => !selecionados.includes(item.id))
					.map((item) => ({ value: item.id, label: item.nome, icone: imagem(item) }))}
				onChange={(id) => alterar([...selecionados, id])}
				placeholder="Pesquisar pelo nome"
			/>
		</fieldset>
	);
}
