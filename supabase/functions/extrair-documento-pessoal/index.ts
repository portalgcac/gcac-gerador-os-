// Supabase Edge Function — Extração Inteligente de Documento Pessoal (CNH / RG / CIN)
// Lê PDF (incluindo CNH Digital SENATRAN) e imagens (JPG/PNG/WEBP, 1 ou 2 lados) via Google Gemini Vision.
// Segurança: valida JWT do usuário autenticado e mantém a chave Gemini 100% server-side.
// Deploy: npx supabase functions deploy extrair-documento-pessoal --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const EMPRESA_PRINCIPAL_ID = '00000000-0000-0000-0000-000000000001';

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MIME_PERMITIDOS = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MODELOS_VISAO_FALLBACK = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function validarCpf(cpfRaw: string): boolean {
  const cpf = (cpfRaw || '').replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(cpf.charAt(i), 10) * (10 - i);
  let r = (soma * 10) % 11;
  if (r === 10 || r === 11) r = 0;
  if (r !== parseInt(cpf.charAt(9), 10)) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(cpf.charAt(i), 10) * (11 - i);
  r = (soma * 10) % 11;
  if (r === 10 || r === 11) r = 0;
  return r === parseInt(cpf.charAt(10), 10);
}

function formatarCpf(cpfRaw: string): string {
  const digits = (cpfRaw || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length !== 11) return digits;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

function normalizarDataNascimento(valor: string): string {
  const limpo = (valor || '').trim();
  if (!limpo) return '';

  let ano = 0;
  let mes = 0;
  let dia = 0;

  const iso = limpo.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const br = limpo.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

  if (iso) {
    ano = Number(iso[1]);
    mes = Number(iso[2]);
    dia = Number(iso[3]);
  } else if (br) {
    dia = Number(br[1]);
    mes = Number(br[2]);
    ano = Number(br[3]);
  } else {
    return '';
  }

  const anoAtual = new Date().getFullYear();
  if (ano < 1900 || ano > anoAtual || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return '';
  }

  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) {
    return '';
  }

  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function limparTextoMaiusculo(valor: unknown): string {
  if (typeof valor !== 'string') return '';
  return valor
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function isRetryableModelError(msg: string, status: number): boolean {
  const m = (msg || '').toLowerCase();
  return (
    status === 404 ||
    status === 429 ||
    status === 503 ||
    m.includes('not found') ||
    m.includes('not supported') ||
    m.includes('no longer available') ||
    m.includes('deprecated') ||
    m.includes('quota exceeded') ||
    m.includes('exceeded your current quota') ||
    m.includes('high demand') ||
    m.includes('overloaded') ||
    m.includes('temporary')
  );
}

async function resolverChaveGemini(empresaId?: string | null): Promise<{ apiKey: string; modeloPreferencial?: string } | null> {
  // 1. Secret central do Supabase (ideal para SaaS multi-tenant)
  const envKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
  if (envKey) {
    return { apiKey: envKey };
  }

  // 2. Fallback seguro server-side: chave configurada na própria empresa
  if (empresaId) {
    const { data: cfgEmpresa } = await supabaseAdmin
      .from('ia_configuracoes')
      .select('gemini_api_key, modelo_gemini')
      .eq('empresa_id', empresaId)
      .maybeSingle();

    if (cfgEmpresa?.gemini_api_key?.trim()) {
      return {
        apiKey: cfgEmpresa.gemini_api_key.trim(),
        modeloPreferencial: cfgEmpresa.modelo_gemini || undefined,
      };
    }
  }

  // 3. Fallback SaaS central: chave da empresa principal (permite Psicóloga, Instrutor e novos tenants usarem sem configurar API Key)
  const { data: cfgPrincipal } = await supabaseAdmin
    .from('ia_configuracoes')
    .select('gemini_api_key, modelo_gemini')
    .eq('empresa_id', EMPRESA_PRINCIPAL_ID)
    .maybeSingle();

  if (cfgPrincipal?.gemini_api_key?.trim()) {
    return {
      apiKey: cfgPrincipal.gemini_api_key.trim(),
      modeloPreferencial: cfgPrincipal.modelo_gemini || undefined,
    };
  }

  // 4. Último fallback: qualquer chave ativa em ia_configuracoes
  const { data: cfgQualquer } = await supabaseAdmin
    .from('ia_configuracoes')
    .select('gemini_api_key, modelo_gemini')
    .not('gemini_api_key', 'is', null)
    .neq('gemini_api_key', '')
    .limit(1)
    .maybeSingle();

  if (cfgQualquer?.gemini_api_key?.trim()) {
    return {
      apiKey: cfgQualquer.gemini_api_key.trim(),
      modeloPreferencial: cfgQualquer.modelo_gemini || undefined,
    };
  }

  return null;
}

const PROMPT_EXTRACAO = `Você é um especialista em leitura de documentos brasileiros de identificação civil (CNH física, CNH Digital SENATRAN em PDF, RG estadual antigo e Nova CIN - Carteira de Identidade Nacional).

Analise cuidadosamente a(s) imagem(ns) ou PDF anexado(s) e extraia os dados do titular.

REGRAS CRÍTICAS DE EXTRAÇÃO:
1. "tipoDocumento": classifique como "CNH", "CIN" (Nova Carteira de Identidade Nacional), "RG" (RG estadual tradicional), "OUTRO" ou "ILEGIVEL".
2. "nome": Nome completo do titular exatamente como impresso (SEM abreviações inventadas).
3. "cpf": Somente os 11 dígitos ou formatado 000.000.000-00. Na Nova CIN, o campo "Registro Geral - CPF" É o CPF.
4. "rg":
   - Na CNH: copie o campo "4c DOC IDENTIDADE / ÓRG EMISSOR / UF" (ex: "1885021 SSP GO").
   - No RG tradicional: número do Registro Geral + sigla do órgão expedidor + UF (ex: "1885021 DGPC GO").
   - Na Nova CIN (onde o Registro Geral é o próprio CPF): informe o número do Registro Geral seguido da sigla curta do órgão expedidor e UF (ex: "600.282.541-04 PC GO" ou "600.282.541-04 SSP GO" — abrevie "POLÍCIA CIVIL DE GOIÁS" para "PC GO", "SECRETARIA DE SEGURANÇA PÚBLICA" para "SSP <UF>", "INSTITUTO DE IDENTIFICAÇÃO" para "II <UF>").
5. "dataNascimento": Formato ESTRITO "YYYY-MM-DD". ATENÇÃO: NÃO confunda com Data de Emissão, Data de Validade ou 1ª Habilitação! Pegue EXCLUSIVAMENTE a Data de Nascimento.
6. "nomePai" e "nomeMae" (FILIAÇÃO):
   - MUITO CUIDADO: na Nova CIN e em muitos RGs, o nome da MÃE pode aparecer na 1ª linha e o nome do PAI na 2ª linha! NÃO assuma cegamente que a 1ª linha é o pai.
   - Analise os prenomes e eventuais rótulos para atribuir corretamente o nome masculino a "nomePai" e o nome feminino a "nomeMae".
   - Se constar apenas um nome na filiação (ex: somente mãe), preencha apenas o campo correspondente e deixe o outro como "".
7. Se algum campo não estiver visível ou legível no documento (por exemplo, foto apenas da frente do RG sem filiação), retorne "" nesse campo. NUNCA invente ou adivinhe dados.

RETORNE EXCLUSIVAMENTE UM OBJETO JSON VÁLIDO com estas chaves exatas:
{
  "tipoDocumento": "CNH",
  "nome": "",
  "cpf": "",
  "rg": "",
  "dataNascimento": "",
  "nomePai": "",
  "nomeMae": "",
  "observacao": ""
}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ erro: 'Método não permitido.' }, 405);
  }

  try {
    // 1. Autenticação obrigatória via JWT do Supabase Auth
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ erro: 'Sessão não autenticada. Faça login novamente.' }, 401);
    }

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !userData?.user?.email) {
      return jsonResponse({ erro: 'Sessão inválida ou expirada. Recarregue o sistema e tente novamente.' }, 401);
    }

    const emailLower = userData.user.email.trim().toLowerCase();

    // 2. Verificar usuário autorizado ativo e tipo de conta
    const { data: usuariosRows } = await supabaseAdmin
      .from('usuarios_autorizados')
      .select('id, empresa_id, role, ativo, empresas(tipo_conta)')
      .ilike('email', emailLower)
      .eq('ativo', true)
      .limit(5);

    const usuarioAtivo = (usuariosRows || []).find(
      (u: any) => u.empresa_id === EMPRESA_PRINCIPAL_ID
    ) || (usuariosRows || []).find((u: any) => Boolean(u.empresa_id)) || (usuariosRows || [])[0];

    if (!usuarioAtivo) {
      return jsonResponse({ erro: 'Usuário sem permissão ativa para leitura de documentos.' }, 403);
    }

    const tipoConta = (usuarioAtivo as any)?.empresas?.tipo_conta || 'empresa';
    const permitido =
      usuarioAtivo.role === 'admin' ||
      ['empresa', 'psicologa', 'instrutor'].includes(tipoConta);

    if (!permitido) {
      return jsonResponse({ erro: 'Recurso disponível para Despachantes, Psicólogos e Instrutores.' }, 403);
    }

    // 3. Validar payload dos arquivos
    const body = await req.json().catch(() => null);
    const arquivosInput = Array.isArray(body?.arquivos) ? body.arquivos : [];

    if (arquivosInput.length === 0 || arquivosInput.length > 2) {
      return jsonResponse({ erro: 'Envie 1 ou 2 arquivos (PDF ou imagem JPG/PNG/WEBP).' }, 400);
    }

    const parts: any[] = [{ text: PROMPT_EXTRACAO }];

    for (let idx = 0; idx < arquivosInput.length; idx++) {
      const arq = arquivosInput[idx];
      let mimeType = String(arq?.mimeType || '').toLowerCase().trim();
      let base64Limpo = String(arq?.base64 || '').trim();

      // Aceita tanto data URL completa quanto base64 puro
      const dataUrlMatch = base64Limpo.match(/^data:([^;]+);base64,(.+)$/s);
      if (dataUrlMatch) {
        if (!mimeType) mimeType = dataUrlMatch[1].toLowerCase().trim();
        base64Limpo = dataUrlMatch[2].trim();
      }

      if (mimeType === 'image/jpg') mimeType = 'image/jpeg';

      if (!MIME_PERMITIDOS.has(mimeType)) {
        return jsonResponse(
          { erro: `Formato não suportado (${mimeType || 'desconhecido'}). Use PDF, JPG, PNG ou WEBP.` },
          400
        );
      }

      if (!base64Limpo || base64Limpo.length > 14_000_000) {
        return jsonResponse(
          { erro: 'Arquivo muito grande para leitura (máximo ~10 MB). Tente uma foto mais leve.' },
          400
        );
      }

      parts.push({
        inlineData: {
          mimeType,
          data: base64Limpo,
        },
      });
    }

    // 4. Resolver chave Gemini no servidor (Secret -> Empresa -> Central SaaS)
    const credencial = await resolverChaveGemini(usuarioAtivo.empresa_id);
    if (!credencial?.apiKey) {
      return jsonResponse(
        { erro: 'Motor de IA não configurado no servidor (defina o secret GEMINI_API_KEY ou a chave em Configurações de IA).' },
        503
      );
    }

    const modelosTentativas = [
      ...MODELOS_VISAO_FALLBACK,
      ...(credencial.modeloPreferencial ? [credencial.modeloPreferencial] : []),
    ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

    const payloadGemini = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.1,
        topP: 0.9,
        maxOutputTokens: 700,
        responseMimeType: 'application/json',
      },
    };

    let ultimoErro = '';
    let resultadoBruto: any = null;
    let modeloUsado = '';

    for (const modelo of modelosTentativas) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(credencial.apiKey)}`;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadGemini),
          signal: AbortSignal.timeout(25000),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          const errMsg = data?.error?.message || `HTTP ${res.status}`;
          ultimoErro = errMsg;
          if (isRetryableModelError(errMsg, res.status)) {
            continue;
          }
          break;
        }

        const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!texto) {
          ultimoErro = 'Resposta vazia do modelo de visão.';
          continue;
        }

        // Remove eventuais cercas ```json ... ```
        const jsonLimpo = texto
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();

        resultadoBruto = JSON.parse(jsonLimpo);
        modeloUsado = modelo;
        break;
      } catch (err: any) {
        ultimoErro = err?.message || String(err);
        continue;
      }
    }

    if (!resultadoBruto) {
      return jsonResponse(
        { erro: `Não foi possível ler o documento com a IA no momento (${ultimoErro || 'falha de comunicação'}).` },
        502
      );
    }

    const cpfRaw = String(resultadoBruto.cpf || '');
    const cpfDigitos = cpfRaw.replace(/\D/g, '');
    const cpfValido = cpfDigitos.length === 11 ? validarCpf(cpfDigitos) : false;
    const cpfFormatado = cpfDigitos.length === 11 ? formatarCpf(cpfDigitos) : cpfRaw.trim();

    const tipoDocRaw = limparTextoMaiusculo(resultadoBruto.tipoDocumento);
    const tipoDocumento = ['CNH', 'RG', 'CIN', 'OUTRO', 'ILEGIVEL'].includes(tipoDocRaw)
      ? tipoDocRaw
      : 'OUTRO';

    const dados = {
      tipoDocumento,
      nome: limparTextoMaiusculo(resultadoBruto.nome),
      cpf: cpfFormatado,
      cpfValido,
      rg: limparTextoMaiusculo(resultadoBruto.rg),
      dataNascimento: normalizarDataNascimento(String(resultadoBruto.dataNascimento || '')),
      nomePai: limparTextoMaiusculo(resultadoBruto.nomePai),
      nomeMae: limparTextoMaiusculo(resultadoBruto.nomeMae),
      observacao: typeof resultadoBruto.observacao === 'string' ? resultadoBruto.observacao.trim() : '',
      modeloUtilizado: modeloUsado,
    };

    return jsonResponse({ ok: true, dados }, 200);
  } catch (err: any) {
    console.error('[extrair-documento-pessoal] Erro inesperado:', err);
    return jsonResponse({ erro: err?.message || 'Erro interno ao processar o documento.' }, 500);
  }
});
