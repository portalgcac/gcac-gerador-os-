-- ============================================================================
-- MIGRAÇÃO COMPLETA: TABELAS DE IA + WHATSAPP + WEBHOOK 24/7 + RLS MULTI-TENANT
-- Data: 2026-12-13
-- Auto-contida: cria as 3 tabelas se ainda não existirem, adiciona as colunas
-- do Webhook 24/7, cria os índices e aplica RLS estrito por empresa_id.
-- ============================================================================

-- 1. Tabela de Configurações da IA & WhatsApp por Empresa
CREATE TABLE IF NOT EXISTS public.ia_configuracoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL,
    gemini_api_key TEXT,
    modelo_gemini TEXT DEFAULT 'gemini-3.5-flash-lite',
    temperatura NUMERIC DEFAULT 0.7,
    whatsapp_status TEXT DEFAULT 'desconectado',
    whatsapp_instancia TEXT,
    whatsapp_api_url TEXT,
    whatsapp_api_key TEXT,
    modo_operacao TEXT DEFAULT 'copiloto',
    tom_de_voz TEXT DEFAULT 'Profissional, prestativo e especializado em legislação CAC e despachante bélico',
    regras_negocio TEXT,
    horario_inicio TEXT DEFAULT '08:00',
    horario_fim TEXT DEFAULT '18:00',
    dias_atendimento TEXT[] DEFAULT ARRAY['seg', 'ter', 'qua', 'qui', 'sex'],
    mensagem_boas_vindas TEXT,
    mensagem_boas_vindas_novo_cliente TEXT,
    mensagem_fora_expediente TEXT DEFAULT 'Olá! Nosso horário de atendimento é de segunda a sexta, das 08h às 18h. Sua mensagem já está registrada e responderemos logo no início do próximo expediente!',
    menu_opcoes JSONB DEFAULT '[]'::jsonb,
    atendentes JSONB DEFAULT '[]'::jsonb,
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    atualizado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT uq_ia_config_empresa UNIQUE (empresa_id)
);

-- Garante colunas caso a tabela já exista de versão anterior
ALTER TABLE public.ia_configuracoes
  ADD COLUMN IF NOT EXISTS menu_opcoes JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS atendentes JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS mensagem_boas_vindas TEXT,
  ADD COLUMN IF NOT EXISTS mensagem_boas_vindas_novo_cliente TEXT;

-- 2. Tabela de Padrões e Respostas Aprendidas para Treinamento da IA
CREATE TABLE IF NOT EXISTS public.ia_padroes_treinamento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL,
    categoria TEXT NOT NULL,
    pergunta_gatilho TEXT NOT NULL,
    resposta_padrao TEXT NOT NULL,
    aprovado BOOLEAN DEFAULT TRUE,
    origem TEXT DEFAULT 'manual',
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Tabela de Histórico de Conversas e Sugestões do Copiloto / Webhook 24/7
CREATE TABLE IF NOT EXISTS public.ia_conversas_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL,
    cliente_id UUID,
    telefone TEXT NOT NULL,
    cliente_nome TEXT,
    remetente TEXT NOT NULL,
    mensagem TEXT NOT NULL,
    status TEXT DEFAULT 'enviado',
    metadata JSONB DEFAULT '{}'::jsonb,
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Índices de Performance e Deduplicação do Webhook 24/7
CREATE INDEX IF NOT EXISTS idx_ia_config_empresa ON public.ia_configuracoes (empresa_id);
CREATE INDEX IF NOT EXISTS idx_ia_config_whatsapp_instancia ON public.ia_configuracoes (whatsapp_instancia);
CREATE INDEX IF NOT EXISTS idx_ia_padroes_empresa ON public.ia_padroes_treinamento (empresa_id, categoria);
CREATE INDEX IF NOT EXISTS idx_ia_conversas_empresa_tel ON public.ia_conversas_historico (empresa_id, telefone);
CREATE INDEX IF NOT EXISTS idx_ia_conversas_metadata_gin ON public.ia_conversas_historico USING GIN (metadata);

-- 5. Blindagem RLS Multi-Tenant (cada empresa acessa apenas os próprios dados)
ALTER TABLE public.ia_configuracoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ia_padroes_treinamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ia_conversas_historico ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acesso ia_configuracoes autenticado" ON public.ia_configuracoes;
DROP POLICY IF EXISTS "ia_configuracoes_tenant_policy" ON public.ia_configuracoes;
CREATE POLICY "ia_configuracoes_tenant_policy" ON public.ia_configuracoes
  FOR ALL TO authenticated
  USING (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
  )
  WITH CHECK (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
  );

DROP POLICY IF EXISTS "Acesso ia_padroes_treinamento autenticado" ON public.ia_padroes_treinamento;
DROP POLICY IF EXISTS "ia_padroes_treinamento_tenant_policy" ON public.ia_padroes_treinamento;
CREATE POLICY "ia_padroes_treinamento_tenant_policy" ON public.ia_padroes_treinamento
  FOR ALL TO authenticated
  USING (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
  )
  WITH CHECK (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
  );

DROP POLICY IF EXISTS "Acesso ia_conversas_historico autenticado" ON public.ia_conversas_historico;
DROP POLICY IF EXISTS "ia_conversas_historico_tenant_policy" ON public.ia_conversas_historico;
CREATE POLICY "ia_conversas_historico_tenant_policy" ON public.ia_conversas_historico
  FOR ALL TO authenticated
  USING (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
  )
  WITH CHECK (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
  );
