import { rotuloDoTipo } from "@/lib/apresentacao-imovel";

/** O que a prévia do link diz do imóvel. */
interface ImovelDaPrevia {
	tipo_imovel: string;
	quartos?: number | null;
	bairro?: string | null;
	cidade?: string | null;
}

/**
 * Descrição da prévia do link de um imóvel. Não leva o preço: uma prévia já enviada continua com
 * o valor antigo.
 *
 * @param imovel - Tipo, quartos, bairro e cidade.
 * @param imovel.tipo_imovel - Tipo como está guardado.
 * @param imovel.quartos - Número de quartos.
 * @param imovel.bairro - Bairro.
 * @param imovel.cidade - Cidade.
 *
 * @returns A frase, sem as partes que o cadastro não informa.
 */
export function descricaoDaPrevia({ tipo_imovel, quartos, bairro, cidade }: ImovelDaPrevia) {
	const comodos = quartos ? ` com ${String(quartos)} ${quartos === 1 ? "quarto" : "quartos"}` : "";
	const lugar = [bairro, cidade].filter(Boolean).join(", ");
	return `${rotuloDoTipo(tipo_imovel)}${comodos}${lugar && ` em ${lugar}`}. Conheça os detalhes e fale com a Garcia.`;
}
