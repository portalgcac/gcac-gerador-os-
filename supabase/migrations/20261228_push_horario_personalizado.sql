-- ============================================================================
-- MIGRAÇÃO: HORÁRIO PERSONALIZÁVEL E ATIVAÇÃO/DESATIVAÇÃO DO PUSH DIÁRIO
-- Data: 2026-12-28
-- ============================================================================
-- Permite que cada perfil (Psicóloga PF, Instrutor IAT, Despachante e CAC)
-- escolha o horário do lembrete diário no celular ou desative o disparo
-- diretamente nas Configurações, evitando disparos duplicados no mesmo dia.

ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS push_diario_ativo BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS push_diario_horario TEXT,
  ADD COLUMN IF NOT EXISTS push_diario_ultimo_envio DATE;
