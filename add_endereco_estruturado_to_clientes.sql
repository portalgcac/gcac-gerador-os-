-- SCRIPT DE MIGRAÇÃO: ADIÇÃO DE CAMPOS ESTRUTURADOS DE ENDEREÇO NA TABELA CLIENTES
-- Portal G CAC

ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS cep TEXT DEFAULT '';
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS logradouro TEXT DEFAULT '';
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS numero TEXT DEFAULT '';
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS complemento TEXT DEFAULT '';
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS bairro TEXT DEFAULT '';
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS cidade TEXT DEFAULT '';
ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS estado TEXT DEFAULT 'GO';

-- Comentários descritivos para documentação do schema
COMMENT ON COLUMN public.clientes.cep IS 'CEP do cliente com ou sem máscara (ex: 75800-000)';
COMMENT ON COLUMN public.clientes.logradouro IS 'Nome da rua, avenida ou rodovia do cliente';
COMMENT ON COLUMN public.clientes.numero IS 'Número do imóvel ou S/N';
COMMENT ON COLUMN public.clientes.complemento IS 'Complemento de endereço (Apto, Qd, Lt, Bloco)';
COMMENT ON COLUMN public.clientes.bairro IS 'Bairro ou setor de residência';
COMMENT ON COLUMN public.clientes.cidade IS 'Município de residência';
COMMENT ON COLUMN public.clientes.estado IS 'Sigla da Unidade Federativa (UF, ex: GO, DF, MT)';
