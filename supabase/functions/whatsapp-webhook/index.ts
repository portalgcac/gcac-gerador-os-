// Supabase Edge Function — Webhook 24/7 do WhatsApp (Evolution API + Google Gemini)
// Recebe eventos MESSAGES_UPSERT da Evolution API em tempo real, mesmo com navegador/PC fechado.
// Respeita rigorosamente o modo de operação (copiloto, fora_expediente, automatico, desativado),
// horário comercial (America/Sao_Paulo), transbordo humano, tabela de serviços, laudos e taxa de pista.
// Deploy: npx supabase functions deploy whatsapp-webhook --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

const MODELOS_FALLBACK = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function normalizarTexto(valor: string): string {
  return (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function extrairPartesTelefoneBR(valor: string) {
  const digitos = (valor || '').replace(/@.*$/, '').replace(/\D/g, '');
  let semDdi = digitos;
  if (semDdi.startsWith('55') && semDdi.length >= 12) {
    semDdi = semDdi.slice(2);
  }
  const ddd = semDdi.length >= 10 ? semDdi.slice(0, 2) : '';
  const ultimos8 = semDdi.length >= 8 ? semDdi.slice(-8) : '';
  return { digitos, semDdi, ddd, ultimos8 };
}

function extrairCpfDeTexto(texto: string): string | null {
  const matches = (texto || '').match(/(?:\d{3}\.?\d{3}\.?\d{3}-?\d{2})/g) || [];
  for (const m of matches) {
    const cpf = m.replace(/\D/g, '');
    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) continue;
    let soma = 0;
    for (let i = 0; i < 9; i++) soma += parseInt(cpf.charAt(i), 10) * (10 - i);
    let r = (soma * 10) % 11;
    if (r === 10 || r === 11) r = 0;
    if (r !== parseInt(cpf.charAt(9), 10)) continue;
    soma = 0;
    for (let i = 0; i < 10; i++) soma += parseInt(cpf.charAt(i), 10) * (11 - i);
    r = (soma * 10) % 11;
    if (r === 10 || r === 11) r = 0;
    if (r === parseInt(cpf.charAt(10), 10)) return cpf;
  }
  return null;
}

function obterAgoraBrasilia() {
  const agora = new Date();
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(agora);

  const weekday = (partes.find((p) => p.type === 'weekday')?.value || '').toLowerCase();
  const hora = parseInt(partes.find((p) => p.type === 'hour')?.value || '12', 10);
  const minuto = parseInt(partes.find((p) => p.type === 'minute')?.value || '0', 10);

  const mapaDias: Record<string, string> = {
    sun: 'dom',
    mon: 'seg',
    tue: 'ter',
    wed: 'qua',
    thu: 'qui',
    fri: 'sex',
    sat: 'sab',
  };
  const diaSlug = mapaDias[weekday] || 'seg';
  const saudacao = hora >= 5 && hora < 12 ? 'Bom dia' : hora >= 12 && hora < 18 ? 'Boa tarde' : 'Boa noite';
  return { diaSlug, hora, minuto, minutosDoDia: hora * 60 + minuto, saudacao };
}

function estaDentroDoExpediente(
  horarioInicio = '08:00',
  horarioFim = '18:00',
  diasAtendimento: string[] = ['seg', 'ter', 'qua', 'qui', 'sex']
): boolean {
  const { diaSlug, minutosDoDia } = obterAgoraBrasilia();
  const diasNorm = (diasAtendimento || ['seg', 'ter', 'qua', 'qui', 'sex']).map((d) => d.toLowerCase().slice(0, 3));
  if (!diasNorm.includes(diaSlug)) return false;

  const parseMin = (hhmm: string, fallback: number) => {
    const [h, m] = (hhmm || '').split(':').map((n) => parseInt(n, 10));
    if (Number.isNaN(h)) return fallback;
    return h * 60 + (Number.isNaN(m) ? 0 : m);
  };
  const ini = parseMin(horarioInicio, 8 * 60);
  const fim = parseMin(horarioFim, 18 * 60);
  return minutosDoDia >= ini && minutosDoDia < fim;
}

function extrairTextoMensagemEvolution(msgObj: any): string {
  if (!msgObj) return '';
  if (typeof msgObj.conversation === 'string') return msgObj.conversation.trim();
  if (typeof msgObj.extendedTextMessage?.text === 'string') return msgObj.extendedTextMessage.text.trim();
  if (typeof msgObj.imageMessage?.caption === 'string') return msgObj.imageMessage.caption.trim();
  if (typeof msgObj.documentMessage?.caption === 'string') return msgObj.documentMessage.caption.trim();
  if (typeof msgObj.buttonsResponseMessage?.selectedDisplayText === 'string') {
    return msgObj.buttonsResponseMessage.selectedDisplayText.trim();
  }
  if (typeof msgObj.listResponseMessage?.title === 'string') {
    return msgObj.listResponseMessage.title.trim();
  }
  return '';
}

function formatarMenuParaPrompt(opcoes: any[], nivel = 1, prefixo = ''): string {
  if (!Array.isArray(opcoes) || opcoes.length === 0) return '';
  const indent = '  '.repeat(nivel - 1);
  return opcoes
    .filter((op) => op && op.ativo !== false)
    .map((op) => {
      const codigo = prefixo ? `${prefixo}.${op.numero}` : op.numero;
      const temFilhos = Array.isArray(op.subOpcoes) && op.subOpcoes.length > 0;
      let linha = `${indent}- [Camada ${nivel} | Opção ${op.numero} (${codigo})] ${op.titulo}`;
      if (op.resposta) linha += `\n${indent}  Resposta cadastrada: "${String(op.resposta).trim()}"`;
      if (temFilhos) linha += `\n${formatarMenuParaPrompt(op.subOpcoes, nivel + 1, codigo)}`;
      return linha;
    })
    .join('\n');
}

async function chamarGemini(
  apiKey: string,
  modeloPreferido: string,
  temperatura: number,
  systemInstruction: string,
  historico: Array<{ remetente: string; mensagem: string }>,
  mensagemAtual: string
): Promise<string | null> {
  const modelos = Array.from(new Set([modeloPreferido || 'gemini-3.5-flash-lite', ...MODELOS_FALLBACK])).filter(Boolean);

  const contents: any[] = [];
  for (const h of historico) {
    if (!h.mensagem?.trim()) continue;
    const role = h.remetente === 'cliente' ? 'user' : 'model';
    if (contents.length > 0 && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += `\n${h.mensagem}`;
    } else {
      contents.push({ role, parts: [{ text: h.mensagem }] });
    }
  }
  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    contents[contents.length - 1].parts[0].text += `\n${mensagemAtual}`;
  } else {
    contents.push({ role: 'user', parts: [{ text: mensagemAtual }] });
  }

  for (const modelo of modelos) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            temperature: Math.min(Math.max(Number(temperatura) || 0.6, 0.1), 1.0),
            maxOutputTokens: 700,
          },
        }),
      });

      if (!res.ok) {
        if (res.status === 404 || res.status === 429 || res.status === 503) {
          continue;
        }
        const errTxt = await res.text().catch(() => '');
        console.error(`[whatsapp-webhook] Erro Gemini (${modelo}) HTTP ${res.status}:`, errTxt.slice(0, 300));
        continue;
      }

      const data = await res.json();
      const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (texto && typeof texto === 'string' && texto.trim()) {
        return texto.trim();
      }
    } catch (err) {
      console.error(`[whatsapp-webhook] Falha ao chamar modelo ${modelo}:`, err);
    }
  }
  return null;
}

async function enviarMensagemEvolution(
  apiUrl: string,
  apiKey: string,
  instancia: string,
  remoteJid: string,
  texto: string
): Promise<boolean> {
  try {
    const cleanUrl = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/message/sendText/${instancia}`, {
      method: 'POST',
      headers: {
        apikey: apiKey.trim(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        number: remoteJid,
        text: texto,
      }),
    });
    if (!res.ok) {
      console.error(`[whatsapp-webhook] Falha envio Evolution HTTP ${res.status}:`, await res.text().catch(() => ''));
      return false;
    }
    return true;
  } catch (err) {
    console.error('[whatsapp-webhook] Exceção ao enviar Evolution:', err);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method === 'GET') {
    return jsonResponse({ ok: true, service: 'gcac-whatsapp-webhook', status: 'online' });
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body) return jsonResponse({ ok: true, ignored: 'empty_body' });

    const eventName = String(body.event || '').toLowerCase();
    // Evolution API v2 envia 'messages.upsert' ou 'MESSAGES_UPSERT'
    if (eventName && !eventName.includes('messages.upsert') && !eventName.includes('messages_upsert')) {
      return jsonResponse({ ok: true, ignored: `event_${eventName}` });
    }

    const instanceName = String(body.instance || body.instanceName || '').trim();
    const dataMsg = Array.isArray(body.data) ? body.data[0] : body.data;
    const key = dataMsg?.key;

    if (!instanceName || !key?.remoteJid) {
      return jsonResponse({ ok: true, ignored: 'missing_instance_or_jid' });
    }

    const remoteJid = String(key.remoteJid);
    const fromMe = Boolean(key.fromMe);
    const messageId = String(key.id || '');
    const pushName = String(dataMsg?.pushName || '').trim();

    // Ignorar grupos, broadcast e mensagens enviadas pelo próprio escritório (anti-loop)
    if (fromMe || remoteJid.includes('@g.us') || remoteJid.includes('status@broadcast')) {
      return jsonResponse({ ok: true, ignored: 'from_me_or_group' });
    }

    const textoCliente = extrairTextoMensagemEvolution(dataMsg?.message);
    if (!textoCliente) {
      return jsonResponse({ ok: true, ignored: 'non_text_message' });
    }

    // 1. Localizar a empresa dona desta instância do WhatsApp
    const { data: iaConfig, error: errCfg } = await supabase
      .from('ia_configuracoes')
      .select('*')
      .eq('whatsapp_instancia', instanceName)
      .maybeSingle();

    if (errCfg || !iaConfig) {
      return jsonResponse({ ok: true, ignored: 'instance_not_registered' });
    }

    // Validação opcional de segurança pela apikey enviada pela Evolution
    const incomingApiKey = (req.headers.get('apikey') || body.apikey || '').trim();
    if (incomingApiKey && iaConfig.whatsapp_api_key && incomingApiKey !== iaConfig.whatsapp_api_key.trim()) {
      return jsonResponse({ ok: false, error: 'invalid_apikey' }, 401);
    }

    const empresaId = iaConfig.empresa_id;
    const modoOperacao = String(iaConfig.modo_operacao || 'copiloto');
    const telefoneLimpo = remoteJid.replace(/@.*/, '');

    // 2. Deduplicação por evolution_msg_id
    if (messageId) {
      const { data: jaExiste } = await supabase
        .from('ia_conversas_historico')
        .select('id')
        .eq('empresa_id', empresaId)
        .contains('metadata', { evolution_msg_id: messageId })
        .limit(1);

      if (jaExiste && jaExiste.length > 0) {
        return jsonResponse({ ok: true, ignored: 'duplicate_message' });
      }
    }

    // Se desativado, não processa nem gasta cota Gemini
    if (modoOperacao === 'desativado') {
      return jsonResponse({ ok: true, ignored: 'modo_desativado' });
    }

    // 3. Buscar empresa, clientes, serviços, laudos e padrões (isolado por empresa_id)
    const [
      { data: empresa },
      { data: clientes },
      { data: servicos },
      { data: profissionais },
      { data: locais },
      { data: padroes },
      { data: historicoRecenteDb },
    ] = await Promise.all([
      supabase.from('empresas').select('nome, razao_social_fantasia, responsavel_nome, clube_parceiro_padrao').eq('id', empresaId).maybeSingle(),
      supabase.from('clientes').select('id, nome, cpf, contato, filiado_pro_tiro, clube_filiado').eq('empresa_id', empresaId),
      supabase.from('servicos_config').select('nome, valor_padrao, valor_filiado, taxa_pf, exige_gru, categoria').eq('empresa_id', empresaId).order('nome'),
      supabase.from('profissionais_laudos').select('nome, tipo, locais_ids, valor_laudo, ativo').eq('empresa_id', empresaId).eq('ativo', true),
      supabase.from('locais_laudos').select('id, nome, taxa_pista_dia, ativo').eq('empresa_id', empresaId).eq('ativo', true),
      supabase.from('ia_padroes_treinamento').select('pergunta_gatilho, resposta_padrao').eq('empresa_id', empresaId).eq('aprovado', true).limit(15),
      supabase
        .from('ia_conversas_historico')
        .select('remetente, mensagem, status, metadata, criado_em')
        .eq('empresa_id', empresaId)
        .eq('telefone', telefoneLimpo)
        .order('criado_em', { ascending: false })
        .limit(8),
    ]);

    // Identificar cliente pelo telefone ou CPF no texto
    const telJid = extrairPartesTelefoneBR(remoteJid);
    const cpfNoTexto = extrairCpfDeTexto(textoCliente);
    let clienteEncontrado: any = null;

    if (Array.isArray(clientes)) {
      clienteEncontrado =
        clientes.find((c) => {
          if (!c.contato) return false;
          const t = extrairPartesTelefoneBR(c.contato);
          if (t.digitos && telJid.digitos && t.digitos === telJid.digitos) return true;
          if (t.semDdi && telJid.semDdi && t.semDdi === telJid.semDdi) return true;
          if (t.ddd && telJid.ddd && t.ddd === telJid.ddd && t.ultimos8 && t.ultimos8 === telJid.ultimos8) return true;
          return false;
        }) ||
        (cpfNoTexto
          ? clientes.find((c) => (c.cpf || '').replace(/\D/g, '') === cpfNoTexto)
          : null) ||
        null;
    }

    // 4. Registrar mensagem recebida do cliente no histórico
    await supabase.from('ia_conversas_historico').insert([
      {
        empresa_id: empresaId,
        cliente_id: clienteEncontrado?.id || null,
        telefone: telefoneLimpo,
        cliente_nome: clienteEncontrado?.nome || pushName || telefoneLimpo,
        remetente: 'cliente',
        mensagem: textoCliente,
        status: 'enviado',
        metadata: {
          evolution_msg_id: messageId,
          remote_jid: remoteJid,
          push_name: pushName,
          origem: 'webhook_24_7',
        },
      },
    ]);

    // 5. Verificar pausa humana ativa nas últimas 2 horas
    const duasHorasAtras = Date.now() - 2 * 60 * 60 * 1000;
    const pausaHumanaAtiva = (historicoRecenteDb || []).some((h: any) => {
      const ts = h.criado_em ? new Date(h.criado_em).getTime() : 0;
      return ts >= duasHorasAtras && Boolean(h.metadata?.pausa_humana);
    });

    if (pausaHumanaAtiva) {
      return jsonResponse({ ok: true, skipped: 'pausa_humana_ativa' });
    }

    // 6. Verificar se deve responder automaticamente ou apenas gerar sugestão (Copiloto)
    const dentroExpediente = estaDentroDoExpediente(
      iaConfig.horario_inicio,
      iaConfig.horario_fim,
      iaConfig.dias_atendimento
    );
    const deveEnviarAutomatico =
      modoOperacao === 'automatico' || (modoOperacao === 'fora_expediente' && !dentroExpediente);

    // 7. Transbordo humano imediato por palavras-chave
    const textoMin = normalizarTexto(textoCliente);
    const querHumano =
      textoMin === '5' ||
      textoMin.includes('atendente') ||
      textoMin.includes('guilherme') ||
      textoMin.includes('falar com alguem') ||
      textoMin.includes('humano') ||
      textoMin.includes('reclamacao') ||
      textoMin.includes('cancelar');

    const nomeEmpresa = empresa?.razao_social_fantasia || empresa?.nome || 'G CAC Despachante Bélico';
    const nomeResponsavel = empresa?.responsavel_nome || 'Guilherme Gomes';

    if (querHumano) {
      const msgHandoff = `Perfeito! Estou transferindo o seu atendimento agora mesmo para *${nomeResponsavel}*. Nossa equipe já foi notificada e responderá aqui em instantes! 🤝`;
      if (deveEnviarAutomatico && iaConfig.whatsapp_api_url && iaConfig.whatsapp_api_key) {
        await enviarMensagemEvolution(
          iaConfig.whatsapp_api_url,
          iaConfig.whatsapp_api_key,
          instanceName,
          remoteJid,
          msgHandoff
        );
      }

      await supabase.from('ia_conversas_historico').insert([
        {
          empresa_id: empresaId,
          cliente_id: clienteEncontrado?.id || null,
          telefone: telefoneLimpo,
          cliente_nome: clienteEncontrado?.nome || pushName || telefoneLimpo,
          remetente: deveEnviarAutomatico ? 'atendente' : 'ia_sugestao',
          mensagem: msgHandoff,
          status: deveEnviarAutomatico ? 'enviado' : 'pendente_aprovacao',
          metadata: { pausa_humana: true, remote_jid: remoteJid, origem: 'webhook_24_7_handoff' },
        },
      ]);

      await supabase.from('notificacoes_sistema').insert([
        {
          empresa_id: empresaId,
          titulo: `WhatsApp: ${clienteEncontrado?.nome || pushName || telefoneLimpo} pediu atendimento humano`,
          mensagem: `Mensagem: "${textoCliente.slice(0, 140)}"`,
          tipo: 'alerta',
          link: '/chat-whatsapp',
        },
      ]);

      return jsonResponse({ ok: true, action: 'human_handoff', sent: deveEnviarAutomatico });
    }

    // 8. Sem chave Gemini configurada → se fora do expediente automático, envia mensagem fixa fora do expediente
    const geminiApiKey = String(iaConfig.gemini_api_key || '').trim();
    if (!geminiApiKey) {
      if (deveEnviarAutomatico && !dentroExpediente && iaConfig.mensagem_fora_expediente && iaConfig.whatsapp_api_url && iaConfig.whatsapp_api_key) {
        await enviarMensagemEvolution(
          iaConfig.whatsapp_api_url,
          iaConfig.whatsapp_api_key,
          instanceName,
          remoteJid,
          iaConfig.mensagem_fora_expediente
        );
        return jsonResponse({ ok: true, action: 'fallback_fora_expediente' });
      }
      return jsonResponse({ ok: true, ignored: 'missing_gemini_key' });
    }

    // 9. Buscar O.S. e Agendamentos do cliente identificado (se houver)
    let resumoOS = 'Nenhuma Ordem de Serviço localizada para este contato.';
    let resumoAgendamentos = '';

    if (clienteEncontrado) {
      const [{ data: ordensCli }, { data: agsCli }] = await Promise.all([
        supabase
          .from('ordens')
          .select('numero, status, servicos')
          .eq('empresa_id', empresaId)
          .or(`cliente_id.eq.${clienteEncontrado.id},nome_cliente.ilike.%${clienteEncontrado.nome}%`)
          .order('criado_em', { ascending: false })
          .limit(5),
        supabase
          .from('agendamentos')
          .select('tipo, data, horario, local, profissional, status, confirmado')
          .eq('empresa_id', empresaId)
          .ilike('cliente_nome', `%${clienteEncontrado.nome}%`)
          .order('data', { ascending: false })
          .limit(5),
      ]);

      if (ordensCli && ordensCli.length > 0) {
        resumoOS = ordensCli
          .map((o: any) => {
            const srvs = Array.isArray(o.servicos)
              ? o.servicos.map((s: any) => `${s.nome} [${s.statusExecucao || 'Em andamento'}]`).join(', ')
              : 'Em andamento';
            return `O.S. #${o.numero}: ${srvs}`;
          })
          .join(' | ');
      }

      if (agsCli && agsCli.length > 0) {
        resumoAgendamentos = agsCli
          .map(
            (a: any) =>
              `• Laudo ${a.tipo}: ${a.data || 'a definir'} às ${a.horario || 'a confirmar'} | Local: ${a.local} | Profissional: ${a.profissional} | Status: ${a.status || 'pendente'}`
          )
          .join('\n');
      }
    }

    // 10. Montar Prompt completo com Tabela de Serviços, Laudos + Taxa de Pista e Padrões
    const fmtBRL = (v: any) => `R$ ${(Number(v) || 0).toFixed(2).replace('.', ',')}`;
    const { saudacao } = obterAgoraBrasilia();

    let systemPrompt = `Você é o assistente virtual oficial de WhatsApp de "${nomeEmpresa}", representando ${nomeResponsavel}.
Saudação oficial agora (horário de Brasília): "${saudacao}".
Tom de voz: ${iaConfig.tom_de_voz || 'Profissional, objetivo, acolhedor e especialista em despachante bélico'}.

REGRAS INQUEBRÁVEIS:
${iaConfig.regras_negocio || '1. Toda competência de armas/CAC é da POLÍCIA FEDERAL (nunca citar Exército/SisGCorp/SINARM). 2. Realizamos serviços de PF, IBAMA e SIMAF. 3. Nunca mencione taxa GRU ou valor de GRU ao informar status de O.S. 4. Nunca garanta prazo final de deferimento da PF/IBAMA. 5. Mensagens curtas, claras e fáceis de ler no WhatsApp.'}
- NUNCA envie colchetes vazios como [Valor], [Chave PIX] ou [Nome] na resposta ao cliente.

DADOS DESTE CONTATO NO SISTEMA:
- Cliente cadastrado: ${clienteEncontrado ? `SIM — ${clienteEncontrado.nome} (${clienteEncontrado.filiado_pro_tiro || clienteEncontrado.clube_filiado ? 'FILIADO' : 'Particular'})` : `NÃO (Novo contato — nome WhatsApp: ${pushName || 'Não informado'})`}
- Ordens de Serviço: ${resumoOS}
${resumoAgendamentos ? `- Agendamentos de Laudos deste cliente:\n${resumoAgendamentos}` : ''}`;

    if (iaConfig.menu_opcoes && Array.isArray(iaConfig.menu_opcoes) && iaConfig.menu_opcoes.length > 0) {
      systemPrompt += `\n\nMENU / URA DO ESCRITÓRIO:\n${formatarMenuParaPrompt(iaConfig.menu_opcoes)}`;
    }

    if (servicos && servicos.length > 0) {
      systemPrompt += `\n\nTABELA OFICIAL DE SERVIÇOS E PREÇOS (USE EXCLUSIVAMENTE ESTES VALORES, NUNCA INVENTE):\n`;
      for (const s of servicos as any[]) {
        const temFil = s.valor_filiado && Number(s.valor_filiado) > 0 && Number(s.valor_filiado) !== Number(s.valor_padrao);
        const temTaxa = s.exige_gru !== false && Number(s.taxa_pf || 0) > 0;
        systemPrompt += `• ${s.nome}: Particular ${fmtBRL(s.valor_padrao)}${temFil ? ` | Filiado ${fmtBRL(s.valor_filiado)}` : ''}${temTaxa ? ` (+ Taxa oficial ${fmtBRL(s.taxa_pf)})` : ''}\n`;
      }
    }

    if ((profissionais && profissionais.length > 0) || (locais && locais.length > 0)) {
      systemPrompt += `\n\nTABELA DE LAUDOS & REGRA DE TAXA DE PISTA POR CLUBE/DIA:
- REGRA DA TAXA DE PISTA: Quando um clube cobra Taxa de Uso de Pista/Dia, ela é cobrada UMA ÚNICA VEZ POR DIA por candidato naquele clube, mesmo que faça vários laudos de tiro no mesmo dia (Total = N × valor do laudo + taxa de pista 1x). Ex: 3 laudos de R$ 300 + R$ 50 pista = 350 + 300 + 300 = R$ 950.
- REGRA PF: Laudos precisam ser repassados com 3 dias de antecedência; laudo de tiro normalmente é agendado 4 dias após o psicológico.\n`;

      for (const p of (profissionais || []) as any[]) {
        const locNomes = (p.locais_ids || [])
          .map((id: string) => (locais || []).find((l: any) => l.id === id)?.nome)
          .filter(Boolean)
          .join(', ');
        systemPrompt += `• Profissional ${p.nome} (${p.tipo}): ${Number(p.valor_laudo || 0) > 0 ? `${fmtBRL(p.valor_laudo)} por laudo` : 'sob consulta'}${locNomes ? ` | Locais: ${locNomes}` : ''}\n`;
      }
      for (const l of (locais || []) as any[]) {
        systemPrompt += `• Local ${l.nome}: ${Number(l.taxa_pista_dia || 0) > 0 ? `Taxa de pista ${fmtBRL(l.taxa_pista_dia)}/dia (1x por dia)` : 'Sem taxa de pista (R$ 0,00)'}\n`;
      }
    }

    if (padroes && padroes.length > 0) {
      systemPrompt += `\n\nPADRÕES APROVADOS PELO ESCRITÓRIO:\n`;
      (padroes as any[]).forEach((p, idx) => {
        systemPrompt += `[${idx + 1}] Pergunta: "${p.pergunta_gatilho}" -> Resposta: "${p.resposta_padrao}"\n`;
      });
    }

    const historicoOrdenado = [...(historicoRecenteDb || [])]
      .reverse()
      .filter((h: any) => h.status === 'enviado' && h.mensagem)
      .slice(-6)
      .map((h: any) => ({ remetente: h.remetente, mensagem: h.mensagem }));

    const respostaBruta = await chamarGemini(
      geminiApiKey,
      iaConfig.modelo_gemini || 'gemini-3.5-flash-lite',
      iaConfig.temperatura ?? 0.6,
      systemPrompt,
      historicoOrdenado,
      textoCliente
    );

    if (!respostaBruta) {
      return jsonResponse({ ok: true, warning: 'gemini_empty_response' });
    }

    // Remover eventuais tags internas antes de enviar ao WhatsApp
    const respostaLimpa = respostaBruta
      .replace(/\[FICHA DE TRIAGEM\][^\n]*/gi, '')
      .replace(/\[DADOS_NOVO_CLIENTE\][^\n]*/gi, '')
      .trim();

    if (!respostaLimpa) {
      return jsonResponse({ ok: true, warning: 'empty_after_sanitize' });
    }

    let enviado = false;
    if (deveEnviarAutomatico && iaConfig.whatsapp_api_url && iaConfig.whatsapp_api_key) {
      enviado = await enviarMensagemEvolution(
        iaConfig.whatsapp_api_url,
        iaConfig.whatsapp_api_key,
        instanceName,
        remoteJid,
        respostaLimpa
      );
    }

    await supabase.from('ia_conversas_historico').insert([
      {
        empresa_id: empresaId,
        cliente_id: clienteEncontrado?.id || null,
        telefone: telefoneLimpo,
        cliente_nome: clienteEncontrado?.nome || pushName || telefoneLimpo,
        remetente: enviado ? 'atendente' : 'ia_sugestao',
        mensagem: respostaLimpa,
        status: enviado ? 'enviado' : 'pendente_aprovacao',
        metadata: {
          remote_jid: remoteJid,
          modo: modoOperacao,
          origem: 'webhook_24_7',
        },
      },
    ]);

    return jsonResponse({
      ok: true,
      modo: modoOperacao,
      dentroExpediente,
      sent: enviado,
      savedAs: enviado ? 'enviado' : 'pendente_aprovacao',
    });
  } catch (err: any) {
    console.error('[whatsapp-webhook] Erro inesperado:', err);
    return jsonResponse({ ok: false, error: err?.message || 'internal_error' }, 500);
  }
});
