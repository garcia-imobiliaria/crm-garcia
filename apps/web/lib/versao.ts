import { lerNovidades } from "./novidades";

import type { Novidade } from "./novidades";

/**
 * Version the panel was built from (root `package.json`). `next.config.ts` reads it at build
 * time into `CRM_VERSAO`, so the production image needs no file at run time.
 */
export const VERSAO = process.env.CRM_VERSAO ?? "";

/** Released versions and their notes, from `NOVIDADES.md` read at build time (`CRM_NOVIDADES`). */
export const NOVIDADES: Novidade[] = lerNovidades(process.env.CRM_NOVIDADES ?? "");
