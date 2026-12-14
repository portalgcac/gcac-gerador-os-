-- ============================================================================
-- MIGRAÇÃO: PERFIL PSICÓLOGA CREDENCIADA PELA PF + FINANCEIRO DE LAUDOS
-- Data: 2026-12-14
-- Objetivo:
--   1. Permitir tipo_conta = 'psicologa' na tabela public.empresas.
--   2. Adicionar campos opcionais de clínica/psicóloga em empresas (crp, valor_laudo_padrao).
--   3. Adicionar despachante_indicador em clientes (despachante que encaminhou o candidato).
--   4. Adicionar campos de conclusão e controle financeiro em agendamentos.
-- ============================================================================

-- 1. Atualizar constraint CHECK de tipo_conta na tabela empresas
DO $$
DECLARE
  constraint_rec RECORD;
BEGIN
  FOR constraint_rec IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.empresas'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%tipo_conta%'
  LOOP
    EXECUTE format('ALTER TABLE public.empresas DROP CONSTRAINT IF EXISTS %I', constraint_rec.conname);
  END LOOP;
END $$;

ALTER TABLE public.empresas
  ADD CONSTRAINT empresas_tipo_conta_check
  CHECK (tipo_conta IN ('empresa', 'cac_individual', 'psicologa'));

-- 2. Campos específicos para Psicóloga Credenciada na tabela empresas
ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS crp TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS valor_laudo_padrao NUMERIC(10, 2) DEFAULT 300.00;

-- 3. Campo de despachante que encaminhou o candidato na tabela clientes
ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS despachante_indicador TEXT DEFAULT '';

-- 4. Campos financeiros e de conclusão na tabela agendamentos
ALTER TABLE public.agendamentos
  ADD COLUMN IF NOT EXISTS status_pagamento TEXT DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS forma_pagamento TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS valor_pago NUMERIC(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS data_pagamento DATE,
  ADD COLUMN IF NOT EXISTS observacao_pagamento TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS concluido_em TIMESTAMPTZ;

-- Garantir constraint válida para status_pagamento
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.agendamentos'::regclass
      AND conname = 'agendamentos_status_pagamento_check'
  ) THEN
    ALTER TABLE public.agendamentos
      ADD CONSTRAINT agendamentos_status_pagamento_check
      CHECK (status_pagamento IN ('pendente', 'pago', 'cortesia'));
  END IF;
END $$;

-- Permitir cliente_endereco, arma, local e profissional vazios com default seguro
ALTER TABLE public.agendamentos
  ALTER COLUMN cliente_endereco SET DEFAULT '',
  ALTER COLUMN arma SET DEFAULT '',
  ALTER COLUMN local SET DEFAULT '',
  ALTER COLUMN profissional SET DEFAULT '';

ALTER TABLE public.agendamentos
  ALTER COLUMN cliente_endereco DROP NOT NULL,
  ALTER COLUMN arma DROP NOT NULL;

-- Índices úteis para consultas financeiras e agenda da psicóloga
CREATE INDEX IF NOT EXISTS idx_agendamentos_empresa_status_data
  ON public.agendamentos (empresa_id, status, data);

CREATE INDEX IF NOT EXISTS idx_agendamentos_empresa_status_pgto
  ON public.agendamentos (empresa_id, status_pagamento);
