// Supabase Edge Function — Gerador de Manual de Instruções Personalizado com IA (Portal G-CAC)
// Analisa o perfil (Psicóloga PF, Instrutor IAT, Despachante, CAC), o cargo (Admin/Colaborador)
// e a lista EXATA de módulos/recursos liberados para aquele usuário, gerando um roteiro didático
// fiel às telas reais do Portal G-CAC para montagem em PDF.
// Deploy: npx supabase functions deploy gerar-manual-usuario --no-verify-jwt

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

const MODELOS_FALLBACK = [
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
  const envKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
  if (envKey) return { apiKey: envKey };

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ erro: 'Método não permitido.' }, 405);
  }

  try {
    // 1. Validar sessão autenticada
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ erro: 'Sessão não autenticada. Faça login novamente.' }, 401);
    }

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !userData?.user?.email) {
      return jsonResponse({ erro: 'Sessão inválida ou expirada.' }, 401);
    }

    const emailLower = userData.user.email.trim().toLowerCase();

    const { data: usuariosRows } = await supabaseAdmin
      .from('usuarios_autorizados')
      .select('id, empresa_id, role, ativo')
      .ilike('email', emailLower)
      .eq('ativo', true)
      .limit(5);

    const usuarioAdmin = (usuariosRows || []).find((u: any) => u.role === 'admin');
    if (!usuarioAdmin) {
      return jsonResponse({ erro: 'Apenas administradores podem gerar manuais personalizados.' }, 403);
    }

    // 2. Ler payload da solicitação
    const body = await req.json().catch(() => null);
    if (!body || !body.destinatario || !Array.isArray(body.funcoesDetalhadas)) {
      return jsonResponse({ erro: 'Dados insuficientes para gerar o manual.' }, 400);
    }

    const {
      destinatario,
      empresaId,
      usuarioId,
      empresaNome,
      tipoConta,
      tipoContaLabel,
      urlPortal,
      funcoesDetalhadas,
      permissoesEspeciais,
      observacoesAdmin,
    } = body;

    // 2.1 Consultar estado REAL e ATUAL da conta no banco (configurações de push, recursos, etc.)
    let empresaLive: any = null;
    if (empresaId) {
      const { data: empRow } = await supabaseAdmin
        .from('empresas')
        .select('id, nome, tipo_conta, push_diario_ativo, push_diario_horario, valor_laudo_padrao, recursos_liberados, despachantes_parceiros, clubes_parceiros')
        .eq('id', empresaId)
        .maybeSingle();
      if (empRow) {
        empresaLive = empRow;
      } else {
        const { data: empFallback } = await supabaseAdmin
          .from('empresas')
          .select('id, nome, tipo_conta, recursos_liberados')
          .eq('id', empresaId)
          .maybeSingle();
        empresaLive = empFallback;
      }
    }

    let usuarioLive: any = null;
    if (usuarioId) {
      const { data: userRow } = await supabaseAdmin
        .from('usuarios_autorizados')
        .select('id, nome, email, role, permissoes, ativo')
        .eq('id', usuarioId)
        .maybeSingle();
      usuarioLive = userRow;
    }

    const pushAtivoLive = empresaLive?.push_diario_ativo !== false;
    const horarioPadraoPerfil = (tipoConta === 'psicologa' || tipoConta === 'instrutor') ? '18:30' : '09:00';
    const pushHorarioLive = empresaLive?.push_diario_horario || horarioPadraoPerfil;
    const temAcessoConfig = funcoesDetalhadas.some((f: any) => f.slug === 'config');

    const estadoPushTexto = pushAtivoLive
      ? `Notificação diária automática: ATIVADA atualmente para às ${pushHorarioLive} (horário de Brasília) — porém este horário NÃO é fixo; pode ser alterado livremente (entre 07:00 e 22:30) ou desativado a qualquer momento em Configurações${temAcessoConfig ? '.' : ' (pelo administrador da conta).'}`
      : `Notificação diária automática: atualmente DESATIVADA nesta conta (pode ser reativada e configurada para qualquer horário entre 07:00 e 22:30 em Configurações${temAcessoConfig ? '' : ' pelo administrador da conta'}).`;

    const qtdDespParceiros = Array.isArray(empresaLive?.despachantes_parceiros)
      ? empresaLive.despachantes_parceiros.length
      : 0;
    const qtdClubesParceiros = Array.isArray(empresaLive?.clubes_parceiros)
      ? empresaLive.clubes_parceiros.length
      : 0;

    const credencial = await resolverChaveGemini(usuarioAdmin.empresa_id);
    if (!credencial?.apiKey) {
      return jsonResponse(
        { erro: 'Chave Gemini não configurada no servidor.' },
        503
      );
    }

    const listaFuncoesTexto = funcoesDetalhadas
      .map((f: any, idx: number) => {
        const recursosStr = Array.isArray(f.recursos) && f.recursos.length > 0
          ? `\n   Recursos reais desta tela:\n   - ${f.recursos.join('\n   - ')}`
          : '';
        return `${idx + 1}. ${f.titulo} (menu: "${f.menu}") — ${f.descricao}${recursosStr}`;
      })
      .join('\n\n');

    const especiaisTexto = Array.isArray(permissoesEspeciais) && permissoesEspeciais.length > 0
      ? permissoesEspeciais.join('; ')
      : 'Nenhuma permissão especial extra (foco em operação segura sem exclusões acidentais).';

    const prompt = `Você é o especialista de onboarding e treinamento oficial da plataforma **Portal G-CAC**.
Sua tarefa é redigir um **Manual de Instruções Personalizado** em português do Brasil, claro, objetivo, acolhedor e prático, que será diagramado em PDF e enviado no WhatsApp para um(a) novo(a) usuário(a).

DADOS DO DESTINATÁRIO:
- Nome: ${usuarioLive?.nome || destinatario.nome}
- E-mail de login (Google): ${usuarioLive?.email || destinatario.email}
- Cargo / Papel: ${destinatario.cargoLabel}
- Conta / Clínica / Escritório: ${empresaLive?.nome || empresaNome}
- Tipo de Conta: ${tipoContaLabel} (${tipoConta})
- Endereço de acesso do Portal: ${urlPortal || 'https://portalgcac.com.br'}

CONFIGURAÇÕES REAIS DA CONTA VERIFICADAS AGORA NO SISTEMA:
- ${estadoPushTexto}
${qtdDespParceiros > 0 ? `- Despachantes parceiros já pré-cadastrados na conta: ${qtdDespParceiros}` : ''}
${qtdClubesParceiros > 0 ? `- Clubes/estandes já pré-cadastrados na conta: ${qtdClubesParceiros}` : ''}

FUNÇÕES E MÓDULOS EXATAMENTE LIBERADOS PARA ESTE USUÁRIO (FONTE ÚNICA DA VERDADE):
${listaFuncoesTexto}

PERMISSÕES ESPECIAIS DESTE USUÁRIO:
${especiaisTexto}

${observacoesAdmin ? `OBSERVAÇÃO / FOCO EXTRA SOLICITADO PELO ADMINISTRADOR:\n${observacoesAdmin}\n` : ''}

REGRAS OBRIGATÓRIAS (INQUEBRÁVEIS):
1. NUNCA mencione, cite ou ensine módulos que NÃO estejam na lista "FUNÇÕES E MÓDULOS EXATAMENTE LIBERADOS" acima! (Ex: se não tem Financeiro, NÃO cite Financeiro; se não tem Ordens de Serviço, NÃO cite O.S.; se não tem Configurações, NÃO diga para o usuário abrir Configurações).
2. NUNCA invente botões, telas ou menus que não existam na descrição fornecida. Baseie-se fielmente nos recursos reais listados acima.
3. NUNCA diga que existe um horário fixo às 18:30h ou 09:00h para notificações! Respeite fielmente o bloco "CONFIGURAÇÕES REAIS DA CONTA VERIFICADAS AGORA NO SISTEMA": o lembrete diário é personalizável (de 07:00 até 22:30) ou pode ser desativado.
4. Use SEMPRE o termo "Polícia Federal" (nunca use "SINARM" ou "Exército" para laudos/CR atuais).
5. Escreva em linguagem simples, direta e humana — ideal para alguém que está usando o sistema pela primeira vez hoje (inclusive pelo celular ou computador).
6. Não use markdown com asteriscos (** ou ##) nem emojis dentro dos textos, pois será renderizado diretamente em PDF com tipografia limpa.
7. Para cada módulo liberado na lista acima, crie 1 capítulo correspondente em "capitulos", com passos numerados bem práticos (3 a 6 passos por capítulo) e 1 "dicaPratica" valiosa.
8. Inclua em "primeiroAcesso" o passo a passo exato de entrar usando o e-mail Google (${usuarioLive?.email || destinatario.email}) e como adicionar o Portal G-CAC à tela inicial do celular (iPhone Safari / Android Chrome) para funcionar como aplicativo.

RETORNE EXCLUSIVAMENTE UM JSON VÁLIDO no formato exato:
{
  "tituloManual": "Manual de Instruções — <perfil curto>",
  "subtitulo": "Guia prático personalizado para <nome> (<conta>)",
  "mensagemBoasVindas": "Parágrafo curto e acolhedor dando boas-vindas ao Portal G-CAC...",
  "primeiroAcesso": [
    "Passo 1...",
    "Passo 2...",
    "Passo 3...",
    "Passo 4..."
  ],
  "capitulos": [
    {
      "titulo": "Nome do Módulo / Tela",
      "resumo": "1 a 2 frases explicando para que serve na prática.",
      "passos": [
        "Passo prático 1...",
        "Passo prático 2...",
        "Passo prático 3..."
      ],
      "dicaPratica": "Uma dica de ouro do dia a dia para evitar retrabalho."
    }
  ],
  "rotinaSugerida": [
    "Início do dia: ...",
    "Durante o atendimento: ...",
    "Final do dia: ..."
  ],
  "duvidasFrequentes": [
    {
      "pergunta": "Dúvida real comum de iniciante?",
      "resposta": "Resposta direta e tranquila."
    }
  ]
}`;

    const modelosTentativas = [
      ...MODELOS_FALLBACK,
      ...(credencial.modeloPreferencial ? [credencial.modeloPreferencial] : []),
    ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

    const payloadGemini = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.35,
        topP: 0.9,
        maxOutputTokens: 3200,
        responseMimeType: 'application/json',
      },
    };

    let ultimoErro = '';
    let manualGerado: any = null;
    let modeloUsado = '';

    for (const modelo of modelosTentativas) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(credencial.apiKey)}`;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadGemini),
          signal: AbortSignal.timeout(30000),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const errMsg = data?.error?.message || `HTTP ${res.status}`;
          ultimoErro = errMsg;
          if (isRetryableModelError(errMsg, res.status)) continue;
          break;
        }

        const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!texto) {
          ultimoErro = 'Resposta vazia do modelo.';
          continue;
        }

        const jsonLimpo = texto
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();

        manualGerado = JSON.parse(jsonLimpo);
        modeloUsado = modelo;
        break;
      } catch (err: any) {
        ultimoErro = err?.message || String(err);
        continue;
      }
    }

    if (!manualGerado) {
      return jsonResponse(
        { erro: `Não foi possível gerar o conteúdo com a IA (${ultimoErro || 'falha de comunicação'}).` },
        502
      );
    }

    return jsonResponse({ ok: true, manual: manualGerado, modeloUtilizado: modeloUsado }, 200);
  } catch (err: any) {
    console.error('[gerar-manual-usuario] Erro inesperado:', err);
    return jsonResponse({ erro: err?.message || 'Erro interno ao gerar o manual.' }, 500);
  }
});
