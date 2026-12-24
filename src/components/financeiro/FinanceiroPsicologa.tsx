import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  ArrowUpCircle,
  ArrowDownCircle,
  Plus,
  Trash2,
  FileSpreadsheet,
  Search,
  Calendar,
  TrendingUp,
  Users,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  DollarSign,
  X,
} from 'lucide-react';
import {
  parseISO,
  startOfMonth,
  endOfMonth,
  format,
  isWithinInterval,
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfYear,
  endOfYear,
  setDate,
  addMonths,
  subMonths,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import { useAgendamentos } from '../../context/AgendamentosContext';
import { useFinanceiro } from '../../context/FinanceiroContext';
import { useAuth } from '../../context/AuthContext';
import { Agendamento } from '../../types';
import { formatarMoeda, removerAcentos } from '../../utils/formatters';
import { ModalFinalizarLaudoPsicologa } from '../agendamentos/ModalFinalizarLaudoPsicologa';

const CATEGORIAS_DESPESA_PSICOLOGA = [
  'Testes / Material Psicológico',
  'Aluguel / Clínica',
  'Impostos / CRP',
  'Sistemas',
  'Internet / Telefone',
  'Insumos / Escritório',
  'Retirada (Pró-labore)',
  'Outros',
] as const;

export function FinanceiroPsicologa() {
  const { agendamentos, registrarPagamentoAgendamento, finalizarLaudo } = useAgendamentos();
  const { despesas, criarDespesa, deletarDespesa } = useFinanceiro();
  const { usuario } = useAuth();

  const [abaAtiva, setAbaAtiva] = useState<'resumo' | 'despesas'>('resumo');
  const [tipoFiltro, setTipoFiltro] = useState<'hoje' | 'semanal' | 'quinzenal' | 'mensal' | 'anual' | 'personalizado'>('mensal');
  const [dataFiltro, setDataFiltro] = useState(new Date());
  const [quinzenaFiltro, setQuinzenaFiltro] = useState<1 | 2>(1);
  const [dataInicioCustom, setDataInicioCustom] = useState(format(new Date(), 'yyyy-MM-01'));
  const [dataFimCustom, setDataFimCustom] = useState(format(new Date(), 'yyyy-MM-dd'));

  const [busca, setBusca] = useState('');
  const [filtroPgto, setFiltroPgto] = useState<'todos' | 'pago' | 'pendente' | 'cortesia'>('todos');
  const [agendamentoEditandoPgto, setAgendamentoEditandoPgto] = useState<Agendamento | null>(null);

  const [modalDespesaAberto, setModalDespesaAberto] = useState(false);
  const [salvandoDespesa, setSalvandoDespesa] = useState(false);
  const [formDespesa, setFormDespesa] = useState({
    descricao: '',
    valor: '',
    categoria: CATEGORIAS_DESPESA_PSICOLOGA[0] as string,
    data: format(new Date(), 'yyyy-MM-dd'),
  });

  const { dataInicio, dataFim } = useMemo(() => {
    let start = new Date();
    let end = new Date();

    if (tipoFiltro === 'hoje') {
      start = new Date();
      end = new Date();
    } else if (tipoFiltro === 'mensal') {
      start = startOfMonth(dataFiltro);
      end = endOfMonth(dataFiltro);
    } else if (tipoFiltro === 'semanal') {
      start = startOfWeek(dataFiltro, { weekStartsOn: 1 });
      end = endOfWeek(dataFiltro, { weekStartsOn: 1 });
    } else if (tipoFiltro === 'quinzenal') {
      const monthStart = startOfMonth(dataFiltro);
      if (quinzenaFiltro === 1) {
        start = monthStart;
        end = setDate(new Date(monthStart), 15);
      } else {
        start = setDate(new Date(monthStart), 16);
        end = endOfMonth(dataFiltro);
      }
    } else if (tipoFiltro === 'anual') {
      start = startOfYear(dataFiltro);
      end = endOfYear(dataFiltro);
    } else if (tipoFiltro === 'personalizado') {
      start = dataInicioCustom ? parseISO(dataInicioCustom) : startOfMonth(new Date());
      end = dataFimCustom ? parseISO(dataFimCustom) : endOfMonth(new Date());
    }

    return {
      dataInicio: startOfDay(start),
      dataFim: endOfDay(end),
    };
  }, [tipoFiltro, dataFiltro, quinzenaFiltro, dataInicioCustom, dataFimCustom]);

  const laudosPsico = useMemo(
    () => (agendamentos || []).filter(a => a.tipo === 'Psicológico'),
    [agendamentos]
  );

  // Laudos concluídos no período (usa data do laudo ou data do pagamento)
  const atendimentosPeriodo = useMemo(() => {
    return laudosPsico.filter(a => {
      if (a.status !== 'realizado') return false;
      const refIso = a.data || a.dataPagamento || a.criadoEm?.slice(0, 10);
      if (!refIso) return false;
      try {
        const dt = parseISO(refIso);
        return isWithinInterval(dt, { start: dataInicio, end: dataFim });
      } catch {
        return false;
      }
    });
  }, [laudosPsico, dataInicio, dataFim]);

  // Agendados ainda pendentes dentro do período
  const agendadosPendentesPeriodo = useMemo(() => {
    return laudosPsico.filter(a => {
      if (a.status !== 'pendente') return false;
      if (!a.data) return false;
      try {
        const dt = parseISO(a.data);
        return isWithinInterval(dt, { start: dataInicio, end: dataFim });
      } catch {
        return false;
      }
    });
  }, [laudosPsico, dataInicio, dataFim]);

  // Faltas (não compareceram) dentro do período
  const faltasPeriodo = useMemo(() => {
    return laudosPsico.filter(a => {
      if (a.status !== 'nao_compareceu') return false;
      if (!a.data) return false;
      try {
        const dt = parseISO(a.data);
        return isWithinInterval(dt, { start: dataInicio, end: dataFim });
      } catch {
        return false;
      }
    });
  }, [laudosPsico, dataInicio, dataFim]);

  // Despesas no período
  const despesasPeriodo = useMemo(() => {
    return (despesas || []).filter(d => {
      if (!d.data) return false;
      try {
        return isWithinInterval(parseISO(d.data), { start: dataInicio, end: dataFim });
      } catch {
        return false;
      }
    });
  }, [despesas, dataInicio, dataFim]);

  // Cálculos consolidados
  const metricas = useMemo(() => {
    let totalRecebido = 0;
    let qtdPagos = 0;
    let totalAReceber = 0;
    let qtdPendentesPgto = 0;
    let qtdCortesia = 0;

    const porFormaPgto: Record<string, { total: number; qtd: number }> = {};
    const porDespachante: Record<string, { nome: string; qtd: number; faltas: number; recebido: number; pendente: number }> = {};

    atendimentosPeriodo.forEach(a => {
      const despNome = (a.despachante || 'PARTICULAR — CLIENTE DIRETO').trim().toUpperCase();
      if (!porDespachante[despNome]) {
        porDespachante[despNome] = { nome: despNome, qtd: 0, faltas: 0, recebido: 0, pendente: 0 };
      }
      porDespachante[despNome].qtd += 1;

      if (a.statusPagamento === 'pago') {
        const val = Number(a.valorPago && a.valorPago > 0 ? a.valorPago : a.valor) || 0;
        totalRecebido += val;
        qtdPagos += 1;
        porDespachante[despNome].recebido += val;

        const forma = a.formaPagamento?.trim() || 'Não informada';
        if (!porFormaPgto[forma]) porFormaPgto[forma] = { total: 0, qtd: 0 };
        porFormaPgto[forma].total += val;
        porFormaPgto[forma].qtd += 1;
      } else if (a.statusPagamento === 'cortesia') {
        qtdCortesia += 1;
      } else {
        const val = Number(a.valor) || 0;
        totalAReceber += val;
        qtdPendentesPgto += 1;
        porDespachante[despNome].pendente += val;
      }
    });

    faltasPeriodo.forEach(a => {
      const despNome = (a.despachante || 'PARTICULAR — CLIENTE DIRETO').trim().toUpperCase();
      if (!porDespachante[despNome]) {
        porDespachante[despNome] = { nome: despNome, qtd: 0, faltas: 0, recebido: 0, pendente: 0 };
      }
      porDespachante[despNome].faltas += 1;
    });

    const totalDespesas = despesasPeriodo.reduce((acc, d) => acc + (Number(d.valor) || 0), 0);
    const lucroLiquido = totalRecebido - totalDespesas;
    const ticketMedio = qtdPagos > 0 ? totalRecebido / qtdPagos : 0;

    const listaFormas = Object.entries(porFormaPgto)
      .map(([forma, info]) => ({ forma, ...info }))
      .sort((a, b) => b.total - a.total);

    const rankingDespachantes = Object.values(porDespachante).sort((a, b) => b.qtd - a.qtd);

    return {
      totalRecebido,
      qtdPagos,
      totalAReceber,
      qtdPendentesPgto,
      qtdCortesia,
      totalAtendidos: atendimentosPeriodo.length,
      totalFaltas: faltasPeriodo.length,
      totalDespesas,
      lucroLiquido,
      ticketMedio,
      listaFormas,
      rankingDespachantes,
    };
  }, [atendimentosPeriodo, faltasPeriodo, despesasPeriodo]);

  const extratoFiltrado = useMemo(() => {
    const termo = removerAcentos(busca.toLowerCase());
    return atendimentosPeriodo.filter(a => {
      if (filtroPgto === 'pago' && a.statusPagamento !== 'pago') return false;
      if (filtroPgto === 'cortesia' && a.statusPagamento !== 'cortesia') return false;
      if (filtroPgto === 'pendente' && (a.statusPagamento === 'pago' || a.statusPagamento === 'cortesia')) return false;

      if (!termo) return true;
      return (
        removerAcentos(a.clienteNome.toLowerCase()).includes(termo) ||
        a.clienteCPF.includes(busca) ||
        removerAcentos((a.despachante || '').toLowerCase()).includes(termo)
      );
    });
  }, [atendimentosPeriodo, busca, filtroPgto]);

  const handleCriarDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    const valorNum = parseFloat(formDespesa.valor.replace(',', '.')) || 0;
    if (!formDespesa.descricao.trim() || valorNum <= 0) {
      alert('Preencha a descrição e um valor maior que zero.');
      return;
    }
    setSalvandoDespesa(true);
    try {
      await criarDespesa({
        descricao: formDespesa.descricao.trim(),
        valor: valorNum,
        categoria: formDespesa.categoria as any,
        data: formDespesa.data,
      });
      setFormDespesa({
        descricao: '',
        valor: '',
        categoria: CATEGORIAS_DESPESA_PSICOLOGA[0],
        data: format(new Date(), 'yyyy-MM-dd'),
      });
      setModalDespesaAberto(false);
    } catch (err: any) {
      alert(err?.message || 'Erro ao registrar despesa.');
    } finally {
      setSalvandoDespesa(false);
    }
  };

  const handleExportarExcel = () => {
    const linhasAtendimentos = extratoFiltrado.map(a => ({
      'Data Laudo': a.data ? a.data.split('-').reverse().join('/') : '',
      'Horário': a.horario || '',
      'Candidato': a.clienteNome,
      'CPF': a.clienteCPF,
      'Contato': a.clienteContato,
      'Despachante': a.despachante || 'PARTICULAR — CLIENTE DIRETO',
      'Status Pgto': a.statusPagamento === 'pago' ? 'Pago' : a.statusPagamento === 'cortesia' ? 'Cortesia / Reteste' : 'A Receber',
      'Forma Pgto': a.formaPagamento || '-',
      'Data Pgto': a.dataPagamento ? a.dataPagamento.split('-').reverse().join('/') : '-',
      'Valor (R$)': a.statusPagamento === 'pago' ? (a.valorPago || a.valor) : a.statusPagamento === 'cortesia' ? 0 : a.valor,
      'Observação': a.observacaoPagamento || '',
    }));

    const linhasDespesas = despesasPeriodo.map(d => ({
      'Data': d.data ? d.data.split('-').reverse().join('/') : '',
      'Descrição': d.descricao,
      'Categoria': d.categoria,
      'Valor (R$)': Number(d.valor) || 0,
    }));

    const wb = XLSX.utils.book_new();
    const wsAtend = XLSX.utils.json_to_sheet(linhasAtendimentos.length > 0 ? linhasAtendimentos : [{ Aviso: 'Sem atendimentos no período' }]);
    XLSX.utils.book_append_sheet(wb, wsAtend, 'Atendimentos');

    const wsDesp = XLSX.utils.json_to_sheet(linhasDespesas.length > 0 ? linhasDespesas : [{ Aviso: 'Sem despesas no período' }]);
    XLSX.utils.book_append_sheet(wb, wsDesp, 'Despesas');

    const nomeArquivo = `Financeiro_Psicologa_${format(dataInicio, 'dd-MM-yyyy')}_a_${format(dataFim, 'dd-MM-yyyy')}.xlsx`;
    XLSX.writeFile(wb, nomeArquivo);
  };

  const labelPeriodo = useMemo(() => {
    if (tipoFiltro === 'hoje') return `Hoje (${format(new Date(), 'dd/MM/yyyy')})`;
    if (tipoFiltro === 'mensal') return format(dataFiltro, "MMMM 'de' yyyy", { locale: ptBR });
    if (tipoFiltro === 'anual') return `Ano de ${format(dataFiltro, 'yyyy')}`;
    return `${format(dataInicio, 'dd/MM/yyyy')} a ${format(dataFim, 'dd/MM/yyyy')}`;
  }, [tipoFiltro, dataFiltro, dataInicio, dataFim]);

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="text-purple-400" size={26} />
            Financeiro da Clínica
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Controle de entradas, candidatos atendidos, formas de pagamento e despesas — <span className="text-purple-300 capitalize font-semibold">{labelPeriodo}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportarExcel}
            className="btn-ghost border border-brand-dark-5 text-xs flex items-center gap-2"
          >
            <FileSpreadsheet size={16} className="text-emerald-400" />
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={() => setModalDespesaAberto(true)}
            className="btn-primary bg-purple-600 hover:bg-purple-500 text-xs flex items-center gap-2"
          >
            <Plus size={16} />
            Lançar Despesa
          </button>
        </div>
      </div>

      {/* Abas + Seletor de Período */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-brand-dark-2 border border-brand-dark-5 rounded-2xl p-3">
        <div className="flex bg-brand-dark-3 p-1 rounded-xl border border-brand-dark-5 w-fit">
          <button
            type="button"
            onClick={() => setAbaAtiva('resumo')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              abaAtiva === 'resumo' ? 'bg-purple-600 text-white shadow' : 'text-gray-400 hover:text-white'
            }`}
          >
            Entradas & Atendimentos
          </button>
          <button
            type="button"
            onClick={() => setAbaAtiva('despesas')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              abaAtiva === 'despesas' ? 'bg-purple-600 text-white shadow' : 'text-gray-400 hover:text-white'
            }`}
          >
            Despesas da Clínica
            <span className="px-1.5 py-0.5 rounded bg-black/25 text-[10px]">{despesasPeriodo.length}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['hoje', 'semanal', 'quinzenal', 'mensal', 'anual', 'personalizado'] as const).map(t => (
            <button
              key={t}
              type="button"
              onClick={() => setTipoFiltro(t)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase transition-all ${
                tipoFiltro === t
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                  : 'bg-brand-dark-3 text-gray-400 hover:text-white border border-brand-dark-5'
              }`}
            >
              {t}
            </button>
          ))}

          {tipoFiltro === 'mensal' && (
            <div className="flex items-center gap-1 bg-brand-dark-3 px-2 py-1 rounded-lg border border-brand-dark-5">
              <button
                type="button"
                onClick={() => setDataFiltro(prev => subMonths(prev, 1))}
                className="p-1 text-gray-400 hover:text-white"
                title="Mês anterior"
              >
                <ChevronLeft size={15} />
              </button>
              <span className="text-xs font-bold text-white capitalize min-w-[110px] text-center">
                {format(dataFiltro, 'MMM/yyyy', { locale: ptBR })}
              </span>
              <button
                type="button"
                onClick={() => setDataFiltro(prev => addMonths(prev, 1))}
                className="p-1 text-gray-400 hover:text-white"
                title="Próximo mês"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          )}

          {tipoFiltro === 'quinzenal' && (
            <div className="flex items-center gap-1 bg-brand-dark-3 p-1 rounded-lg border border-brand-dark-5 text-xs">
              <button
                type="button"
                onClick={() => setQuinzenaFiltro(1)}
                className={`px-2 py-1 rounded font-bold ${quinzenaFiltro === 1 ? 'bg-purple-600 text-white' : 'text-gray-400'}`}
              >
                1ª Quinz.
              </button>
              <button
                type="button"
                onClick={() => setQuinzenaFiltro(2)}
                className={`px-2 py-1 rounded font-bold ${quinzenaFiltro === 2 ? 'bg-purple-600 text-white' : 'text-gray-400'}`}
              >
                2ª Quinz.
              </button>
            </div>
          )}

          {tipoFiltro === 'personalizado' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                className="input py-1 px-2 text-xs h-8 w-auto"
                value={dataInicioCustom}
                onChange={e => setDataInicioCustom(e.target.value)}
              />
              <span className="text-gray-500 text-xs">até</span>
              <input
                type="date"
                className="input py-1 px-2 text-xs h-8 w-auto"
                value={dataFimCustom}
                onChange={e => setDataFimCustom(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card border-emerald-500/20 bg-emerald-500/5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
              Entradas Recebidas
            </span>
            <ArrowUpCircle size={18} className="text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-white">{formatarMoeda(metricas.totalRecebido)}</p>
          <p className="text-[11px] text-gray-400 mt-1">
            {metricas.qtdPagos} {metricas.qtdPagos === 1 ? 'laudo pago' : 'laudos pagos'}
            {metricas.ticketMedio > 0 ? ` • Ticket médio ${formatarMoeda(metricas.ticketMedio)}` : ''}
          </p>
        </div>

        <div className="card border-amber-500/20 bg-amber-500/5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
              A Receber (Pendentes)
            </span>
            <Clock size={18} className="text-amber-400" />
          </div>
          <p className="text-2xl font-black text-white">{formatarMoeda(metricas.totalAReceber)}</p>
          <p className="text-[11px] text-gray-400 mt-1">
            {metricas.qtdPendentesPgto} {metricas.qtdPendentesPgto === 1 ? 'laudo em aberto' : 'laudos em aberto'}
          </p>
        </div>

        <div className="card border-purple-500/20 bg-purple-500/5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-purple-300">
              Candidatos Atendidos
            </span>
            <Users size={18} className="text-purple-400" />
          </div>
          <p className="text-2xl font-black text-white">{metricas.totalAtendidos}</p>
          <p className="text-[11px] text-gray-400 mt-1">
            {agendadosPendentesPeriodo.length} agendado(s)
            {metricas.totalFaltas > 0 ? (
              <> • <span className="text-red-400 font-semibold">{metricas.totalFaltas} falta(s)</span></>
            ) : null}
            {metricas.qtdCortesia > 0 ? ` • ${metricas.qtdCortesia} cortesia` : ''}
          </p>
        </div>

        <div className="card border-brand-blue/25 bg-brand-blue/5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-brand-blue-light">
              Lucro Líquido
            </span>
            <TrendingUp size={18} className="text-brand-blue-light" />
          </div>
          <p className={`text-2xl font-black ${metricas.lucroLiquido >= 0 ? 'text-white' : 'text-red-400'}`}>
            {formatarMoeda(metricas.lucroLiquido)}
          </p>
          <p className="text-[11px] text-gray-400 mt-1">
            Despesas no período: <span className="text-red-400 font-semibold">{formatarMoeda(metricas.totalDespesas)}</span>
          </p>
        </div>
      </div>

      {abaAtiva === 'resumo' ? (
        <>
          {/* Breakdowns: Formas de Pagamento + Ranking por Despachante */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Formas de Pagamento */}
            <div className="card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <CreditCard size={16} className="text-emerald-400" />
                  Entradas por Forma de Pagamento
                </h2>
                <span className="text-[11px] text-gray-500">{metricas.qtdPagos} pgto(s)</span>
              </div>

              {metricas.listaFormas.length === 0 ? (
                <p className="text-xs text-gray-500 py-6 text-center">
                  Nenhum recebimento registrado neste período.
                </p>
              ) : (
                <div className="space-y-3">
                  {metricas.listaFormas.map(item => {
                    const pct = metricas.totalRecebido > 0 ? Math.round((item.total / metricas.totalRecebido) * 100) : 0;
                    return (
                      <div key={item.forma} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-gray-200">
                            {item.forma} <span className="text-gray-500 font-normal">({item.qtd})</span>
                          </span>
                          <span className="font-black text-emerald-400">
                            {formatarMoeda(item.total)} <span className="text-[10px] text-gray-500">({pct}%)</span>
                          </span>
                        </div>
                        <div className="w-full h-2 bg-brand-dark-3 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-purple-500 to-emerald-400 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Ranking por Despachante */}
            <div className="card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <Users size={16} className="text-purple-400" />
                  Atendimentos por Despachante
                </h2>
                <span className="text-[11px] text-gray-500">
                  {metricas.rankingDespachantes.length} origem(ns)
                </span>
              </div>

              {metricas.rankingDespachantes.length === 0 ? (
                <p className="text-xs text-gray-500 py-6 text-center">
                  Conclua agendamentos para visualizar o volume por despachante.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[10px] uppercase text-gray-500 border-b border-brand-dark-5">
                      <tr>
                        <th className="py-2 pr-2">Despachante / Origem</th>
                        <th className="py-2 px-2 text-center">Atend.</th>
                        <th className="py-2 px-2 text-center">Faltas</th>
                        <th className="py-2 px-2 text-right">Recebido</th>
                        <th className="py-2 pl-2 text-right">Pendente</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-dark-5/60">
                      {metricas.rankingDespachantes.map(d => (
                        <tr key={d.nome} className="hover:bg-brand-dark-3/50">
                          <td className="py-2.5 pr-2 font-bold text-white">{d.nome}</td>
                          <td className="py-2.5 px-2 text-center">
                            <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 font-black">
                              {d.qtd}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            {d.faltas > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 font-black">
                                {d.faltas}
                              </span>
                            ) : (
                              <span className="text-gray-600">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-emerald-400">
                            {formatarMoeda(d.recebido)}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-bold text-amber-400">
                            {d.pendente > 0 ? formatarMoeda(d.pendente) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Extrato de Atendimentos Concluídos */}
          <div className="card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <CheckCircle2 size={16} className="text-purple-400" />
                Extrato de Laudos Concluídos ({extratoFiltrado.length})
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="text"
                    className="input pl-8 py-1.5 text-xs h-9"
                    placeholder="Buscar candidato, CPF ou despachante..."
                    value={busca}
                    onChange={e => setBusca(e.target.value)}
                  />
                </div>
                <div className="flex bg-brand-dark-3 p-0.5 rounded-lg border border-brand-dark-5">
                  {([
                    { id: 'todos', label: 'Todos' },
                    { id: 'pago', label: 'Pagos' },
                    { id: 'pendente', label: 'A Receber' },
                    { id: 'cortesia', label: 'Cortesia' },
                  ] as const).map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFiltroPgto(f.id)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase ${
                        filtroPgto === f.id ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {extratoFiltrado.length === 0 ? (
              <div className="text-center py-10 text-gray-500 text-sm">
                Nenhum laudo concluído encontrado para os filtros selecionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-brand-dark-3 text-gray-400 text-[10px] uppercase tracking-wider">
                    <tr>
                      <th className="px-3 py-2.5 rounded-l-lg">Data</th>
                      <th className="px-3 py-2.5">Candidato</th>
                      <th className="px-3 py-2.5">Despachante</th>
                      <th className="px-3 py-2.5">Pagamento</th>
                      <th className="px-3 py-2.5 text-right">Valor</th>
                      <th className="px-3 py-2.5 rounded-r-lg text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-dark-5">
                    {extratoFiltrado.map(a => (
                      <tr key={a.id} className="hover:bg-brand-dark-3/50">
                        <td className="px-3 py-3 whitespace-nowrap text-gray-300 font-mono">
                          {a.data.split('-').reverse().join('/')}
                          <span className="block text-[10px] text-gray-500">{a.horario}</span>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-bold text-white">{a.clienteNome}</p>
                          <p className="text-[10px] text-gray-500">{a.clienteCPF}</p>
                        </td>
                        <td className="px-3 py-3 text-purple-300 uppercase font-medium">
                          {a.despachante || 'PARTICULAR / DIRETO'}
                        </td>
                        <td className="px-3 py-3">
                          {a.statusPagamento === 'pago' ? (
                            <div>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                Pago • {a.formaPagamento || 'PIX'}
                              </span>
                              {a.dataPagamento && (
                                <span className="block text-[10px] text-gray-500 mt-0.5">
                                  em {a.dataPagamento.split('-').reverse().join('/')}
                                </span>
                              )}
                            </div>
                          ) : a.statusPagamento === 'cortesia' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              Cortesia / Reteste
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/15 text-amber-400 border border-amber-500/30">
                              A Receber
                            </span>
                          )}
                          {a.observacaoPagamento && (
                            <p className="text-[10px] text-gray-400 mt-0.5 italic">{a.observacaoPagamento}</p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-black text-white whitespace-nowrap">
                          {formatarMoeda(
                            a.statusPagamento === 'pago'
                              ? (a.valorPago && a.valorPago > 0 ? a.valorPago : a.valor)
                              : a.statusPagamento === 'cortesia'
                                ? 0
                                : a.valor
                          )}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setAgendamentoEditandoPgto(a)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border transition-all ${
                              a.statusPagamento === 'pago'
                                ? 'bg-brand-dark-3 text-gray-300 border-brand-dark-5 hover:text-white'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                            }`}
                          >
                            {a.statusPagamento === 'pago' ? 'Editar Pgto' : 'Dar Baixa'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Aba de Despesas da Clínica */
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <ArrowDownCircle size={16} className="text-red-400" />
                Despesas da Clínica no Período
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Total gasto: <strong className="text-red-400">{formatarMoeda(metricas.totalDespesas)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalDespesaAberto(true)}
              className="btn-primary bg-purple-600 hover:bg-purple-500 text-xs flex items-center gap-1.5"
            >
              <Plus size={15} /> Nova Despesa
            </button>
          </div>

          {despesasPeriodo.length === 0 ? (
            <div className="text-center py-12 text-gray-500 text-sm">
              Nenhuma despesa lançada neste período.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-brand-dark-3 text-gray-400 text-[10px] uppercase tracking-wider">
                  <tr>
                    <th className="px-3 py-2.5 rounded-l-lg">Data</th>
                    <th className="px-3 py-2.5">Descrição</th>
                    <th className="px-3 py-2.5">Categoria</th>
                    <th className="px-3 py-2.5 text-right">Valor</th>
                    <th className="px-3 py-2.5 rounded-r-lg text-right">Excluir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-dark-5">
                  {despesasPeriodo.map(d => (
                    <tr key={d.id} className="hover:bg-brand-dark-3/50">
                      <td className="px-3 py-3 text-gray-300 font-mono whitespace-nowrap">
                        {d.data.split('-').reverse().join('/')}
                      </td>
                      <td className="px-3 py-3 font-bold text-white">{d.descricao}</td>
                      <td className="px-3 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-brand-dark-3 border border-brand-dark-5 text-gray-300 text-[10px] font-bold">
                          {d.categoria}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-black text-red-400 whitespace-nowrap">
                        - {formatarMoeda(d.valor)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Excluir a despesa "${d.descricao}"?`)) {
                              deletarDespesa(d.id);
                            }
                          }}
                          className="p-1.5 text-gray-500 hover:text-red-400 transition-colors"
                          title="Excluir despesa"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal de Registrar/Editar Pagamento */}
      {agendamentoEditandoPgto && (
        <ModalFinalizarLaudoPsicologa
          agendamento={agendamentoEditandoPgto}
          modoApenasPagamento={agendamentoEditandoPgto.status === 'realizado'}
          onClose={() => setAgendamentoEditandoPgto(null)}
          onConfirmar={async (dadosPgto) => {
            if (agendamentoEditandoPgto.status === 'realizado') {
              await registrarPagamentoAgendamento(agendamentoEditandoPgto.id, dadosPgto);
            } else {
              await finalizarLaudo(agendamentoEditandoPgto.id, dadosPgto);
            }
          }}
        />
      )}

      {/* Modal de Nova Despesa */}
      {modalDespesaAberto && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setModalDespesaAberto(false)}
        >
          <div
            className="bg-brand-dark-2 border border-brand-dark-5 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-brand-dark-5 flex justify-between items-center bg-brand-dark-3">
              <h3 className="text-white font-bold flex items-center gap-2">
                <ArrowDownCircle size={18} className="text-red-400" />
                Lançar Despesa da Clínica
              </h3>
              <button
                type="button"
                onClick={() => setModalDespesaAberto(false)}
                className="text-gray-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCriarDespesa} className="p-5 space-y-4">
              <div>
                <label className="label label-required">Descrição</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: Folhas de testes psicológicos, Aluguel sala..."
                  value={formDespesa.descricao}
                  onChange={e => setFormDespesa(f => ({ ...f, descricao: e.target.value }))}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label label-required">Valor (R$)</label>
                  <div className="relative">
                    <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="input pl-9"
                      value={formDespesa.valor}
                      onChange={e => setFormDespesa(f => ({ ...f, valor: e.target.value }))}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="label label-required">Data</label>
                  <div className="relative">
                    <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type="date"
                      className="input pl-9"
                      value={formDespesa.data}
                      onChange={e => setFormDespesa(f => ({ ...f, data: e.target.value }))}
                      required
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="label">Categoria</label>
                <select
                  className="input bg-brand-dark-3"
                  value={formDespesa.categoria}
                  onChange={e => setFormDespesa(f => ({ ...f, categoria: e.target.value }))}
                >
                  {CATEGORIAS_DESPESA_PSICOLOGA.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalDespesaAberto(false)}
                  className="btn-ghost flex-1"
                  disabled={salvandoDespesa}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoDespesa}
                  className="btn-primary flex-1 bg-purple-600 hover:bg-purple-500"
                >
                  {salvandoDespesa ? 'Salvando...' : 'Salvar Despesa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
