-- ============================================================================
-- MIGRAÇÃO: VALORES DE LAUDOS POR PROFISSIONAL E TAXA DE PISTA POR LOCAL/CLUBE
-- Data: 2026-12-13
-- Objetivo:
--   1. Adicionar valor_laudo em profissionais_laudos (cada instrutor/psicólogo com seu preço).
--   2. Adicionar taxa_pista_dia em locais_laudos (cobrada 1x por dia por candidato no clube).
--   3. Pré-preencher os valores iniciais da GCAC Despachante Bélico (Keoma = R$ 300,
--      Pró-Tiro = R$ 50/dia e Hunter = R$ 50/dia) sem sobrescrever valores já customizados.
-- ============================================================================

ALTER TABLE public.profissionais_laudos
  ADD COLUMN IF NOT EXISTS valor_laudo NUMERIC(10, 2) DEFAULT 0;

ALTER TABLE public.locais_laudos
  ADD COLUMN IF NOT EXISTS taxa_pista_dia NUMERIC(10, 2) DEFAULT 0;

-- Pré-preenchimento seguro para o escritório GCAC (00000000-0000-0000-0000-000000000001)
UPDATE public.profissionais_laudos
SET valor_laudo = 300.00
WHERE empresa_id = '00000000-0000-0000-0000-000000000001'
  AND tipo = 'Tiro'
  AND UPPER(nome) LIKE '%KEOMA%'
  AND COALESCE(valor_laudo, 0) = 0;

UPDATE public.locais_laudos
SET taxa_pista_dia = 50.00
WHERE empresa_id = '00000000-0000-0000-0000-000000000001'
  AND (
    UPPER(nome) LIKE '%PRÓ TIRO%'
    OR UPPER(nome) LIKE '%PRO TIRO%'
    OR UPPER(nome) LIKE '%PRÓ-TIRO%'
    OR UPPER(nome) LIKE '%PRO-TIRO%'
    OR UPPER(nome) LIKE '%HUNTER%'
  )
  AND COALESCE(taxa_pista_dia, 0) = 0;
