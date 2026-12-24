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
