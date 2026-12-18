"use client";

import { useEffect, useId, useRef, useState } from "react";

import type { ReactNode } from "react";

/** Option of the picker. */
export interface OpcaoBusca {
	value: string;
	label: string;
	icone?: ReactNode;
}

const normalizar = (texto: string) => texto.normalize("NFD").replaceAll(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Picker with a search box for long lists (countries, banks). Opens a popup with a combobox that
 * filters the options ignoring accents; arrows move, Enter chooses and Escape closes.
 *
 * @param props - Component props.
 * @param props.label - Accessible name of the button and the search box.
 * @param props.valor - Selected value.
 * @param props.opcoes - Options to choose from.
 * @param props.onChange - Receives the chosen value.
 * @param props.compacto - Compact button (only the icon), without the visible label.
 * @param props.icone - Content of the compact button.
 * @param props.placeholder - Placeholder of the search box.
 * @param props.aceitarNovo - Offers the typed text as an option when no option matches it.
 *
 * @returns The rendered element.
 */
export default function SeletorBusca({
	label,
	valor,
	opcoes,
	onChange,
	compacto = false,
	icone,
	placeholder = "Pesquisar…",
	aceitarNovo = false,
}: {
	label: string;
	valor: string;
	opcoes: OpcaoBusca[];
	onChange: (valor: string) => void;
	compacto?: boolean;
	icone?: ReactNode;
	placeholder?: string;
	aceitarNovo?: boolean;
}) {
	const [aberto, setAberto] = useState(false),
		[busca, setBusca] = useState(""),
		[ativo, setAtivo] = useState(0);
	const root = useRef<HTMLDivElement>(null),
		id = useId();
	useEffect(() => {
		if (!aberto) return;
		const fechar = (evento: PointerEvent) => {
			if (evento.target instanceof Node && !root.current?.contains(evento.target)) setAberto(false);
		};
		document.addEventListener("pointerdown", fechar);
		return () => {
			document.removeEventListener("pointerdown", fechar);
		};
	}, [aberto]);
	const textoVisivel = opcoes.find((opcao) => opcao.value === valor)?.label || valor || "Selecione";
	const lista = opcoes.filter((opcao) => normalizar(opcao.label).includes(normalizar(busca)));
	const textoNovo = busca.trim();
	if (
		aceitarNovo &&
		textoNovo &&
		!opcoes.some((opcao) => normalizar(opcao.value) === normalizar(textoNovo))
	)
		lista.push({ value: textoNovo, label: `Usar "${textoNovo}"` });
	const escolher = (opcao: OpcaoBusca) => {
		onChange(opcao.value);
		setAberto(false);
		setBusca("");
		setAtivo(0);
	};
	return (
		<div
			ref={root}
			className={`crm-search-select ${compacto ? "crm-country-picker" : ""}`}
			onKeyDown={(evento) => {
				if (evento.key === "Escape") setAberto(false);
				if (evento.key === "ArrowDown") {
					evento.preventDefault();
					setAtivo((atual) => Math.min(atual + 1, lista.length - 1));
				}
				if (evento.key === "ArrowUp") {
					evento.preventDefault();
					setAtivo((atual) => Math.max(atual - 1, 0));
				}
				const escolhida = lista.at(ativo);
				if (evento.key === "Enter" && aberto && escolhida) {
					evento.preventDefault();
					escolher(escolhida);
				}
			}}
		>
			{!compacto && (
				<span className="crm-select-label" aria-hidden="true">
					{label}
				</span>
			)}
			<button
				type="button"
				aria-label={icone ? label : `${label}: ${textoVisivel}`}
				aria-expanded={aberto}
				aria-controls={id}
				aria-haspopup="listbox"
				onClick={() => {
					setAberto((atual) => !atual);
					setBusca("");
					setAtivo(0);
				}}
			>
				{icone ?? textoVisivel}
				<span aria-hidden="true">⌄</span>
			</button>
			{aberto && (
				<div className="crm-select-popup">
					<input
						autoFocus
						role="combobox"
						aria-label={`Pesquisar ${label}`}
						aria-autocomplete="list"
						aria-expanded="true"
						aria-controls={id}
						aria-activedescendant={lista[ativo] ? `${id}-${String(ativo)}` : undefined}
						value={busca}
						placeholder={placeholder}
						maxLength={aceitarNovo ? 200 : undefined}
						onChange={(evento) => {
							setBusca(evento.target.value);
							setAtivo(0);
						}}
					/>
					<ul role="listbox" id={id} aria-label={label}>
						{lista.map((opcao, posicao) => (
							<li
								role="option"
								aria-selected={posicao === ativo}
								id={`${id}-${String(posicao)}`}
								key={opcao.value}
								onClick={() => escolher(opcao)}
							>
								{opcao.icone}
								{opcao.label}
							</li>
						))}
					</ul>
					{!lista.length && <p>Nenhuma opção encontrada.</p>}
				</div>
			)}
		</div>
	);
}
