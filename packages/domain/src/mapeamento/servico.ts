import { vendaArea } from "@crm/shared";

import { registrarFechamentoNaTransacao } from "../arquivo/servico";
import { emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import { concluirVenda, prepararVenda } from "./repositorio";

import type { Usuario } from "../comum/tipos";

/** Uma venda só é concluída se todos os imóveis puderem ser fechados. */
export async function negociar(usuario: Usuario, id: string, entrada: unknown) {
	if (!["administrador", "gerente"].includes(usuario.perfil))
		throw new ErroDominio("Somente a gestão pode registrar a venda.", 403);
	const validado = vendaArea.safeParse(entrada);
	if (!validado.success)
		throw new ErroDominio("Informe data válida, comprador e valores da venda.");
	const dados = validado.data;
	const hoje = new Intl.DateTimeFormat("en-CA", {
		timeZone: "America/Sao_Paulo",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(new Date());
	if (dados.data > hoje) throw new ErroDominio("A data da venda não pode ser futura.");
	const compradorDe = (item: (typeof dados.imoveis)[number]) =>
		dados.modo === "area" ? (dados.comprador ?? "") : (item.comprador ?? "");
	return emTransacao(async ({ banco, executor }) => {
		const ids = await prepararVenda(
			executor,
			usuario,
			id,
			dados.versao,
			dados.modo === "area" ? [dados.comprador ?? ""] : dados.imoveis.map(compradorDe),
		);
		if (JSON.stringify(ids) !== JSON.stringify(dados.imoveis.map((item) => item.id).sort()))
			throw new ErroDominio(
				"Confira os valores de todos os imóveis vinculados. A lista de vínculos pode ter mudado.",
				409,
			);
		const eventos = [];
		for (const item of [...dados.imoveis].sort((esquerda, direita) =>
			esquerda.id.localeCompare(direita.id),
		)) {
			const evento = await registrarFechamentoNaTransacao(banco, usuario, item.id, {
				modalidade: "venda",
				data_evento: dados.data,
				valor: item.valor,
				atualizado_em: item.atualizado_em,
			});
			eventos.push({ ...item, comprador: compradorDe(item), ...evento });
		}
		await concluirVenda(executor, usuario, id, {
			data: dados.data,
			modo: dados.modo,
			comprador: dados.comprador,
			imoveis: eventos,
			valor:
				dados.imoveis.length ?
					dados.imoveis.reduce((total, item) => total + Math.round(item.valor * 100), 0) / 100
				:	dados.valor,
		});
		return { sucesso: true };
	});
}
