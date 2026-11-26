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
