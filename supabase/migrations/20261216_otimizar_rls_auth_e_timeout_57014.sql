-- ============================================================================
-- MIGRAÇÃO: OTIMIZAÇÃO DE FUNÇÕES RLS (ELIMINAR 57014 STATEMENT TIMEOUT)
--           + NORMALIZAÇÃO DE E-MAIL E VÍNCULO DE EMPRESA DE COLABORADORES
-- Data: 2026-12-16
-- ============================================================================
-- Problema resolvido:
--   1. As funções auxiliares de RLS (get_auth_empresa_id, get_auth_user_id,
--      is_auth_user_admin, is_cac_individual_empresa) estavam sem STABLE
--      (padrão VOLATILE no PostgreSQL), fazendo o banco reexecutá-las
--      LINHA A LINHA para todo usuário não-master (colaboradores/assinantes),
--      causando erro 57014 (canceling statement due to statement timeout)
--      e telas vazias (clientes/ordens/agendamentos).
--   2. Ausência de índices em LOWER(TRIM(email)) e empresa_id nas tabelas
--      principais agravava a lentidão sob concorrência.
--   3. Normaliza espaços/maiúsculas em usuarios_autorizados.email e garante
--      prioridade para vínculo de escritório caso haja mais de um registro.
-- ============================================================================

-- 1. Normalizar e-mails em usuarios_autorizados (evita falha silenciosa no RLS)
UPDATE public.usuarios_autorizados
SET email = LOWER(TRIM(email))
WHERE email IS NOT NULL
  AND email <> LOWER(TRIM(email));

-- 2. Índices críticos para acelerar RLS e filtros por empresa_id
CREATE INDEX IF NOT EXISTS idx_usuarios_autorizados_email_lower
  ON public.usuarios_autorizados (LOWER(TRIM(email)))
  WHERE ativo = TRUE;

CREATE INDEX IF NOT EXISTS idx_usuarios_autorizados_empresa_id
  ON public.usuarios_autorizados (empresa_id);

DO $$
DECLARE
  tab text;
  tabelas text[] := ARRAY[
    'clientes', 'armas', 'guias_trafego', 'autorizacoes_manejo',
    'ordens', 'orcamentos', 'recibos', 'agendamentos', 'lembretes',
    'despesas', 'creditos_cliente', 'servicos_config',
    'notificacoes_sistema', 'push_subscriptions', 'modelos_declaracao',
    'opcoes_armas', 'vales_colaboradores', 'armas_venda',
    'profissionais_laudos', 'locais_laudos'
  ];
BEGIN
  FOREACH tab IN ARRAY tabelas
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = tab AND column_name = 'empresa_id'
    ) THEN
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_%I_empresa_id ON public.%I (empresa_id)',
        tab, tab
      );
    END IF;
  END LOOP;
END $$;

-- 3. Recriar funções auxiliares como STABLE (avaliadas 1 vez por query, não por linha!)
CREATE OR REPLACE FUNCTION public.get_auth_empresa_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.empresa_id
  FROM public.usuarios_autorizados u
  LEFT JOIN public.empresas e ON e.id = u.empresa_id
  WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
    AND u.ativo = TRUE
    AND u.empresa_id IS NOT NULL
  ORDER BY
    CASE WHEN u.empresa_id = '00000000-0000-0000-0000-000000000001' THEN 0 ELSE 1 END,
    CASE WHEN COALESCE(e.tipo_conta, 'empresa') <> 'cac_individual' THEN 0 ELSE 1 END
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_auth_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id
  FROM public.usuarios_autorizados u
  LEFT JOIN public.empresas e ON e.id = u.empresa_id
  WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
    AND u.ativo = TRUE
  ORDER BY
    CASE WHEN u.empresa_id = '00000000-0000-0000-0000-000000000001' THEN 0 ELSE 1 END,
    CASE WHEN COALESCE(e.tipo_conta, 'empresa') <> 'cac_individual' THEN 0 ELSE 1 END
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_auth_user_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT u.role = 'admin'
      FROM public.usuarios_autorizados u
      WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
        AND u.ativo = TRUE
      ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END
      LIMIT 1
    ),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_cac_individual_empresa(p_empresa_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT tipo_conta = 'cac_individual' FROM public.empresas WHERE id = p_empresa_id LIMIT 1),
    FALSE
  );
$$;

-- 4. Otimizar política de usuarios_autorizados com InitPlan ((SELECT ...))
DROP POLICY IF EXISTS "usuarios_autorizados_select" ON public.usuarios_autorizados;
DROP POLICY IF EXISTS "usuarios_autorizados_select_policy" ON public.usuarios_autorizados;
CREATE POLICY "usuarios_autorizados_select" ON public.usuarios_autorizados
  FOR SELECT TO authenticated
  USING (
    LOWER(TRIM(auth.jwt() ->> 'email')) = 'gui.gomesassis@gmail.com'
    OR LOWER(TRIM(email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
    OR empresa_id = (SELECT public.get_auth_empresa_id())
    OR public.is_cac_individual_empresa(empresa_id)
  );

-- 5. Otimizar política de empresas com InitPlan ((SELECT ...))
DROP POLICY IF EXISTS empresas_select ON public.empresas;
CREATE POLICY empresas_select ON public.empresas
  FOR SELECT TO authenticated
  USING (
    LOWER(TRIM(auth.jwt() ->> 'email')) = 'gui.gomesassis@gmail.com'
    OR id = (SELECT public.get_auth_empresa_id())
  );

-- 6. Otimizar políticas de clientes, ordens, orcamentos, recibos, agendamentos, lembretes, despesas
DROP POLICY IF EXISTS clientes_policy ON public.clientes;
CREATE POLICY clientes_policy ON public.clientes
  FOR ALL TO authenticated
  USING (
    LOWER(TRIM(auth.jwt() ->> 'email')) = 'gui.gomesassis@gmail.com'
    OR empresa_id = (SELECT public.get_auth_empresa_id())
    OR EXISTS (
      SELECT 1 FROM public.vinculos_despachante_cac v
      WHERE v.status = 'ativo'
        AND v.despachante_empresa_id = (SELECT public.get_auth_empresa_id())
        AND v.cac_empresa_id = empresa_id
    )
  )
  WITH CHECK (
    LOWER(TRIM(auth.jwt() ->> 'email')) = 'gui.gomesassis@gmail.com'
    OR empresa_id = (SELECT public.get_auth_empresa_id())
    OR EXISTS (
      SELECT 1 FROM public.vinculos_despachante_cac v
      WHERE v.status = 'ativo'
        AND v.despachante_empresa_id = (SELECT public.get_auth_empresa_id())
        AND v.cac_empresa_id = empresa_id
    )
  );

DO $$
DECLARE
  tab text;
  tabelas_empresa text[] := ARRAY[
    'ordens', 'orcamentos', 'recibos', 'agendamentos', 'lembretes', 'despesas',
    'creditos_cliente', 'servicos_config', 'notificacoes_sistema',
    'push_subscriptions', 'historico_pagamentos_empresa', 'modelos_declaracao',
    'opcoes_armas'
  ];
BEGIN
  FOREACH tab IN ARRAY tabelas_empresa
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tab
    ) THEN
      EXECUTE format('
        DROP POLICY IF EXISTS %I_policy ON public.%I;
        CREATE POLICY %I_policy ON public.%I
        FOR ALL TO authenticated
        USING (
          LOWER(TRIM(auth.jwt() ->> ''email'')) = ''gui.gomesassis@gmail.com''
          OR empresa_id = (SELECT public.get_auth_empresa_id())
        )
        WITH CHECK (
          LOWER(TRIM(auth.jwt() ->> ''email'')) = ''gui.gomesassis@gmail.com''
          OR empresa_id = (SELECT public.get_auth_empresa_id())
        )
      ', tab, tab, tab, tab);
    END IF;
  END LOOP;
END $$;

-- 7. Corrigir colaboradores antigos sem empresa_id vinculado (vincular ao Escritório Principal GCAC)
UPDATE public.usuarios_autorizados
SET empresa_id = '00000000-0000-0000-0000-000000000001'
WHERE empresa_id IS NULL
  AND ativo = TRUE;

-- 8. Diagnóstico imediato: exibe o(s) registro(s) do Gabriel e a empresa vinculada
SELECT
  u.id,
  u.nome,
  u.email,
  u.role,
  u.ativo,
  u.empresa_id,
  e.nome AS empresa_nome,
  e.tipo_conta,
  u.permissoes
FROM public.usuarios_autorizados u
LEFT JOIN public.empresas e ON e.id = u.empresa_id
WHERE u.nome ILIKE '%gabriel%' OR u.email ILIKE '%gabriel%'
ORDER BY u.ativo DESC, u.nome;
