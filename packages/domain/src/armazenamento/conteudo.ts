// Conferência do conteúdo enviado e preparo das fotos antes de guardá-las.

/** Tamanho máximo de uma imagem enviada. */
export const LIMITE_FOTO = 10 * 1024 * 1024;

/** Lado maior de uma foto guardada, em pixels. */
const LADO_MAXIMO = 2560;

/** Tamanho a partir do qual uma foto é recodificada. */
const TAMANHO_MAXIMO = 1.5 * 1024 * 1024;

/** Qualidade do JPEG gerado. */
const QUALIDADE_JPEG = 82;

/** Tipos de imagem aceitos. */
export type TipoImagem = "image/jpeg" | "image/png" | "image/webp";

const ASSINATURA_PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * Tipo da imagem quando o conteúdo bate com o tipo declarado e cabe no limite.
 *
 * @param conteudo - Bytes recebidos.
 * @param mime - Tipo MIME declarado.
 *
 * @returns O tipo, ou `null` para conteúdo inválido, divergente ou grande demais.
 */
export function tipoDaImagem(conteudo: unknown, mime: string): TipoImagem | null {
	if (!(conteudo instanceof Uint8Array) || !conteudo.length || conteudo.length > LIMITE_FOTO)
		return null;
	const bytes = Buffer.from(conteudo.buffer, conteudo.byteOffset, conteudo.length);
	if (
		mime === "image/jpeg" &&
		bytes.length > 4 &&
		bytes[0] === 255 &&
		bytes[1] === 216 &&
		bytes[2] === 255 &&
		bytes.at(-2) === 255 &&
		bytes.at(-1) === 217
	)
		return "image/jpeg";
	if (
		mime === "image/png" &&
		bytes.length >= 33 &&
		bytes.subarray(0, 8).equals(ASSINATURA_PNG) &&
		bytes.toString("ascii", 12, 16) === "IHDR"
	)
		return "image/png";
	if (
		mime === "image/webp" &&
		bytes.length >= 20 &&
		bytes.toString("ascii", 0, 4) === "RIFF" &&
		bytes.toString("ascii", 8, 12) === "WEBP" &&
		bytes.readUInt32LE(4) + 8 === bytes.length
	)
		return "image/webp";
	return null;
}

/**
 * Extensão da imagem quando o conteúdo bate com o tipo declarado.
 *
 * @param conteudo - Bytes recebidos.
 * @param mime - Tipo MIME declarado.
 *
 * @returns `jpg`, `png` ou `webp`, ou `null`.
 */
export function extensaoImagem(conteudo: unknown, mime: string): "jpg" | "png" | "webp" | null {
	const tipo = tipoDaImagem(conteudo, mime);
	if (tipo === "image/jpeg") return "jpg";
	if (tipo === "image/png") return "png";
	if (tipo === "image/webp") return "webp";
	return null;
}

/**
 * Se o conteúdo é um documento aceito: PDF íntegro (cabeçalho `%PDF-` e marcador final) ou
 * imagem cujo conteúdo bate com o tipo declarado, até o limite de bytes. O tipo declarado não
 * basta: a assinatura dos bytes é conferida.
 *
 * @param conteudo - Bytes recebidos.
 * @param mime - Tipo MIME declarado.
 * @param limite - Tamanho máximo em bytes.
 *
 * @returns Verdadeiro para PDF, JPEG, PNG ou WebP válidos dentro do limite.
 */
export function documentoValido(
	conteudo: unknown,
	mime: string,
	limite: number,
): conteudo is Uint8Array {
	if (!(conteudo instanceof Uint8Array) || conteudo.length > limite) return false;
	if (mime !== "application/pdf") return tipoDaImagem(conteudo, mime) !== null;
	const bytes = Buffer.from(conteudo.buffer, conteudo.byteOffset, conteudo.length);
	return (
		bytes.length >= 12 &&
		bytes.subarray(0, 5).toString() === "%PDF-" &&
		bytes.subarray(-1024).toString().includes("%%EOF")
	);
}

/**
 * Foto pronta para guardar. Acima de 2560 px ou de 1,5 MB vira JPEG de qualidade 82, com no
 * máximo 2560 px no lado maior e sem metadados; abaixo disso fica como veio.
 *
 * @param bytes - Imagem já conferida por `tipoDaImagem`.
 * @param tipo - Tipo da imagem.
 *
 * @returns Os bytes e o tipo a guardar.
 */
export async function prepararFoto(
	bytes: Uint8Array,
	tipo: TipoImagem,
): Promise<{ bytes: Uint8Array; tipo: TipoImagem }> {
	const { width: largura, height: altura } = await new Bun.Image(bytes).metadata();
	if (bytes.length <= TAMANHO_MAXIMO && Math.max(largura, altura) <= LADO_MAXIMO)
		return { bytes, tipo };
	const jpeg = await new Bun.Image(bytes)
		.resize(LADO_MAXIMO, LADO_MAXIMO, { fit: "inside", withoutEnlargement: true })
		.jpeg({ quality: QUALIDADE_JPEG })
		.bytes();
	return { bytes: jpeg, tipo: "image/jpeg" };
}
