"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { acknowledgement } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { podeSair } from "@/lib/saida";

/**
 * Logout button.
 *
 * @returns The rendered element.
 */
export default function Sair() {
	const router = useRouter();
	const [erro, setErro] = useState("");
	const [saindo, setSaindo] = useState(false);
	async function sair() {
		if (!podeSair()) return;
		setSaindo(true);
		try {
			await enviarApi("/logout", acknowledgement);
			localStorage.removeItem("token");
			sessionStorage.removeItem("crm-catalogo-retorno");
			localStorage.removeItem("usuario");
			router.replace("/login");
			router.refresh();
		} catch {
			setErro("Falha ao sair. Tente novamente.");
			setSaindo(false);
		}
	}
	return (
		<div>
			<button
				type="button"
				disabled={saindo}
				onClick={sair}
				className="text-sm underline disabled:opacity-50"
			>
				{saindo ? "Saindo…" : "Sair"}
			</button>
			{erro && <p role="alert">{erro}</p>}
		</div>
	);
}
