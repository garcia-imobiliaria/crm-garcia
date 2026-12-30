import sharp from "sharp";

/** Largest photo Grupo OLX accepts: 7 MB. */
const LIMITE_DO_PORTAL = 7 * 1024 * 1024;

/** Longest side of a converted photo, the same as the CRM's own uploads. */
const LADO_MAXIMO = 2560;

/**
 * A photo as Grupo OLX accepts it: JPEG, up to 7 MB. One that already fits is not touched.
 *
 * @param bytes - The stored photo.
 * @param tipo - Its MIME type.
 * @param limite - Largest size, in bytes.
 *
 * @returns The JPEG.
 */
export async function paraJpegDoPortal(
	bytes: Uint8Array<ArrayBuffer>,
	tipo: string,
	limite = LIMITE_DO_PORTAL,
): Promise<Uint8Array<ArrayBuffer>> {
	if (tipo === "image/jpeg" && bytes.length <= limite) return bytes;
	const convertida = await sharp(bytes)
		.autoOrient()
		.flatten({ background: "#ffffff" })
		.resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: "inside", withoutEnlargement: true })
		.jpeg({ quality: 82 })
		.toBuffer();
	return new Uint8Array(convertida);
}
