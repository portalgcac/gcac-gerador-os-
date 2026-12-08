-- ============================================================================
-- MIGRAÇÃO: BLINDAGEM MULTI-TENANT E ISOLAMENTO COMPLETO ENTRE EMPRESAS
-- Data: 2026-12-08
-- Objetivo:
--   1. Garantir isolamento estrito por empresa_id nas tabelas de IA/WhatsApp
--      (ia_configuracoes, ia_padroes_treinamento, ia_conversas_historico)
--      e vales_colaboradores.
--   2. Remover brecha de acesso cruzado via responsavel_id em clientes, armas,
--      guias_trafego e autorizacoes_manejo.
--   3. Restringir leitura de usuarios_autorizados para impedir que uma empresa
--      enxergue colaboradores de outra empresa (mantendo vínculo B2C com CAC).
--   4. Limpar dados legados do escritório G CAC (00000000-...-0001) que
--      possam ter sido herdados/salvos em outras empresas assinantes.
-- ============================================================================

-- 1. BLINDAR RLS DAS TABELAS DE IA & WHATSAPP (antes abertas com OR true)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ia_configuracoes') THEN
    ALTER TABLE public.ia_configuracoes ENABLE ROW LEVEL SECURITY;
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

    -- Limpar eventual vazamento de credenciais do escritório principal salvo em outras empresas
    UPDATE public.ia_configuracoes
    SET
      whatsapp_status = 'desconectado',
      whatsapp_instancia = NULL,
      whatsapp_api_url = NULL,
      whatsapp_api_key = NULL,
      atualizado_em = NOW()
    WHERE empresa_id <> '00000000-0000-0000-0000-000000000001'
      AND (
        whatsapp_instancia = 'gcac'
        OR whatsapp_api_url ILIKE '%evolution-api-production-5ee0fec4%'
        OR whatsapp_api_key = '312C406D7B56-4393-95DA-594FC837D723'
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ia_padroes_treinamento') THEN
    ALTER TABLE public.ia_padroes_treinamento ENABLE ROW LEVEL SECURITY;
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
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ia_conversas_historico') THEN
    ALTER TABLE public.ia_conversas_historico ENABLE ROW LEVEL SECURITY;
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
  END IF;
END $$;

-- 2. BLINDAR RLS DE VALES DE COLABORADORES (antes aberta com USING (true))
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'vales_colaboradores') THEN
    ALTER TABLE public.vales_colaboradores ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "vales_colaboradores_all_policy" ON public.vales_colaboradores;
    DROP POLICY IF EXISTS "vales_colaboradores_tenant_policy" ON public.vales_colaboradores;
    CREATE POLICY "vales_colaboradores_tenant_policy" ON public.vales_colaboradores
      FOR ALL TO authenticated
      USING (
        LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
        OR empresa_id = public.get_auth_empresa_id()
      )
      WITH CHECK (
        LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
        OR empresa_id = public.get_auth_empresa_id()
      );
  END IF;
END $$;

-- 3. RESTRINGIR LEITURA DE USUARIOS_AUTORIZADOS (empresas não podem ver equipe de outras empresas)
CREATE OR REPLACE FUNCTION public.is_cac_individual_empresa(p_empresa_id UUID)
RETURNS BOOLEAN AS $$
  SELECT COALESCE(
    (SELECT tipo_conta = 'cac_individual' FROM public.empresas WHERE id = p_empresa_id LIMIT 1),
    FALSE
  );
$$ LANGUAGE sql SECURITY DEFINER;

DROP POLICY IF EXISTS "usuarios_autorizados_select" ON public.usuarios_autorizados;
DROP POLICY IF EXISTS "usuarios_autorizados_select_policy" ON public.usuarios_autorizados;
CREATE POLICY "usuarios_autorizados_select" ON public.usuarios_autorizados
  FOR SELECT TO authenticated
  USING (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR LOWER(email) = LOWER(auth.jwt() ->> 'email')
    OR empresa_id = public.get_auth_empresa_id()
    OR public.is_cac_individual_empresa(empresa_id)
  );

-- 4. REMOVER ACESSO CRUZADO VIA responsavel_id EM CLIENTES / ARMAS / GTS / MANEJOS
-- Limpar eventuais responsavel_id apontando para usuário de OUTRA empresa
UPDATE public.clientes c
SET responsavel_id = NULL
FROM public.usuarios_autorizados u
WHERE c.responsavel_id = u.id
  AND c.empresa_id IS NOT NULL
  AND u.empresa_id IS NOT NULL
  AND c.empresa_id <> u.empresa_id;

DROP POLICY IF EXISTS clientes_policy ON public.clientes;
CREATE POLICY clientes_policy ON public.clientes
  FOR ALL TO authenticated
  USING (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
    OR EXISTS (
      SELECT 1 FROM public.vinculos_despachante_cac v
      WHERE v.status = 'ativo'
      AND v.despachante_empresa_id = public.get_auth_empresa_id()
      AND v.cac_empresa_id = empresa_id
    )
  )
  WITH CHECK (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
    OR EXISTS (
      SELECT 1 FROM public.vinculos_despachante_cac v
      WHERE v.status = 'ativo'
      AND v.despachante_empresa_id = public.get_auth_empresa_id()
      AND v.cac_empresa_id = empresa_id
    )
  );

DROP POLICY IF EXISTS armas_policy ON public.armas;
CREATE POLICY armas_policy ON public.armas
  FOR ALL TO authenticated
  USING (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
    OR EXISTS (
      SELECT 1 FROM public.clientes c
      JOIN public.vinculos_despachante_cac v
        ON v.cac_empresa_id = c.empresa_id
       AND v.status = 'ativo'
       AND v.despachante_empresa_id = public.get_auth_empresa_id()
      WHERE c.id = cliente_id
    )
  )
  WITH CHECK (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
    OR EXISTS (
      SELECT 1 FROM public.clientes c
      JOIN public.vinculos_despachante_cac v
        ON v.cac_empresa_id = c.empresa_id
       AND v.status = 'ativo'
       AND v.despachante_empresa_id = public.get_auth_empresa_id()
      WHERE c.id = cliente_id
    )
  );

DROP POLICY IF EXISTS guias_trafego_policy ON public.guias_trafego;
CREATE POLICY guias_trafego_policy ON public.guias_trafego
  FOR ALL TO authenticated
  USING (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
    OR EXISTS (
      SELECT 1 FROM public.armas a
      JOIN public.clientes c ON c.id = a.cliente_id
      JOIN public.vinculos_despachante_cac v
        ON v.cac_empresa_id = c.empresa_id
       AND v.status = 'ativo'
       AND v.despachante_empresa_id = public.get_auth_empresa_id()
      WHERE a.id = arma_id
    )
  )
  WITH CHECK (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
    OR EXISTS (
      SELECT 1 FROM public.armas a
      JOIN public.clientes c ON c.id = a.cliente_id
      JOIN public.vinculos_despachante_cac v
        ON v.cac_empresa_id = c.empresa_id
       AND v.status = 'ativo'
       AND v.despachante_empresa_id = public.get_auth_empresa_id()
      WHERE a.id = arma_id
    )
  );

DROP POLICY IF EXISTS autorizacoes_manejo_policy ON public.autorizacoes_manejo;
CREATE POLICY autorizacoes_manejo_policy ON public.autorizacoes_manejo
  FOR ALL TO authenticated
  USING (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
    OR EXISTS (
      SELECT 1 FROM public.clientes c
      JOIN public.vinculos_despachante_cac v
        ON v.cac_empresa_id = c.empresa_id
       AND v.status = 'ativo'
       AND v.despachante_empresa_id = public.get_auth_empresa_id()
      WHERE c.id = cliente_id
    )
  )
  WITH CHECK (
    LOWER(auth.jwt() ->> 'email') = 'gui.gomesassis@gmail.com'
    OR empresa_id = public.get_auth_empresa_id()
    OR EXISTS (
      SELECT 1 FROM public.clientes c
      JOIN public.vinculos_despachante_cac v
        ON v.cac_empresa_id = c.empresa_id
       AND v.status = 'ativo'
       AND v.despachante_empresa_id = public.get_auth_empresa_id()
      WHERE c.id = cliente_id
    )
  );

-- 5. REMOVER DEFAULTS DO ESCRITÓRIO PRINCIPAL EM NOVAS EMPRESAS E LIMPAR HERANÇAS INDEVIDAS
ALTER TABLE public.empresas ALTER COLUMN responsavel_nome DROP DEFAULT;
ALTER TABLE public.empresas ALTER COLUMN clube_parceiro_padrao DROP DEFAULT;

UPDATE public.empresas
SET responsavel_nome = NULL
WHERE id <> '00000000-0000-0000-0000-000000000001'
  AND UPPER(TRIM(COALESCE(responsavel_nome, ''))) = 'GUILHERME GOMES';

UPDATE public.empresas
SET clube_parceiro_padrao = NULL
WHERE id <> '00000000-0000-0000-0000-000000000001'
  AND UPPER(TRIM(COALESCE(clube_parceiro_padrao, ''))) IN (
    'CLUBE DE TIRO E CAÇA PRÓ TIRO',
    'CLUBE DE TIRO E CAÇA PRÓ TIRO (JATAÍ)'
  );
