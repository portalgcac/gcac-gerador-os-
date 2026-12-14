-- ============================================================================
-- MIGRAÇÃO: DESPACHANTES PARCEIROS PRÉ-CADASTRADOS (PERFIL PSICÓLOGA)
-- Data: 2026-12-14
-- ============================================================================

ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS despachantes_parceiros JSONB DEFAULT '[]'::jsonb;
