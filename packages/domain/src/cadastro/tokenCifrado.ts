// Token do link de ficha guardado cifrado, para a equipe copiar o endereço de novo. A chave é
// derivada do JWT_SECRET: um vazamento só do banco não abre links. Se o segredo mudar, os links
// continuam abrindo (pelo hash), mas não podem mais ser copiados.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const ALGORITMO = "aes-256-gcm";
const VERSAO = "v1";
const BYTES_IV = 12;
const BYTES_AUTENTICACAO = 16;

/**
 * Chave usada só para os tokens dos links de ficha.
 *
 * @returns Os 32 bytes da chave.
 */
function chave(): Uint8Array {
	const segredo = process.env.JWT_SECRET;
	if (!segredo) throw new Error("JWT_SECRET ausente.");
	return new Uint8Array(hkdfSync("sha256", segredo, "", "cadastro_links.token_cifrado", 32));
}

/**
 * Cifra o token de um link.
 *
 * @param token - Token do endereço.
 *
 * @returns Versão, IV, autenticação e texto cifrado, em base64url, separados por ponto.
 */
export function cifrarToken(token: string): string {
	const vetor = randomBytes(BYTES_IV);
	const cifra = createCipheriv(ALGORITMO, chave(), vetor, { authTagLength: BYTES_AUTENTICACAO });
	const cifrado = Buffer.concat([cifra.update(token, "utf8"), cifra.final()]);
	return [
		VERSAO,
		...[vetor, cifra.getAuthTag(), cifrado].map((parte) => parte.toString("base64url")),
	].join(".");
}

/**
 * Decifra o token de um link.
 *
 * @param texto - Texto de `cifrarToken`, ou `null` num link anterior a ele.
 *
 * @returns O token, ou `null` quando não há como lê-lo (sem texto, adulterado ou outro segredo).
 */
export function decifrarToken(texto: string | null): string | null {
	const [versao, vetor, autenticacao, cifrado] = texto?.split(".") ?? [];
	if (versao !== VERSAO || !vetor || !autenticacao || !cifrado) return null;
	const segredo = chave();
	try {
		const cifra = createDecipheriv(ALGORITMO, segredo, Buffer.from(vetor, "base64url"), {
			authTagLength: BYTES_AUTENTICACAO,
		});
		cifra.setAuthTag(Buffer.from(autenticacao, "base64url"));
		return Buffer.concat([cifra.update(Buffer.from(cifrado, "base64url")), cifra.final()]).toString(
			"utf8",
		);
	} catch {
		return null;
	}
}
