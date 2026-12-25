/** Regras do envio de fotos que o navegador aplica antes de falar com o servidor. */

/** Máximo de fotos na galeria de um imóvel. */
export const LIMITE_FOTOS = 60;

const TIPOS_ACEITOS = new Set(["image/jpeg", "image/png", "image/webp"]);
const TAMANHO_MAXIMO = 10 * 1024 * 1024;

/** Um arquivo que não entrou na galeria e por quê. */
export interface Recusa {
	nome: string;
	motivo: string;
}

/**
 * Por que o navegador não envia o arquivo, olhando só para ele.
 *
 * @param arquivo - Arquivo escolhido.
 *
 * @returns O motivo, ou `null` se o arquivo pode ser enviado.
 */
function motivoDaRecusa(arquivo: Pick<File, "type" | "size">): string | null {
	if (!TIPOS_ACEITOS.has(arquivo.type)) return "formato não aceito (use JPEG, PNG ou WebP).";
	if (!arquivo.size) return "arquivo vazio.";
	if (arquivo.size > TAMANHO_MAXIMO) return "passa de 10 MB.";
	return null;
}

/**
 * Separa os arquivos escolhidos entre os que vão para o servidor e os recusados, sem que um
 * recusado impeça os outros.
 *
 * @param arquivos - Arquivos na ordem em que foram escolhidos.
 * @param quantidadeAtual - Quantas fotos a galeria já tem.
 *
 * @returns Os aceitos e os recusados com o motivo.
 */
export function separarFotos<Arquivo extends Pick<File, "name" | "type" | "size">>(
	arquivos: Arquivo[],
	quantidadeAtual: number,
): { aceitas: Arquivo[]; recusadas: Recusa[] } {
	const vagas = Math.max(0, LIMITE_FOTOS - quantidadeAtual);
	const limite = `não coube: o limite é de ${String(LIMITE_FOTOS)} fotos por imóvel`;
	const semVaga =
		vagas ? `${limite} e só havia espaço para ${String(vagas)}.` : `${limite}, já alcançado.`;
	const aceitas: Arquivo[] = [];
	const recusadas: Recusa[] = [];
	for (const arquivo of arquivos) {
		const motivo = motivoDaRecusa(arquivo) ?? (aceitas.length >= vagas ? semVaga : null);
		if (motivo) recusadas.push({ nome: arquivo.name, motivo });
		else aceitas.push(arquivo);
	}
	return { aceitas, recusadas };
}

/**
 * Motivo de um envio que ficou sem resposta do servidor.
 *
 * @param falha - O que o `fetch` lançou.
 *
 * @returns A frase para a pessoa.
 */
export function motivoSemResposta(falha: unknown): string {
	return falha instanceof Error && falha.name === "TimeoutError" ?
			"o envio passou de 60 segundos."
		:	"a conexão com o servidor caiu.";
}
