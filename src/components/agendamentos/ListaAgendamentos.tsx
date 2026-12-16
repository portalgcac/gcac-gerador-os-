import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAgendamentos } from '../../context/AgendamentosContext';
import { useAuth } from '../../context/AuthContext';
import { CardAgendamento } from './CardAgendamento';
import { FormularioAgendamento } from './FormularioAgendamento';
import { ModalConfirmacaoAgendamento } from './ModalConfirmacaoAgendamento';
import { ModalFechamentoDiaPsicologa } from './ModalFechamentoDiaPsicologa';
import { CalendarioAgendamentos } from './CalendarioAgendamentos';
import { Plus, Search, Calendar, ArrowLeft, CalendarDays, Filter, X, ClipboardCheck, Printer, Crosshair } from 'lucide-react';
import { Agendamento, TipoAgendamento } from '../../types';
import { removerAcentos } from '../../utils/formatters';
import { imprimirPautaDoDia } from '../../services/geradorPdfPautaDia';

export function ListaAgendamentos() {
  const { usuario } = useAuth();
  const isPsicologa = usuario?.tipoConta === 'psicologa';
  const isInstrutor = usuario?.tipoConta === 'instrutor';
  const isProfissionalAutonomo = isPsicologa || isInstrutor;
  const location = useLocation();
  const navigate = useNavigate();
  const { agendamentos, estaCarregando } = useAgendamentos();
  
  const stateInicial = location.state as { clientePreDefinido?: { id?: string }; voltarPara?: string } | null;
  const [busca, setBusca] = useState('');
  const [statusFiltro, setStatusFiltro] = useState<'pendente' | 'realizado'>('pendente');
  const [subFiltroDpaBase, setSubFiltroDpaBase] = useState<'todos' | 'pendente_dpa' | 'agendado_dpa'>('todos');
  const [subFiltroHistorico, setSubFiltroHistorico] = useState<'todos' | 'realizado' | 'nao_compareceu' | 'apto' | 'inapto' | 'pendente_emitir'>('todos');
  const [modalFechamentoAberto, setModalFechamentoAberto] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState<TipoAgendamento | 'Todos'>('Todos');
  const [modo, setModo] = useState<'lista' | 'novo' | 'editar'>(() =>
    stateInicial?.clientePreDefinido ? 'novo' : 'lista'
  );
  const [agendamentoEditando, setAgendamentoEditando] = useState<Agendamento | null>(null);
  const [agendamentoVisualizando, setAgendamentoVisualizando] = useState<Agendamento | null>(null);
  const [dataSelecionada, setDataSelecionada] = useState<string | null>(null);
  const [dataInicialForm, setDataInicialForm] = useState<string | undefined>(undefined);
  const [horarioInicialForm, setHorarioInicialForm] = useState<string | undefined>(undefined);
  const [mostrarCalendario, setMostrarCalendario] = useState<boolean>(true);
  const [voltarPara, setVoltarPara] = useState<string | null>(() => {
    if (!stateInicial?.clientePreDefinido) return null;
    return (
      stateInicial.voltarPara ||
      (stateInicial.clientePreDefinido.id ? `/clientes/${stateInicial.clientePreDefinido.id}` : null)
    );
  });
  
  // Se vier do perfil do cliente, abre o formulário automático e guarda a rota de retorno
  useEffect(() => {
    const state = location.state as { clientePreDefinido?: { id?: string }; voltarPara?: string } | null;
    if (state?.clientePreDefinido) {
      const destinoRetorno =
        state.voltarPara ||
        (state.clientePreDefinido.id ? `/clientes/${state.clientePreDefinido.id}` : null);
      setDataInicialForm(undefined);
      setHorarioInicialForm(undefined);
      setAgendamentoEditando(null);
      setVoltarPara(destinoRetorno);
      setModo('novo');
    } else {
      setVoltarPara(null);
      setModo('lista');
    }
  }, [location]);

  // Garante que ao abrir formulário (Novo/Editar) ou voltar para lista, o scroll vá para o topo (título e Voltar sempre visíveis)
  useEffect(() => {
    const main = document.getElementById('scroll-main');
    if (main) main.scrollTop = 0;
  }, [modo]);

  const abrirNovoAgendamento = (dataPreDefinida?: string, horarioPreDefinido?: string) => {
    setAgendamentoEditando(null);
    setDataInicialForm(dataPreDefinida);
    setHorarioInicialForm(horarioPreDefinido);
    setVoltarPara(null);
    setModo('novo');
  };

  const sairDoFormulario = () => {
    setDataInicialForm(undefined);
    setHorarioInicialForm(undefined);
    setAgendamentoEditando(null);
    if (voltarPara) {
      const destino = voltarPara;
      setVoltarPara(null);
      navigate(destino);
      return;
    }
    setModo('lista');
  };

  const hojeIso = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();

  const pendentesFechamento = isProfissionalAutonomo
    ? (agendamentos || []).filter(
        a =>
          a.tipo === (isInstrutor ? 'Tiro' : 'Psicológico') &&
          a.status === 'pendente' &&
          a.data &&
          a.data <= hojeIso
      )
    : [];

  const pendentesDpaBaseCount = isProfissionalAutonomo
    ? (agendamentos || []).filter(
        a =>
          a.tipo === (isInstrutor ? 'Tiro' : 'Psicológico') &&
          a.status === 'pendente' &&
          !a.agendadoDpaBase
      ).length
    : 0;

  // Resumo de pista do dia (Instrutor)
  const dataResumoPista = dataSelecionada || hojeIso;
  const itensResumoPista = isInstrutor
    ? (agendamentos || []).filter(
        a => a.tipo === 'Tiro' && a.data === dataResumoPista && a.status !== 'nao_compareceu'
      )
    : [];
  const contagemArmasDia = React.useMemo(() => {
    const mapa: Record<string, number> = {};
    itensResumoPista.forEach(a => {
      (a.arma || '')
        .split(',')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean)
        .forEach(esp => {
          mapa[esp] = (mapa[esp] || 0) + 1;
        });
    });
    return Object.entries(mapa).sort((a, b) => b[1] - a[1]);
  }, [itensResumoPista]);

  // Abrir Fechamento do Dia automaticamente quando vier da notificação Push (?fechamento=1)
  useEffect(() => {
    if (!isProfissionalAutonomo || estaCarregando) return;
    const params = new URLSearchParams(location.search);
    if (params.get('fechamento') === '1' && pendentesFechamento.length > 0) {
      setModalFechamentoAberto(true);
      navigate('/agendamentos', { replace: true });
    }
  }, [isProfissionalAutonomo, estaCarregando, location.search, pendentesFechamento.length, navigate]);

  const [imprimindoDia, setImprimindoDia] = useState(false);

  const handleImprimirDia = async (dataAlvo?: string) => {
    const dataIso = dataAlvo || dataSelecionada || hojeIso;
    const itensDoDia = (agendamentos || []).filter(a => {
      if (a.data !== dataIso) return false;
      if (isPsicologa && a.tipo !== 'Psicológico') return false;
      if (isInstrutor && a.tipo !== 'Tiro') return false;
      if (a.status === 'nao_compareceu') return false;
      return true;
    });

    if (itensDoDia.length === 0) {
      alert(`Não há agendamentos registrados para ${formatarDataBr(dataIso)}.`);
      return;
    }

    setImprimindoDia(true);
    try {
      await imprimirPautaDoDia(dataIso, itensDoDia);
    } catch (err) {
      console.error('Erro ao gerar pauta do dia:', err);
      alert('Não foi possível gerar o PDF para impressão.');
    } finally {
      setImprimindoDia(false);
    }
  };

  const handleReagendarFalta = (a: Agendamento) => {
    navigate('/agendamentos', {
      state: {
        clientePreDefinido: {
          nome: a.clienteNome,
          cpf: a.clienteCPF,
          contato: a.clienteContato,
          endereco: a.clienteEndereco || '',
        },
        despachantePreDefinido: a.despachante || '',
        armaPreDefinida: isInstrutor ? a.arma : undefined,
        localPreDefinido: isInstrutor ? a.local : undefined,
      },
    });
  };

  const handleAgendarReteste = (a: Agendamento) => {
    navigate('/agendamentos', {
      state: {
        clientePreDefinido: {
          nome: a.clienteNome,
          cpf: a.clienteCPF,
          contato: a.clienteContato,
          endereco: a.clienteEndereco || '',
        },
        despachantePreDefinido: a.despachante || '',
        retestePreDefinido: true,
        armaPreDefinida: a.arma || '',
        localPreDefinido: a.local || '',
      },
    });
  };

  const agendamentosFiltrados = (agendamentos || []).filter(a => {
    const termoNorm = removerAcentos(busca.toLowerCase());
    const matchBusca =
      removerAcentos(a.clienteNome.toLowerCase()).includes(termoNorm) ||
      a.clienteCPF.includes(busca) ||
      (isProfissionalAutonomo && a.despachante ? removerAcentos(a.despachante.toLowerCase()).includes(termoNorm) : false) ||
      (isInstrutor && a.local ? removerAcentos(a.local.toLowerCase()).includes(termoNorm) : false);
    
    if (statusFiltro === 'pendente') {
      if (a.status !== 'pendente') return false;
      if (isProfissionalAutonomo) {
        if (subFiltroDpaBase === 'pendente_dpa' && a.agendadoDpaBase) return false;
        if (subFiltroDpaBase === 'agendado_dpa' && !a.agendadoDpaBase) return false;
      }
    } else {
      if (isProfissionalAutonomo) {
        if (a.status !== 'realizado' && a.status !== 'nao_compareceu') return false;
        if (subFiltroHistorico === 'realizado' && a.status !== 'realizado') return false;
        if (subFiltroHistorico === 'nao_compareceu' && a.status !== 'nao_compareceu') return false;
        if (subFiltroHistorico === 'apto' && (a.status !== 'realizado' || a.resultadoLaudo !== 'apto')) return false;
        if (subFiltroHistorico === 'inapto' && (a.status !== 'realizado' || a.resultadoLaudo !== 'inapto')) return false;
        if (subFiltroHistorico === 'pendente_emitir' && (a.status !== 'realizado' || a.laudoEmitido)) return false;
      } else if (a.status !== 'realizado') {
        return false;
      }
    }

    if (isPsicologa && a.tipo !== 'Psicológico') return false;
    if (isInstrutor && a.tipo !== 'Tiro') return false;

    const matchTipo = isProfissionalAutonomo || filtroTipo === 'Todos' || a.tipo === filtroTipo;
    if (!matchTipo) return false;

    if (dataSelecionada && a.data !== dataSelecionada) {
      return false;
    }

    return matchBusca;
  });

  const formatarDataBr = (iso: string) => {
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
  };

  if (modo === 'novo' || modo === 'editar') {
    return (
      <div className="max-w-2xl mx-auto py-1 sm:py-2">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 mb-6 sm:mb-8">
          <button 
            type="button"
            onClick={sairDoFormulario}
            title={voltarPara ? 'Voltar ao perfil do cliente' : 'Voltar para agendamentos'}
            className="w-fit px-3.5 py-2.5 sm:p-3 bg-brand-dark-3 text-gray-200 hover:text-white hover:bg-brand-dark-4 rounded-xl transition-all border border-brand-dark-5 flex items-center gap-2 text-xs font-bold shrink-0"
          >
            <ArrowLeft size={18} />
            <span className="sm:hidden">Voltar</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-white leading-tight">
              {modo === 'novo'
                ? (isPsicologa
                    ? 'Agendar Laudo de Aptidão Psicológica'
                    : isInstrutor
                      ? 'Agendar Laudo de Tiro (PF)'
                      : 'Novo Agendamento de Laudo')
                : (isPsicologa
                    ? 'Editar Agendamento Psicológico'
                    : isInstrutor
                      ? 'Editar Agendamento de Tiro'
                      : 'Editar Agendamento de Laudo')}
            </h1>
            <p className="text-gray-500 text-xs mt-0.5 font-medium uppercase tracking-wider">
              {isPsicologa
                ? 'Laudo de Aptidão Psicológica para Manuseio de Arma de Fogo (PF)'
                : isInstrutor
                  ? 'Laudo de Capacidade Técnica para Manuseio de Arma de Fogo (IAT — PF)'
                  : (modo === 'novo' ? 'Preencha os detalhes do laudo' : 'Atualize as informações do agendamento')}
            </p>
          </div>
        </div>
        <FormularioAgendamento 
          agendamentoExistente={agendamentoEditando || undefined}
          dataInicial={dataInicialForm}
          horarioInicial={horarioInicialForm}
          onSuccess={sairDoFormulario}
          onCancel={sairDoFormulario}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Calendar className={isPsicologa ? 'text-purple-400' : isInstrutor ? 'text-amber-400' : 'text-brand-blue'} size={28} />
            {isPsicologa
              ? 'Agenda de Laudos Psicológicos'
              : isInstrutor
                ? 'Agenda de Laudos de Tiro (IAT)'
                : 'Agendamentos de Laudos'}
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {isPsicologa
              ? 'Laudo de Aptidão Psicológica para Manuseio de Arma de Fogo — organize datas, conclusões e pagamentos'
              : isInstrutor
                ? 'Laudo de Capacidade Técnica PF — gerencie estandes, espécies, taxas de pista, Apto/Inapto e pagamentos'
                : 'Gerencie seus laudos e facilite a comunicação com clientes'}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={imprimindoDia}
            onClick={() => handleImprimirDia(dataSelecionada || hojeIso)}
            className="px-3 sm:px-4 py-3 h-11 sm:h-12 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-2 bg-purple-600/20 text-purple-200 border-purple-500/40 hover:bg-purple-600/30 disabled:opacity-50"
            title="Imprimir lista de candidatos agendados para a data selecionada (ou hoje)"
          >
            <Printer size={17} />
            {imprimindoDia
              ? 'Gerando...'
              : dataSelecionada
                ? `Imprimir ${formatarDataBr(dataSelecionada).slice(0, 5)}`
                : 'Imprimir Hoje'}
          </button>
          <button
            type="button"
            onClick={() => setMostrarCalendario(prev => !prev)}
            className={`px-3 sm:px-4 py-3 h-11 sm:h-12 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-2 ${
              mostrarCalendario
                ? 'bg-brand-blue/20 text-brand-blue-light border-brand-blue/40 shadow-lg shadow-brand-blue/10'
                : 'bg-brand-dark-2 text-gray-300 border-brand-dark-5 hover:text-white hover:bg-brand-dark-3'
            }`}
          >
            <CalendarDays size={17} />
            {mostrarCalendario ? 'Ocultar Calendário' : 'Exibir Calendário'}
          </button>
          <button 
            onClick={() => abrirNovoAgendamento(dataSelecionada || undefined)}
            className="col-span-2 sm:col-span-1 btn-primary shadow-lg shadow-brand-blue/20 px-5 sm:px-6 py-3 h-11 sm:h-12 flex items-center justify-center gap-2"
          >
            <Plus size={19} /> Novo Agendamento
          </button>
        </div>
      </div>

      {/* Banner de Fechamento do Dia (Psicóloga / Instrutor) */}
      {isProfissionalAutonomo && pendentesFechamento.length > 0 && (
        <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg ${
          isInstrutor
            ? 'bg-gradient-to-r from-amber-600/20 via-orange-500/10 to-brand-dark-2 border-amber-500/40'
            : 'bg-gradient-to-r from-purple-600/20 via-amber-500/10 to-brand-dark-2 border-purple-500/40'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isInstrutor
                ? 'bg-amber-500/20 border-amber-500/30 text-amber-300'
                : 'bg-purple-500/20 border-purple-500/30 text-purple-300'
            }`}>
              <ClipboardCheck size={20} />
            </div>
            <div>
              <p className="text-sm font-black text-white">
                Fechamento do Dia — {pendentesFechamento.length} {pendentesFechamento.length === 1 ? 'agendamento aguardando baixa' : 'agendamentos aguardando baixa'}
              </p>
              <p className="text-xs text-gray-300">
                {isInstrutor
                  ? 'Informe Apto/Inapto, pagamento e faltas para manter sua agenda e financeiro em dia.'
                  : 'Informe quem concluiu o laudo e quem não compareceu para manter sua agenda e financeiro em dia.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalFechamentoAberto(true)}
            className={`btn-primary text-xs px-4 py-2.5 shrink-0 justify-center ${
              isInstrutor ? 'bg-amber-600 hover:bg-amber-500' : 'bg-purple-600 hover:bg-purple-500'
            }`}
          >
            <ClipboardCheck size={16} />
            Fazer Fechamento do Dia
          </button>
        </div>
      )}

      {/* Resumo de Preparação de Pista (Instrutor) */}
      {isInstrutor && contagemArmasDia.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-brand-dark-2 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
              <Crosshair size={14} className="text-amber-400" />
              Preparação de Pista ({dataSelecionada ? formatarDataBr(dataSelecionada) : 'Hoje'}):
            </span>
            <span className="text-xs text-gray-400">
              {itensResumoPista.length} {itensResumoPista.length === 1 ? 'candidato' : 'candidatos'} •
            </span>
            <div className="flex flex-wrap gap-1.5">
              {contagemArmasDia.map(([esp, qtd]) => (
                <span
                  key={esp}
                  className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30"
                >
                  {qtd}× {esp}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-3 lg:gap-4 items-stretch lg:items-center">
        <div className="flex bg-brand-dark-2 p-1 rounded-2xl border border-brand-dark-5 w-full lg:w-fit shrink-0">
          <button 
            onClick={() => setStatusFiltro('pendente')}
            className={`flex-1 lg:flex-none py-2.5 px-4 sm:px-6 rounded-xl text-xs sm:text-sm font-bold transition-all text-center ${
              statusFiltro === 'pendente' 
                ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Agendamentos de Laudos
          </button>
          <button 
            onClick={() => setStatusFiltro('realizado')}
            className={`flex-1 lg:flex-none py-2.5 px-4 sm:px-6 rounded-xl text-xs sm:text-sm font-bold transition-all text-center ${
              statusFiltro === 'realizado' 
                ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Histórico
          </button>
        </div>
        
        <div className="relative flex-1 w-full flex flex-col lg:flex-row lg:items-center gap-2 bg-brand-dark-2 p-2 lg:p-1.5 rounded-2xl border border-brand-dark-5 shadow-lg">
          <div className="relative w-full lg:flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input 
              type="text" 
              placeholder={isInstrutor ? 'Buscar por nome, CPF, clube ou despachante...' : isPsicologa ? 'Buscar por nome, CPF ou despachante...' : 'Buscar por nome ou CPF...'}
              className="input pl-10 h-10 bg-brand-dark-3/60 lg:bg-transparent border-brand-dark-5/70 lg:border-none"
              value={busca}
              onChange={e => setBusca(e.target.value)}
            />
          </div>
          
          {isProfissionalAutonomo && statusFiltro === 'pendente' && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 lg:pt-0 lg:pr-1 border-t lg:border-t-0 border-brand-dark-5/70">
              <div className="hidden lg:block w-[1px] h-6 bg-brand-dark-5 mx-1 shrink-0" />
              {([
                { id: 'todos', label: 'Todos' },
                { id: 'pendente_dpa', label: pendentesDpaBaseCount > 0 ? `Agendamento pendente DPA Base (${pendentesDpaBaseCount})` : 'Agendamento pendente DPA Base' },
                { id: 'agendado_dpa', label: 'Agendado no DPA Base' },
              ] as const).map(f => (
                <button
                  key={f.id}
                  onClick={() => setSubFiltroDpaBase(f.id)}
                  className={`py-2 px-3 rounded-xl text-[10px] font-black uppercase transition-all ${
                    subFiltroDpaBase === f.id
                      ? f.id === 'pendente_dpa'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : f.id === 'agendado_dpa'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : isInstrutor
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                      : 'bg-brand-dark-3/60 lg:bg-transparent text-gray-400 hover:text-gray-200 border border-brand-dark-5/60 lg:border-transparent'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {isProfissionalAutonomo && statusFiltro === 'realizado' && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 lg:pt-0 lg:pr-1 border-t lg:border-t-0 border-brand-dark-5/70">
              <div className="hidden lg:block w-[1px] h-6 bg-brand-dark-5 mx-1 shrink-0" />
              {(isInstrutor
                ? ([
                    { id: 'todos', label: 'Todos' },
                    { id: 'apto', label: 'Aptos' },
                    { id: 'inapto', label: 'Inaptos' },
                    { id: 'pendente_emitir', label: 'Pend. Emitir' },
                    { id: 'nao_compareceu', label: 'Faltas' },
                  ] as const)
                : ([
                    { id: 'todos', label: 'Todos' },
                    { id: 'realizado', label: 'Concluídos' },
                    { id: 'nao_compareceu', label: 'Faltas' },
                  ] as const)
              ).map(f => (
                <button
                  key={f.id}
                  onClick={() => setSubFiltroHistorico(f.id)}
                  className={`py-2 px-3 rounded-xl text-[10px] font-black uppercase transition-all ${
                    subFiltroHistorico === f.id
                      ? isInstrutor
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                      : 'bg-brand-dark-3/60 lg:bg-transparent text-gray-400 hover:text-gray-200 border border-brand-dark-5/60 lg:border-transparent'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {!isProfissionalAutonomo && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 lg:pt-0 lg:pr-1 border-t lg:border-t-0 border-brand-dark-5/70">
              <div className="hidden lg:block w-[1px] h-6 bg-brand-dark-5 mx-1 shrink-0" />
              {(['Todos', 'Psicológico', 'Tiro'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setFiltroTipo(t)}
                  className={`py-2 px-4 rounded-xl text-[10px] font-black uppercase transition-all ${
                    filtroTipo === t 
                      ? 'bg-brand-dark-4 text-brand-blue-light border border-brand-blue/20' 
                      : 'bg-brand-dark-3/60 lg:bg-transparent text-gray-400 hover:text-gray-200 border border-brand-dark-5/60 lg:border-transparent'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Calendário Interativo de Laudos */}
      {mostrarCalendario && (
        <CalendarioAgendamentos
          agendamentos={(agendamentos || []).filter(a => {
            if (isPsicologa && a.tipo !== 'Psicológico') return false;
            if (isInstrutor && a.tipo !== 'Tiro') return false;
            if (statusFiltro === 'pendente') return a.status === 'pendente';
            return isProfissionalAutonomo
              ? (a.status === 'realizado' || a.status === 'nao_compareceu')
              : a.status === 'realizado';
          })}
          dataSelecionada={dataSelecionada}
          onSelectData={setDataSelecionada}
          onNovoAgendamentoNaData={abrirNovoAgendamento}
          onSelectAgendamento={ag => setAgendamentoVisualizando(ag)}
          onImprimirData={handleImprimirDia}
          statusFiltro={statusFiltro}
          somentePsicologico={isPsicologa}
          somenteTiro={isInstrutor}
        />
      )}

      {/* Barra de Filtro Ativo de Data */}
      {dataSelecionada && (
        <div className="flex items-center justify-between bg-brand-dark-2 px-4 py-2.5 rounded-xl border border-brand-blue/30 text-xs">
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-brand-blue" />
            <span className="text-gray-400">Filtrando laudos para a data:</span>
            <strong className="text-white font-mono bg-brand-dark-3 px-2 py-0.5 rounded border border-brand-dark-5">
              {formatarDataBr(dataSelecionada)}
            </strong>
            <span className="text-gray-500">
              ({agendamentosFiltrados.length} {agendamentosFiltrados.length === 1 ? 'resultado encontrado' : 'resultados encontrados'})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDataSelecionada(null)}
            className="text-gray-400 hover:text-white flex items-center gap-1 font-bold transition-colors"
          >
            <X size={14} /> Mostrar todas as datas
          </button>
        </div>
      )}

      {estaCarregando ? (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-14 h-14 border-4 border-brand-blue border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-500 text-sm font-medium animate-pulse">Carregando agendamentos...</p>
        </div>
      ) : agendamentosFiltrados.length === 0 ? (
        <div className="bg-brand-dark-2 border-2 border-brand-dark-5 border-dashed rounded-3xl py-20 flex flex-col items-center justify-center text-center px-6">
          <div className="w-20 h-20 bg-brand-dark-3 rounded-full flex items-center justify-center mb-6 border border-brand-dark-5">
            <Calendar size={32} className="text-gray-600" />
          </div>
          <h3 className="text-white font-bold text-xl mb-2">
            {dataSelecionada
              ? `Nenhum agendamento em ${formatarDataBr(dataSelecionada)} (Data Livre)`
              : 'Nenhum agendamento encontrado'}
          </h3>
          <p className="text-gray-500 text-sm max-w-sm leading-relaxed mb-4">
            {dataSelecionada
              ? (isPsicologa
                  ? 'Esta data está livre! Você pode agendar novos laudos de aptidão psicológica para este dia.'
                  : 'Esta data está livre! Você pode agendar novos laudos de tiro ou psicológicos para este dia.')
              : busca || (!isPsicologa && filtroTipo !== 'Todos') 
              ? 'Não encontramos nenhum registro para os filtros aplicados.' 
              : 'Você ainda não registrou nenhum agendamento de laudo. Comece agora para manter o controle total.'}
          </p>
          {dataSelecionada && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => abrirNovoAgendamento(dataSelecionada)}
                className="btn-primary px-4 py-2 text-xs flex items-center gap-2"
              >
                <Plus size={16} /> Agendar Laudo nesta Data
              </button>
              <button
                type="button"
                onClick={() => setDataSelecionada(null)}
                className="px-4 py-2 bg-brand-dark-3 hover:bg-brand-dark-4 text-gray-300 rounded-xl text-xs font-bold border border-brand-dark-5 transition-all"
              >
                Ver Todas as Datas
              </button>
            </div>
          )}
        </div>
      ) : isProfissionalAutonomo ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 mb-2 px-2">
            <div className={`w-2 h-6 rounded-full ${isInstrutor ? 'bg-amber-500' : 'bg-purple-500'}`} />
            <h2 className="text-sm font-black uppercase tracking-widest text-white">
              {isInstrutor
                ? 'Laudos de Capacidade Técnica — Manuseio de Arma de Fogo (Tiro)'
                : 'Laudos de Aptidão Psicológica — Manuseio de Arma de Fogo'}
            </h2>
            <span className="ml-auto bg-brand-dark-3 px-2 py-0.5 rounded text-[10px] font-bold text-gray-400 border border-brand-dark-5">
              {agendamentosFiltrados.length}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {agendamentosFiltrados.map(a => (
              <CardAgendamento
                key={a.id}
                agendamento={a}
                onEdit={ag => { setAgendamentoEditando(ag); setVoltarPara(null); setModo('editar'); }}
                onView={ag => setAgendamentoVisualizando(ag)}
                onReagendar={handleReagendarFalta}
                onAgendarReteste={isInstrutor ? handleAgendarReteste : undefined}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Coluna: Laudos de Tiro */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2 px-2">
              <div className="w-2 h-6 bg-orange-500 rounded-full" />
              <h2 className="text-sm font-black uppercase tracking-widest text-white">Laudo de Tiro</h2>
              <span className="ml-auto bg-brand-dark-3 px-2 py-0.5 rounded text-[10px] font-bold text-gray-500 border border-brand-dark-5">
                {agendamentosFiltrados.filter(a => a.tipo === 'Tiro').length}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {agendamentosFiltrados.filter(a => a.tipo === 'Tiro').map(a => (
                <CardAgendamento 
                  key={a.id} 
                  agendamento={a} 
                  onEdit={a => { setAgendamentoEditando(a); setVoltarPara(null); setModo('editar'); }}
                  onView={a => setAgendamentoVisualizando(a)}
                />
              ))}
              {agendamentosFiltrados.filter(a => a.tipo === 'Tiro').length === 0 && (
                <div className="col-span-full py-12 flex flex-col items-center justify-center bg-brand-dark-2/50 border border-dashed border-brand-dark-5 rounded-2xl">
                  <p className="text-gray-600 text-[10px] font-bold uppercase tracking-tighter">
                    {dataSelecionada ? `Sem agendamentos de tiro em ${formatarDataBr(dataSelecionada)}` : 'Sem agendamentos de tiro'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Coluna: Laudos Psicológicos */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2 px-2">
              <div className="w-2 h-6 bg-purple-500 rounded-full" />
              <h2 className="text-sm font-black uppercase tracking-widest text-white">Laudo Psicológico</h2>
              <span className="ml-auto bg-brand-dark-3 px-2 py-0.5 rounded text-[10px] font-bold text-gray-500 border border-brand-dark-5">
                {agendamentosFiltrados.filter(a => a.tipo === 'Psicológico').length}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {agendamentosFiltrados.filter(a => a.tipo === 'Psicológico').map(a => (
                <CardAgendamento 
                  key={a.id} 
                  agendamento={a} 
                  onEdit={a => { setAgendamentoEditando(a); setVoltarPara(null); setModo('editar'); }}
                  onView={a => setAgendamentoVisualizando(a)}
                />
              ))}
              {agendamentosFiltrados.filter(a => a.tipo === 'Psicológico').length === 0 && (
                <div className="col-span-full py-12 flex flex-col items-center justify-center bg-brand-dark-2/50 border border-dashed border-brand-dark-5 rounded-2xl">
                  <p className="text-gray-600 text-[10px] font-bold uppercase tracking-tighter">
                    {dataSelecionada ? `Sem agendamentos psicológicos em ${formatarDataBr(dataSelecionada)}` : 'Sem agendamentos psicológicos'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {agendamentoVisualizando && (
        <ModalConfirmacaoAgendamento 
          agendamento={agendamentoVisualizando} 
          onClose={() => setAgendamentoVisualizando(null)} 
        />
      )}

      {modalFechamentoAberto && (
        <ModalFechamentoDiaPsicologa
          agendamentosPendentes={pendentesFechamento}
          onClose={() => setModalFechamentoAberto(false)}
          onReagendar={(ag) => {
            setAgendamentoEditando(ag);
            setVoltarPara(null);
            setModo('editar');
          }}
        />
      )}
    </div>
  );
}
