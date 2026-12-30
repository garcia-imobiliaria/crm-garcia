CREATE TABLE "portal_leituras" (
	"portal" varchar(30) PRIMARY KEY NOT NULL,
	"lido_em" timestamp with time zone NOT NULL,
	"anuncios" integer NOT NULL,
	CONSTRAINT "portal_leituras_anuncios_check" CHECK (anuncios >= 0)
);
