import sharp from "sharp";
import { expect, test } from "vitest";

import { paraJpegDoPortal } from "../lib/foto-portal";

const imagem = (largura: number) =>
	sharp({ create: { width: largura, height: 40, channels: 4, background: "#33669980" } });

test("o JPEG dentro do limite segue como está", async () => {
	const jpeg = new Uint8Array(await imagem(60).jpeg().toBuffer());
	expect(await paraJpegDoPortal(jpeg, "image/jpeg")).toBe(jpeg);
});

test.each(["png", "webp"] as const)("%s vira JPEG", async (formato) => {
	const original = new Uint8Array(await imagem(60).toFormat(formato).toBuffer());
	const convertida = await paraJpegDoPortal(original, `image/${formato}`);
	expect(await sharp(convertida).metadata()).toMatchObject({ format: "jpeg", width: 60 });
});

test("o JPEG grande demais é reduzido até caber", async () => {
	const jpeg = new Uint8Array(await imagem(3000).jpeg({ quality: 100 }).toBuffer());
	const reduzida = await paraJpegDoPortal(jpeg, "image/jpeg", jpeg.length - 1);
	expect(reduzida.length).toBeLessThan(jpeg.length);
	expect(await sharp(reduzida).metadata()).toMatchObject({ format: "jpeg", width: 2560 });
});
