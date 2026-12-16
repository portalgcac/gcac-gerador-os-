-- ============================================================================
-- MIGRAÇÃO: CONTROLE DE AGENDAMENTO NO DPA BASE (SISTEMA DA POLÍCIA FEDERAL)
-- Data: 2026-12-16
-- Objetivo:
--   Adicionar campos na tabela public.agendamentos para Psicólogos e
--   Instrutores de Tiro (IAT) controlarem quais candidatos já foram
--   agendados no sistema DPA Base da Polícia Federal.
-- ============================================================================

ALTER TABLE public.agendamentos
  ADD COLUMN IF NOT EXISTS agendado_dpa_base BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS agendado_dpa_base_em TIMESTAMPTZ;

-- Índice útil para filtrar pendentes de lançamento no DPA Base por empresa
CREATE INDEX IF NOT EXISTS idx_agendamentos_empresa_dpa_base
  ON public.agendamentos (empresa_id, status, agendado_dpa_base);
