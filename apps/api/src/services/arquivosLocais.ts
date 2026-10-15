import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const LIMITE_FOTO = 10 * 1024 * 1024;
const raiz = () =>
	path.resolve(process.env.UPLOAD_DIR || path.join(import.meta.dirname, "../../uploads"));
const nomeValido = (nome: string): boolean => /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(nome);

/** Extensão da imagem se o conteúdo bate com o tipo MIME declarado; `null` caso contrário. */
function extensaoImagem(buffer: unknown, mime: string): "jpg" | "png" | "webp" | null {
	if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > LIMITE_FOTO) return null;
	if (
		mime === "image/jpeg" &&
		buffer.length > 4 &&
		buffer[0] === 255 &&
		buffer[1] === 216 &&
		buffer[2] === 255 &&
		buffer.at(-2) === 255 &&
		buffer.at(-1) === 217
	)
		return "jpg";
	if (
		mime === "image/png" &&
		buffer.length >= 33 &&
		buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
		buffer.toString("ascii", 12, 16) === "IHDR"
	)
		return "png";
	if (
		mime === "image/webp" &&
		buffer.length >= 20 &&
		buffer.toString("ascii", 0, 4) === "RIFF" &&
		buffer.toString("ascii", 8, 12) === "WEBP" &&
		buffer.readUInt32LE(4) + 8 === buffer.length
	)
		return "webp";
	return null;
}

/** Grava a imagem na pasta de uploads com nome aleatório e devolve o nome gerado. */
async function salvar(buffer: Buffer, extensao: string): Promise<string> {
	if (!["jpg", "png", "webp"].includes(extensao)) throw new Error("Formato inválido");
	const nome = `${randomUUID()}.${extensao}`;
	await fs.mkdir(raiz(), { recursive: true });
	await fs.writeFile(path.join(raiz(), nome), buffer, { flag: "wx" });
	return nome;
}

/** Apaga um arquivo da pasta de uploads; arquivo inexistente não é erro. */
async function remover(nome: string): Promise<void> {
	if (!nomeValido(nome)) throw new Error("Nome de arquivo inválido");
	await fs.unlink(path.join(raiz(), nome)).catch((erro: unknown) => {
		if ((erro as NodeJS.ErrnoException).code !== "ENOENT") throw erro;
	});
}

export { LIMITE_FOTO, raiz, nomeValido, extensaoImagem, salvar, remover };
