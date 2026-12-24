import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  ArrowUpCircle,
  ArrowDownCircle,
  Plus,
  Trash2,
  FileSpreadsheet,
  Search,
  TrendingUp,
  Users,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  DollarSign,
  X,
  MapPin,
  GraduationCap,
  Crosshair,
  ShieldCheck,
  AlertTriangle,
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
import { useCursos } from '../../context/CursosContext';
import { useFinanceiro } from '../../context/FinanceiroContext';
import { useAuth } from '../../context/AuthContext';
import { Agendamento } from '../../types';
import { formatarMoeda, removerAcentos } from '../../utils/formatters';
import { ModalFinalizarLaudoPsicologa } from '../agendamentos/ModalFinalizarLaudoPsicologa';
import { calcularResumoFinanceiroCurso } from '../cursos/GestaoCursosInstrutor';

const CATEGORIAS_DESPESA_INSTRUTOR = [
  'Munições / Insumos de Pista',
  'Alvos / Obreias / EPIs',
  'Repasse de Pista / Clube',
  'Manutenção de Armamento',
  'Combustível / Deslocamento',
  'Credenciamento PF / Anuidades',
  'Sistemas',
  'Retirada (Pró-labore)',
  'Outros',
] as const;

export function FinanceiroInstrutor() {
  const { agendamentos, registrarPagamentoAgendamento, finalizarLaudo } = useAgendamentos();
  const { cursos } = useCursos();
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
    categoria: CATEGORIAS_DESPESA_INSTRUTOR[0] as string,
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

  const laudosTiro = useMemo(
    () => (agendamentos || []).filter(a => a.tipo === 'Tiro'),
    [agendamentos]
  );

  const atendimentosPeriodo = useMemo(() => {
    return laudosTiro.filter(a => {
      if (a.status !== 'realizado') return false;
      const refIso = a.data || a.dataPagamento || a.criadoEm?.slice(0, 10);
      if (!refIso) return false;
      try {
        return isWithinInterval(parseISO(refIso), { start: dataInicio, end: dataFim });
      } catch {
        return false;
      }
    });
  }, [laudosTiro, dataInicio, dataFim]);

  const faltasPeriodo = useMemo(() => {
    return laudosTiro.filter(a => {
      if (a.status !== 'nao_compareceu' || !a.data) return false;
      try {
        return isWithinInterval(parseISO(a.data), { start: dataInicio, end: dataFim });
      } catch {
        return false;
      }
    });
  }, [laudosTiro, dataInicio, dataFim]);

  const cursosPeriodo = useMemo(() => {
    return (cursos || []).filter(c => {
      if (c.status === 'cancelado' || !c.data) return false;
      try {
        return isWithinInterval(parseISO(c.data), { start: dataInicio, end: dataFim });
      } catch {
        return false;
      }
    });
  }, [cursos, dataInicio, dataFim]);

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

  // Cálculos consolidados (Laudos + Cursos + Repasse de Pista + Despesas)
  const metricas = useMemo(() => {
    let laudosRecebido = 0;
    let laudosAReceber = 0;
    let qtdAptos = 0;
    let qtdInaptos = 0;
    let qtdPagos = 0;
    let qtdPendentesPgto = 0;
    let qtdCortesia = 0;

    let cursosRecebido = 0;
    let cursosAReceber = 0;
    let cursosCustosExtras = 0;
    let cursosAlunosTotal = 0;
    let cursosConcluidos = 0;

    let totalRepassePista = 0;
    const porFormaPgto: Record<string, { qtd: number; valor: number }> = {};
    const porDespachante: Record<string, { qtd: number; pago: number; pendente: number }> = {};
    const repassePorClube: Record<string, { laudos: number; cursos: number; total: number }> = {};

    atendimentosPeriodo.forEach(a => {
      const desp = (a.despachante || 'PARTICULAR — CLIENTE DIRETO').toUpperCase();
      if (!porDespachante[desp]) porDespachante[desp] = { qtd: 0, pago: 0, pendente: 0 };
      porDespachante[desp].qtd += 1;

      if (a.resultadoLaudo === 'apto') qtdAptos += 1;
      if (a.resultadoLaudo === 'inapto') qtdInaptos += 1;

      if (a.statusPagamento === 'pago') {
        const v = Number(a.valorPago || a.valor || 0);
        laudosRecebido += v;
        qtdPagos += 1;
        porDespachante[desp].pago += v;
        const fp = a.formaPagamento || 'Não informado';
        if (!porFormaPgto[fp]) porFormaPgto[fp] = { qtd: 0, valor: 0 };
        porFormaPgto[fp].qtd += 1;
        porFormaPgto[fp].valor += v;
      } else if (a.statusPagamento === 'cortesia') {
        qtdCortesia += 1;
      } else {
        const v = Number(a.valor || 0);
        laudosAReceber += v;
        qtdPendentesPgto += 1;
        porDespachante[desp].pendente += v;
      }

      // Repasse de pista ao clube
      const taxa = Number(a.taxaPista || 0);
      if (taxa > 0 && a.taxaPistaRepasse !== false) {
        totalRepassePista += taxa;
        const clube = (a.local || 'CLUBE NÃO INFORMADO').toUpperCase();
        if (!repassePorClube[clube]) repassePorClube[clube] = { laudos: 0, cursos: 0, total: 0 };
        repassePorClube[clube].laudos += 1;
        repassePorClube[clube].total += taxa;
      }
    });

    cursosPeriodo.forEach(c => {
      if (c.status === 'concluido') cursosConcluidos += 1;
      const fin = calcularResumoFinanceiroCurso(c);
      cursosRecebido += fin.recebido;
      cursosAReceber += fin.aReceber;
      cursosCustosExtras += fin.custos;
      cursosAlunosTotal += fin.totalAlunos;

      if (fin.repassePista > 0) {
        totalRepassePista += fin.repassePista;
        const clube = (c.local || 'CLUBE NÃO INFORMADO').toUpperCase();
        if (!repassePorClube[clube]) repassePorClube[clube] = { laudos: 0, cursos: 0, total: 0 };
        const pistasCurso = (c.alunos || []).filter(al => al.presenca !== 'faltou' && Number(al.taxaPista || 0) > 0).length;
        repassePorClube[clube].cursos += pistasCurso;
        repassePorClube[clube].total += fin.repassePista;
      }

      (c.alunos || []).forEach(al => {
        if ((al.statusPagamento === 'pago' || al.statusPagamento === 'parcial') && Number(al.valorPago || 0) > 0) {
          const fp = al.formaPagamento || 'Não informado';
          if (!porFormaPgto[fp]) porFormaPgto[fp] = { qtd: 0, valor: 0 };
          porFormaPgto[fp].qtd += 1;
          porFormaPgto[fp].valor += Number(al.valorPago || 0);
        }
      });
    });

    const totalDespesasCadastradas = despesasPeriodo.reduce((acc, d) => acc + Number(d.valor || 0), 0);
    const totalRecebido = laudosRecebido + cursosRecebido;
    const totalAReceber = laudosAReceber + cursosAReceber;
    const totalCustosDespesas = totalDespesasCadastradas + cursosCustosExtras;
    const lucroLiquido = totalRecebido - totalRepassePista - totalCustosDespesas;

    return {
      laudosRecebido,
      laudosAReceber,
      qtdAptos,
      qtdInaptos,
      qtdPagos,
      qtdPendentesPgto,
      qtdCortesia,
      cursosRecebido,
      cursosAReceber,
      cursosCustosExtras,
      cursosAlunosTotal,
      cursosConcluidos,
      totalRecebido,
      totalAReceber,
      totalRepassePista,
      totalDespesasCadastradas,
      totalCustosDespesas,
      lucroLiquido,
      porFormaPgto: Object.entries(porFormaPgto).sort((a, b) => b[1].valor - a[1].valor),
      porDespachante: Object.entries(porDespachante).sort((a, b) => (b[1].pago + b[1].pendente) - (a[1].pago + a[1].pendente)),
      repassePorClube: Object.entries(repassePorClube).sort((a, b) => b[1].total - a[1].total),
    };
  }, [atendimentosPeriodo, cursosPeriodo, despesasPeriodo]);

  const atendimentosFiltrados = useMemo(() => {
    const termo = removerAcentos(busca.toLowerCase().trim());
    return atendimentosPeriodo.filter(a => {
      if (filtroPgto !== 'todos' && (a.statusPagamento || 'pendente') !== filtroPgto) return false;
      if (!termo) return true;
      return (
        removerAcentos(a.clienteNome.toLowerCase()).includes(termo) ||
        (a.clienteCPF || '').includes(busca) ||
        removerAcentos((a.despachante || '').toLowerCase()).includes(termo) ||
        removerAcentos((a.local || '').toLowerCase()).includes(termo)
      );
    });
  }, [atendimentosPeriodo, busca, filtroPgto]);

  const handleSalvarDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(formDespesa.valor.replace(',', '.')) || 0;
    if (!formDespesa.descricao.trim() || val <= 0) return;
    setSalvandoDespesa(true);
    try {
      await criarDespesa({
        descricao: formDespesa.descricao.trim(),
        valor: val,
        categoria: formDespesa.categoria,
        data: formDespesa.data,
      });
      setModalDespesaAberto(false);
      setFormDespesa({
        descricao: '',
        valor: '',
        categoria: CATEGORIAS_DESPESA_INSTRUTOR[0],
        data: format(new Date(), 'yyyy-MM-dd'),
      });
    } finally {
      setSalvandoDespesa(false);
    }
  };

  const exportarExcel = () => {
    const wb = XLSX.utils.book_new();

    const resumoSheet = XLSX.utils.json_to_sheet([
      { Indicador: 'Receita Recebida — Laudos PF', Valor: metricas.laudosRecebido },
      { Indicador: 'Receita Recebida — Cursos & Aulas', Valor: metricas.cursosRecebido },
      { Indicador: 'Total Recebido no Período', Valor: metricas.totalRecebido },
      { Indicador: 'A Receber (Laudos + Cursos)', Valor: metricas.totalAReceber },
      { Indicador: 'Repasse de Taxa de Pista (Clubes)', Valor: metricas.totalRepassePista },
      { Indicador: 'Custos Extras de Cursos', Valor: metricas.cursosCustosExtras },
      { Indicador: 'Despesas Lançadas', Valor: metricas.totalDespesasCadastradas },
      { Indicador: 'Lucro Líquido Estimado', Valor: metricas.lucroLiquido },
    ]);
    XLSX.utils.book_append_sheet(wb, resumoSheet, 'Resumo');

    const laudosSheet = XLSX.utils.json_to_sheet(
      atendimentosPeriodo.map(a => ({
        Data: a.data,
        Horario: a.horario,
        Candidato: a.clienteNome,
        CPF: a.clienteCPF,
        Especie: a.arma,
        Clube: a.local,
        Despachante: a.despachante || 'PARTICULAR',
        Resultado: (a.resultadoLaudo || 'pendente').toUpperCase(),
        LaudoEmitido: a.laudoEmitido ? 'SIM' : 'NÃO',
        StatusPgto: a.statusPagamento || 'pendente',
        FormaPgto: a.formaPagamento || '',
        ValorCobrado: a.valor,
        ValorPago: a.valorPago || 0,
        TaxaPista: a.taxaPista || 0,
        RepasseClube: a.taxaPistaRepasse !== false ? 'SIM' : 'NÃO',
      }))
    );
    XLSX.utils.book_append_sheet(wb, laudosSheet, 'Laudos de Tiro');

    const cursosSheet = XLSX.utils.json_to_sheet(
      cursosPeriodo.map(c => {
        const fin = calcularResumoFinanceiroCurso(c);
        return {
          Data: c.data,
          Titulo: c.titulo,
          Modalidade: c.modalidade,
          Clube: c.local,
          Status: c.status.toUpperCase(),
          Alunos: fin.totalAlunos,
          Recebido: fin.recebido,
          AReceber: fin.aReceber,
          RepassePista: fin.repassePista,
          CustosExtras: fin.custos,
          LucroLiquido: fin.lucroLiquido,
        };
      })
    );
    XLSX.utils.book_append_sheet(wb, cursosSheet, 'Cursos e Aulas');

    const repasseSheet = XLSX.utils.json_to_sheet(
      metricas.repassePorClube.map(([clube, info]) => ({
        Clube: clube,
        PistasLaudos: info.laudos,
        PistasCursos: info.cursos,
        TotalRepasse: info.total,
      }))
    );
    XLSX.utils.book_append_sheet(wb, repasseSheet, 'Repasse Clubes');

    const despesasSheet = XLSX.utils.json_to_sheet(
      despesasPeriodo.map(d => ({
        Data: d.data,
        Categoria: d.categoria,
        Descricao: d.descricao,
        Valor: d.valor,
      }))
    );
    XLSX.utils.book_append_sheet(wb, despesasSheet, 'Despesas');

    const nomeArq = `FINANCEIRO_IAT_${format(dataInicio, 'yyyy-MM-dd')}_a_${format(dataFim, 'yyyy-MM-dd')}.xlsx`;
    XLSX.writeFile(wb, nomeArq);
  };

  const tituloPeriodo =
    tipoFiltro === 'hoje'
      ? `Hoje (${format(new Date(), 'dd/MM/yyyy')})`
      : tipoFiltro === 'mensal'
        ? format(dataFiltro, "MMMM 'de' yyyy", { locale: ptBR })
        : tipoFiltro === 'anual'
          ? `Ano de ${format(dataFiltro, 'yyyy')}`
          : `${format(dataInicio, 'dd/MM/yyyy')} a ${format(dataFim, 'dd/MM/yyyy')}`;

  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 size={28} className="text-amber-400" />
            Financeiro do Instrutor (IAT)
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            {usuario?.dadosEmpresa?.razaoSocialFantasia || usuario?.empresaNome} • Laudos PF, Cursos/Aulas, Repasses de Pista e Despesas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportarExcel}
            className="btn-ghost text-xs border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10 py-2.5 px-3.5"
          >
            <FileSpreadsheet size={15} /> Exportar Excel
          </button>
          <button
            type="button"
            onClick={() => setModalDespesaAberto(true)}
            className="btn-primary bg-red-600/80 hover:bg-red-500 text-xs py-2.5 px-4"
          >
            <Plus size={15} /> Nova Despesa
          </button>
        </div>
      </div>

      {/* Filtros de Período + Abas */}
      <div className="card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 bg-brand-dark-3 p-1 rounded-xl border border-brand-dark-5">
            {([
              { id: 'hoje', label: 'Hoje' },
              { id: 'semanal', label: 'Semana' },
              { id: 'quinzenal', label: 'Quinzena' },
              { id: 'mensal', label: 'Mensal' },
              { id: 'anual', label: 'Anual' },
              { id: 'personalizado', label: 'Período' },
            ] as const).map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTipoFiltro(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  tipoFiltro === f.id ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {(tipoFiltro === 'mensal' || tipoFiltro === 'quinzenal') && (
              <div className="flex items-center gap-1 bg-brand-dark-3 px-2 py-1 rounded-xl border border-brand-dark-5">
                <button
                  type="button"
                  onClick={() => setDataFiltro(prev => subMonths(prev, 1))}
                  className="p-1 text-gray-400 hover:text-white"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-xs font-bold text-white capitalize px-2">{tituloPeriodo}</span>
                <button
                  type="button"
                  onClick={() => setDataFiltro(prev => addMonths(prev, 1))}
                  className="p-1 text-gray-400 hover:text-white"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {tipoFiltro === 'quinzenal' && (
              <div className="flex gap-1">
                {([1, 2] as const).map(q => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuinzenaFiltro(q)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      quinzenaFiltro === q
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-brand-dark-3 text-gray-400 border-brand-dark-5'
                    }`}
                  >
                    {q}ª Q
                  </button>
                ))}
              </div>
            )}

            {tipoFiltro === 'personalizado' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  className="input text-xs py-1.5"
                  value={dataInicioCustom}
                  onChange={e => setDataInicioCustom(e.target.value)}
                />
                <span className="text-xs text-gray-500">até</span>
                <input
                  type="date"
                  className="input text-xs py-1.5"
                  value={dataFimCustom}
                  onChange={e => setDataFimCustom(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 border-t border-brand-dark-5 pt-3">
          <button
            type="button"
            onClick={() => setAbaAtiva('resumo')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              abaAtiva === 'resumo'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Resumo, Laudos, Cursos & Clubes
          </button>
          <button
            type="button"
            onClick={() => setAbaAtiva('despesas')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              abaAtiva === 'despesas'
                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Despesas ({despesasPeriodo.length})
          </button>
        </div>
      </div>

      {/* KPIs Principais */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="card p-4 border-emerald-500/25">
          <p className="text-[10px] font-black uppercase text-gray-400 flex items-center gap-1">
            <ArrowUpCircle size={12} className="text-emerald-400" /> Total Recebido
          </p>
          <p className="text-xl font-black text-emerald-400 mt-1">{formatarMoeda(metricas.totalRecebido)}</p>
          <p className="text-[10px] text-gray-500 mt-1">
            Laudos: {formatarMoeda(metricas.laudosRecebido)} • Cursos: {formatarMoeda(metricas.cursosRecebido)}
          </p>
        </div>

        <div className="card p-4 border-amber-500/25">
          <p className="text-[10px] font-black uppercase text-gray-400">A Receber</p>
          <p className="text-xl font-black text-amber-400 mt-1">{formatarMoeda(metricas.totalAReceber)}</p>
          <p className="text-[10px] text-gray-500 mt-1">
            Laudos: {formatarMoeda(metricas.laudosAReceber)} • Cursos: {formatarMoeda(metricas.cursosAReceber)}
          </p>
        </div>

        <div className="card p-4 border-sky-500/25">
          <p className="text-[10px] font-black uppercase text-gray-400 flex items-center gap-1">
            <MapPin size={12} className="text-sky-400" /> Repasse Pista
          </p>
          <p className="text-xl font-black text-sky-400 mt-1">{formatarMoeda(metricas.totalRepassePista)}</p>
          <p className="text-[10px] text-gray-500 mt-1">
            {metricas.repassePorClube.length} clube(s) no período
          </p>
        </div>

        <div className="card p-4 border-red-500/25">
          <p className="text-[10px] font-black uppercase text-gray-400 flex items-center gap-1">
            <ArrowDownCircle size={12} className="text-red-400" /> Despesas & Custos
          </p>
          <p className="text-xl font-black text-red-400 mt-1">{formatarMoeda(metricas.totalCustosDespesas)}</p>
          <p className="text-[10px] text-gray-500 mt-1">
            Desp: {formatarMoeda(metricas.totalDespesasCadastradas)} • Cursos: {formatarMoeda(metricas.cursosCustosExtras)}
          </p>
        </div>

        <div className="card p-4 col-span-2 lg:col-span-1 border-amber-500/40 bg-amber-500/5">
          <p className="text-[10px] font-black uppercase text-amber-300 flex items-center gap-1">
            <TrendingUp size={12} /> Lucro Líquido
          </p>
          <p className={`text-xl font-black mt-1 ${metricas.lucroLiquido >= 0 ? 'text-white' : 'text-red-400'}`}>
            {formatarMoeda(metricas.lucroLiquido)}
          </p>
          <p className="text-[10px] text-gray-400 mt-1">
            {atendimentosPeriodo.length} laudo(s) • {cursosPeriodo.length} curso(s) • {faltasPeriodo.length} falta(s)
          </p>
        </div>
      </div>

      {abaAtiva === 'resumo' ? (
        <>
          {/* Painéis de Inteligência: Repasse Clubes, Despachantes e Formas de Pagamento */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Acerto de Repasse por Clube */}
            <div className="card space-y-3 border-sky-500/20">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MapPin size={16} className="text-sky-400" /> Repasse de Pista por Clube
              </h3>
              {metricas.repassePorClube.length === 0 ? (
                <p className="text-xs text-gray-500 py-4 text-center">Nenhum repasse de pista no período.</p>
              ) : (
                <div className="space-y-2">
                  {metricas.repassePorClube.map(([clube, info]) => (
                    <div key={clube} className="p-2.5 rounded-xl bg-brand-dark-3/70 border border-brand-dark-5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{clube}</p>
                        <p className="text-[10px] text-gray-400">
                          {info.laudos} pista(s) laudos • {info.cursos} pista(s) cursos
                        </p>
                      </div>
                      <strong className="text-xs text-sky-400 shrink-0">{formatarMoeda(info.total)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ranking por Despachante */}
            <div className="card space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Users size={16} className="text-emerald-400" /> Laudos por Despachante
              </h3>
              {metricas.porDespachante.length === 0 ? (
                <p className="text-xs text-gray-500 py-4 text-center">Nenhum laudo concluído no período.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {metricas.porDespachante.map(([desp, info]) => (
                    <div key={desp} className="p-2.5 rounded-xl bg-brand-dark-3/70 border border-brand-dark-5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{desp}</p>
                        <p className="text-[10px] text-gray-400">{info.qtd} laudo(s)</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-black text-emerald-400">{formatarMoeda(info.pago)}</p>
                        {info.pendente > 0 && (
                          <p className="text-[10px] text-amber-400">Pend: {formatarMoeda(info.pendente)}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Formas de Pagamento + Resumo Técnico */}
            <div className="card space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <CreditCard size={16} className="text-amber-400" /> Por Forma de Pagamento
              </h3>
              {metricas.porFormaPgto.length === 0 ? (
                <p className="text-xs text-gray-500 py-4 text-center">Sem recebimentos no período.</p>
              ) : (
                <div className="space-y-2">
                  {metricas.porFormaPgto.map(([fp, info]) => (
                    <div key={fp} className="p-2.5 rounded-xl bg-brand-dark-3/70 border border-brand-dark-5 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-white">{fp}</p>
                        <p className="text-[10px] text-gray-400">{info.qtd} recebimento(s)</p>
                      </div>
                      <strong className="text-xs text-emerald-400">{formatarMoeda(info.valor)}</strong>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-brand-dark-5 flex items-center justify-between text-[11px]">
                <span className="text-emerald-300 font-bold flex items-center gap-1">
                  <ShieldCheck size={13} /> Aptos: {metricas.qtdAptos}
                </span>
                <span className="text-red-300 font-bold flex items-center gap-1">
                  <AlertTriangle size={13} /> Inaptos: {metricas.qtdInaptos}
                </span>
                <span className="text-gray-400 font-bold">Faltas: {faltasPeriodo.length}</span>
              </div>
            </div>
          </div>

          {/* Cursos & Treinamentos no Período */}
          {cursosPeriodo.length > 0 && (
            <div className="card space-y-3 border-amber-500/20">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <GraduationCap size={17} className="text-amber-400" />
                  Cursos & Aulas de Tiro no Período ({cursosPeriodo.length})
                </h3>
                <span className="text-xs text-gray-400">
                  {metricas.cursosAlunosTotal} aluno(s) • {metricas.cursosConcluidos} ministrado(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase text-gray-500 border-b border-brand-dark-5">
                      <th className="py-2 pr-3">Data</th>
                      <th className="py-2 pr-3">Curso / Modalidade</th>
                      <th className="py-2 pr-3">Clube</th>
                      <th className="py-2 pr-3">Alunos</th>
                      <th className="py-2 pr-3">Recebido</th>
                      <th className="py-2 pr-3">A Receber</th>
                      <th className="py-2 pr-3">Pista + Custos</th>
                      <th className="py-2 text-right">Lucro Líquido</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-dark-5/60">
                    {cursosPeriodo.map(c => {
                      const fin = calcularResumoFinanceiroCurso(c);
                      return (
                        <tr key={c.id} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 pr-3 font-mono text-gray-300">{c.data.split('-').reverse().join('/')}</td>
                          <td className="py-2.5 pr-3">
                            <p className="font-bold text-white">{c.titulo}</p>
                            <p className="text-[10px] text-amber-300">{c.modalidade} • {c.status === 'concluido' ? 'Ministrado' : 'Agendado'}</p>
                          </td>
                          <td className="py-2.5 pr-3 text-gray-300 uppercase">{c.local || '—'}</td>
                          <td className="py-2.5 pr-3 text-gray-200 font-bold">{fin.totalAlunos}/{c.vagas}</td>
                          <td className="py-2.5 pr-3 text-emerald-400 font-bold">{formatarMoeda(fin.recebido)}</td>
                          <td className="py-2.5 pr-3 text-amber-400">{formatarMoeda(fin.aReceber)}</td>
                          <td className="py-2.5 pr-3 text-red-300">{formatarMoeda(fin.repassePista + fin.custos)}</td>
                          <td className="py-2.5 text-right font-black text-white">{formatarMoeda(fin.lucroLiquido)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Lista Detalhada de Laudos de Tiro Concluídos */}
          <div className="card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Crosshair size={16} className="text-amber-400" />
                Laudos de Tiro Concluídos ({atendimentosFiltrados.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="text"
                    className="input pl-8 py-1.5 text-xs w-52"
                    placeholder="Buscar candidato, clube..."
                    value={busca}
                    onChange={e => setBusca(e.target.value)}
                  />
                </div>
                <select
                  className="input py-1.5 text-xs bg-brand-dark-3 w-36"
                  value={filtroPgto}
                  onChange={e => setFiltroPgto(e.target.value as any)}
                >
                  <option value="todos">Todos Pgtos</option>
                  <option value="pago">Pagos</option>
                  <option value="pendente">A Receber</option>
                  <option value="cortesia">Cortesia</option>
                </select>
              </div>
            </div>

            {atendimentosFiltrados.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-8">Nenhum laudo concluído para os filtros selecionados.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase text-gray-500 border-b border-brand-dark-5">
                      <th className="py-2 pr-3">Data</th>
                      <th className="py-2 pr-3">Candidato</th>
                      <th className="py-2 pr-3">Espécie / Clube</th>
                      <th className="py-2 pr-3">Despachante</th>
                      <th className="py-2 pr-3">Resultado</th>
                      <th className="py-2 pr-3">Pagamento</th>
                      <th className="py-2 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-dark-5/60">
                    {atendimentosFiltrados.map(a => (
                      <tr key={a.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 font-mono text-gray-300 whitespace-nowrap">
                          {a.data.split('-').reverse().join('/')}
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-bold text-white">{a.clienteNome}</p>
                          <p className="text-[10px] text-gray-500">{a.clienteCPF}</p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="text-gray-200 font-semibold">{a.arma || '—'}</p>
                          <p className="text-[10px] text-gray-500 uppercase">
                            {a.local || '—'} {Number(a.taxaPista || 0) > 0 ? `(Pista ${formatarMoeda(Number(a.taxaPista))})` : ''}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 text-gray-300 uppercase text-[11px]">
                          {a.despachante || 'PARTICULAR'}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            a.resultadoLaudo === 'apto'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : a.resultadoLaudo === 'inapto'
                                ? 'bg-red-500/15 text-red-300'
                                : 'bg-amber-500/15 text-amber-300'
                          }`}>
                            {a.resultadoLaudo === 'apto' ? 'Apto' : a.resultadoLaudo === 'inapto' ? 'Inapto' : 'Análise'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          {a.statusPagamento === 'pago' ? (
                            <span className="text-emerald-400 font-bold">
                              {formatarMoeda(Number(a.valorPago || a.valor))}
                              <span className="block text-[10px] text-gray-500 font-normal">{a.formaPagamento}</span>
                            </span>
                          ) : a.statusPagamento === 'cortesia' ? (
                            <span className="text-sky-300 font-bold">Cortesia</span>
                          ) : (
                            <span className="text-amber-400 font-bold">
                              {formatarMoeda(Number(a.valor || 0))}
                              <span className="block text-[10px] text-amber-300/70 font-normal">A Receber</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setAgendamentoEditandoPgto(a)}
                            className="text-[11px] font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1"
                          >
                            <DollarSign size={12} /> Editar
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
        /* Aba de Despesas do Instrutor */
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Despesas Lançadas no Período ({despesasPeriodo.length})</h3>
            <button
              type="button"
              onClick={() => setModalDespesaAberto(true)}
              className="btn-primary bg-red-600/80 hover:bg-red-500 text-xs py-2 px-3.5"
            >
              <Plus size={14} /> Lançar Despesa
            </button>
          </div>
          {despesasPeriodo.length === 0 ? (
            <p className="text-xs text-gray-500 text-center py-8">Nenhuma despesa registrada neste período.</p>
          ) : (
            <div className="space-y-2">
              {despesasPeriodo.map(d => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl bg-brand-dark-3/70 border border-brand-dark-5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-white">{d.descricao}</p>
                    <p className="text-[11px] text-gray-400">
                      {d.data.split('-').reverse().join('/')} • <span className="text-amber-300">{d.categoria}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <strong className="text-sm text-red-400">- {formatarMoeda(Number(d.valor || 0))}</strong>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Excluir esta despesa?')) deletarDespesa(d.id);
                      }}
                      className="p-1.5 text-gray-500 hover:text-red-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Nova Despesa */}
      {modalDespesaAberto && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setModalDespesaAberto(false)}
        >
          <div
            className="bg-brand-dark-2 border border-red-500/30 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-brand-dark-5 bg-brand-dark-3 flex items-center justify-between">
              <h3 className="text-white font-bold text-base">Lançar Despesa do Instrutor</h3>
              <button type="button" onClick={() => setModalDespesaAberto(false)} className="text-gray-400 hover:text-white">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSalvarDespesa} className="p-5 space-y-4">
              <div>
                <label className="label label-required">Descrição</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: Compra 500 munições 9mm / Repasse Clube Pró-Tiro"
                  value={formDespesa.descricao}
                  onChange={e => setFormDespesa(f => ({ ...f, descricao: e.target.value }))}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label label-required">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input"
                    value={formDespesa.valor}
                    onChange={e => setFormDespesa(f => ({ ...f, valor: e.target.value }))}
                    required
                  />
                </div>
                <div>
                  <label className="label label-required">Data</label>
                  <input
                    type="date"
                    className="input"
                    value={formDespesa.data}
                    onChange={e => setFormDespesa(f => ({ ...f, data: e.target.value }))}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="label">Categoria</label>
                <select
                  className="input bg-brand-dark-3"
                  value={formDespesa.categoria}
                  onChange={e => setFormDespesa(f => ({ ...f, categoria: e.target.value }))}
                >
                  {CATEGORIAS_DESPESA_INSTRUTOR.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setModalDespesaAberto(false)} className="btn-ghost flex-1">
                  Cancelar
                </button>
                <button type="submit" disabled={salvandoDespesa} className="btn-primary flex-1 bg-red-600 hover:bg-red-500">
                  {salvandoDespesa ? 'Salvando...' : 'Salvar Despesa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Pagamento / Resultado de Laudo */}
      {agendamentoEditandoPgto && (
        <ModalFinalizarLaudoPsicologa
          agendamento={agendamentoEditandoPgto}
          modoApenasPagamento
          onClose={() => setAgendamentoEditandoPgto(null)}
          onConfirmar={async dadosPgto => {
            if (agendamentoEditandoPgto.status === 'realizado') {
              await registrarPagamentoAgendamento(agendamentoEditandoPgto.id, dadosPgto);
            } else {
              await finalizarLaudo(agendamentoEditandoPgto.id, dadosPgto);
            }
          }}
        />
      )}
    </div>
  );
}
