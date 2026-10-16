"use client";

import { useEffect, useId, useRef, useState } from "react";

import type { ReactNode } from "react";

/** Option of the picker. */
export interface OpcaoBusca {
	value: string;
	label: string;
	icone?: ReactNode;
}

const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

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
}: {
	label: string;
	valor: string;
	opcoes: OpcaoBusca[];
	onChange: (valor: string) => void;
	compacto?: boolean;
	icone?: ReactNode;
	placeholder?: string;
}) {
	const [aberto, setAberto] = useState(false),
		[busca, setBusca] = useState(""),
		[ativo, setAtivo] = useState(0);
	const root = useRef<HTMLDivElement>(null),
		id = useId();
	useEffect(() => {
		if (!aberto) return;
		const fechar = (e: PointerEvent) => {
			if (e.target instanceof Node && !root.current?.contains(e.target)) setAberto(false);
		};
		document.addEventListener("pointerdown", fechar);
		return () => {
			document.removeEventListener("pointerdown", fechar);
		};
	}, [aberto]);
	const lista = opcoes.filter((o) => normalizar(o.label).includes(normalizar(busca)));
	const escolher = (o: OpcaoBusca) => {
		onChange(o.value);
		setAberto(false);
		setBusca("");
		setAtivo(0);
	};
	return (
		<div
			ref={root}
			className={`crm-search-select ${compacto ? "crm-country-picker" : ""}`}
			onKeyDown={(e) => {
				if (e.key === "Escape") setAberto(false);
				if (e.key === "ArrowDown") {
					e.preventDefault();
					setAtivo((a) => Math.min(a + 1, lista.length - 1));
				}
				if (e.key === "ArrowUp") {
					e.preventDefault();
					setAtivo((a) => Math.max(a - 1, 0));
				}
				const escolhida = lista.at(ativo);
				if (e.key === "Enter" && aberto && escolhida) {
					e.preventDefault();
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
				aria-label={label}
				aria-expanded={aberto}
				aria-controls={id}
				aria-haspopup="listbox"
				onClick={() => {
					setAberto((a) => !a);
					setBusca("");
					setAtivo(0);
				}}
			>
				{icone ?? (opcoes.find((o) => o.value === valor)?.label || valor || "Selecione")}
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
						onChange={(e) => {
							setBusca(e.target.value);
							setAtivo(0);
						}}
					/>
					<ul role="listbox" id={id} aria-label={label}>
						{lista.map((o, i) => (
							<li
								role="option"
								aria-selected={i === ativo}
								id={`${id}-${String(i)}`}
								key={o.value}
								onClick={() => escolher(o)}
							>
								{o.icone}
								{o.label}
							</li>
						))}
					</ul>
					{!lista.length && <p>Nenhuma opção encontrada.</p>}
				</div>
			)}
		</div>
	);
}
