import { deflateSync } from "node:zlib";

const PNG_SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = Array.from({ length: 256 }, (_, byte) => {
	let crc = byte;
	for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
	return crc >>> 0;
});

/**
 * CRC-32 of a byte sequence, as PNG chunks require.
 *
 * @param bytes - Bytes covered by the checksum.
 *
 * @returns The unsigned 32-bit checksum.
 */
function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds one PNG chunk: length, type, data and checksum.
 *
 * @param type - Four-letter chunk type.
 * @param data - Chunk payload.
 *
 * @returns The encoded chunk.
 */
function chunk(type: string, data: Uint8Array): Uint8Array {
	const body = new Uint8Array(4 + data.length);
	body.set(new TextEncoder().encode(type), 0);
	body.set(data, 4);
	const out = new Uint8Array(8 + data.length + 4);
	const view = new DataView(out.buffer);
	view.setUint32(0, data.length);
	out.set(body, 4);
	view.setUint32(8 + data.length, crc32(body));
	return out;
}

/** Options of a generated image. */
export interface PngOptions {
	/** Width in pixels (default 64). */
	width?: number;

	/** Height in pixels (default 48). */
	height?: number;

	/** Fill color as `[red, green, blue]`, 0 to 255 (default a mid grey). */
	rgb?: readonly [number, number, number];

	/** Fill with deterministic noise instead of the color, so the file barely compresses. */
	noise?: boolean;
}

/**
 * A valid PNG, solid-color or noisy, built in memory so tests need no fixtures on disk.
 *
 * @param options - Size and color of the image.
 * @param options.width - Width in pixels.
 * @param options.height - Height in pixels.
 * @param options.rgb - Fill color as red, green and blue.
 * @param options.noise - Whether to fill with noise instead of the color.
 *
 * @returns The encoded PNG file.
 */
export function png({
	width = 64,
	height = 48,
	rgb = [128, 128, 128],
	noise = false,
}: PngOptions = {}): Uint8Array {
	const header = new Uint8Array(13);
	const view = new DataView(header.buffer);
	view.setUint32(0, width);
	view.setUint32(4, height);
	header.set([8, 2, 0, 0, 0], 8);
	const row = new Uint8Array(1 + width * 3);
	for (let column = 0; column < width; column++) row.set(rgb, 1 + column * 3);
	const raw = new Uint8Array(row.length * height);
	for (let rowNumber = 0; rowNumber < height; rowNumber++) raw.set(row, rowNumber * row.length);
	if (noise) {
		// Linear congruential generator: the same image on every run. Filter bytes (one per row) stay 0.
		let seed = 1;
		for (const [position] of raw.entries())
			if (position % row.length !== 0) {
				seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
				raw[position] = seed >>> 24;
			}
	}
	const parts = [
		PNG_SIGNATURE,
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(raw)),
		chunk("IEND", new Uint8Array()),
	];
	const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		out.set(part, offset);
		offset += part.length;
	}
	return out;
}
