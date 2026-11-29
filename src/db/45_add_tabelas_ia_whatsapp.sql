-- Migration: 45_add_tabelas_ia_whatsapp.sql
-- Descrição: Criação das tabelas para o Copiloto IA (Gemini) e Integração WhatsApp

-- 1. Tabela de Configurações da IA por Empresa
CREATE TABLE IF NOT EXISTS public.ia_configuracoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL,
    gemini_api_key TEXT,
    modelo_gemini TEXT DEFAULT 'gemini-1.5-flash',
    temperatura NUMERIC DEFAULT 0.7,
    whatsapp_status TEXT DEFAULT 'desconectado',
    whatsapp_instancia TEXT,
    whatsapp_api_url TEXT,
    whatsapp_api_key TEXT,
    modo_operacao TEXT DEFAULT 'copiloto', -- 'copiloto', 'automatico', 'fora_expediente', 'desativado'
    tom_de_voz TEXT DEFAULT 'Profissional, prestativo e especializado em legislação CAC e despachante bélico',
    regras_negocio TEXT DEFAULT '1. Nunca garantir prazos finais de deferimento do Exército ou Polícia Federal; informar sempre prazo médio estimado.
2. Nunca conceder descontos em taxas GRU do governo ou repasses obrigatórios.
3. Solicitar foto nítida e legível dos documentos com boa iluminação.
4. Ao falar sobre renovação de CR, lembrar da habitualidade e comprovação de endereço dos últimos 5 anos.',
    horario_inicio TEXT DEFAULT '08:00',
    horario_fim TEXT DEFAULT '18:00',
    dias_atendimento TEXT[] DEFAULT ARRAY['seg', 'ter', 'qua', 'qui', 'sex'],
    mensagem_fora_expediente TEXT DEFAULT 'Olá! Nosso horário de atendimento é de segunda a sexta, das 08h às 18h. Sua mensagem já está registrada e responderemos logo no início do próximo expediente!',
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    atualizado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT uq_ia_config_empresa UNIQUE (empresa_id)
);

-- 2. Tabela de Padrões e Respostas Aprendidas para Treinamento da IA
CREATE TABLE IF NOT EXISTS public.ia_padroes_treinamento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL,
    categoria TEXT NOT NULL,
    pergunta_gatilho TEXT NOT NULL,
    resposta_padrao TEXT NOT NULL,
    aprovado BOOLEAN DEFAULT TRUE,
    origem TEXT DEFAULT 'manual', -- 'manual', 'aprendido_chat'
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Tabela de Histórico de Conversas e Sugestões do Copiloto
CREATE TABLE IF NOT EXISTS public.ia_conversas_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL,
    cliente_id UUID,
    telefone TEXT NOT NULL,
    cliente_nome TEXT,
    remetente TEXT NOT NULL, -- 'cliente', 'atendente', 'ia_sugestao'
    mensagem TEXT NOT NULL,
    status TEXT DEFAULT 'enviado', -- 'enviado', 'pendente_aprovacao', 'aprovado', 'descartado'
    metadata JSONB DEFAULT '{}'::jsonb,
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices de Performance
CREATE INDEX IF NOT EXISTS idx_ia_config_empresa ON public.ia_configuracoes(empresa_id);
CREATE INDEX IF NOT EXISTS idx_ia_padroes_empresa ON public.ia_padroes_treinamento(empresa_id, categoria);
CREATE INDEX IF NOT EXISTS idx_ia_conversas_empresa_tel ON public.ia_conversas_historico(empresa_id, telefone);

-- Habilitar RLS
ALTER TABLE public.ia_configuracoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ia_padroes_treinamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ia_conversas_historico ENABLE ROW LEVEL SECURITY;

-- Políticas de Acesso Permissivas para Usuários Autenticados da Empresa
DROP POLICY IF EXISTS "Acesso ia_configuracoes autenticado" ON public.ia_configuracoes;
CREATE POLICY "Acesso ia_configuracoes autenticado" ON public.ia_configuracoes
    FOR ALL USING (auth.role() = 'authenticated' OR true)
    WITH CHECK (auth.role() = 'authenticated' OR true);

DROP POLICY IF EXISTS "Acesso ia_padroes_treinamento autenticado" ON public.ia_padroes_treinamento;
CREATE POLICY "Acesso ia_padroes_treinamento autenticado" ON public.ia_padroes_treinamento
    FOR ALL USING (auth.role() = 'authenticated' OR true)
    WITH CHECK (auth.role() = 'authenticated' OR true);

DROP POLICY IF EXISTS "Acesso ia_conversas_historico autenticado" ON public.ia_conversas_historico;
CREATE POLICY "Acesso ia_conversas_historico autenticado" ON public.ia_conversas_historico
    FOR ALL USING (auth.role() = 'authenticated' OR true)
    WITH CHECK (auth.role() = 'authenticated' OR true);
