-- ============================================================================
-- MIGRAÇÃO: DOCUMENTO PESSOAL (CNH / RG / CIN) NO CADASTRO DE CLIENTES
--           + BUCKET PRIVADO MULTI-TENANT (LGPD)
-- Data: 2026-12-28
-- ============================================================================

-- 1. Coluna para guardar a referência privada do documento pessoal do cliente
--    Formato salvo pelo app: storage://documentos-pessoais/<empresa_id>/clientes/<cliente_id>/doc_pessoal_<uuid>.<ext>
ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS documento_pessoal_url TEXT;

-- 2. Bucket PRIVADO (public = false) exclusivo para documentos pessoais sensíveis (CNH / RG / CIN)
--    Limite de 10 MB por arquivo e apenas PDF ou imagens comuns.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documentos-pessoais',
  'documentos-pessoais',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 3. Políticas RLS no Storage (isolamento estrito por empresa_id na 1ª pasta do caminho)
DROP POLICY IF EXISTS "documentos_pessoais_select_tenant" ON storage.objects;
DROP POLICY IF EXISTS "documentos_pessoais_insert_tenant" ON storage.objects;
DROP POLICY IF EXISTS "documentos_pessoais_update_tenant" ON storage.objects;
DROP POLICY IF EXISTS "documentos_pessoais_delete_tenant" ON storage.objects;

CREATE POLICY "documentos_pessoais_select_tenant"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'documentos-pessoais'
  AND (
    (storage.foldername(name))[1] = public.get_auth_empresa_id()::text
    OR public.is_auth_user_admin()
  )
);

CREATE POLICY "documentos_pessoais_insert_tenant"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'documentos-pessoais'
  AND (
    (storage.foldername(name))[1] = public.get_auth_empresa_id()::text
    OR public.is_auth_user_admin()
  )
);

CREATE POLICY "documentos_pessoais_update_tenant"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'documentos-pessoais'
  AND (
    (storage.foldername(name))[1] = public.get_auth_empresa_id()::text
    OR public.is_auth_user_admin()
  )
)
WITH CHECK (
  bucket_id = 'documentos-pessoais'
  AND (
    (storage.foldername(name))[1] = public.get_auth_empresa_id()::text
    OR public.is_auth_user_admin()
  )
);

CREATE POLICY "documentos_pessoais_delete_tenant"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'documentos-pessoais'
  AND (
    (storage.foldername(name))[1] = public.get_auth_empresa_id()::text
    OR public.is_auth_user_admin()
  )
);
