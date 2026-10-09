const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const LIMITE_FOTO = 10 * 1024 * 1024;
const raiz = () => path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "../../uploads"));
const nomeValido = (nome) => /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(nome);

function extensaoImagem(buffer, mime) {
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

async function salvar(buffer, extensao) {
	if (!["jpg", "png", "webp"].includes(extensao)) throw new Error("Formato inválido");
	const nome = `${randomUUID()}.${extensao}`;
	await fs.mkdir(raiz(), { recursive: true });
	await fs.writeFile(path.join(raiz(), nome), buffer, { flag: "wx" });
	return nome;
}

async function remover(nome) {
	if (!nomeValido(nome)) throw new Error("Nome de arquivo inválido");
	await fs.unlink(path.join(raiz(), nome)).catch((erro) => {
		if (erro.code !== "ENOENT") throw erro;
	});
}

module.exports = { LIMITE_FOTO, raiz, nomeValido, extensaoImagem, salvar, remover };
