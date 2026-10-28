"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Catalog URL with the filters the user last used, or the catalog root.
 *
 * @returns The catalog path to go back to.
 */
export function retornoCatalogo() {
	try {
		const value = sessionStorage.getItem("crm-catalogo-retorno");
		return value?.startsWith("/?") ? value : "/";
	} catch {
		return "/";
	}
}

/**
 * Back link to the catalog that restores the last filters.
 *
 * @returns The rendered element.
 */
export default function VoltarImoveis() {
	const router = useRouter();
	return (
		<Link
			className="crm-secondary crm-back-button"
			href="/"
			onClick={(evento) => {
				if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
				evento.preventDefault();
				router.push(retornoCatalogo());
			}}
		>
			← Voltar aos imóveis
		</Link>
	);
}
