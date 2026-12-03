-- Adiciona campo de boas-vindas diferenciado para novos contatos (não cadastrados no sistema)
ALTER TABLE IF EXISTS public.ia_configuracoes
ADD COLUMN IF NOT EXISTS mensagem_boas_vindas_novo_cliente TEXT;
