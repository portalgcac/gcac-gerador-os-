import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Check,
  FileText,
  RefreshCw,
  Send,
  Shield,
  TrendingUp,
  FileCheck,
} from 'lucide-react';
import {
  startOfDay,
  endOfDay,
  subDays,
  startOfMonth,
  isWithinInterval,
  parseISO,
  differenceInCalendarDays,
  format,
} from 'date-fns';
import { useOrdens } from '../../context/OrdensContext';
import { useOrcamentos } from '../../context/OrcamentosContext';
import { useAgendamentos } from '../../context/AgendamentosContext';
import { useAuth } from '../../context/AuthContext';
import { useIA } from '../../context/IAContext';
import { enviarMensagemEvolution } from '../../services/evolutionService';
import {
  baixarDocumentoOficialPortalGcac,
  EMPRESA_GCAC_ID,
} from '../../services/geradorPdfOficialPortalGcac';
import {
  formatarMoeda,
  formatarNumeroOS,
  isServicoPendenteProtocolar,
  obterStatusOperacionalOS,
} from '../../utils/formatters';

type PeriodoResumo = 'hoje' | 'ontem' | 'semana' | 'mes';

function parseDataSegura(valor?: string): Date | null {
  if (!valor) return null;
  try {
    const d = valor.length === 10 ? parseISO(`${valor}T12:00:00`) : parseISO(valor);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

export function ResumoOperacionalCard() {
  const navigate = useNavigate();
  const { ordens } = useOrdens();
  const { orcamentos } = useOrcamentos();
  const { agendamentos } = useAgendamentos();
  const { usuario, ehGestorPrincipal } = useAuth();
  const { configuracao } = useIA();

  const [periodo, setPeriodo] = useState<PeriodoResumo>('hoje');
  const [mostrarDetalhesGargalos, setMostrarDetalhesGargalos] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [enviandoWhats, setEnviandoWhats] = useState(false);
  const [gerandoDocOficial, setGerandoDocOficial] = useState(false);
  const [feedbackWhats, setFeedbackWhats] = useState<{ ok: boolean; msg: string } | null>(null);

  const ehEscritorioCriador = Boolean(ehGestorPrincipal && usuario?.empresaId === EMPRESA_GCAC_ID);

  const ehAdmin = usuario?.role === 'admin';
  const podeVerFaturamento = ehAdmin || Boolean(usuario?.permissoes?.includes('fat_geral'));

  const { inicio, fim, labelPeriodo } = useMemo(() => {
    const agora = new Date();
    if (periodo === 'hoje') {
      return {
        inicio: startOfDay(agora),
        fim: endOfDay(agora),
        labelPeriodo: `Hoje (${format(agora, 'dd/MM/yyyy')})`,
      };
    }
    if (periodo === 'ontem') {
      const ontem = subDays(agora, 1);
      return {
        inicio: startOfDay(ontem),
        fim: endOfDay(ontem),
        labelPeriodo: `Ontem (${format(ontem, 'dd/MM/yyyy')})`,
      };
    }
    if (periodo === 'semana') {
      const seteDiasAtras = subDays(agora, 6);
      return {
        inicio: startOfDay(seteDiasAtras),
        fim: endOfDay(agora),
        labelPeriodo: `Últimos 7 dias (${format(seteDiasAtras, 'dd/MM')} a ${format(agora, 'dd/MM')})`,
      };
    }
    return {
      inicio: startOfDay(startOfMonth(agora)),
      fim: endOfDay(agora),
      labelPeriodo: `Mês atual (${format(agora, 'MM/yyyy')})`,
    };
  }, [periodo]);

  const dados = useMemo(() => {
    const intervalo = { start: inicio, end: fim };
    const agora = new Date();
    const ordensReais = ordens.filter(
      (o) => !(o.migrado === true || o.observacoes?.includes('[MIGRAÇÃO]'))
    );

    // 1. O.S. Abertas no período
    const osAbertas = ordensReais.filter((o) => {
      const d = parseDataSegura(o.criadoEm);
      return d ? isWithinInterval(d, intervalo) : false;
    });

    // 2. Mudanças de status + Protocolos + Conclusões no período
    let totalMudancasStatus = 0;
    let totalServicosProtocolados = 0;
    let totalServicosConcluidos = 0;
    const osComMudancaStatusIds = new Set<string>();
    const osConcluidasIds = new Set<string>();
    const atividadePorColaborador: Record<string, number> = {};

    ordensReais.forEach((o) => {
      let teveEventoNoPeriodo = false;

      (o.historicoStatus || []).forEach((ev) => {
        const dEv = parseDataSegura(ev.data);
        if (!dEv || !isWithinInterval(dEv, intervalo)) return;

        if (
          ev.tipo === 'status_execucao' ||
          ev.tipo === 'status_os' ||
          ev.tipo === 'protocolo'
        ) {
          teveEventoNoPeriodo = true;
          totalMudancasStatus += 1;
          osComMudancaStatusIds.add(o.id);

          const colab = (ev.usuario || '').trim();
          if (colab) {
            atividadePorColaborador[colab] = (atividadePorColaborador[colab] || 0) + 1;
          }

          const novo = (ev.valorNovo || ev.descricao || '').toLowerCase();
          if (ev.tipo === 'protocolo' || novo.includes('protocolado')) {
            totalServicosProtocolados += 1;
          }
          if (novo.includes('concluído') || novo.includes('concluido')) {
            totalServicosConcluidos += 1;
            osConcluidasIds.add(o.id);
          }
        }
      });

      // Fallback para O.S. atualizadas no período sem historicoStatus detalhado
      const dAtu = parseDataSegura(o.atualizadoEm);
      const dCri = parseDataSegura(o.criadoEm);
      const atualizadaNoPeriodo = Boolean(dAtu && isWithinInterval(dAtu, intervalo));
      const diferenteDaCriacao = Boolean(
        dAtu && dCri && Math.abs(dAtu.getTime() - dCri.getTime()) > 60_000
      );

      if (!teveEventoNoPeriodo && atualizadaNoPeriodo && diferenteDaCriacao) {
        totalMudancasStatus += 1;
        osComMudancaStatusIds.add(o.id);
      }

      if (atualizadaNoPeriodo && obterStatusOperacionalOS(o).status === 'Concluída') {
        osConcluidasIds.add(o.id);
      }
    });

    // 3. Receita recebida no período (Regime de Caixa)
    let receitaPeriodo = 0;
    ordensReais.forEach((o) => {
      if (o.historicoPagamentos && o.historicoPagamentos.length > 0) {
        o.historicoPagamentos.forEach((p) => {
          const dP = parseDataSegura(p.data);
          if (dP && isWithinInterval(dP, intervalo)) {
            receitaPeriodo += Number(p.valor) || 0;
          }
        });
      } else if ((o.valorPago || 0) > 0) {
        const dC = parseDataSegura(o.criadoEm);
        if (dC && isWithinInterval(dC, intervalo)) {
          receitaPeriodo += Number(o.valorPago) || 0;
        }
      }
    });

    // 4. Orçamentos no período
    const orcamentosPeriodo = orcamentos.filter((orc: any) => {
      const d = parseDataSegura(orc.criadoEm);
      return d ? isWithinInterval(d, intervalo) : false;
    });
    const orcamentosAprovadosPeriodo = orcamentosPeriodo.filter(
      (orc: any) => orc.status === 'Aprovado'
    ).length;

    // 5. Agendamentos de laudos no período
    const agendamentosPeriodo = agendamentos.filter((ag) => {
      const d = parseDataSegura(ag.data);
      return d ? isWithinInterval(d, intervalo) : false;
    });
    const agendamentosConfirmados = agendamentosPeriodo.filter(
      (ag) => ag.confirmado && ag.confirmadoColaborador
    ).length;

    // 6. Detecção automática de GARGALOS ATUAIS (foto de agora)
    const osPagasSemProtocolo = ordensReais.filter(
      (o) =>
        (o.status === 'Pago' || o.status === 'Parcialmente Pago') &&
        o.servicos?.some((s) => isServicoPendenteProtocolar(s))
    );

    const osParadasMais7Dias = ordensReais
      .filter((o) => {
        const stOp = obterStatusOperacionalOS(o).status;
        if (stOp === 'Concluída') return false;
        const ref = parseDataSegura(o.atualizadoEm) || parseDataSegura(o.criadoEm);
        if (!ref) return false;
        return differenceInCalendarDays(agora, ref) >= 7;
      })
      .map((o) => {
        const ref = parseDataSegura(o.atualizadoEm) || parseDataSegura(o.criadoEm) || agora;
        return {
          id: o.id,
          numero: o.numero,
          nomeCliente: o.nomeCliente,
          diasParada: differenceInCalendarDays(agora, ref),
          statusOp: obterStatusOperacionalOS(o).labelCurto,
          statusFin: o.status,
        };
      })
      .sort((a, b) => b.diasParada - a.diasParada);

    const osAguardandoPF = ordensReais.filter((o) =>
      o.servicos?.some((s) => s.statusExecucao === 'Protocolado — Ag. PF')
    );

    const laudosProximos3DiasSemConfirmacao = agendamentos.filter((ag) => {
      if (ag.status === 'realizado') return false;
      const d = parseDataSegura(ag.data);
      if (!d) return false;
      const diff = differenceInCalendarDays(d, startOfDay(agora));
      return diff >= 0 && diff <= 3 && (!ag.confirmado || !ag.confirmadoColaborador);
    });

    const rankingEquipe = Object.entries(atividadePorColaborador)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    return {
      osAbertas: osAbertas.length,
      osConcluidas: osConcluidasIds.size,
      osComMudancaStatus: osComMudancaStatusIds.size,
      totalMudancasStatus,
      totalServicosProtocolados,
      totalServicosConcluidos,
      receitaPeriodo,
      orcamentosEmitidos: orcamentosPeriodo.length,
      orcamentosAprovados: orcamentosAprovadosPeriodo,
      agendamentosTotal: agendamentosPeriodo.length,
      agendamentosConfirmados,
      osPagasSemProtocolo: osPagasSemProtocolo.length,
      osParadasMais7Dias,
      osAguardandoPF: osAguardandoPF.length,
      laudosProximos3DiasSemConfirmacao: laudosProximos3DiasSemConfirmacao.length,
      rankingEquipe,
    };
  }, [ordens, orcamentos, agendamentos, inicio, fim]);

  const gerarTextoResumo = () => {
    const nomeEmp = usuario?.dadosEmpresa?.razaoSocialFantasia || usuario?.empresaNome || 'GCAC Despachante Bélico';
    const linhas: string[] = [
      `📊 *RESUMO OPERACIONAL — ${nomeEmp.toUpperCase()}*`,
      `📅 Período: *${labelPeriodo}*`,
      ``,
      `📌 *MOVIMENTAÇÃO DO PERÍODO*`,
      `• O.S. abertas: *${dados.osAbertas}*`,
      `• O.S. concluídas: *${dados.osConcluidas}* (${dados.totalServicosConcluidos} serviço(s) concluído(s))`,
      `• Mudanças de status: *${dados.totalMudancasStatus}* (em ${dados.osComMudancaStatus} O.S.)`,
      `• Serviços protocolados: *${dados.totalServicosProtocolados}*`,
      `• Agendamentos de laudos: *${dados.agendamentosTotal}* (${dados.agendamentosConfirmados} confirmados)`,
      `• Orçamentos: *${dados.orcamentosEmitidos}* emitidos / *${dados.orcamentosAprovados}* aprovados`,
    ];

    if (podeVerFaturamento) {
      linhas.push(`• Recebido no período (Caixa): *${formatarMoeda(dados.receitaPeriodo)}*`);
    }

    linhas.push(
      ``,
      `🚨 *RADAR DE GARGALOS (AGORA)*`,
      `• O.S. pagas aguardando protocolo: *${dados.osPagasSemProtocolo}*`,
      `• O.S. paradas há +7 dias sem atualização: *${dados.osParadasMais7Dias.length}*`,
      `• O.S. aguardando conferência na PF: *${dados.osAguardandoPF}*`,
      `• Laudos nos próximos 3 dias sem confirmação total: *${dados.laudosProximos3DiasSemConfirmacao}*`
    );

    if (dados.rankingEquipe.length > 0) {
      linhas.push(``, `👥 *MOVIMENTAÇÕES POR EQUIPE*`);
      dados.rankingEquipe.forEach(([nome, qtd]) => {
        linhas.push(`• ${nome}: ${qtd} atualização(ões)`);
      });
    }

    return linhas.join('\n');
  };

  const handleCopiarResumo = async () => {
    try {
      await navigator.clipboard.writeText(gerarTextoResumo());
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      alert('Não foi possível copiar automaticamente.');
    }
  };

  const whatsappPronto = Boolean(
    configuracao?.whatsappApiUrl && configuracao?.whatsappApiKey && configuracao?.whatsappInstancia
  );

  const handleEnviarWhatsAppGestor = async () => {
    const telefoneGestor =
      usuario?.dadosEmpresa?.contatoTelefone || usuario?.contato || '';
    const telLimpo = telefoneGestor.replace(/\D/g, '');
    if (!telLimpo) {
      setFeedbackWhats({
        ok: false,
        msg: 'Cadastre o telefone da empresa em Configurações para enviar o resumo no WhatsApp.',
      });
      return;
    }
    if (!whatsappPronto || !configuracao?.whatsappApiUrl || !configuracao?.whatsappApiKey || !configuracao?.whatsappInstancia) {
      setFeedbackWhats({
        ok: false,
        msg: 'WhatsApp Evolution API não configurado na aba Conexões.',
      });
      return;
    }

    setEnviandoWhats(true);
    setFeedbackWhats(null);
    try {
      const numeroComDdi = telLimpo.startsWith('55') ? telLimpo : `55${telLimpo}`;
      const res = await enviarMensagemEvolution(
        configuracao.whatsappApiUrl,
        configuracao.whatsappApiKey,
        configuracao.whatsappInstancia,
        numeroComDdi,
        gerarTextoResumo()
      );
      if (res.sucesso) {
        setFeedbackWhats({ ok: true, msg: 'Resumo enviado com sucesso no WhatsApp do gestor!' });
      } else {
        setFeedbackWhats({ ok: false, msg: res.error || 'Falha ao enviar resumo.' });
      }
    } catch (err: any) {
      setFeedbackWhats({ ok: false, msg: err?.message || 'Erro ao enviar no WhatsApp.' });
    } finally {
      setEnviandoWhats(false);
    }
  };

  const handleGerarDocOficialPf = async () => {
    setGerandoDocOficial(true);
    setFeedbackWhats(null);
    try {
      const resumo = await baixarDocumentoOficialPortalGcac();
      const e = resumo.escritorio;
      setFeedbackWhats({
        ok: true,
        msg: `Documento Oficial PF gerado! ${e.totalOsRegistradas} O.S. (${e.totalOsAbertas} abertas, ${e.osPendentesProtocolar} p/ protocolar, ${e.osEmAndamentoAguardandoPf} ag. PF, ${e.osConcluidas} concluídas) • ${e.totalClientesCadastrados} clientes • ${e.totalArmasCadastradas} armas • ${e.totalGuiasTrafego} GTs • ${e.totalAutorizacoesManejo} manejos.`,
      });
    } catch (err: any) {
      console.error('Erro ao gerar Documento Oficial PF:', err);
      setFeedbackWhats({
        ok: false,
        msg: err?.message || 'Falha ao gerar o Documento Oficial em PDF.',
      });
    } finally {
      setGerandoDocOficial(false);
    }
  };

  const totalAlertasGargalo =
    dados.osPagasSemProtocolo +
    dados.osParadasMais7Dias.length +
    dados.laudosProximos3DiasSemConfirmacao;

  return (
    <div className="card border border-brand-dark-5 space-y-4">
      {/* Cabeçalho + Seletor Diário / Semanal / Mensal */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-brand-dark-5 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-brand-blue/15 text-brand-blue-light border border-brand-blue/25">
            <Activity size={18} />
          </div>
          <div>
            <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              Resumo Diário & Semanal de Estatísticas
              {totalAlertasGargalo > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {totalAlertasGargalo} ponto(s) de gargalo
                </span>
              )}
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Visão executiva de <strong>{labelPeriodo}</strong> — O.S., mudanças de status, laudos e gargalos da operação.
            </p>
          </div>
        </div>

        {/* Botões de Período */}
        <div className="flex flex-wrap items-center gap-1.5 bg-brand-dark-3 p-1 rounded-xl border border-brand-dark-5">
          {(
            [
              { id: 'hoje', label: 'Hoje' },
              { id: 'ontem', label: 'Ontem' },
              { id: 'semana', label: 'Semanal (7d)' },
              { id: 'mes', label: 'Mês' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPeriodo(item.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                periodo === item.id
                  ? 'bg-brand-blue text-white shadow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grade de Estatísticas do Período */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-brand-dark-3/70 border border-brand-dark-5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-gray-400">
            <FileText size={12} className="text-brand-blue-light" />
            O.S. Abertas
          </div>
          <p className="text-2xl font-black text-white mt-1">{dados.osAbertas}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">no período</p>
        </div>

        <div className="bg-brand-dark-3/70 border border-brand-dark-5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-gray-400">
            <CheckCircle2 size={12} className="text-emerald-400" />
            Concluídas
          </div>
          <p className="text-2xl font-black text-emerald-400 mt-1">{dados.osConcluidas}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">
            {dados.totalServicosConcluidos} serv. finalizado(s)
          </p>
        </div>

        <div className="bg-brand-dark-3/70 border border-brand-dark-5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-gray-400">
            <RefreshCw size={12} className="text-purple-400" />
            Mudou Status
          </div>
          <p className="text-2xl font-black text-purple-300 mt-1">{dados.totalMudancasStatus}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">
            em {dados.osComMudancaStatus} O.S.
          </p>
        </div>

        <div className="bg-brand-dark-3/70 border border-brand-dark-5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-gray-400">
            <FileCheck size={12} className="text-sky-400" />
            Protocolados
          </div>
          <p className="text-2xl font-black text-sky-300 mt-1">{dados.totalServicosProtocolados}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">na PF / órgãos</p>
        </div>

        <div className="bg-brand-dark-3/70 border border-brand-dark-5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-gray-400">
            <Calendar size={12} className="text-amber-400" />
            Laudos
          </div>
          <p className="text-2xl font-black text-amber-300 mt-1">{dados.agendamentosTotal}</p>
          <p className="text-[10px] text-gray-500 mt-0.5">
            {dados.agendamentosConfirmados} confirmado(s)
          </p>
        </div>

        <div className="bg-brand-dark-3/70 border border-brand-dark-5 rounded-xl p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-gray-400">
            <TrendingUp size={12} className="text-brand-green-light" />
            {podeVerFaturamento ? 'Caixa Período' : 'Orçamentos'}
          </div>
          <p className="text-lg sm:text-xl font-black text-white mt-1 truncate">
            {podeVerFaturamento ? formatarMoeda(dados.receitaPeriodo) : dados.orcamentosEmitidos}
          </p>
          <p className="text-[10px] text-gray-500 mt-0.5">
            {dados.orcamentosEmitidos} orç. ({dados.orcamentosAprovados} aprov.)
          </p>
        </div>
      </div>

      {/* Radar de Gargalos Detectados */}
      <div className="bg-brand-dark-3/50 border border-brand-dark-5 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="text-amber-400" />
            <span className="text-xs font-black text-white uppercase tracking-wider">
              Radar de Gargalos da Operação (Agora)
            </span>
          </div>
          {dados.osParadasMais7Dias.length > 0 && (
            <button
              type="button"
              onClick={() => setMostrarDetalhesGargalos((prev) => !prev)}
              className="text-[11px] font-bold text-brand-blue-light hover:underline flex items-center gap-1"
            >
              <span>
                {mostrarDetalhesGargalos ? 'Ocultar O.S. paradas' : `Ver O.S. paradas (+7d)`}
              </span>
              {mostrarDetalhesGargalos ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <button
            type="button"
            onClick={() => navigate('/rotina')}
            className={`text-left p-2.5 rounded-lg border transition-colors ${
              dados.osPagasSemProtocolo > 0
                ? 'bg-red-500/10 border-red-500/30 hover:bg-red-500/15'
                : 'bg-brand-dark-4 border-brand-dark-5 hover:border-gray-600'
            }`}
          >
            <span className="text-[10px] font-bold uppercase text-gray-400 block">
              Pagas s/ Protocolo
            </span>
            <span className={`text-lg font-black ${dados.osPagasSemProtocolo > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
              {dados.osPagasSemProtocolo}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMostrarDetalhesGargalos(true)}
            className={`text-left p-2.5 rounded-lg border transition-colors ${
              dados.osParadasMais7Dias.length > 0
                ? 'bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/15'
                : 'bg-brand-dark-4 border-brand-dark-5 hover:border-gray-600'
            }`}
          >
            <span className="text-[10px] font-bold uppercase text-gray-400 block">
              O.S. Paradas (+7 dias)
            </span>
            <span className={`text-lg font-black ${dados.osParadasMais7Dias.length > 0 ? 'text-amber-300' : 'text-emerald-400'}`}>
              {dados.osParadasMais7Dias.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/agendamentos')}
            className={`text-left p-2.5 rounded-lg border transition-colors ${
              dados.laudosProximos3DiasSemConfirmacao > 0
                ? 'bg-orange-500/10 border-orange-500/30 hover:bg-orange-500/15'
                : 'bg-brand-dark-4 border-brand-dark-5 hover:border-gray-600'
            }`}
          >
            <span className="text-[10px] font-bold uppercase text-gray-400 block">
              Laudos 3d s/ Confirmar
            </span>
            <span className={`text-lg font-black ${dados.laudosProximos3DiasSemConfirmacao > 0 ? 'text-orange-300' : 'text-emerald-400'}`}>
              {dados.laudosProximos3DiasSemConfirmacao}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/rotina')}
            className="text-left p-2.5 rounded-lg border bg-purple-500/10 border-purple-500/25 hover:bg-purple-500/15 transition-colors"
          >
            <span className="text-[10px] font-bold uppercase text-gray-400 block">
              Aguardando Conferência PF
            </span>
            <span className="text-lg font-black text-purple-300">
              {dados.osAguardandoPF}
            </span>
          </button>
        </div>

        {/* Lista Expansível das O.S. mais paradas */}
        {mostrarDetalhesGargalos && dados.osParadasMais7Dias.length > 0 && (
          <div className="pt-2 border-t border-brand-dark-5 space-y-1.5">
            <p className="text-[10px] font-bold uppercase text-gray-400">
              Top O.S. há mais tempo sem atualização (clique para abrir):
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
              {dados.osParadasMais7Dias.slice(0, 10).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/ordens/${item.id}`)}
                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-brand-dark-4 border border-brand-dark-5 hover:border-amber-500/40 text-left transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {formatarNumeroOS(item.numero)} — {item.nomeCliente}
                    </p>
                    <p className="text-[10px] text-gray-400">
                      {item.statusOp} • {item.statusFin}
                    </p>
                  </div>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0 flex items-center gap-1">
                    <Clock size={10} /> {item.diasParada}d
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Rodapé com Ações Rápidas (Copiar p/ Segundo Cérebro / Enviar WhatsApp) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
        <div className="text-[11px] text-gray-400">
          {dados.rankingEquipe.length > 0 ? (
            <span>
              Atividade no período:{' '}
              {dados.rankingEquipe.map(([nome, qtd], idx) => (
                <strong key={nome} className="text-gray-200">
                  {idx > 0 ? ' • ' : ''}
                  {nome.split(' ')[0]} ({qtd})
                </strong>
              ))}
            </span>
          ) : (
            <span>Use os botões ao lado para salvar ou receber o resumo do período.</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ehEscritorioCriador && (
            <button
              type="button"
              disabled={gerandoDocOficial}
              onClick={handleGerarDocOficialPf}
              className="btn-ghost py-1.5 px-3 text-xs border border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 hover:text-white flex items-center gap-1.5 font-bold"
              title="Emitir Declaração Técnica e Relatório Estatístico Oficial do Portal G CAC SaaS (Anexo Efetiva Necessidade — SINARM/PF)"
            >
              {gerandoDocOficial ? (
                <RefreshCw size={13} className="animate-spin text-sky-300" />
              ) : (
                <Shield size={13} className="text-sky-300" />
              )}
              <span>{gerandoDocOficial ? 'Gerando Doc. Oficial...' : 'Doc. Oficial PF (PDF)'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopiarResumo}
            className="btn-ghost py-1.5 px-3 text-xs border border-brand-dark-5 text-gray-300 hover:text-white flex items-center gap-1.5"
          >
            {copiado ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            <span>{copiado ? 'Resumo Copiado!' : 'Copiar Resumo'}</span>
          </button>

          {whatsappPronto && (
            <button
              type="button"
              disabled={enviandoWhats}
              onClick={handleEnviarWhatsAppGestor}
              className="btn-primary py-1.5 px-3.5 text-xs flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500"
            >
              {enviandoWhats ? <RefreshCw size={13} className="animate-spin" /> : <Send size={13} />}
              <span>{enviandoWhats ? 'Enviando...' : 'Enviar no Meu WhatsApp'}</span>
            </button>
          )}
        </div>
      </div>

      {feedbackWhats && (
        <div
          className={`p-2.5 rounded-lg border text-xs ${
            feedbackWhats.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {feedbackWhats.msg}
        </div>
      )}
    </div>
  );
}
