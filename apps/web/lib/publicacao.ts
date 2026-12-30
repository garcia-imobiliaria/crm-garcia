import type { StatusImovel } from "@/lib/tipos";

/** Campos que decidem se o imóvel está no site. */
interface Publicacao {
	publicado_site?: boolean | null;
	ativo?: boolean | null;
	status?: StatusImovel | null;
}

/** Por que cada status fora da vitrine impede o envio; os demais status podem estar no site. */
const STATUS_FORA: Partial<Record<StatusImovel, string>> = {
	alugado: "alugado",
	vendido: "vendido",
	inativo: "inativo",
};

/**
 * O que impede o imóvel de aparecer no site. É a mesma regra da vitrine pública (`ELEGIVEL` em
 * `packages/domain/src/vitrine/repositorio.ts`): publicado, não inativo e disponível ou em
 * negociação.
 *
 * @param imovel - Campos de publicação do imóvel.
 * @param imovel.publicado_site - "Publicar no site".
 * @param imovel.ativo - Falso quando inativo.
 * @param imovel.status - Disponibilidade.
 *
 * @returns Uma frase por impedimento; vazio quando o imóvel está no site.
 */
export function motivosForaDoSite({ publicado_site, ativo, status }: Publicacao): string[] {
	const motivos: string[] = [];
	const impedimento = ativo === false ? "inativo" : status && STATUS_FORA[status];
	if (impedimento) motivos.push(`O imóvel está ${impedimento}.`);
	else if (!status) motivos.push("O imóvel não está disponível nem em negociação.");
	if (!publicado_site) motivos.push("“Publicar no site” está desligado.");
	return motivos;
}

/**
 * Se o imóvel aparece no site e pode ser enviado a um cliente.
 *
 * @param imovel - Campos de publicação do imóvel.
 *
 * @returns `true` quando a vitrine o mostra.
 */
export const estaNoSite = (imovel: Publicacao): boolean => motivosForaDoSite(imovel).length === 0;

/** Campos que decidem quais preços o site mostra. */
interface PrecosNoSite {
	/** Falso esconde todos os preços, antes de olhar cada um. */
	mostrar_valor_site?: boolean | null;
	dados_complementares?: {
		exibir_valor_venda?: boolean;
		exibir_valor_aluguel?: boolean;
	} | null;
}

type PrecoDoSite = "venda" | "aluguel";

/**
 * Se o site mostra o preço. É a mesma regra da vitrine pública (`publico` em
 * `packages/domain/src/vitrine/servico.ts`): o preço aparece, a não ser que alguém o esconda.
 *
 * @param imovel - Campos de preço do imóvel.
 * @param imovel.mostrar_valor_site - Falso esconde todos.
 * @param imovel.dados_complementares - A escolha de cada preço.
 * @param finalidade - De qual preço se trata.
 *
 * @returns `true` quando o preço aparece no site.
 */
export const precoNoSite = (
	{ mostrar_valor_site, dados_complementares }: PrecosNoSite,
	finalidade: PrecoDoSite,
): boolean =>
	mostrar_valor_site !== false && dados_complementares?.[`exibir_valor_${finalidade}`] !== false;

/**
 * O que gravar para mostrar ou esconder um preço, sem mudar o outro. Num imóvel que escondia
 * todos, mostrar um deles deixa o outro escondido por escolha própria.
 *
 * @param imovel - Campos de preço do imóvel.
 * @param finalidade - Preço a mudar.
 * @param mostrar - Se ele passa a aparecer no site.
 *
 * @returns Os campos a gravar.
 */
export function mudancaDePrecoNoSite(
	imovel: PrecosNoSite,
	finalidade: PrecoDoSite,
	mostrar: boolean,
): PrecosNoSite {
	const escolha = { [`exibir_valor_${finalidade}`]: mostrar };
	if (!mostrar || imovel.mostrar_valor_site !== false) return { dados_complementares: escolha };
	const outra = finalidade === "venda" ? "aluguel" : "venda";
	return {
		mostrar_valor_site: true,
		dados_complementares: { ...escolha, [`exibir_valor_${outra}`]: false },
	};
}
