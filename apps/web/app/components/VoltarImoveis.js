"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
export function retornoCatalogo() {
	try {
		const value = sessionStorage.getItem("crm-catalogo-retorno");
		return value?.startsWith("/?") ? value : "/";
	} catch {
		return "/";
	}
}
export default function VoltarImoveis() {
	const router = useRouter();
	return (
		<Link
			className="crm-secondary crm-back-button"
			href="/"
			onClick={(e) => {
				if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
				e.preventDefault();
				router.push(retornoCatalogo());
			}}
		>
			← Voltar aos imóveis
		</Link>
	);
}
