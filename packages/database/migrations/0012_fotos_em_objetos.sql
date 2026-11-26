-- F-02 (D9): uma foto aponta para um objeto do armazenamento ou para um link externo, e as fotos
-- do Arquivo saem do JSON do evento para linhas em `arquivo_fotos`.
--
-- Fotos guardadas na pasta de uploads (`/api/arquivos/...`) não têm objeto e não são movidas: o
-- banco que as tiver é recusado. Antes do go-live só bancos de teste as têm; recrie-os.
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM imovel_fotos WHERE url LIKE '/api/arquivos/%')
  OR EXISTS (
   SELECT 1
   FROM arquivo_eventos e
   CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(e.dados->'fotos') = 'array' THEN e.dados->'fotos' ELSE '[]'::jsonb END
   ) foto
   WHERE COALESCE(foto->>'url', foto#>>'{}') LIKE '/api/arquivos/%'
  ) THEN
  RAISE EXCEPTION 'Há fotos na pasta de uploads (/api/arquivos/), que não migram para o armazenamento. Recrie o banco (bun run db:migrate num banco vazio, depois bun run db:seed).';
 END IF;
END $$;
--> statement-breakpoint
UPDATE imovel_fotos SET link = url;
--> statement-breakpoint
-- A capa é a foto marcada `is_capa` ou, sem marcação, a primeira; a ordem é a do JSON.
WITH fotos AS (
 SELECT e.id AS evento_id,
  COALESCE(foto->>'url', foto#>>'{}') AS link,
  NULLIF(left(foto->>'titulo', 160), '') AS titulo,
  posicao,
  COALESCE(foto->>'is_capa' = 'true', false) AS marcada
 FROM arquivo_eventos e
 CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(e.dados->'fotos') = 'array' THEN e.dados->'fotos' ELSE '[]'::jsonb END
 ) WITH ORDINALITY AS lista(foto, posicao)
 WHERE COALESCE(foto->>'url', foto#>>'{}') <> ''
),
capas AS (
 SELECT evento_id, COALESCE(min(posicao) FILTER (WHERE marcada), min(posicao)) AS posicao
 FROM fotos GROUP BY evento_id
)
INSERT INTO arquivo_fotos (evento_id, link, titulo, ordem, is_capa)
SELECT fotos.evento_id, fotos.link, fotos.titulo, (fotos.posicao - 1)::smallint, fotos.posicao = capas.posicao
FROM fotos JOIN capas ON capas.evento_id = fotos.evento_id;
--> statement-breakpoint
ALTER TABLE arquivo_eventos DISABLE TRIGGER arquivo_imutavel;
--> statement-breakpoint
UPDATE arquivo_eventos SET dados = dados - 'fotos' WHERE dados ? 'fotos';
--> statement-breakpoint
ALTER TABLE arquivo_eventos ENABLE TRIGGER arquivo_imutavel;
--> statement-breakpoint
-- As fotos do Arquivo não mudam e só saem junto com o evento.
CREATE FUNCTION public.proteger_fotos_arquivo()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
 IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM arquivo_eventos WHERE id = OLD.evento_id) THEN
  RETURN OLD;
 END IF;
 RAISE EXCEPTION 'As fotos de um registro do Arquivo não podem ser alteradas' USING ERRCODE='23514';
END $function$
;
--> statement-breakpoint
CREATE TRIGGER arquivo_fotos_imutaveis BEFORE UPDATE OR DELETE ON public.arquivo_fotos FOR EACH ROW EXECUTE FUNCTION proteger_fotos_arquivo();
