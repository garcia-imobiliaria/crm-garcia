import { crc32 } from "node:zlib";

import { expect, test } from "vitest";

import { png } from "@crm/testing";

import { LIMITE_FOTO, prepararFoto, tipoDaImagem } from "../../src/armazenamento/conteudo";

const PNG_PEQUENO = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=",
	"base64",
);

test("o tipo real precisa bater com o declarado", () => {
	expect(tipoDaImagem(PNG_PEQUENO, "image/png")).toBe("image/png");
	expect(tipoDaImagem(PNG_PEQUENO, "image/jpeg")).toBeNull();
	expect(tipoDaImagem(Buffer.from("<script>alert(1)</script>"), "image/png")).toBeNull();
	expect(tipoDaImagem(Buffer.alloc(LIMITE_FOTO + 1), "image/png")).toBeNull();
	expect(tipoDaImagem(new Uint8Array(), "image/png")).toBeNull();
});

test("foto pequena fica como veio", async () => {
	const original = png({ width: 640, height: 480 });
	const preparada = await prepararFoto(original, "image/png");
	expect(preparada.tipo).toBe("image/png");
	expect(preparada.bytes).toEqual(original);
});

/**
 * Foto pequena com o que o celular grava nela: rotação e posição (EXIF e XMP).
 *
 * @param tipo - Formato da foto.
 *
 * @returns A foto deitada, de 40 × 20, marcada para aparecer em pé.
 */
async function fotoDeCelular(tipo: "jpeg" | "png" | "webp"): Promise<Buffer> {
	const imagem = new Bun.Image(png({ width: 40, height: 20 }));
	// TIFF com duas entradas: orientação 6 (girar 90°) e o ponteiro do bloco de GPS, com a latitude.
	const tiff = Buffer.from(
		"4d4d002a00000008" +
			"0002011200030000000100060000" +
			"8825000400000001000000260000" +
			"0000" +
			"0001000200050000000300000000" +
			"00000000",
		"hex",
	);
	if (tipo === "jpeg") {
		const base = Buffer.from(await imagem.jpeg({ quality: 90 }).bytes());
		const segmento = (dados: Buffer) => {
			const tamanho = Buffer.alloc(2);
			tamanho.writeUInt16BE(dados.length + 2);
			return Buffer.concat([Buffer.from([0xff, 0xe1]), tamanho, dados]);
		};
		return Buffer.concat([
			base.subarray(0, 2),
			segmento(Buffer.concat([Buffer.from("Exif\0\0"), tiff])),
			segmento(Buffer.from("http://ns.adobe.com/xap/1.0/\0<x GPSLatitude='7,6S'/>")),
			base.subarray(2),
		]);
	}
	if (tipo === "png") {
		const base = png({ width: 40, height: 20 });
		const corpo = Buffer.concat([Buffer.from("eXIf"), tiff]);
		const tamanho = Buffer.alloc(4);
		tamanho.writeUInt32BE(tiff.length);
		const soma = Buffer.alloc(4);
		soma.writeUInt32BE(crc32(corpo));
		// Depois da assinatura (8) e do IHDR (25).
		return Buffer.concat([base.subarray(0, 33), tamanho, corpo, soma, base.subarray(33)]);
	}
	const base = Buffer.from(await imagem.webp({ quality: 90 }).bytes());
	const pedaco = (nome: string, dados: Buffer) => {
		const tamanho = Buffer.alloc(4);
		tamanho.writeUInt32LE(dados.length);
		return Buffer.concat([Buffer.from(nome), tamanho, dados, Buffer.alloc(dados.length % 2)]);
	};
	const pedacos = Buffer.concat([
		pedaco("VP8X", Buffer.from([0x08, 0, 0, 0, 39, 0, 0, 19, 0, 0])),
		base.subarray(12),
		pedaco("EXIF", tiff),
	]);
	const cabecalho = Buffer.from("RIFF\0\0\0\0WEBP");
	cabecalho.writeUInt32LE(pedacos.length + 4, 4);
	return Buffer.concat([cabecalho, pedacos]);
}

test.each(["jpeg", "png", "webp"] as const)(
	"foto %s pequena com dados do celular é guardada sem eles",
	async (formato) => {
		const original = await fotoDeCelular(formato);
		const tipo = `image/${formato}` as const;
		expect(tipoDaImagem(original, tipo)).toBe(tipo);
		const preparada = await prepararFoto(original, tipo);
		const guardada = Buffer.from(preparada.bytes);
		expect(preparada.tipo).toBe("image/jpeg");
		for (const marca of ["Exif", "eXIf", "EXIF", "GPSLatitude"])
			expect(guardada.includes(marca), marca).toBe(false);
	},
);

test("a foto sem os dados do celular continua em pé", async () => {
	const preparada = await prepararFoto(await fotoDeCelular("jpeg"), "image/jpeg");
	expect(await new Bun.Image(preparada.bytes).metadata()).toMatchObject({ width: 20, height: 40 });
});

test("foto acima de 2560 px vira JPEG de até 2560 px, sem mudar a proporção", async () => {
	const preparada = await prepararFoto(png({ width: 4000, height: 3000 }), "image/png");
	expect(preparada.tipo).toBe("image/jpeg");
	expect([...preparada.bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
	expect(await new Bun.Image(preparada.bytes).metadata()).toMatchObject({
		width: 2560,
		height: 1920,
		format: "jpeg",
	});
});

test("foto acima de 1,5 MB vira JPEG mesmo sem passar de 2560 px", async () => {
	// Ruído não comprime: um PNG de 1200 × 900 com ruído passa de 1,5 MB.
	const ruido = png({ width: 1200, height: 900, noise: true });
	expect(ruido.length).toBeGreaterThan(1.5 * 1024 * 1024);
	const preparada = await prepararFoto(ruido, "image/png");
	expect(preparada.tipo).toBe("image/jpeg");
	expect(await new Bun.Image(preparada.bytes).metadata()).toMatchObject({ width: 1200 });
});
