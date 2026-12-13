-- ============================================================================
-- MIGRAÇÃO: SUPORTE AO WEBHOOK 24/7 DO WHATSAPP (EVOLUTION API + SUPABASE)
-- Data: 2026-12-13
-- Objetivo:
--   1. Garantir colunas auxiliares em ia_configuracoes caso ainda não existam.
--   2. Criar índice GIN em ia_conversas_historico.metadata para deduplicação
--      ultrarrápida por evolution_msg_id no Webhook 24/7.
-- ============================================================================

ALTER TABLE public.ia_configuracoes
  ADD COLUMN IF NOT EXISTS menu_opcoes JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS atendentes JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS mensagem_boas_vindas TEXT,
  ADD COLUMN IF NOT EXISTS mensagem_boas_vindas_novo_cliente TEXT;

CREATE INDEX IF NOT EXISTS idx_ia_conversas_metadata_gin
  ON public.ia_conversas_historico
  USING GIN (metadata);

CREATE INDEX IF NOT EXISTS idx_ia_config_whatsapp_instancia
  ON public.ia_configuracoes (whatsapp_instancia);
