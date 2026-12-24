import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Clock, CheckCircle, Plus, ChevronRight, Loader, Receipt, XCircle, AlertCircle, DollarSign, FileCheck2 } from 'lucide-react';
import { useOrdens } from '../../context/OrdensContext';
import { useOrcamentos } from '../../context/OrcamentosContext';
import { StatusExecucaoServico, STATUS_EXECUCAO_SERVICO, ValeColaborador } from '../../types';
import { isSameMonth, parseISO } from 'date-fns';
import {
  formatarMoeda,
  formatarData,
  classeStatus,
  iconeStatusExecucao,
  isServicoPendenteProtocolar,
  obterStatusOperacionalOS
} from '../../utils/formatters';
import { useAuth } from '../../context/AuthContext';
import { useStatusConexao } from '../../hooks/useStatusConexao';
import { useFinanceiro } from '../../context/FinanceiroContext';
import { BriefingDiario } from './BriefingDiario';
import { ResumoOperacionalCard } from './ResumoOperacionalCard';
import { WidgetLembretes } from './WidgetLembretes';
import { WidgetVencimentos } from './WidgetVencimentos';
import { WidgetAlertasRegulatorios } from './WidgetAlertasRegulatorios';
import { listarVales } from '../../services/valesColaboradoresService';
import { ModalConfirmarVale } from '../financeiro/ModalConfirmarVale';

export function Dashboard() {
  const navigate = useNavigate();
  const { ordens, itensFila } = useOrdens();
  const { orcamentos } = useOrcamentos();
  const { despesas } = useFinanceiro();
  const { usuario, temAcessoRecurso } = useAuth();
  const online = useStatusConexao();

  // Monitora vales pendentes para o colaborador no Dashboard
  const [valesPendentes, setValesPendentes] = useState<ValeColaborador[]>([]);
  const [valeParaConfirmar, setValeParaConfirmar] = useState<ValeColaborador | null>(null);

  const carregarValesPendentes = useCallback(async () => {
    if (!usuario?.empresaId) return;
    try {
      const lista = await listarVales(usuario.empresaId, usuario.email, usuario.nome);
      setValesPendentes(lista.filter(v => v.status === 'pendente'));
    } catch {
      // ignore
    }
  }, [usuario]);

  useEffect(() => {
    carregarValesPendentes();

    const interval = setInterval(carregarValesPendentes, 15000);
    const handleAtualizar = () => carregarValesPendentes();
    window.addEventListener('gcac-nova-notificacao', handleAtualizar);
    window.addEventListener('gcac-vale-atualizado', handleAtualizar);

    return () => {
      clearInterval(interval);
      window.removeEventListener('gcac-nova-notificacao', handleAtualizar);
      window.removeEventListener('gcac-vale-atualizado', handleAtualizar);
    };
  }, [carregarValesPendentes]);

  const dataAtual = new Date();

  // Ordens criadas no mês atual (não migração)
  const ordensCriadasMes = ordens.filter(o => {
    const ehMigracao = o.migrado === true || o.observacoes?.includes('[MIGRAÇÃO]');
    if (ehMigracao) return false;
    return o.criadoEm ? isSameMonth(parseISO(o.criadoEm), dataAtual) : false;
  });

  // Ordens que movimentaram no mês atual (criadas no mês ou com pagamento recebido no mês)
  const ordensMovimentadasMes = ordens.filter(o => {
    const ehMigracao = o.migrado === true || o.observacoes?.includes('[MIGRAÇÃO]');
    if (ehMigracao) return false;

    const criadaNoMes = o.criadoEm ? isSameMonth(parseISO(o.criadoEm), dataAtual) : false;
    const tevePagamentoNoMes = o.historicoPagamentos?.some(p => p.data && isSameMonth(parseISO(p.data), dataAtual));

    return criadaNoMes || tevePagamentoNoMes;
  });

  // 1. Receita Real recebida no mês (Regime de Caixa)
  let receitaRealMes = 0;
  ordens.forEach(o => {
    const ehMigracao = o.migrado === true || o.observacoes?.includes('[MIGRAÇÃO]');
    if (ehMigracao) return;

    if (o.historicoPagamentos && o.historicoPagamentos.length > 0) {
      o.historicoPagamentos.forEach(p => {
        if (p.data && isSameMonth(parseISO(p.data), dataAtual)) {
          receitaRealMes += (Number(p.valor) || 0);
        }
      });
    } else if ((o.valorPago || 0) > 0 && o.criadoEm) {
      if (isSameMonth(parseISO(o.criadoEm), dataAtual)) {
        receitaRealMes += (Number(o.valorPago) || 0);
      }
    }
  });

  // 2. Taxas PF (GRU) das ordens pagas que movimentaram no mês
  const ordensPagasPeriodo = ordensMovimentadasMes.filter(o => {
    const temPagamentoNoMes = o.historicoPagamentos?.some(p => p.data && isSameMonth(parseISO(p.data), dataAtual));
    const criadaNoMesPaga = (o.status === 'Pago' || o.status === 'Parcialmente Pago') && (o.valorPago || 0) > 0;
    return temPagamentoNoMes || criadaNoMesPaga;
  });

  let taxasMes = 0;
  ordensPagasPeriodo.forEach(o => {
    let taxaOS = Number(o.taxaPFTotal) || 0;
    const sumServ = (o.servicos || []).reduce((acc: number, s: any) => acc + (Number(s.taxaPF) || 0), 0);
    taxasMes += Math.max(taxaOS, sumServ);
  });

  // 3. A receber das OSs pendentes do período
  const receitaPendente = ordensMovimentadasMes
    .filter(o => o.status !== 'Pago' && o.status !== 'Gratuidade')
    .reduce((s, o) => s + Math.max(0, (o.valor || 0) - (o.desconto || 0) - (o.valorPago || 0)), 0);

  const despesasMes = despesas.filter(d => {
    if (!d.data) return false;
    const dt = parseISO(d.data);
    return !isNaN(dt.getTime()) && isSameMonth(dt, dataAtual);
  });
  const valorDespesas = despesasMes.reduce((s, d) => s + (d.valor || 0), 0);
  
  const ehAdmin = usuario?.role === 'admin';
  const podeVerFaturamento = ehAdmin || usuario?.permissoes?.includes('fat_geral');

  const stats = {
    total:       ordensCriadasMes.length,
    pendente:    ordensCriadasMes.filter(o => o.status === 'Aguardando Pagamento').length,
    pagas:       ordensCriadasMes.filter(o => o.status === 'Pago' || o.status === 'Gratuidade').length,
    receita:     receitaRealMes,
    taxas:       taxasMes,
    receitaPendente,
  };

  const margemServicos = stats.receita - stats.taxas;
  const lucroLiquido = margemServicos - valorDespesas;

  // Alertas de Rotina (Fila para Protocolar + Conferência na PF)
  const totalPendenteProtocolar = ordens.filter(o => o.servicos?.some(s => isServicoPendenteProtocolar(s))).length;
  const totalPagosNaoProtocolados = ordens.filter(o => o.status === 'Pago' && o.servicos?.some(s => isServicoPendenteProtocolar(s))).length;
  const totalPF = ordens.filter(o => o.servicos?.some(s => s.statusExecucao === 'Protocolado — Ag. PF')).length;
  const possuiAlertas = totalPendenteProtocolar > 0 || totalPF > 0;

  const orcStats = {
    total:       orcamentos.length,
    pendente:    orcamentos.filter((o: any) => o.status === 'Pendente').length,
    aprovado:    orcamentos.filter((o: any) => o.status === 'Aprovado').length,
    recusado:    orcamentos.filter((o: any) => o.status === 'Recusado').length,
  };

  // Estatísticas de Execução (Operacional - Total de serviços ativos no banco)
  const todosServicos = ordens.flatMap((o: any) => o.servicos || []);
  const operStats = STATUS_EXECUCAO_SERVICO.reduce((acc, status) => {
    acc[status] = todosServicos.filter((s: any) => (s.statusExecucao || 'Não Iniciado') === status).length;
    return acc;
  }, {} as Record<StatusExecucaoServico, number>);
 
  const recentes = [...ordensCriadasMes].slice(0, 5);

  return (
    <div className="space-y-6 animate-fade-in">
      {temAcessoRecurso('dash_atencao_diaria') && <BriefingDiario />}
      {/* ── Saudação ── */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Olá{usuario ? `, ${usuario.nome.split(' ')[0]}` : ''}! 👋
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className={online ? 'dot-online' : 'dot-offline'} />
          <span className={`text-xs font-medium ${online ? 'text-brand-green' : 'text-red-400'}`}>
            {online ? 'Online' : 'Offline'}
          </span>
          {itensFila > 0 && (
            <span className="ml-2 badge badge-andamento">
              <Loader size={10} className="animate-spin" />
              {itensFila} pendente{itensFila > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      {/* ── Alerta em Destaque: Adiantamento / Vale Pendente para o Colaborador ── */}
      {valesPendentes.length > 0 && (
        <div className="bg-gradient-to-r from-emerald-950/80 via-brand-dark-2 to-emerald-900/40 border-2 border-emerald-500/50 rounded-2xl p-4 sm:p-5 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-fade-in">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded-2xl shadow-inner shrink-0 mt-0.5">
              <DollarSign size={28} className="animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/25 text-emerald-300 border border-emerald-500/40">
                  Aviso Financeiro • Confirmação Obrigatória
                </span>
                <span className="text-xs text-emerald-400 font-bold">
                  {valesPendentes.length} {valesPendentes.length === 1 ? 'adiantamento aguardando sua assinatura' : 'adiantamentos aguardando sua assinatura'}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-white mt-1">
                Você recebeu um adiantamento/vale no valor de {formatarMoeda(valesPendentes[0].valor)}
              </h3>
              <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                Motivo: <strong className="text-white">{valesPendentes[0].motivo}</strong> • Data do repasse: {formatarData(valesPendentes[0].dataAdiantamento)}
                <br />
                O gestor emitiu este adiantamento e aguarda sua conferência e assinatura eletrônica.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setValeParaConfirmar(valesPendentes[0])}
              className="w-full md:w-auto px-5 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-brand-dark font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2"
            >
              <FileCheck2 size={18} />
              Conferir e Assinar
            </button>
          </div>
        </div>
      )}

      {/* ── Widget de Atenção (Rotina Diária) ── */}
      {temAcessoRecurso('dash_atencao_diaria') && possuiAlertas && (
        <div 
          onClick={() => navigate('/rotina')}
          className="bg-brand-blue/10 border border-brand-blue/30 rounded-2xl p-4 flex items-center justify-between cursor-pointer group hover:bg-brand-blue/20 transition-all shadow-[0_0_15px_rgba(45,141,224,0.1)]"
        >
          <div className="flex items-center gap-4">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center animate-pulse ${
              totalPendenteProtocolar > 0 ? 'bg-red-500/20 text-red-400' : 'bg-brand-blue/20 text-brand-blue-light'
            }`}>
              <AlertCircle size={24} />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Central de Atenção Diária</h3>
              <div className="flex flex-wrap gap-3 mt-1">
                {totalPendenteProtocolar > 0 && (
                  <span className="text-[11px] font-bold text-red-300 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-red-400 rounded-full" />
                    {totalPendenteProtocolar} O.S. com itens pendentes de protocolar
                    {totalPagosNaoProtocolados > 0 && (
                      <strong className="text-brand-green-light">({totalPagosNaoProtocolados} já pagas)</strong>
                    )}
                  </span>
                )}
                {totalPF > 0 && (
                  <span className="text-[11px] font-bold text-purple-300 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-purple-400 rounded-full" />
                    {totalPF} O.S. aguardando conferência na PF
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-brand-blue-light font-bold text-[10px] uppercase tracking-widest group-hover:translate-x-1 transition-transform">
            Abrir Central
            <ChevronRight size={14} />
          </div>
        </div>
      )}

      {/* ── Resumo Diário & Semanal de Estatísticas + Gargalos ── */}
      {usuario?.tipoConta !== 'cac_individual' && (temAcessoRecurso('dash_atencao_diaria') || temAcessoRecurso('dash_resumo_os')) && (
        <ResumoOperacionalCard />
      )}

      {/* ── Widget de Lembretes e Vencimentos ── */}
      {temAcessoRecurso('dash_lembretes') && <WidgetLembretes />}
      {temAcessoRecurso('dash_alertas_vencimento') && <WidgetVencimentos />}

      {/* ── Widget de Alertas Regulatórios Oficiais (Exército, PF, Decretos) ── */}
      <WidgetAlertasRegulatorios />

      {/* ── Cards de Estatísticas ── */}
      {temAcessoRecurso('dash_resumo_os') && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-1 h-4 bg-brand-blue rounded-full" />
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-widest">Resumo de Ordens de Serviço</h2>
          </div>
          <div className={`grid grid-cols-1 ${podeVerFaturamento ? 'sm:grid-cols-3' : 'sm:grid-cols-1'} gap-3`}>
            <StatCard
              titulo="Total de OS (Mês Atual)"
              valor={stats.total}
              icone={<FileText size={20} className="text-brand-blue-light" />}
              cor="blue"
              onClick={() => navigate('/ordens')}
            />
            {podeVerFaturamento && (
              <>
                <StatCard
                  titulo="Pagamento Pendente"
                  valor={stats.pendente}
                  icone={<Clock size={20} className="text-yellow-400" />}
                  cor="yellow"
                  onClick={() => navigate('/ordens')}
                />
                <StatCard
                  titulo="Pagas"
                  valor={stats.pagas}
                  icone={<CheckCircle size={20} className="text-brand-green" />}
                  cor="green"
                  onClick={() => navigate('/ordens')}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Banner de Receita e Lucro ── */}
      {temAcessoRecurso('dash_margem_operacional') && podeVerFaturamento && (
        <div className="card bg-gradient-to-br from-brand-dark-3 to-brand-dark-2 border border-brand-dark-5 overflow-hidden relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-brand-green/5 rounded-full blur-3xl -mr-16 -mt-16" />
          
          <div className="flex flex-col md:flex-row items-stretch gap-6 relative z-10">
            <div className="flex-1">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Margem Operacional (Lucro Bruto)</p>
              <div className="flex flex-wrap items-baseline gap-2">
                <p className="text-3xl sm:text-4xl font-black text-white">{formatarMoeda(margemServicos)}</p>
                <span className="text-xs font-bold text-brand-green bg-brand-green/10 px-2 py-0.5 rounded-full">
                  {stats.receita > 0 ? ((margemServicos / stats.receita) * 100).toFixed(0) : 0}% de margem
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-2 italic">Reflete faturamento menos taxas da PF (Mês atual).</p>
            </div>

            <div className="hidden md:block w-px bg-brand-dark-5" />

            <div className="grid grid-cols-2 md:block gap-4 md:space-y-4 md:min-w-[220px]">
              <div>
                <p className="text-[10px] font-bold text-brand-blue uppercase tracking-wider">Lucro Líquido Real</p>
                <p className="text-lg font-bold text-white">{formatarMoeda(lucroLiquido)}</p>
                <p className="text-[9px] text-gray-500">Já subtraídas taxas PF e despesas PJ</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <div>
                  <p className="text-[10px] font-bold text-brand-green uppercase tracking-wider">Total Recebido</p>
                  <p className="text-xs font-bold text-brand-green-light">{formatarMoeda(stats.receita)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-red-400 uppercase tracking-wider">Taxas GRU</p>
                  <p className="text-xs font-bold text-red-400">-{formatarMoeda(stats.taxas)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Despesas PJ</p>
                  <p className="text-xs font-bold text-red-400">-{formatarMoeda(valorDespesas)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Resumo Operacional ── */}
      {temAcessoRecurso('dash_resumo_operacional') && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Loader size={18} className="text-brand-blue-light" />
              Resumo Operacional
            </h2>
            <span className="text-xs text-brand-metal font-medium uppercase tracking-wider">Status de Execução</span>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {STATUS_EXECUCAO_SERVICO.map(status => (
              <div 
                key={status} 
                onClick={() => navigate('/ordens', { state: { filtroStatusExecucao: status } })}
                className="card bg-brand-dark-3/50 border-brand-dark-5 p-3 flex flex-col gap-1 cursor-pointer hover:border-brand-blue/30 hover:bg-brand-dark-3 transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xl">{iconeStatusExecucao(status)}</span>
                  <span className="text-lg font-black text-white">{operStats[status]}</span>
                </div>
                <p className="text-[10px] font-bold text-gray-500 uppercase truncate" title={status}>
                  {status === 'Iniciado — Montando Processo' ? 'Iniciado' : 
                   status === 'Protocolado — Ag. PF' ? 'Protocolado' : 
                   status === 'Aguardando Etapa / Programado' ? 'Em Espera' :
                   status === 'Cancelado / Não Executado' ? 'Cancelados' : status}
                </p>
                <div className="w-full h-1 bg-brand-dark-5 rounded-full mt-1 overflow-hidden">
                  <div 
                    className={`h-full opacity-50 ${
                      status === 'Concluído' ? 'bg-brand-green' : 
                      status === 'Cancelado / Não Executado' ? 'bg-red-500' :
                      status === 'Aguardando Etapa / Programado' ? 'bg-indigo-400' :
                      status === 'Não Iniciado' ? 'bg-gray-500' :
                      'bg-brand-blue'
                    }`}
                    style={{ width: `${todosServicos.length > 0 ? (operStats[status] / todosServicos.length) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Resumo de Orçamentos ── */}
      {temAcessoRecurso('dash_resumo_orcamentos') && podeVerFaturamento && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Receipt size={18} className="text-yellow-500" />
              Resumo de Orçamentos
            </h2>
            <button onClick={() => navigate('/orcamentos')} className="text-sm text-yellow-500 hover:text-yellow-400 transition-colors">
              Ver orçamentos →
            </button>
          </div>
          
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              titulo="Total Emitidos"
              valor={orcStats.total}
              icone={<Receipt size={20} className="text-brand-blue-light" />}
              cor="blue"
              onClick={() => navigate('/orcamentos')}
            />
            <StatCard
              titulo="Aguardando Aprovação"
              valor={orcStats.pendente}
              icone={<Clock size={20} className="text-yellow-400" />}
              cor="yellow"
              onClick={() => navigate('/orcamentos')}
            />
            <StatCard
              titulo="Aprovados (Convertidos)"
              valor={orcStats.aprovado}
              icone={<CheckCircle size={20} className="text-brand-green" />}
              cor="green"
              onClick={() => navigate('/orcamentos')}
            />
            <StatCard
              titulo="Recusados"
              valor={orcStats.recusado}
              icone={<XCircle size={20} className="text-red-400" />}
              cor="red"
              onClick={() => navigate('/orcamentos')}
            />
          </div>
        </div>
      )}

      {/* ── Ordens Recentes ── */}
      {temAcessoRecurso('dash_ordens_recentes') && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-white">Ordens Recentes</h2>
            <button onClick={() => navigate('/ordens')} className="text-sm text-brand-blue-light hover:text-white transition-colors">
              Ver todas →
            </button>
          </div>

          {recentes.length === 0 ? (
            <div className="card text-center py-10">
              <FileText size={32} className="text-gray-600 mx-auto mb-3" />
              <p className="text-gray-400 mb-4">Nenhuma OS criada ainda</p>
              <button onClick={() => navigate('/ordens/nova')} className="btn-primary mx-auto">
                <Plus size={16} />
                Criar primeira OS
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {recentes.map(ordem => {
                const stOp = obterStatusOperacionalOS(ordem);
                return (
                <div
                  key={ordem.id}
                  onClick={() => navigate(`/ordens/${ordem.id}`)}
                  className="card-hover flex items-center gap-3"
                >
                  <div className="flex-shrink-0 w-12 text-center">
                    <p className="text-xs text-gray-500 leading-none">OS</p>
                    <p className="text-sm font-bold text-white">#{String(ordem.numero).padStart(4, '0')}</p>
                    {ordem.migrado && (
                      <span className="text-[8px] font-black text-brand-blue-light border border-brand-blue/30 px-1 rounded-sm mt-1 inline-block uppercase tracking-tighter">Histórico</span>
                    )}
                  </div>
                  <div className="w-px h-8 bg-brand-dark-5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-white">{ordem.nomeCliente}</p>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-black border uppercase ${stOp.classe}`}>
                        {stOp.icone} {stOp.rotuloCurto}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400">{formatarData(ordem.criadoEm)}</p>
                  </div>
                  <div className="flex-shrink-0 flex items-center gap-2">
                    {podeVerFaturamento && (
                      <span className="text-sm font-bold text-brand-green">{formatarMoeda(ordem.valor)}</span>
                    )}
                    <span className={classeStatus(ordem.status)}>{ordem.status}</span>
                    <ChevronRight size={14} className="text-gray-600" />
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Botão de Nova OS ── */}
      <button
        onClick={() => navigate('/ordens/nova')}
        className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 w-14 h-14 rounded-full btn-primary shadow-2xl shadow-brand-blue/30 text-xl z-30"
        id="fab-nova-os"
        title="Nova OS"
      >
        <Plus size={24} />
      </button>

      {/* ── Modal de Confirmação do Vale pelo Colaborador ── */}
      {valeParaConfirmar && (
        <ModalConfirmarVale
          vale={valeParaConfirmar}
          isOpen={Boolean(valeParaConfirmar)}
          onClose={() => setValeParaConfirmar(null)}
          onConfirmado={() => {
            setValeParaConfirmar(null);
            carregarValesPendentes();
          }}
        />
      )}
    </div>
  );
}

function StatCard({
  titulo, valor, icone, cor, onClick, grande = false,
}: {
  titulo: string;
  valor: string | number;
  icone: React.ReactNode;
  cor: 'blue' | 'green' | 'yellow' | 'red' | 'orange';
  onClick?: () => void;
  grande?: boolean;
}) {
  const cores = {
    blue:    'bg-brand-blue/10 border-brand-blue/20',
    green:   'bg-brand-green/10 border-brand-green/20',
    yellow:  'bg-yellow-500/10 border-yellow-500/20',
    red:     'bg-red-500/10 border-red-500/20',
    orange:  'bg-orange-500/10 border-orange-500/20',
  };

  return (
    <div
      onClick={onClick}
      className={`card ${cores[cor]} ${onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-lg' : ''} transition-all duration-200`}
    >
      <div className="flex items-start justify-between mb-3">
        <div>{icone}</div>
        {onClick && <ChevronRight size={14} className="text-gray-600" />}
      </div>
      <p className={`font-black text-white ${grande ? 'text-xl' : 'text-3xl'}`}>{valor}</p>
      <p className="text-xs text-gray-400 mt-1">{titulo}</p>
    </div>
  );
}
