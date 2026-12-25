import * as z from "zod";

import { archiveEventRecord } from "./archive";
import { contactSaved } from "./contacts";
import { successEnvelope } from "./envelope";

/**
 * Acknowledgement of a write whose body the caller ignores: only `sucesso` is
 * contractual. Extra keys are tolerated because some endpoints add them.
 */
export const acknowledgement = z.object({ sucesso: z.literal(true) }).loose();

/** Success body that returns the id of the created or updated record. */
export const createdIdResponse = successEnvelope(z.object({ id: z.uuid() }).loose());

/**
 * `POST /api/contatos` (201) and `PUT /api/contatos/:id` (200): the saved contact. A repeated
 * `POST` with the same `id` answers 200 with `repetido` and the contact as it was first saved.
 */
export const contactWriteResponse = successEnvelope(contactSaved).extend({
	repetido: z.literal(true).optional(),
});

/** Body of `PUT`/`DELETE` acknowledgement with a status (edit and deletion review). */
export const reviewResponse = successEnvelope(z.object({ status: z.string() }).loose());

/** Empty-body success (204) is represented as `null` by the client helper. */
export const noContent = z.null();

/** `POST /api/arquivo` and `PUT /api/arquivo/:id`: the saved archive event row. */
export const archiveWriteResponse = successEnvelope(archiveEventRecord.loose());
