-- ============================================================================
-- MIGRAÇÃO: PERFIL INSTRUTOR DE TIRO (IAT) + CONTROLE DE TAXAS + CURSOS/AULAS
-- Data: 2026-12-15
-- Objetivo:
--   1. Permitir tipo_conta = 'instrutor' na tabela public.empresas.
--   2. Adicionar configurações específicas do Instrutor de Tiro em public.empresas
--      (Credenciamento IAT, validade, valores padrão, chave PIX e clubes/taxas de pista).
--   3. Adicionar controle de taxa de pista, resultado técnico (Apto/Inapto) e
--      emissão de laudo na tabela public.agendamentos.
--   4. Criar tabela public.cursos_treinamentos (Aulas de Tiro, Cursos e Treinamentos
--      com múltiplos alunos, controle financeiro da turma e fechamento/conclusão).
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
  CHECK (tipo_conta IN ('empresa', 'cac_individual', 'psicologa', 'instrutor'));

-- 2. Campos específicos para Instrutor de Tiro (IAT) na tabela empresas
ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS numero_iat TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS validade_credenciamento DATE,
  ADD COLUMN IF NOT EXISTS valor_laudo_padrao NUMERIC(10, 2) DEFAULT 300.00,
  ADD COLUMN IF NOT EXISTS valor_reteste_padrao NUMERIC(10, 2) DEFAULT 150.00,
  ADD COLUMN IF NOT EXISTS valor_aula_padrao NUMERIC(10, 2) DEFAULT 250.00,
  ADD COLUMN IF NOT EXISTS chave_pix TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS despachantes_parceiros JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS clubes_parceiros JSONB DEFAULT '[]'::jsonb;

-- 3. Campos específicos de pista, taxas e resultado técnico na tabela agendamentos
ALTER TABLE public.agendamentos
  ADD COLUMN IF NOT EXISTS status_pagamento TEXT DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS forma_pagamento TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS valor_pago NUMERIC(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS data_pagamento DATE,
  ADD COLUMN IF NOT EXISTS observacao_pagamento TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS concluido_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS taxa_pista NUMERIC(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS taxa_pista_repasse BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS tipo_atendimento TEXT DEFAULT 'laudo_pf',
  ADD COLUMN IF NOT EXISTS resultado_laudo TEXT DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS laudo_emitido BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS laudo_emitido_em TIMESTAMPTZ;

-- Constraint segura para resultado_laudo
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.agendamentos'::regclass
      AND conname = 'agendamentos_resultado_laudo_check'
  ) THEN
    ALTER TABLE public.agendamentos
      ADD CONSTRAINT agendamentos_resultado_laudo_check
      CHECK (resultado_laudo IN ('pendente', 'apto', 'inapto'));
  END IF;
END $$;

-- Constraint segura para tipo_atendimento
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.agendamentos'::regclass
      AND conname = 'agendamentos_tipo_atendimento_check'
  ) THEN
    ALTER TABLE public.agendamentos
      ADD CONSTRAINT agendamentos_tipo_atendimento_check
      CHECK (tipo_atendimento IN ('laudo_pf', 'reteste'));
  END IF;
END $$;

-- Índice útil para filtros de resultado e emissão
CREATE INDEX IF NOT EXISTS idx_agendamentos_empresa_resultado
  ON public.agendamentos (empresa_id, resultado_laudo, laudo_emitido);

-- 4. Tabela de Cursos, Aulas de Tiro e Treinamentos (múltiplos alunos por turma)
CREATE TABLE IF NOT EXISTS public.cursos_treinamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  usuario_id TEXT,
  titulo TEXT NOT NULL,
  modalidade TEXT NOT NULL DEFAULT 'Curso em Grupo',
  data DATE NOT NULL,
  horario TEXT DEFAULT '',
  local TEXT DEFAULT '',
  armas_calibres TEXT DEFAULT '',
  vagas INTEGER NOT NULL DEFAULT 10,
  valor_por_aluno NUMERIC(10, 2) NOT NULL DEFAULT 0,
  taxa_pista_por_aluno NUMERIC(10, 2) NOT NULL DEFAULT 0,
  taxa_pista_repasse BOOLEAN NOT NULL DEFAULT TRUE,
  custos_extras NUMERIC(10, 2) NOT NULL DEFAULT 0,
  descricao_custos TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'agendado',
  concluido_em TIMESTAMPTZ,
  observacoes TEXT DEFAULT '',
  alunos JSONB NOT NULL DEFAULT '[]'::jsonb,
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT cursos_treinamentos_status_check
    CHECK (status IN ('agendado', 'em_andamento', 'concluido', 'cancelado'))
);

CREATE INDEX IF NOT EXISTS idx_cursos_treinamentos_empresa_data
  ON public.cursos_treinamentos (empresa_id, data DESC);

CREATE INDEX IF NOT EXISTS idx_cursos_treinamentos_empresa_status
  ON public.cursos_treinamentos (empresa_id, status);

-- Ativar RLS multi-tenant na tabela cursos_treinamentos
ALTER TABLE public.cursos_treinamentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cursos_treinamentos_all_policy ON public.cursos_treinamentos;
CREATE POLICY cursos_treinamentos_all_policy ON public.cursos_treinamentos
  FOR ALL TO authenticated
  USING (
    empresa_id = public.get_auth_empresa_id()
    OR LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
  )
  WITH CHECK (
    empresa_id = public.get_auth_empresa_id()
    OR LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
  );
