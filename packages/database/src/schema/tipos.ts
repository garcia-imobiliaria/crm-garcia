import { customType } from "drizzle-orm/pg-core";

/**
 * Coluna `bytea` (arquivos guardados no banco), que o `drizzle-orm` 0.45 não traz pronta. O `pg`
 * já devolve `Buffer`. Sai do esquema quando os arquivos forem para o armazenamento (F-02).
 */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
	dataType() {
		return "bytea";
	},
});
