-- Adiciona suporte a múltiplas Ordens de Serviço vinculadas a um mesmo recibo
ALTER TABLE IF EXISTS public.recibos
ADD COLUMN IF NOT EXISTS ordens_vinculadas JSONB DEFAULT '[]'::jsonb;

-- Retrocompatibilidade: preenche ordens_vinculadas para recibos antigos que já possuem ordem_id
UPDATE public.recibos r
SET ordens_vinculadas = jsonb_build_array(
  jsonb_build_object(
    'id', o.id,
    'numero', o.numero,
    'criadoEm', o.criado_em
  )
)
FROM public.ordens o
WHERE r.ordem_id = o.id
  AND (r.ordens_vinculadas IS NULL OR jsonb_array_length(r.ordens_vinculadas) = 0);
