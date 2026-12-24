import { lerPaginaCatalogo } from "./catalogo";

import type { FichaArea } from "@crm/shared";

import type { PaginaCatalogo } from "./catalogo";
import type { Imovel } from "./tipos";

/** Inclui apenas pontos dentro do contorno, sem a tolerância usada para cadastrar vínculos. */
export function dentroArea(area: FichaArea, imovel: Pick<Imovel, "latitude" | "longitude">) {
	if (imovel.latitude == null || imovel.longitude == null) return false;
	const longitude = Number(imovel.longitude),
		latitude = Number(imovel.latitude);
	let dentro = false;
	let anterior = area.pontos.at(-1);
	if (!anterior) return false;
	for (const atual of area.pontos) {
		const [oeste, sul] = anterior,
			[leste, norte] = atual;
		const cruzamento = (longitude - oeste) * (norte - sul) - (latitude - sul) * (leste - oeste);
		if (
			Math.abs(cruzamento) < 1e-12 &&
			longitude >= Math.min(oeste, leste) &&
			longitude <= Math.max(oeste, leste) &&
			latitude >= Math.min(sul, norte) &&
			latitude <= Math.max(sul, norte)
		)
			return true;
		if (sul > latitude !== norte > latitude && cruzamento / (norte - sul) < 0) dentro = !dentro;
		anterior = atual;
	}
	return dentro;
}

/** Consulta todas as páginas autorizadas, incluindo estoque atual quando pedido no Arquivo. */
export async function carregarAcervo(
	endpoint: string,
	filtros: string,
	signal: AbortSignal,
	atuais = false,
) {
	const itens: (PaginaCatalogo["dados"][number] & { registro_atual: boolean })[] = [];
	for (const origem of [
		endpoint,
		...(atuais && endpoint === "/api/arquivo" ? ["/api/imoveis"] : []),
	]) {
		const parametros = new URLSearchParams(filtros);
		parametros.set("limit", "100");
		if (origem !== endpoint) {
			parametros.set("status", "disponivel");
			for (const campo of ["periodo", "data_inicio", "data_fim"]) parametros.delete(campo);
		}
		let pagina = 1;
		let total: number;
		do {
			parametros.set("page", String(pagina));
			const resposta = await fetch(`${origem}?${parametros}`, { signal });
			const dados = await lerPaginaCatalogo(resposta, "Não foi possível carregar os imóveis.");
			signal.throwIfAborted();
			total = dados.total_paginas;
			itens.push(
				...dados.dados.map((item) => ({ ...item, registro_atual: origem === "/api/imoveis" })),
			);
			pagina++;
		} while (pagina <= total);
	}
	return itens;
}
