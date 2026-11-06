import { medidasArea } from "./medidas-area";

import type { FichaArea } from "@crm/shared";

/** Conteúdo seguro do resumo usado nos mapas; dados nunca são interpretados como HTML. */
export function conteudoArea(item: FichaArea, fechar: () => void) {
	const caixa = document.createElement("div");
	caixa.className = "crm-balao-area";
	const cabecalho = document.createElement("header"),
		titulo = document.createElement("strong"),
		botao = document.createElement("button");
	titulo.textContent = item.nome;
	botao.type = "button";
	botao.textContent = "×";
	botao.setAttribute("aria-label", "Fechar resumo");
	botao.onclick = fechar;
	cabecalho.append(titulo, botao);
	caixa.append(cabecalho);
	const medidas = medidasArea(item.pontos),
		ficha = item.ficha ?? {},
		moeda = (valor: number) =>
			valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
	const donos = ficha.proprietario?.split(",").map((nome) => nome.trim()) ?? [];
	const nomes =
		donos.length > 1 ?
			donos
				.map((nome) => {
					const partes = nome.split(/\s+/);
					return partes.length > 1 ? `${partes[0]} ${partes.at(-1)}` : nome;
				})
				.join(", ")
		:	donos[0];
	for (const [rotulo, valor] of [
		["PROPRIETÁRIO", nomes],
		["CAPTADOR", ficha.captador],
		["VALOR", ficha.valor != null ? moeda(ficha.valor) : null],
		["ÁREA", `${medidas.area.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m²`],
		["m²", ficha.valor != null && medidas.area ? moeda(ficha.valor / medidas.area) : null],
	]) {
		const linha = document.createElement("p"),
			dado = document.createElement("strong");
		linha.append(`${rotulo ?? ""}: `);
		dado.textContent = valor || "Não informado";
		linha.append(dado);
		caixa.append(linha);
	}
	const descricao = document.createElement("div");
	descricao.className = "crm-balao-descricao";
	descricao.textContent = ficha.descricao || "Descrição não informada";
	caixa.append(descricao);
	return caixa;
}
