import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  BarChart3, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  Plus, 
  Trash2, 
  FileSpreadsheet, 
  Search,
  Calendar,
  Filter,
  ArrowRightLeft,
  Clock,
  TrendingUp,
  BadgeDollarSign,
  Eye,
  Upload,
  FileText
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { RelatorioEquipe } from './RelatorioEquipe';
import { FechamentoComissoes } from './FechamentoComissoes';
import { GestaoPontoPagamentos } from './GestaoPontoPagamentos';
import { useOrdens } from '../../context/OrdensContext';
import { useFinanceiro, CATEGORIAS_DESPESA } from '../../context/FinanceiroContext';
import { useClientes } from '../../context/ClientesContext';
import { formatarMoeda, formatarData } from '../../utils/formatters';
import { fileToBase64, uploadBase64File, visualizarDocumentoBase64 } from '../../utils/fileUtils';
import { isSameMonth, parseISO, startOfMonth, endOfMonth, format, isWithinInterval, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfYear, endOfYear, setDate } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import * as XLSX from 'xlsx';
import { ExportadorRelatorio } from './ExportadorRelatorio';
import { FinanceiroPsicologa } from './FinanceiroPsicologa';
import { FinanceiroInstrutor } from './FinanceiroInstrutor';

export function Financeiro() {
  const { usuario } = useAuth();
  if (usuario?.tipoConta === 'psicologa') {
    return <FinanceiroPsicologa />;
  }
  if (usuario?.tipoConta === 'instrutor') {
    return <FinanceiroInstrutor />;
  }
  return <FinanceiroDespachante />;
}

function FinanceiroDespachante() {
  const navigate = useNavigate();
  const { ordens } = useOrdens();
  const { clientes } = useClientes();
  const { despesas, criarDespesa, deletarDespesa } = useFinanceiro();
  const { usuario } = useAuth();
  const podeExcluir = usuario?.role === 'admin' || usuario?.permissoes?.includes('excluir_registros');
  const podeGerirColaboradores =
    usuario?.role === 'admin' ||
    usuario?.email === 'gui.gomesassis@gmail.com' ||
    Boolean(usuario?.permissoes?.includes('fin_gestao_colaboradores'));

  const [abaAtiva, setAbaAtiva] = useState<'relatorio' | 'despesas' | 'equipe' | 'comissoes' | 'ponto_pagamentos'>('relatorio');
  
  // Estados de Filtro de Períodos
  const [tipoFiltro, setTipoFiltro] = useState<'semanal' | 'quinzenal' | 'mensal' | 'anual' | 'personalizado'>('mensal');
  const [dataFiltro, setDataFiltro] = useState(new Date());
  const [quinzenaFiltro, setQuinzenaFiltro] = useState<1 | 2>(1);
  const [dataInicioCustom, setDataInicioCustom] = useState(format(new Date(), 'yyyy-MM-01'));
  const [dataFimCustom, setDataFimCustom] = useState(format(new Date(), 'yyyy-MM-dd'));

  const [novaDespesaModal, setNovaDespesaModal] = useState(false);
  const [despesaDetalhe, setDespesaDetalhe] = useState<(typeof despesas)[number] | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const parseDataSegura = (raw?: string | null): Date | null => {
    if (!raw) return null;
    const d = parseISO(raw);
    return isNaN(d.getTime()) ? null : d;
  };

  // Form de nova despesa
  const [formDespesa, setFormDespesa] = useState({
    descricao: '',
    valor: '',
    categoria: CATEGORIAS_DESPESA[0],
    data: format(new Date(), 'yyyy-MM-dd'),
    numeroNf: '',
    notaFiscalUrl: ''
  });

  // Corrige inicialização de categoria no state formDespesa
  useEffect(() => {
    if (CATEGORIAS_DESPESA && CATEGORIAS_DESPESA.length > 0) {
      setFormDespesa(prev => ({ ...prev, categoria: CATEGORIAS_DESPESA[0] }));
    }
  }, []);

  // Cálculo reativo do intervalo de datas do período
  const { dataInicio, dataFim } = useMemo(() => {
    let start = new Date();
    let end = new Date();

    if (tipoFiltro === 'mensal') {
      start = startOfMonth(dataFiltro);
      end = endOfMonth(dataFiltro);
    } else if (tipoFiltro === 'semanal') {
      start = startOfWeek(dataFiltro, { weekStartsOn: 1 }); // Segunda-feira
      end = endOfWeek(dataFiltro, { weekStartsOn: 1 }); // Domingo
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
      start = dataInicioCustom ? startOfDay(parseISO(dataInicioCustom)) : startOfMonth(new Date());
      end = dataFimCustom ? endOfDay(parseISO(dataFimCustom)) : endOfMonth(new Date());
    }

    return {
      dataInicio: startOfDay(start),
      dataFim: endOfDay(end)
    };
  }, [tipoFiltro, dataFiltro, quinzenaFiltro, dataInicioCustom, dataFimCustom]);

  // Filtragem de dados: ordens criadas no período OU que tiveram recebimentos no período
  const ordensMes = useMemo(() => {
    return ordens.filter(o => {
      const ehMigracao = o.migrado === true || o.observacoes?.includes('[MIGRAÇÃO]');
      if (ehMigracao) return false;

      const dataCriacao = parseDataSegura(o.criadoEm);
      const criadaNoPeriodo = dataCriacao ? isWithinInterval(dataCriacao, { start: dataInicio, end: dataFim }) : false;
      const tevePagamentoNoPeriodo = o.historicoPagamentos?.some(p => {
        const dp = parseDataSegura(p.data);
        return dp ? isWithinInterval(dp, { start: dataInicio, end: dataFim }) : false;
      });

      return criadaNoPeriodo || tevePagamentoNoPeriodo;
    });
  }, [ordens, dataInicio, dataFim]);

  const despesasMes = useMemo(() => {
    return despesas.filter(d => {
      const dataDespesa = parseDataSegura(d.data);
      return dataDespesa ? isWithinInterval(dataDespesa, { start: dataInicio, end: dataFim }) : false;
    });
  }, [despesas, dataInicio, dataFim]);

  // Cálculos Financeiros (Movimentação Real de Caixa no Período)
  const totais = useMemo(() => {
    // 1. Apuração de todas as entradas/recebimentos ocorridos no período selecionado (Regime de Caixa)
    const formasPgtoBreakdown: Record<string, number> = {};
    let faturamento = 0;

    ordens.forEach(o => {
      const ehMigracao = o.migrado === true || o.observacoes?.includes('[MIGRAÇÃO]');
      if (ehMigracao) return;

      if (o.historicoPagamentos && o.historicoPagamentos.length > 0) {
        o.historicoPagamentos.forEach(p => {
          const dataPagamento = parseDataSegura(p.data);
          if (!dataPagamento) return;
          if (isWithinInterval(dataPagamento, { start: dataInicio, end: dataFim })) {
            const metodo = p.metodo || 'Pendente';
            const val = Number(p.valor) || 0;
            formasPgtoBreakdown[metodo] = (formasPgtoBreakdown[metodo] || 0) + val;
            faturamento += val;
          }
        });
      } else if ((o.valorPago || 0) > 0 && o.criadoEm) {
        const dataOS = parseDataSegura(o.criadoEm);
        if (dataOS && isWithinInterval(dataOS, { start: dataInicio, end: dataFim })) {
          const metodo = o.formaPagamento || 'Outro';
          const val = Number(o.valorPago) || 0;
          formasPgtoBreakdown[metodo] = (formasPgtoBreakdown[metodo] || 0) + val;
          faturamento += val;
        }
      }
    });

    // 2. Apuração de Taxas PF (GRU) das ordens pagas que movimentaram no período
    const ordensPagasPeriodo = ordensMes.filter(o => {
      const temPagamentoNoPeriodo = o.historicoPagamentos?.some(p => {
        const dp = parseDataSegura(p.data);
        return dp ? isWithinInterval(dp, { start: dataInicio, end: dataFim }) : false;
      });
      const criadaNoPeriodoPaga = (o.status === 'Pago' || o.status === 'Parcialmente Pago') && (o.valorPago || 0) > 0;
      return temPagamentoNoPeriodo || criadaNoPeriodoPaga;
    });

    let taxas = 0;
    ordensPagasPeriodo.forEach(o => {
      let taxaOS = Number(o.taxaPFTotal) || 0;
      const sumServ = (o.servicos || []).reduce((acc: number, s: any) => acc + (Number(s.taxaPF) || 0), 0);
      taxas += Math.max(taxaOS, sumServ);
    });

    const despesasTotal = despesasMes.reduce((s, d) => s + (d.valor || 0), 0);

    // Total a receber das OSs do período
    const totalPendente = ordensMes
      .filter(o => o.status !== 'Pago' && o.status !== 'Gratuidade')
      .reduce((s, o) => s + Math.max(0, (o.valor || 0) - (o.desconto || 0) - (o.valorPago || 0)), 0);

    // Protocoladas
    const pendenteProtocolado = ordensMes
      .filter(o => 
        o.status !== 'Pago' && 
        o.status !== 'Gratuidade' && 
        (o.servicos || []).some(s => s.statusExecucao === 'Protocolado — Ag. PF' || s.statusExecucao === 'Concluído')
      )
      .reduce((s, o) => s + Math.max(0, (o.valor || 0) - (o.desconto || 0) - (o.valorPago || 0)), 0);
    
    const countPendenteProtocolado = ordensMes.filter(o => 
      o.status !== 'Pago' && 
      o.status !== 'Gratuidade' && 
      (o.servicos || []).some(s => s.statusExecucao === 'Protocolado — Ag. PF' || s.statusExecucao === 'Concluído')
    ).length;

    const countPendente = ordensMes.filter(o => o.status !== 'Pago' && o.status !== 'Gratuidade').length;

    const margemBruta = faturamento - taxas;
    const lucroLiquido = margemBruta - despesasTotal;

    return {
      faturamento,
      taxas,
      despesas: despesasTotal,
      margemBruta,
      lucroLiquido,
      totalPendente,
      countPendente,
      pendenteProtocolado,
      countPendenteProtocolado,
      totalOS: ordensMes.length,
      concluidas: ordensPagasPeriodo.filter(o => o.status === 'Pago').length,
      formasPgtoBreakdown
    };
  }, [ordens, ordensMes, despesasMes, dataInicio, dataFim]);

  const handleExportarExcel = () => {
    setIsExportModalOpen(true);
  };

  const handleAnexarNfDespesaModal = async (file: File) => {
    try {
      const base64 = await fileToBase64(file);
      let urlFinal = base64;
      try {
        const empresaId = usuario?.empresaId || 'default';
        const ext = file.name.split('.').pop() || 'pdf';
        const path = `${empresaId}/notas-fiscais/despesas/NF_${Date.now()}.${ext}`;
        const uploaded = await uploadBase64File(base64, 'documentos-clientes', path);
        if (uploaded) urlFinal = uploaded;
      } catch {
        // usa base64
      }
      setFormDespesa(prev => ({ ...prev, notaFiscalUrl: urlFinal }));
    } catch {
      alert('Não foi possível ler o arquivo da Nota Fiscal.');
    }
  };

  const handleSalvarDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    const valorNum = parseFloat(String(formDespesa.valor).replace(',', '.'));
    if (!formDespesa.descricao.trim() || !valorNum || isNaN(valorNum) || valorNum <= 0) return;

    try {
      await criarDespesa({
        descricao: formDespesa.descricao.trim(),
        valor: valorNum,
        categoria: formDespesa.categoria as any,
        data: formDespesa.data,
        numeroNf: formDespesa.numeroNf || undefined,
        notaFiscalUrl: formDespesa.notaFiscalUrl || undefined
      });
      setNovaDespesaModal(false);
      setFormDespesa({
        descricao: '',
        valor: '',
        categoria: CATEGORIAS_DESPESA[0],
        data: format(new Date(), 'yyyy-MM-dd'),
        numeroNf: '',
        notaFiscalUrl: ''
      });
    } catch (error) {
      alert('Erro ao salvar despesa');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="text-brand-blue" />
            Gestão Financeira
          </h1>
          <div className="flex items-center gap-2 flex-wrap mt-1">
            <p className="text-gray-400 text-sm">Controle de faturamento, taxas, colaboradores (NF) e despesas PJ</p>
            <span className="px-2 py-0.5 rounded bg-brand-dark-3 border border-brand-dark-5 text-[10px] text-brand-blue-light font-mono font-bold">
              Período: {format(dataInicio, 'dd/MM/yyyy')} a {format(dataFim, 'dd/MM/yyyy')}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Tipo de Filtro Select */}
          <div className="flex items-center bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-2.5 py-1.5 gap-1.5">
            <Filter size={14} className="text-gray-500" />
            <select
              className="bg-transparent text-white border-none focus:ring-0 text-xs font-bold outline-none cursor-pointer p-0 pr-6"
              value={tipoFiltro}
              onChange={(e) => setTipoFiltro(e.target.value as any)}
            >
              <option value="mensal" className="bg-brand-dark-2">Mensal</option>
              <option value="semanal" className="bg-brand-dark-2">Semanal</option>
              <option value="quinzenal" className="bg-brand-dark-2">Quinzenal</option>
              <option value="anual" className="bg-brand-dark-2">Anual</option>
              <option value="personalizado" className="bg-brand-dark-2">Personalizado</option>
            </select>
          </div>

          {/* Inputs Condicionais baseados no tipo de período */}
          <div className="flex items-center gap-2 flex-wrap">
            {tipoFiltro === 'mensal' && (
              <div className="flex items-center bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-3 py-1.5 gap-2">
                <Calendar size={14} className="text-gray-500" />
                <input 
                  type="month" 
                  className="bg-transparent text-white border-none focus:ring-0 text-xs outline-none p-0 w-24" 
                  value={format(dataFiltro, 'yyyy-MM')}
                  onChange={(e) => {
                    if (e.target.value) {
                      setDataFiltro(new Date(e.target.value + '-15T12:00:00'));
                    }
                  }}
                />
              </div>
            )}

            {tipoFiltro === 'semanal' && (
              <div className="flex items-center bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-3 py-1.5 gap-2">
                <Calendar size={14} className="text-gray-500" />
                <input 
                  type="date" 
                  className="bg-transparent text-white border-none focus:ring-0 text-xs outline-none p-0 w-28" 
                  value={format(dataFiltro, 'yyyy-MM-dd')}
                  onChange={(e) => {
                    if (e.target.value) {
                      setDataFiltro(new Date(e.target.value + 'T12:00:00'));
                    }
                  }}
                />
              </div>
            )}

            {tipoFiltro === 'quinzenal' && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-3 py-1.5 gap-2">
                  <Calendar size={14} className="text-gray-500" />
                  <input 
                    type="month" 
                    className="bg-transparent text-white border-none focus:ring-0 text-xs outline-none p-0 w-24" 
                    value={format(dataFiltro, 'yyyy-MM')}
                    onChange={(e) => {
                      if (e.target.value) {
                        setDataFiltro(new Date(e.target.value + '-15T12:00:00'));
                      }
                    }}
                  />
                </div>
                <div className="flex items-center bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-2.5 py-1.5">
                  <select
                    className="bg-transparent text-white border-none focus:ring-0 text-xs font-bold outline-none cursor-pointer p-0 pr-6"
                    value={quinzenaFiltro}
                    onChange={(e) => setQuinzenaFiltro(parseInt(e.target.value) as any)}
                  >
                    <option value={1} className="bg-brand-dark-2">1ª Quinzena (01-15)</option>
                    <option value={2} className="bg-brand-dark-2">2ª Quinzena (16-Fim)</option>
                  </select>
                </div>
              </div>
            )}

            {tipoFiltro === 'anual' && (
              <div className="flex items-center bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-3 py-1.5 gap-2">
                <Calendar size={14} className="text-gray-500" />
                <select
                  className="bg-transparent text-white border-none focus:ring-0 text-xs font-bold outline-none cursor-pointer p-0 pr-6"
                  value={dataFiltro.getFullYear()}
                  onChange={(e) => {
                    const newYear = parseInt(e.target.value);
                    const d = new Date(dataFiltro);
                    d.setFullYear(newYear);
                    setDataFiltro(d);
                  }}
                >
                  {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i).map(year => (
                    <option key={year} value={year} className="bg-brand-dark-2">{year}</option>
                  ))}
                </select>
              </div>
            )}

            {tipoFiltro === 'personalizado' && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-2 py-1 gap-2">
                  <span className="text-[10px] text-gray-500 font-bold uppercase">De</span>
                  <input 
                    type="date" 
                    className="bg-transparent text-white border-none focus:ring-0 text-xs outline-none p-0 w-28" 
                    value={dataInicioCustom}
                    onChange={(e) => setDataInicioCustom(e.target.value)}
                  />
                </div>
                <div className="flex items-center bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-2 py-1 gap-2">
                  <span className="text-[10px] text-gray-500 font-bold uppercase">Até</span>
                  <input 
                    type="date" 
                    className="bg-transparent text-white border-none focus:ring-0 text-xs outline-none p-0 w-28" 
                    value={dataFimCustom}
                    onChange={(e) => setDataFimCustom(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <button 
            onClick={handleExportarExcel}
            className="btn-ghost flex items-center gap-2 px-3 py-1.5 text-xs font-bold uppercase tracking-wider animate-pulse-once"
          >
            <FileSpreadsheet size={16} className="text-brand-green" />
            Exportar
          </button>
        </div>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <div className="card border-brand-green/20 relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-brand-green" />
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Faturamento Bruto</p>
          <p className="text-2xl font-black text-white">{formatarMoeda(totais.faturamento)}</p>
          <div className="mt-2 flex items-center gap-1 text-[10px]">
            <span className="text-brand-green font-bold">{totais.concluidas}</span>
            <span className="text-gray-500">serviços pagos</span>
          </div>
          <ArrowUpCircle className="absolute -right-4 -bottom-4 text-brand-green/5 group-hover:text-brand-green/10 transition-colors" size={80} />
        </div>

        <div className="card border-yellow-500/20 relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-yellow-500" />
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Total a Receber</p>
          <p className="text-2xl font-black text-white">{formatarMoeda(totais.totalPendente)}</p>
          <div className="mt-2 flex flex-col text-[10px] text-gray-400">
            <div className="flex items-center gap-1">
              <span className="text-yellow-500 font-bold">{totais.countPendente}</span>
              <span className="text-gray-400">processos pendentes</span>
            </div>
            <div className="text-[9px] text-gray-500">
              Protocolados: <span className="text-yellow-500 font-semibold">{formatarMoeda(totais.pendenteProtocolado)}</span> ({totais.countPendenteProtocolado})
            </div>
          </div>
          <Clock size={80} className="absolute -right-4 -bottom-4 text-yellow-500/5 group-hover:text-yellow-500/10 transition-colors" />
        </div>

        <div className="card border-red-500/20 relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-red-500" />
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Taxas PF (GRU)</p>
          <p className="text-2xl font-black text-white">{formatarMoeda(totais.taxas)}</p>
          <p className="text-[10px] text-gray-500 mt-2">Dedução obrigatória operacional</p>
          <TrendingDown className="absolute -right-4 -bottom-4 text-red-500/5 group-hover:text-red-500/10 transition-colors" size={80} />
        </div>

        <div className="card border-brand-blue/20 relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-brand-blue" />
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Margem / Lucro Bruto</p>
          <p className="text-2xl font-black text-white">{formatarMoeda(totais.margemBruta)}</p>
          <p className="text-[10px] text-gray-500 mt-2">Faturamento - Taxas</p>
          <div className="absolute -right-4 -bottom-4 text-brand-blue/5 group-hover:text-brand-blue/10 transition-colors">
            <BarChart3 size={80} />
          </div>
        </div>

        <div className="card border-brand-blue-light/30 bg-brand-blue/5 relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-brand-blue-light" />
          <p className="text-[10px] font-black text-brand-blue-light uppercase tracking-widest mb-1">Lucro Líquido Real (PJ)</p>
          <p className="text-2xl font-black text-white">{formatarMoeda(totais.lucroLiquido)}</p>
          <div className="mt-2 text-[10px]">
            <span className="text-red-400 font-bold">-{formatarMoeda(totais.despesas)}</span>
            <span className="text-gray-500 mx-1">em despesas operacionais</span>
          </div>
          <ArrowRightLeft className="absolute -right-4 -bottom-4 text-brand-blue-light/5 group-hover:text-brand-blue-light/10 transition-colors" size={80} />
        </div>
      </div>

      {/* Abas */}
      <div className="flex flex-wrap gap-1 p-1 bg-brand-dark-3 border border-brand-dark-5 rounded-xl w-full sm:w-fit">
        <button 
          onClick={() => setAbaAtiva('relatorio')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all ${
            abaAtiva === 'relatorio' ? 'bg-brand-blue text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          Relatório de Serviços
        </button>
        <button 
          onClick={() => setAbaAtiva('despesas')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all ${
            abaAtiva === 'despesas' ? 'bg-brand-blue text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          Despesas PJ (Saídas)
        </button>
        {usuario?.role === 'admin' && (
          <>
            <button 
              onClick={() => setAbaAtiva('equipe')}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all flex items-center gap-2 ${
                abaAtiva === 'equipe' ? 'bg-brand-blue text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              <TrendingUp size={14} />
              Desempenho Equipe
            </button>
            <button 
              onClick={() => setAbaAtiva('comissoes')}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all flex items-center gap-2 ${
                abaAtiva === 'comissoes' ? 'bg-brand-blue text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              <FileSpreadsheet size={14} />
              Comissões
            </button>
          </>
        )}
        {podeGerirColaboradores && (
          <button
            onClick={() => setAbaAtiva('ponto_pagamentos')}
            className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all flex items-center gap-2 ${
              abaAtiva === 'ponto_pagamentos'
                ? 'bg-brand-green text-black shadow-lg'
                : 'text-brand-green hover:bg-brand-green/10'
            }`}
          >
            <BadgeDollarSign size={14} />
            Ponto & Pagamentos (NF)
          </button>
        )}
      </div>

      {/* Conteúdo Aba Relatório */}
      {abaAtiva === 'relatorio' && (
        <div className="space-y-4">
          {/* Métodos de Pagamento Breakdown */}
          {Object.keys(totais.formasPgtoBreakdown).length > 0 && (
            <div className="card border-brand-dark-5 bg-brand-dark-3/30 p-4">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                <ArrowRightLeft size={14} className="text-brand-green" />
                Recebido por Meio de Pagamento
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                {Object.entries(totais.formasPgtoBreakdown).map(([metodo, valor]) => (
                  <div key={metodo} className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-2.5 flex flex-col justify-between">
                    <span className="text-[10px] text-gray-400 font-bold uppercase truncate" title={metodo}>{metodo}</span>
                    <span className="text-sm font-black text-brand-green mt-1">{formatarMoeda(valor)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card p-0 overflow-hidden border-brand-dark-5">
            {/* Cards Mobile (evita corte horizontal no celular) */}
            <div className="md:hidden divide-y divide-brand-dark-5/40">
              {ordensMes.length === 0 ? (
                <div className="py-12 px-4 text-center text-gray-500 text-sm">
                  Nenhum movimento registrado neste período.
                </div>
              ) : (
                ordensMes.map(o => {
                  const dataOs = parseDataSegura(o.criadoEm);
                  const liquidoOs = o.status === 'Pago' ? (o.valorPago || o.valor) - (o.taxaPFTotal || 0) : 0;
                  return (
                    <div key={o.id} className="p-3.5 space-y-2.5 hover:bg-brand-dark-4/60 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => navigate(`/ordens/${o.id}`)}
                              className="font-black text-sm text-white hover:text-brand-blue underline-offset-2 hover:underline"
                            >
                              #{String(o.numero).padStart(4, '0')}
                            </button>
                            <span className="font-mono text-[11px] text-gray-400">
                              {dataOs ? format(dataOs, 'dd/MM/yy') : '—'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const cpfOs = (o.cpf || '').replace(/\D/g, '');
                              const cliente = clientes.find(c => (c.cpf || '').replace(/\D/g, '') === cpfOs && cpfOs.length > 0);
                              if (cliente) navigate(`/clientes/${cliente.id}`);
                              else navigate(`/ordens/${o.id}`);
                            }}
                            className="text-left mt-0.5 block w-full"
                          >
                            <p className="text-sm font-semibold text-white break-words leading-snug">{o.nomeCliente}</p>
                            {o.cpf && <p className="text-[10px] text-gray-500 font-mono">{o.cpf}</p>}
                          </button>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                          o.status === 'Pago' ? 'bg-brand-green/20 text-brand-green border border-brand-green/30' :
                          'bg-yellow-500/20 text-yellow-500 border border-yellow-500/30'
                        }`}>
                          {o.status}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-brand-dark-5/40 text-xs">
                        <div>
                          <span className="block text-[9px] font-bold text-gray-500 uppercase">Total</span>
                          <span className="font-bold text-white">{formatarMoeda(o.valor)}</span>
                        </div>
                        <div>
                          <span className="block text-[9px] font-bold text-gray-500 uppercase">Taxas GRU</span>
                          <span className="font-bold text-red-400">-{formatarMoeda(o.taxaPFTotal || 0)}</span>
                        </div>
                        <div className="text-right">
                          <span className="block text-[9px] font-bold text-gray-500 uppercase">Líquido</span>
                          <span className={`font-black ${o.status === 'Pago' ? 'text-brand-green' : 'text-gray-500'}`}>
                            {formatarMoeda(liquidoOs)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Tabela Desktop */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th className="table-header">Data</th>
                  <th className="table-header">OS</th>
                  <th className="table-header">Cliente</th>
                  <th className="table-header">Total</th>
                  <th className="table-header">Taxas GRU</th>
                  <th className="table-header text-brand-green">Líquido (OS)</th>
                  <th className="table-header">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-dark-5/30">
                {ordensMes.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-20 text-center text-gray-500 text-sm">
                      Nenhum movimento registrado neste período.
                    </td>
                  </tr>
                ) : (
                  ordensMes.map(o => {
                    const dataOs = parseDataSegura(o.criadoEm);
                    return (
                    <tr key={o.id} className="hover:bg-brand-dark-4 transition-colors">
                      <td className="table-cell font-mono text-[11px]">{dataOs ? format(dataOs, 'dd/MM/yy') : '—'}</td>
                      <td className="table-cell font-bold text-white">
                        <button 
                          onClick={() => navigate(`/ordens/${o.id}`)}
                          className="hover:text-brand-blue hover:underline transition-all text-left"
                          title="Abrir Ordem de Serviço"
                        >
                          #{String(o.numero).padStart(4, '0')}
                        </button>
                      </td>
                      <td className="table-cell">
                        <button 
                          onClick={() => {
                            const cpfOs = (o.cpf || '').replace(/\D/g, '');
                            const cliente = clientes.find(c => (c.cpf || '').replace(/\D/g, '') === cpfOs && cpfOs.length > 0);
                            if (cliente) {
                              navigate(`/clientes/${cliente.id}`);
                            } else {
                              alert('Cadastro do cliente não encontrado.');
                            }
                          }}
                          className="flex flex-col text-left group"
                          title="Abrir Cadastro do Cliente"
                        >
                          <span className="text-white font-medium group-hover:text-brand-blue group-hover:underline transition-all">
                            {o.nomeCliente}
                          </span>
                          <span className="text-[10px] text-gray-500 font-mono">{o.cpf}</span>
                        </button>
                      </td>
                      <td className="table-cell font-bold text-white">{formatarMoeda(o.valor)}</td>
                      <td className="table-cell text-red-400">-{formatarMoeda(o.taxaPFTotal || 0)}</td>
                      <td className="table-cell font-black">
                        <span className={o.status === 'Pago' ? 'text-brand-green' : 'text-gray-500'}>
                          {o.status === 'Pago' ? formatarMoeda((o.valorPago || o.valor) - (o.taxaPFTotal || 0)) : formatarMoeda(0)}
                        </span>
                      </td>
                      <td className="table-cell">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          o.status === 'Pago' ? 'bg-brand-green/20 text-brand-green border border-brand-green/30' :
                          'bg-yellow-500/20 text-yellow-500 border border-yellow-500/30'
                        }`}>
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  );
                  })
                )}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo Aba Despesas */}
      {abaAtiva === 'despesas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="text-lg font-bold text-white">Lançamentos de Saídas PJ</h2>
            <button 
              onClick={() => setNovaDespesaModal(true)}
              className="btn-primary flex items-center gap-2 px-4 py-2 text-xs sm:text-sm"
            >
              <Plus size={18} />
              Lançar Despesa
            </button>
          </div>

          <div className="card p-0 overflow-hidden border-brand-dark-5">
            {/* Cards Mobile (exibição completa sem corte de texto no celular) */}
            <div className="md:hidden divide-y divide-brand-dark-5/40">
              {despesasMes.length === 0 ? (
                <div className="py-12 px-4 text-center text-gray-500 text-sm">
                  Nenhuma despesa para o período selecionado.
                </div>
              ) : (
                despesasMes.map(d => {
                  const dataD = parseDataSegura(d.data);
                  return (
                    <div
                      key={d.id}
                      onClick={() => setDespesaDetalhe(d)}
                      className="p-3.5 space-y-2.5 hover:bg-brand-dark-4/70 active:bg-brand-dark-4 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] text-gray-400">
                              {dataD ? format(dataD, 'dd/MM/yyyy') : '—'}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                              d.categoria === 'Retirada (Pró-labore)' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' :
                              d.categoria === 'Pagamento Colaboradores (NF)' ? 'bg-brand-green/20 text-brand-green border border-brand-green/30' :
                              'bg-brand-dark-4 text-gray-300 border border-brand-dark-5'
                            }`}>
                              {d.categoria}
                            </span>
                          </div>
                          <p className="text-sm text-white font-semibold break-words whitespace-normal leading-snug">
                            {d.descricao}
                          </p>
                        </div>
                        <span className="font-black text-sm text-red-400 whitespace-nowrap shrink-0">
                          -{formatarMoeda(d.valor)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-dark-5/40">
                        <div>
                          {d.notaFiscalUrl ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                visualizarDocumentoBase64(d.notaFiscalUrl!, `NF_${d.numeroNf || d.id}.pdf`);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-blue/15 text-brand-blue-light border border-brand-blue/30 text-[11px] font-bold"
                            >
                              <Eye size={12} />
                              Ver NF {d.numeroNf ? `#${d.numeroNf}` : ''}
                            </button>
                          ) : d.numeroNf ? (
                            <span className="text-xs font-mono text-gray-300">NF #{d.numeroNf}</span>
                          ) : (
                            <span className="text-[11px] text-gray-500">Toque para detalhes</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDespesaDetalhe(d);
                            }}
                            className="p-1.5 text-gray-400 hover:text-brand-blue-light rounded-lg hover:bg-brand-blue/10"
                            title="Ver detalhes completos"
                          >
                            <Eye size={15} />
                          </button>
                          {podeExcluir && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm('Excluir esta despesa?')) deletarDespesa(d.id);
                              }}
                              className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-500/10"
                              title="Excluir despesa"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Tabela Desktop com scroll horizontal seguro */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th className="table-header">Data</th>
                  <th className="table-header">Descrição</th>
                  <th className="table-header">Categoria</th>
                  <th className="table-header">Nota Fiscal / Anexo</th>
                  <th className="table-header text-right">Valor</th>
                  <th className="table-header text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-dark-5/30">
                {despesasMes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-20 text-center text-gray-500 text-sm">
                      Nenhuma despesa para o período selecionado.
                    </td>
                  </tr>
                ) : (
                  despesasMes.map(d => {
                    const dataD = parseDataSegura(d.data);
                    return (
                    <tr
                      key={d.id}
                      onClick={() => setDespesaDetalhe(d)}
                      className="hover:bg-brand-dark-4 transition-colors cursor-pointer"
                    >
                      <td className="table-cell font-mono text-[11px] whitespace-nowrap">{dataD ? format(dataD, 'dd/MM/yyyy') : '—'}</td>
                      <td className="table-cell text-white font-medium break-words whitespace-normal max-w-md">{d.descricao}</td>
                      <td className="table-cell whitespace-nowrap">
                        <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                          d.categoria === 'Retirada (Pró-labore)' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' :
                          d.categoria === 'Pagamento Colaboradores (NF)' ? 'bg-brand-green/20 text-brand-green border border-brand-green/30' :
                          'bg-brand-dark-4 text-gray-400 border border-brand-dark-5'
                        }`}>
                          {d.categoria}
                        </span>
                      </td>
                      <td className="table-cell whitespace-nowrap">
                        {d.notaFiscalUrl ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              visualizarDocumentoBase64(d.notaFiscalUrl!, `NF_${d.numeroNf || d.id}.pdf`);
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-blue/15 text-brand-blue-light border border-brand-blue/30 text-[10px] font-bold hover:underline"
                          >
                            <Eye size={12} />
                            Ver NF {d.numeroNf ? `#${d.numeroNf}` : ''}
                          </button>
                        ) : d.numeroNf ? (
                          <span className="text-xs font-mono text-gray-300">NF #{d.numeroNf}</span>
                        ) : (
                          <span className="text-xs text-gray-600">—</span>
                        )}
                      </td>
                      <td className="table-cell text-right font-bold text-red-400 whitespace-nowrap">
                        -{formatarMoeda(d.valor)}
                      </td>
                      <td className="table-cell">
                        <div className="flex justify-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDespesaDetalhe(d);
                            }}
                            className="p-1.5 text-gray-500 hover:text-brand-blue-light transition-colors rounded-lg hover:bg-brand-blue/10"
                            title="Ver lançamento completo"
                          >
                            <Eye size={15} />
                          </button>
                          {podeExcluir && (
                            <button 
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if(confirm('Excluir esta despesa?')) deletarDespesa(d.id);
                              }}
                              className="p-1.5 text-gray-500 hover:text-red-500 transition-colors rounded-lg hover:bg-red-500/10"
                              title="Excluir despesa"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                  })
                )}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo Aba Equipe */}
      {abaAtiva === 'equipe' && <RelatorioEquipe dataInicio={dataInicio} dataFim={dataFim} />}

      {/* Conteúdo Aba Comissões */}
      {abaAtiva === 'comissoes' && <FechamentoComissoes dataInicio={dataInicio} dataFim={dataFim} />}

      {/* Conteúdo Aba Ponto & Pagamentos (NF) */}
      {abaAtiva === 'ponto_pagamentos' && podeGerirColaboradores && (
        <GestaoPontoPagamentos dataInicio={dataInicio} dataFim={dataFim} />
      )}

      {/* Modal Detalhes da Despesa (leitura completa no celular e desktop) */}
      {despesaDetalhe && (
        <div className="fixed inset-0 z-[105] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setDespesaDetalhe(null)} />
          <div className="card w-full max-w-md max-h-[90vh] overflow-y-auto relative z-10 animate-scale-up space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Detalhes do Lançamento</p>
                <h3 className="text-lg font-black text-red-400 mt-0.5">-{formatarMoeda(despesaDetalhe.valor)}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDespesaDetalhe(null)}
                className="px-2.5 py-1 rounded-lg bg-brand-dark-4 text-gray-300 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3">
                <p className="text-[10px] font-bold uppercase text-gray-500 mb-1">Descrição</p>
                <p className="text-white font-medium break-words whitespace-pre-wrap leading-relaxed">
                  {despesaDetalhe.descricao}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3">
                  <p className="text-[10px] font-bold uppercase text-gray-500 mb-1">Data</p>
                  <p className="text-gray-200 font-mono text-xs">
                    {parseDataSegura(despesaDetalhe.data) ? format(parseDataSegura(despesaDetalhe.data)!, 'dd/MM/yyyy') : '—'}
                  </p>
                </div>
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3">
                  <p className="text-[10px] font-bold uppercase text-gray-500 mb-1">Categoria</p>
                  <p className="text-gray-200 font-semibold text-xs break-words">{despesaDetalhe.categoria}</p>
                </div>
              </div>

              {(despesaDetalhe.notaFiscalUrl || despesaDetalhe.numeroNf) && (
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3 flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-gray-500">Nota Fiscal / Comprovante</p>
                    <p className="text-xs text-gray-200 font-mono mt-0.5">
                      {despesaDetalhe.numeroNf ? `NF #${despesaDetalhe.numeroNf}` : 'Documento anexado'}
                    </p>
                  </div>
                  {despesaDetalhe.notaFiscalUrl && (
                    <button
                      type="button"
                      onClick={() => visualizarDocumentoBase64(despesaDetalhe.notaFiscalUrl!, `NF_${despesaDetalhe.numeroNf || despesaDetalhe.id}.pdf`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-blue/20 text-brand-blue-light border border-brand-blue/30 text-xs font-bold"
                    >
                      <Eye size={13} /> Abrir Anexo
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              {podeExcluir && (
                <button
                  type="button"
                  onClick={async () => {
                    if (confirm('Excluir esta despesa?')) {
                      await deletarDespesa(despesaDetalhe.id);
                      setDespesaDetalhe(null);
                    }
                  }}
                  className="btn-danger-soft text-xs font-bold px-3 py-2"
                >
                  <Trash2 size={14} /> Excluir
                </button>
              )}
              <button
                type="button"
                onClick={() => setDespesaDetalhe(null)}
                className="btn-primary flex-1 justify-center text-xs font-bold"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nova Despesa */}
      {novaDespesaModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setNovaDespesaModal(false)} />
          <div className="card w-full max-w-md max-h-[90vh] overflow-y-auto relative z-10 animate-scale-up">
            <h2 className="text-xl font-bold text-white mb-6">Lançar Despesa PJ</h2>
            
            <form onSubmit={handleSalvarDespesa} className="space-y-4">
              <div>
                <label className="label">Descrição do Gasto</label>
                <input 
                  type="text" 
                  className="input" 
                  placeholder="Ex: Pgto Colaborador PJ, Assinatura Sistema, Internet" 
                  autoFocus
                  value={formDespesa.descricao}
                  onChange={e => setFormDespesa({...formDespesa, descricao: e.target.value})}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Valor (R$)</label>
                  <input 
                    type="number" 
                    step="0.01" 
                    className="input" 
                    placeholder="0,00"
                    value={formDespesa.valor}
                    onChange={e => setFormDespesa({...formDespesa, valor: e.target.value})}
                  />
                </div>
                <div>
                  <label className="label">Data</label>
                  <input 
                    type="date" 
                    className="input"
                    value={formDespesa.data}
                    onChange={e => setFormDespesa({...formDespesa, data: e.target.value})}
                  />
                </div>
              </div>

              <div>
                <label className="label">Categoria PJ</label>
                <select 
                  className="select"
                  value={formDespesa.categoria}
                  onChange={e => setFormDespesa({...formDespesa, categoria: e.target.value as any})}
                >
                  {CATEGORIAS_DESPESA.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              {/* Anexo opcional de Nota Fiscal */}
              <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl p-3 space-y-2">
                <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1.5">
                  <FileText size={13} className="text-brand-blue-light" />
                  Nota Fiscal / Comprovante (Opcional)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Nº da NF (opcional)"
                    value={formDespesa.numeroNf}
                    onChange={e => setFormDespesa({ ...formDespesa, numeroNf: e.target.value })}
                    className="input text-xs py-1.5"
                  />
                  <label className="btn-ghost border border-dashed border-brand-blue/40 text-brand-blue-light text-xs py-1.5 px-2 rounded-xl cursor-pointer flex items-center justify-center gap-1">
                    <Upload size={13} />
                    <span className="truncate">{formDespesa.notaFiscalUrl ? 'NF Anexada ✅' : 'Anexar PDF/Foto'}</span>
                    <input
                      type="file"
                      accept=".pdf,image/*,.xml"
                      className="hidden"
                      onChange={e => {
                        const f = e.target.files?.[0];
                        if (f) handleAnexarNfDespesaModal(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="flex gap-3 pt-4 font-black">
                <button 
                  type="button" 
                  onClick={() => setNovaDespesaModal(false)} 
                  className="btn-ghost flex-1 uppercase tracking-widest text-xs"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="btn-primary flex-1 uppercase tracking-widest text-xs"
                >
                  Salvar Despesa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Exportador Avançado */}
      <ExportadorRelatorio 
        isOpen={isExportModalOpen} 
        onClose={() => setIsExportModalOpen(false)} 
        dataInicioProp={format(dataInicio, 'yyyy-MM-dd')}
        dataFimProp={format(dataFim, 'yyyy-MM-dd')}
      />
    </div>
  );
}

function TrendingDown({ className, size }: { className?: string, size?: number }) {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      width={size || 24} 
      height={size || 24} 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={className}
    >
      <polyline points="22 17 13.5 8.5 8.5 13.5 2 7" />
      <polyline points="16 17 22 17 22 11" />
    </svg>
  );
}
