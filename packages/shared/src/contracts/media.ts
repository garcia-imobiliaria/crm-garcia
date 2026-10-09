import * as z from "zod";

/** Accepted gallery photo types, size and count, as enforced by the upload handler. */
export const PHOTO_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Largest accepted photo, in bytes (10 MB). */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/** Maximum number of photos in one property gallery. */
export const PHOTO_LIMIT = 60;

/** Body to reorder the gallery: the complete list of photo ids, cover first. */
export const photoOrderInput = z.object({ ids: z.array(z.uuid()).min(1).max(PHOTO_LIMIT) });

/** Body to rename a photo (`PUT /api/imoveis/:id/fotos/:fotoId`). An empty title clears it. */
export const photoTitleInput = z.object({ titulo: z.string().trim().max(160) });

/** Body to remove several photos at once (`POST /api/imoveis/:id/fotos/remover`). */
export const photoBatchRemoveInput = z.object({ ids: z.array(z.uuid()).min(1).max(PHOTO_LIMIT) });

/** Document kinds and limits (`imovel_documentos`). */
export const DOCUMENT_MIME_TYPES = ["application/pdf"] as const;

/** Largest accepted document, in bytes (10 MB). */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Document listed on a property file (`imovel_documentos` without the file content). */

/** Document listed on a property file (`imovel_documentos` without the file content). */
export const documentRecord = z.object({
	id: z.uuid(),
	tipo: z.string(),
	nome: z.string(),
	criado_em: z.string(),
});

/** Type of a document listed on a property file. */
export type DocumentRecord = z.infer<typeof documentRecord>;
