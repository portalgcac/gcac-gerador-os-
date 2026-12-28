// Supabase Edge Function — Envio diário de push notifications de vencimentos
// Executada via GitHub Actions todo dia às 09:00 (horário de Brasília)
// Deno runtime

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') || '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') || '';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

let vapidConfigurado = false;
function garantirVapidConfigurado() {
  if (vapidConfigurado) return;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    throw new Error('Secrets VAPID_PUBLIC_KEY ou VAPID_PRIVATE_KEY não configurados no Supabase.');
  }
  webpush.setVapidDetails(
    'mailto:contato@gcac.com.br',
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
  vapidConfigurado = true;
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface PushSubscription {
  empresa_id: string;
  endpoint: string;
  auth: string;
  p256dh: string;
}

interface AlertaItem {
  tipo: string;
  label: string;
  diasRestantes: number;
  nivel: 'CRITICO' | 'AVISO' | 'VENCIDO';
}

// ─── Enviar Push Criptografado ──────────────────────────────────────────────

async function enviarPush(sub: PushSubscription, titulo: string, corpo: string, url: string): Promise<boolean> {
  try {
    garantirVapidConfigurado();
    const pushSubscription = {
      endpoint: sub.endpoint,
      keys: {
        auth: sub.auth,
        p256dh: sub.p256dh,
      },
    };

    const payload = JSON.stringify({
      title: titulo,
      body: corpo,
      icon: '/logo.png',
      badge: '/logo.png',
      data: { url },
      tag: `gcac-${Date.now()}`,
    });

    // Envia usando a biblioteca web-push (criptografia RFC 8291 automática)
    await webpush.sendNotification(pushSubscription, payload);
    return true;
  } catch (err: any) {
    console.error('Erro ao enviar push via web-push:', err);

    // Se o dispositivo foi desregistrado (Gone 404/410), remover do banco
    if (err.statusCode === 404 || err.statusCode === 410) {
      await supabase
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', sub.endpoint);
    }
    return false;
  }
}

// ─── Verificar alertas de uma empresa ─────────────────────────────────────────

function calcularDias(dataVenc: string): number {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const venc = new Date(dataVenc);
  venc.setHours(0, 0, 0, 0);
  return Math.ceil((venc.getTime() - hoje.getTime()) / 86400000);
}

function nivelAlerta(tipo: string, dias: number): 'CRITICO' | 'AVISO' | 'VENCIDO' | null {
  if (dias < 0) return 'VENCIDO';

  const limites: Record<string, { aviso: number; critico: number }> = {
    CR:     { aviso: 60, critico: 30 },
    CRAF:   { aviso: 60, critico: 30 },
    GT:     { aviso: 20, critico: 7  },
    MANEJO: { aviso: 30, critico: 10 },
  };

  const l = limites[tipo] || { aviso: 30, critico: 15 };

  // Só notificar no DIA EXATO do limiar (evitar spam de repetição)
  if (dias === l.aviso) return 'AVISO';
  if (dias === l.critico) return 'CRITICO';
  if (dias === 1) return 'CRITICO'; // 1 dia antes sempre notifica
  if (dias === 0) return 'VENCIDO'; // Dia do vencimento

  return null;
}

async function buscarAlertasDaEmpresa(empresaId: string, isCacIndividual: boolean, empresaNome: string): Promise<AlertaItem[]> {
  const alertas: AlertaItem[] = [];

  // CR Exército
  const { data: clientes } = await supabase
    .from('clientes')
    .select('nome, vencimento_cr, vencimento_cr_ibama')
    .eq('empresa_id', empresaId);

  (clientes || []).forEach(c => {
    if (c.vencimento_cr) {
      const dias = calcularDias(c.vencimento_cr);
      const nivel = nivelAlerta('CR', dias);
      const label = `CR Exército — ${c.nome}`;
      if (nivel) alertas.push({ tipo: 'CR', label, diasRestantes: dias, nivel });
    }
    if (c.vencimento_cr_ibama) {
      const dias = calcularDias(c.vencimento_cr_ibama);
      const nivel = nivelAlerta('CR', dias);
      const label = `CR IBAMA — ${c.nome}`;
      if (nivel) alertas.push({ tipo: 'CR_IBAMA', label, diasRestantes: dias, nivel });
    }
  });

  // CRAFs
  const { data: armas } = await supabase
    .from('armas')
    .select('modelo, vencimento_craf')
    .eq('empresa_id', empresaId);

  (armas || []).forEach(a => {
    if (a.vencimento_craf) {
      const dias = calcularDias(a.vencimento_craf);
      const nivel = nivelAlerta('CRAF', dias);
      const label = isCacIndividual ? `CRAF — ${a.modelo} (${empresaNome})` : `CRAF — ${a.modelo}`;
      if (nivel) alertas.push({ tipo: 'CRAF', label, diasRestantes: dias, nivel });
    }
  });

  // Guias de Tráfego
  const { data: gts } = await supabase
    .from('guias_trafego')
    .select('tipo, vencimento, armas(modelo)')
    .eq('empresa_id', empresaId);

  (gts || []).forEach((g: any) => {
    if (g.vencimento) {
      const dias = calcularDias(g.vencimento);
      const nivel = nivelAlerta('GT', dias);
      const modelo = Array.isArray(g.armas) ? g.armas[0]?.modelo : g.armas?.modelo;
      const label = isCacIndividual 
        ? `Guia de Tráfego ${g.tipo} — ${modelo || ''} (${empresaNome})` 
        : `Guia de Tráfego ${g.tipo} — ${modelo || ''}`;
      if (nivel) alertas.push({ tipo: 'GT', label, diasRestantes: dias, nivel });
    }
  });

  // Manejos
  const { data: manejos } = await supabase
    .from('autorizacoes_manejo')
    .select('nome_fazenda, vencimento, status')
    .eq('empresa_id', empresaId)
    .neq('status', 'Inerte');

  (manejos || []).forEach(m => {
    if (m.vencimento) {
      const dias = calcularDias(m.vencimento);
      const nivel = nivelAlerta('MANEJO', dias);
      const label = isCacIndividual ? `Manejo — ${m.nome_fazenda} (${empresaNome})` : `Manejo — ${m.nome_fazenda}`;
      if (nivel) alertas.push({ tipo: 'MANEJO', label, diasRestantes: dias, nivel });
    }
  });

  return alertas;
}

function montarMensagem(alertas: AlertaItem[]): { titulo: string; corpo: string } {
  const vencidos = alertas.filter(a => a.nivel === 'VENCIDO');
  const criticos = alertas.filter(a => a.nivel === 'CRITICO');
  const avisos   = alertas.filter(a => a.nivel === 'AVISO');

  if (vencidos.length > 0) {
    return {
      titulo: `🚨 ${vencidos.length} documento(s) VENCIDO(S) — Portal G CAC`,
      corpo: vencidos.map(a => `• ${a.label}`).join('\n'),
    };
  }
  if (criticos.length > 0) {
    const a = criticos[0];
    const extra = criticos.length > 1 ? ` e mais ${criticos.length - 1}` : '';
    return {
      titulo: `⚠️ Vencimento urgente — Portal G CAC`,
      corpo: `${a.label} vence em ${a.diasRestantes} dia(s)${extra}`,
    };
  }
  const a = avisos[0];
  const extra = avisos.length > 1 ? ` (+${avisos.length - 1} aviso(s))` : '';
  return {
    titulo: `🔔 Alerta de vencimento — Portal G CAC`,
    corpo: `${a.label} vence em ${a.diasRestantes} dias${extra}`,
  };
}

// ─── Handler principal ────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    let modo = 'vencimentos';
    try {
      const body = await req.json();
      if (body?.modo === 'fechamento_psicologa' || body?.modo === 'agendado' || body?.modo === 'vencimentos') {
        modo = body.modo;
      }
    } catch {
      // Requisição sem JSON body usa modo padrão 'vencimentos'
    }

    console.log(`🔔 Iniciando envio de push notifications (modo: ${modo})...`);

    // Buscar todas as subscriptions ativas
    const { data: subscriptions, error } = await supabase
      .from('push_subscriptions')
      .select('empresa_id, endpoint, auth, p256dh');

    if (error) throw error;
    if (!subscriptions || subscriptions.length === 0) {
      return new Response(JSON.stringify({ ok: true, modo, enviados: 0, msg: 'Nenhuma subscription ativa.' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Buscar empresas com preferências de horário personalizado (fallback se colunas ainda não existirem)
    let todasEmpresas: any[] = [];
    let temColunasPushConfig = true;
    const { data: empComConfig, error: empErr } = await supabase
      .from('empresas')
      .select('id, nome, tipo_conta, push_diario_ativo, push_diario_horario, push_diario_ultimo_envio');

    if (empErr) {
      temColunasPushConfig = false;
      const { data: empBasico } = await supabase
        .from('empresas')
        .select('id, nome, tipo_conta');
      todasEmpresas = empBasico || [];
    } else {
      todasEmpresas = empComConfig || [];
    }

    const empresaMap = new Map(todasEmpresas.map(e => [e.id, e]));

    // Agrupar subscriptions por empresa_id
    const porEmpresa = subscriptions.reduce((acc: Record<string, PushSubscription[]>, sub) => {
      if (!acc[sub.empresa_id]) acc[sub.empresa_id] = [];
      acc[sub.empresa_id].push(sub);
      return acc;
    }, {});

    // Data e hora atual em Brasília (UTC-3)
    const agoraUtc = new Date();
    const agoraBrasilia = new Date(agoraUtc.getTime() - 3 * 60 * 60 * 1000);
    const hojeBrasilia = agoraBrasilia.toISOString().split('T')[0];
    const minutosAgoraBrasilia = agoraBrasilia.getUTCHours() * 60 + agoraBrasilia.getUTCMinutes();

    const horarioParaMinutos = (hhmm: string): number | null => {
      const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return null;
      const h = parseInt(m[1], 10);
      const min = parseInt(m[2], 10);
      if (h < 0 || h > 23 || min < 0 || min > 59) return null;
      return h * 60 + min;
    };

    const deveDispararNoHorario = (empInfo: any, horarioPadrao: string): boolean => {
      if (empInfo?.push_diario_ativo === false) return false;
      if (modo !== 'agendado') return true;
      if (empInfo?.push_diario_ultimo_envio === hojeBrasilia) return false;

      const alvoStr = empInfo?.push_diario_horario || horarioPadrao;
      const minutosAlvo = horarioParaMinutos(alvoStr) ?? horarioParaMinutos(horarioPadrao)!;
      const diff = minutosAgoraBrasilia - minutosAlvo;
      // Janela de 0 até 55 min após o horário escolhido (absorve atrasos de cron do GitHub Actions)
      return diff >= -5 && diff <= 55;
    };

    const marcarUltimoEnvio = async (empresaId: string) => {
      if (!temColunasPushConfig) return;
      await supabase
        .from('empresas')
        .update({ push_diario_ultimo_envio: hojeBrasilia })
        .eq('id', empresaId);
    };

    // ─── Modo Fechamento (ou Agendado): Psicólogas e Instrutores (IAT) ──
    let totalEnviadosPsico = 0;
    let totalPsicologasNotificadas = 0;

    if (modo === 'fechamento_psicologa' || modo === 'agendado') {
      for (const [empresaId, subs] of Object.entries(porEmpresa)) {
        const empInfo = empresaMap.get(empresaId);
        if (empInfo?.tipo_conta !== 'psicologa' && empInfo?.tipo_conta !== 'instrutor') continue;
        if (!deveDispararNoHorario(empInfo, '18:30')) continue;

        const tipoLaudo = empInfo.tipo_conta === 'instrutor' ? 'Tiro' : 'Psicológico';

        const { data: pendentes } = await supabase
          .from('agendamentos')
          .select('id, data, cliente_nome')
          .eq('empresa_id', empresaId)
          .eq('tipo', tipoLaudo)
          .eq('status', 'pendente')
          .lte('data', hojeBrasilia);

        const lista = pendentes || [];
        if (lista.length === 0) {
          console.log(`✅ ${empInfo.tipo_conta} ${empInfo.nome}: todos os agendamentos já receberam baixa.`);
          continue;
        }

        const deHoje = lista.filter(a => a.data === hojeBrasilia).length;
        const atrasados = lista.length - deHoje;
        const detalhe =
          deHoje > 0 && atrasados > 0
            ? `${deHoje} de hoje e ${atrasados} anterior(es)`
            : deHoje > 0
              ? `${deHoje} de hoje`
              : `${atrasados} de dia(s) anterior(es)`;

        const titulo = `📋 Fechamento do Dia — Portal G CAC`;
        const corpo =
          empInfo.tipo_conta === 'instrutor'
            ? `Você tem ${lista.length} ${lista.length === 1 ? 'laudo de tiro aguardando baixa' : 'laudos de tiro aguardando baixa'} (${detalhe}). Toque para marcar Apto/Inapto, faltas e pagamentos.`
            : `Você tem ${lista.length} ${lista.length === 1 ? 'agendamento aguardando baixa' : 'agendamentos aguardando baixa'} (${detalhe}). Toque para marcar concluídos ou faltas.`;

        let enviouAlgum = false;
        for (const sub of subs) {
          const ok = await enviarPush(sub, titulo, corpo, '/agendamentos?fechamento=1');
          if (ok) {
            totalEnviadosPsico++;
            enviouAlgum = true;
          }
        }
        if (enviouAlgum) {
          totalPsicologasNotificadas++;
          await marcarUltimoEnvio(empresaId);
        }
      }

      if (modo === 'fechamento_psicologa') {
        console.log(`✅ Fechamento psicóloga/instrutor: ${totalEnviadosPsico} push enviados para ${totalPsicologasNotificadas} conta(s).`);
        return new Response(
          JSON.stringify({
            ok: true,
            modo,
            enviados: totalEnviadosPsico,
            clinicasNotificadas: totalPsicologasNotificadas,
          }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Buscar vínculos ativos de despachantes com CACs
    const { data: todosVinculos } = await supabase
      .from('vinculos_despachante_cac')
      .select('cac_empresa_id, despachante_empresa_id')
      .eq('status', 'ativo');

    const vinculosPorCac = (todosVinculos || []).reduce((acc: Record<string, string[]>, v) => {
      if (!acc[v.cac_empresa_id]) acc[v.cac_empresa_id] = [];
      acc[v.cac_empresa_id].push(v.despachante_empresa_id);
      return acc;
    }, {});

    let totalEnviados = 0;
    let totalEmpresasComAlerta = 0;

    // Para evitar duplicidade de envio nas assinaturas do despachante
    const pushEnviadosEndpoints = new Set<string>();

    for (const [empresaId, subs] of Object.entries(porEmpresa)) {
      const empInfo = empresaMap.get(empresaId);
      if (empInfo?.tipo_conta === 'psicologa' || empInfo?.tipo_conta === 'instrutor') continue;
      if (!deveDispararNoHorario(empInfo, '09:00')) continue;
      const isCacIndividual = empInfo?.tipo_conta === 'cac_individual';
      const empresaNome = empInfo?.nome || '';

      const alertas = await buscarAlertasDaEmpresa(empresaId, isCacIndividual, empresaNome);

      if (alertas.length === 0) {
        console.log(`✅ Empresa ${empresaNome || empresaId.substring(0, 8)}: sem alertas hoje.`);
        continue;
      }

      const { titulo, corpo } = montarMensagem(alertas);
      totalEmpresasComAlerta++;
      let enviouAlgumEmpresa = false;

      // 1. Enviar para as assinaturas do próprio usuário (CAC ou Despachante)
      for (const sub of subs) {
        if (!pushEnviadosEndpoints.has(sub.endpoint)) {
          const sucesso = await enviarPush(sub, titulo, corpo, '/');
          if (sucesso) {
            totalEnviados++;
            enviouAlgumEmpresa = true;
            pushEnviadosEndpoints.add(sub.endpoint);
          }
        }
      }

      // 2. Se for um CAC Individual, enviar também para os despachantes vinculados
      if (isCacIndividual) {
        const despachantesVinculados = vinculosPorCac[empresaId] || [];
        for (const despachanteId of despachantesVinculados) {
          const despInfo = empresaMap.get(despachanteId);
          if (despInfo?.push_diario_ativo === false) continue;
          const subsDespachante = porEmpresa[despachanteId] || [];
          for (const sub of subsDespachante) {
            if (!pushEnviadosEndpoints.has(sub.endpoint)) {
              const sucesso = await enviarPush(sub, titulo, corpo, '/');
              if (sucesso) {
                totalEnviados++;
                pushEnviadosEndpoints.add(sub.endpoint);
              }
            }
          }
        }
      }

      if (enviouAlgumEmpresa) {
        await marcarUltimoEnvio(empresaId);
      }
    }

    console.log(`✅ Push enviados (${modo}): vencimentos=${totalEnviados}, fechamento=${totalEnviadosPsico}.`);

    return new Response(
      JSON.stringify({
        ok: true,
        modo,
        horarioBrasilia: `${String(agoraBrasilia.getUTCHours()).padStart(2, '0')}:${String(agoraBrasilia.getUTCMinutes()).padStart(2, '0')}`,
        enviados: totalEnviados + totalEnviadosPsico,
        vencimentosEnviados: totalEnviados,
        empresasComAlerta: totalEmpresasComAlerta,
        fechamentoEnviados: totalEnviadosPsico,
        clinicasNotificadas: totalPsicologasNotificadas,
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    console.error('Erro na Edge Function:', err);
    return new Response(
      JSON.stringify({ ok: false, erro: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
