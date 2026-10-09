import "server-only";
import type { RespostaVitrine } from "@/lib/tipos";

/** Consulta a vitrine pública; sem argumentos lista os imóveis, com "/id" traz o detalhe. */
export async function buscarVitrine<T = RespostaVitrine>(caminho = ""): Promise<T | null> {
	const base = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");
	const r = await fetch(`${base}/publico/imoveis${caminho}`, {
		cache: "no-store",
		signal: AbortSignal.timeout(15000),
	});
	if (r.status === 404) return null;
	if (!r.ok)
		throw new Error(
			r.status === 400
				? "Confira os filtros informados."
				: "Não foi possível consultar os imóveis. Tente novamente.",
		);
	return r.json();
}
export const contato = (texto = "Olá! Gostaria de conversar sobre um imóvel da Garcia.") =>
	`https://wa.me/5583998965113?text=${encodeURIComponent(texto)}`;
export const moeda = (v?: number | string | null) =>
	Number(v).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
		maximumFractionDigits: 0,
	});
