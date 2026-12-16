import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, CheckCircle2, Plus, X, Sparkles, Filter, Printer, Clock } from 'lucide-react';
import { Agendamento } from '../../types';

interface CalendarioAgendamentosProps {
  agendamentos: Agendamento[];
  dataSelecionada: string | null;
  onSelectData: (data: string | null) => void;
  onNovoAgendamentoNaData?: (data: string, horario?: string) => void;
  onSelectAgendamento?: (agendamento: Agendamento) => void;
  onImprimirData?: (data: string) => void;
  statusFiltro?: 'pendente' | 'realizado';
  somentePsicologico?: boolean;
  somenteTiro?: boolean;
}

function normalizarHorarioParaSlot(horario?: string): string {
  if (!horario) return 'SEM_HORARIO';
  const match = horario.trim().match(/^(\d{1,2})(?:\s*[:hH]\s*(\d{1,2}))?/);
  if (!match) return 'SEM_HORARIO';
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = match[2] !== undefined ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function formatarRotuloHorario(slot: string): string {
  if (slot === 'SEM_HORARIO') return 'Sem horário';
  const [hh, mm] = slot.split(':');
  return mm === '00' ? `${hh}h` : `${hh}:${mm}h`;
}

function slotParaHorarioForm(slot: string): string | undefined {
  if (!slot || slot === 'SEM_HORARIO') return undefined;
  return `${slot}H`;
}

const NOMES_MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const DIAS_SEMANA = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

export function CalendarioAgendamentos({
  agendamentos,
  dataSelecionada,
  onSelectData,
  onNovoAgendamentoNaData,
  onSelectAgendamento,
  onImprimirData,
  statusFiltro = 'pendente',
  somentePsicologico = false,
  somenteTiro = false
}: CalendarioAgendamentosProps) {
  const [intervaloGradeMin, setIntervaloGradeMin] = useState<30 | 60>(30);
  const [somenteHorariosOcupados, setSomenteHorariosOcupados] = useState(false);
  // Inicializa com a data selecionada ou com a data atual
  const [dataVisualizada, setDataVisualizada] = useState(() => {
    if (dataSelecionada) {
      const [ano, mes] = dataSelecionada.split('-').map(Number);
      return new Date(ano, mes - 1, 1);
    }
    return new Date();
  });

  const hoje = useMemo(() => {
    const now = new Date();
    const ano = now.getFullYear();
    const mes = String(now.getMonth() + 1).padStart(2, '0');
    const dia = String(now.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }, []);

  const anoAtual = dataVisualizada.getFullYear();
  const mesAtual = dataVisualizada.getMonth(); // 0 a 11

  // Navegação entre meses
  const mesAnterior = () => {
    setDataVisualizada(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const proximoMes = () => {
    setDataVisualizada(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const irParaHoje = () => {
    setDataVisualizada(new Date());
    onSelectData(hoje);
  };

  // Mapeia agendamentos por data (YYYY-MM-DD)
  const mapaAgendamentos = useMemo(() => {
    const mapa = new Map<string, { tiro: number; psicologico: number; total: number; itens: Agendamento[] }>();
    
    agendamentos.forEach(a => {
      if (!a.data) return;
      const atual = mapa.get(a.data) || { tiro: 0, psicologico: 0, total: 0, itens: [] };
      if (a.tipo === 'Tiro') {
        atual.tiro += 1;
      } else if (a.tipo === 'Psicológico') {
        atual.psicologico += 1;
      }
      atual.total += 1;
      atual.itens.push(a);
      mapa.set(a.data, atual);
    });

    return mapa;
  }, [agendamentos]);

  // Dias do mês
  const diasDoMes = useMemo(() => {
    const totalDias = new Date(anoAtual, mesAtual + 1, 0).getDate();
    const primeiroDiaSemana = new Date(anoAtual, mesAtual, 1).getDay(); // 0 = Domingo
    const diasMesAnterior = new Date(anoAtual, mesAtual, 0).getDate();

    const dias: Array<{
      dia: number;
      mesOffset: number; // -1: anterior, 0: atual, 1: seguinte
      dataIso: string;
      isHoje: boolean;
      dados?: { tiro: number; psicologico: number; total: number; itens: Agendamento[] };
    }> = [];

    // Dias do mês anterior para completar a primeira semana
    for (let i = primeiroDiaSemana - 1; i >= 0; i--) {
      const d = diasMesAnterior - i;
      const mesAnt = mesAtual === 0 ? 11 : mesAtual - 1;
      const anoAnt = mesAtual === 0 ? anoAtual - 1 : anoAtual;
      const dataIso = `${anoAnt}-${String(mesAnt + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      dias.push({
        dia: d,
        mesOffset: -1,
        dataIso,
        isHoje: dataIso === hoje,
        dados: mapaAgendamentos.get(dataIso)
      });
    }

    // Dias do mês atual
    for (let d = 1; d <= totalDias; d++) {
      const dataIso = `${anoAtual}-${String(mesAtual + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      dias.push({
        dia: d,
        mesOffset: 0,
        dataIso,
        isHoje: dataIso === hoje,
        dados: mapaAgendamentos.get(dataIso)
      });
    }

    // Dias do próximo mês para completar as semanas (múltiplo de 7)
    const restante = 7 - (dias.length % 7);
    if (restante < 7) {
      for (let d = 1; d <= restante; d++) {
        const mesProx = mesAtual === 11 ? 0 : mesAtual + 1;
        const anoProx = mesAtual === 11 ? anoAtual + 1 : anoAtual;
        const dataIso = `${anoProx}-${String(mesProx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        dias.push({
          dia: d,
          mesOffset: 1,
          dataIso,
          isHoje: dataIso === hoje,
          dados: mapaAgendamentos.get(dataIso)
        });
      }
    }

    return dias;
  }, [anoAtual, mesAtual, mapaAgendamentos, hoje]);

  // Estatísticas do mês atual
  const statsMes = useMemo(() => {
    let laudosTiro = 0;
    let laudosPsico = 0;
    let diasOcupados = 0;
    let diasLivres = 0;

    const totalDiasMes = new Date(anoAtual, mesAtual + 1, 0).getDate();

    for (let d = 1; d <= totalDiasMes; d++) {
      const dataIso = `${anoAtual}-${String(mesAtual + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const info = mapaAgendamentos.get(dataIso);
      if (info && info.total > 0) {
        diasOcupados++;
        laudosTiro += info.tiro;
        laudosPsico += info.psicologico;
      } else {
        diasLivres++;
      }
    }

    return {
      laudosTiro,
      laudosPsico,
      totalLaudos: laudosTiro + laudosPsico,
      diasOcupados,
      diasLivres
    };
  }, [anoAtual, mesAtual, mapaAgendamentos]);

  const dadosDataSelecionada = dataSelecionada ? mapaAgendamentos.get(dataSelecionada) : undefined;
  const isDataSelecionadaLivre = Boolean(dataSelecionada && (!dadosDataSelecionada || dadosDataSelecionada.total === 0));

  // Grade de horários do dia (08h às 18h) para o perfil Psicóloga
  const gradeHorariosDia = useMemo(() => {
    if (!somentePsicologico || !dataSelecionada) return [];

    const itensDoDia = dadosDataSelecionada?.itens || [];
    const mapaPorSlot = new Map<string, Agendamento[]>();

    itensDoDia.forEach(ag => {
      const slot = normalizarHorarioParaSlot(ag.horario);
      const lista = mapaPorSlot.get(slot) || [];
      lista.push(ag);
      mapaPorSlot.set(slot, lista);
    });

    const slotsSet = new Set<string>();
    for (let min = 8 * 60; min <= 18 * 60; min += intervaloGradeMin) {
      const hh = String(Math.floor(min / 60)).padStart(2, '0');
      const mm = String(min % 60).padStart(2, '0');
      slotsSet.add(`${hh}:${mm}`);
    }

    // Inclui qualquer horário fora da grade padrão (ex: 07:30, 08:15, 19:00) para nunca ocultar agendamentos
    mapaPorSlot.forEach((_, slot) => {
      slotsSet.add(slot);
    });

    const ordenados = Array.from(slotsSet).sort((a, b) => {
      if (a === 'SEM_HORARIO') return 1;
      if (b === 'SEM_HORARIO') return -1;
      return a.localeCompare(b);
    });

    return ordenados.map(slot => ({
      slot,
      rotulo: formatarRotuloHorario(slot),
      itens: (mapaPorSlot.get(slot) || []).sort((a, b) =>
        (a.clienteNome || '').localeCompare(b.clienteNome || '')
      ),
    }));
  }, [somentePsicologico, dataSelecionada, dadosDataSelecionada, intervaloGradeMin]);

  const statsGradeDia = useMemo(() => {
    let ocupados = 0;
    let livres = 0;
    gradeHorariosDia.forEach(s => {
      if (s.itens.length > 0) ocupados += 1;
      else livres += 1;
    });
    return { ocupados, livres };
  }, [gradeHorariosDia]);

  const slotsVisiveisGrade = somenteHorariosOcupados
    ? gradeHorariosDia.filter(s => s.itens.length > 0)
    : gradeHorariosDia;

  const formatarDataAmigavel = (iso: string) => {
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
  };

  return (
    <div className="bg-brand-dark-2 border border-brand-dark-5 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
      {/* Cabeçalho do Calendário */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-brand-dark-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-brand-blue/15 text-brand-blue rounded-xl border border-brand-blue/30">
            <CalendarIcon size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-white capitalize">
                {NOMES_MESES[mesAtual]} <span className="text-gray-400 font-medium">{anoAtual}</span>
              </h2>
              {dataSelecionada && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-blue/20 text-brand-blue-light border border-brand-blue/30">
                  <Filter size={10} /> Filtro Ativo
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              Clique em qualquer data para filtrar laudos ou verificar dias livres para agendar
            </p>
          </div>
        </div>

        {/* Controles de Navegação e Estatísticas do Mês */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Pills de Estatísticas */}
          <div className="flex items-center gap-1.5 sm:gap-2 bg-brand-dark-3/80 p-1 rounded-xl border border-brand-dark-5 text-[11px]">
            <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold border border-emerald-500/30">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {statsMes.diasLivres} Livres
            </span>
            {!somentePsicologico && (
              <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-orange-500/15 text-orange-400 font-bold border border-orange-500/30">
                <span className="w-2 h-2 rounded-full bg-orange-400" />
                {statsMes.laudosTiro} {somenteTiro ? (statsMes.laudosTiro === 1 ? 'Laudo' : 'Laudos') : 'Tiro'}
              </span>
            )}
            {!somenteTiro && (
              <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-500/15 text-purple-400 font-bold border border-purple-500/30">
                <span className="w-2 h-2 rounded-full bg-purple-400" />
                {statsMes.laudosPsico} {somentePsicologico ? (statsMes.laudosPsico === 1 ? 'Avaliação' : 'Avaliações') : 'Psico'}
              </span>
            )}
          </div>

          {/* Botões de Navegação */}
          <div className="flex items-center gap-1 bg-brand-dark-3 p-1 rounded-xl border border-brand-dark-5">
            <button
              onClick={mesAnterior}
              className="p-1.5 text-gray-400 hover:text-white hover:bg-brand-dark-4 rounded-lg transition-all"
              title="Mês Anterior"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={irParaHoje}
              className="px-2.5 py-1 text-xs font-bold text-gray-300 hover:text-white hover:bg-brand-dark-4 rounded-lg transition-all"
            >
              Hoje
            </button>
            <button
              onClick={proximoMes}
              className="p-1.5 text-gray-400 hover:text-white hover:bg-brand-dark-4 rounded-lg transition-all"
              title="Próximo Mês"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Legenda Visual */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-xs text-gray-400 bg-brand-dark-3/40 px-3 py-2 rounded-xl border border-brand-dark-5/60">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-medium">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-500/30" />
            <strong className="text-emerald-400">Data Livre</strong> (Sem Laudos)
          </span>
          {!somentePsicologico && (
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 ring-2 ring-orange-500/30" />
              <strong className="text-orange-400">Laudo de Tiro</strong>
            </span>
          )}
          {!somenteTiro && (
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500 ring-2 ring-purple-500/30" />
              <strong className="text-purple-400">Laudo Psicológico</strong>
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-blue ring-2 ring-brand-blue/30" />
            <strong className="text-brand-blue-light">Hoje</strong>
          </span>
        </div>

        {dataSelecionada && (
          <button
            onClick={() => onSelectData(null)}
            className="flex items-center gap-1 text-[11px] font-bold text-gray-400 hover:text-white transition-colors ml-auto"
          >
            <X size={13} /> Limpar Seleção
          </button>
        )}
      </div>

      {/* Grade de Dias da Semana */}
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {DIAS_SEMANA.map((dia, idx) => (
          <div
            key={dia}
            className={`text-center py-1.5 text-[10px] sm:text-xs font-black uppercase tracking-wider ${
              idx === 0 || idx === 6 ? 'text-gray-500' : 'text-gray-400'
            }`}
          >
            {dia}
          </div>
        ))}

        {/* Células dos Dias */}
        {diasDoMes.map((item, index) => {
          const isMesAtual = item.mesOffset === 0;
          const temLaudos = Boolean(item.dados && item.dados.total > 0);
          const isLivre = isMesAtual && !temLaudos;
          const isSelecionado = dataSelecionada === item.dataIso;

          return (
            <button
              key={`${item.dataIso}-${index}`}
              type="button"
              onClick={() => {
                if (isSelecionado) {
                  onSelectData(null);
                } else {
                  onSelectData(item.dataIso);
                }
              }}
              className={`min-h-[64px] sm:min-h-[82px] p-1 sm:p-2 rounded-xl text-left transition-all relative flex flex-col justify-between border ${
                !isMesAtual
                  ? 'opacity-30 border-transparent bg-brand-dark-3/20 hover:opacity-50'
                  : isSelecionado
                  ? 'bg-brand-blue/20 border-brand-blue ring-2 ring-brand-blue/50 shadow-lg shadow-brand-blue/20'
                  : temLaudos
                  ? 'bg-brand-dark-3/80 border-brand-dark-5 hover:border-brand-blue/40 hover:bg-brand-dark-3'
                  : 'bg-brand-dark-3/40 border-emerald-500/20 hover:border-emerald-500/50 hover:bg-emerald-500/5'
              }`}
            >
              {/* Topo da Célula: Número do Dia + Indicador de Hoje */}
              <div className="flex items-center justify-between w-full">
                <span
                  className={`text-xs sm:text-sm font-bold ${
                    !isMesAtual
                      ? 'text-gray-600'
                      : item.isHoje
                      ? 'text-brand-blue font-black bg-brand-blue/20 px-1.5 py-0.5 rounded-md'
                      : isSelecionado
                      ? 'text-white font-black'
                      : temLaudos
                      ? 'text-white'
                      : 'text-gray-300'
                  }`}
                >
                  {item.dia}
                </span>

                {item.isHoje && (
                  <span className="hidden sm:inline-block text-[9px] font-black uppercase tracking-wider text-brand-blue">
                    Hoje
                  </span>
                )}
              </div>

              {/* Conteúdo / Marcadores de Laudos ou Data Livre */}
              <div className="w-full mt-1">
                {isMesAtual && (
                  <>
                    {temLaudos ? (
                      <div className="space-y-0.5">
                        {/* Badges de Tiro e Psicológico */}
                        <div className="flex flex-wrap gap-1">
                          {!somentePsicologico && item.dados!.tiro > 0 && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-black bg-orange-500/25 text-orange-400 border border-orange-500/40"
                              title={`${item.dados!.tiro} Laudo(s) de Tiro`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
                              <span className="hidden sm:inline">Tiro:</span> {item.dados!.tiro}
                            </span>
                          )}
                          {!somenteTiro && item.dados!.psicologico > 0 && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-black bg-purple-500/25 text-purple-400 border border-purple-500/40"
                              title={`${item.dados!.psicologico} Laudo(s) Psicológico(s)`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                              <span className="hidden sm:inline">Psi:</span> {item.dados!.psicologico}
                            </span>
                          )}
                        </div>

                        {/* Total de laudos no dia */}
                        <p className="text-[9px] text-gray-400 font-semibold truncate hidden sm:block">
                          {item.dados!.total} {item.dados!.total === 1 ? 'laudo' : 'laudos'}
                        </p>
                      </div>
                    ) : (
                      /* Marcador de Data Livre */
                      <div className="flex items-center gap-1">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] sm:text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          Livre
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Banner Informativo quando há Data Selecionada */}
      {dataSelecionada && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-brand-dark-3 rounded-xl border border-brand-dark-5 animate-fade-in">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-lg ${isDataSelecionadaLivre ? 'bg-emerald-500/20 text-emerald-400' : 'bg-brand-blue/20 text-brand-blue'}`}>
              {isDataSelecionadaLivre ? <Sparkles size={18} /> : <CheckCircle2 size={18} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-400">Data Selecionada:</span>
                <span className="text-sm font-black text-white">{formatarDataAmigavel(dataSelecionada)}</span>
                {isDataSelecionadaLivre ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 uppercase">
                    Data Livre
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[10px] font-black bg-brand-blue/20 text-brand-blue-light border border-brand-blue/40 uppercase">
                    {dadosDataSelecionada?.total} {dadosDataSelecionada?.total === 1 ? 'Laudo' : 'Laudos'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                {isDataSelecionadaLivre
                  ? 'Esta data está totalmente livre de laudos agendados. Ideal para novos agendamentos.'
                  : somentePsicologico
                    ? `Filtrando ${dadosDataSelecionada?.psicologico || 0} laudo(s) de aptidão psicológica.`
                    : somenteTiro
                      ? `Filtrando ${dadosDataSelecionada?.tiro || 0} laudo(s) de capacidade técnica (tiro).`
                      : `Filtrando ${dadosDataSelecionada?.tiro || 0} de tiro e ${dadosDataSelecionada?.psicologico || 0} psicológico(s).`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isDataSelecionadaLivre && onImprimirData && (
              <button
                type="button"
                onClick={() => onImprimirData(dataSelecionada)}
                className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-lg shadow-purple-500/20"
              >
                <Printer size={14} /> Imprimir Dia
              </button>
            )}
            {onNovoAgendamentoNaData && (
              <button
                type="button"
                onClick={() => onNovoAgendamentoNaData(dataSelecionada)}
                className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
              >
                <Plus size={14} /> Agendar neste dia
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectData(null)}
              className="px-3 py-1.5 bg-brand-dark-4 hover:bg-brand-dark-5 text-gray-300 hover:text-white rounded-lg text-xs font-bold border border-brand-dark-5 transition-all flex items-center gap-1"
            >
              <X size={14} /> Ver Todas as Datas
            </button>
          </div>
        </div>
      )}

      {/* Grade de Horários do Dia (08h às 18h) — Perfil Psicóloga */}
      {somentePsicologico && dataSelecionada && (
        <div className="bg-brand-dark-3/50 border border-brand-dark-5 rounded-2xl p-3 sm:p-4 space-y-3 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-brand-dark-5/80">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-purple-500/15 text-purple-300 border border-purple-500/30 shrink-0">
                <Clock size={16} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                    Horários de {formatarDataAmigavel(dataSelecionada)}
                  </h3>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/30">
                    {statsGradeDia.ocupados} {statsGradeDia.ocupados === 1 ? 'ocupado' : 'ocupados'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    {statsGradeDia.livres} {statsGradeDia.livres === 1 ? 'livre' : 'livres'}
                  </span>
                </div>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Grade das 08h às 18h • Toque em um horário livre (ou no +) para agendar direto na hora
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center bg-brand-dark-2 p-0.5 rounded-lg border border-brand-dark-5 text-[10px] font-black">
                <button
                  type="button"
                  onClick={() => setIntervaloGradeMin(30)}
                  className={`px-2 py-1 rounded-md transition-all ${
                    intervaloGradeMin === 30
                      ? 'bg-purple-600 text-white'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  30 min
                </button>
                <button
                  type="button"
                  onClick={() => setIntervaloGradeMin(60)}
                  className={`px-2 py-1 rounded-md transition-all ${
                    intervaloGradeMin === 60
                      ? 'bg-purple-600 text-white'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  1h
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSomenteHorariosOcupados(prev => !prev)}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase border transition-all ${
                  somenteHorariosOcupados
                    ? 'bg-purple-500/20 text-purple-200 border-purple-500/40'
                    : 'bg-brand-dark-2 text-gray-400 border-brand-dark-5 hover:text-white'
                }`}
              >
                {somenteHorariosOcupados ? 'Mostrando só ocupados' : 'Só ocupados'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[10px] text-gray-400 px-0.5">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Agendado no DPA Base
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Agendamento pendente no DPA Base
            </span>
          </div>

          {slotsVisiveisGrade.length === 0 ? (
            <div className="py-6 text-center text-xs text-gray-400 bg-brand-dark-2/60 rounded-xl border border-dashed border-brand-dark-5">
              Nenhum horário ocupado nesta data. Desative "Só ocupados" para visualizar todos os horários livres (08h às 18h).
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2">
              {slotsVisiveisGrade.map(({ slot, rotulo, itens }) => {
                const ocupado = itens.length > 0;
                const horarioParaForm = slotParaHorarioForm(slot);

                if (!ocupado) {
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => onNovoAgendamentoNaData?.(dataSelecionada, horarioParaForm)}
                      className="min-h-[82px] p-2.5 rounded-xl text-left transition-all flex flex-col justify-between border bg-brand-dark-2/70 border-emerald-500/20 hover:border-emerald-500/60 hover:bg-emerald-500/10 group"
                      title={`Horário livre — clique para agendar às ${rotulo}`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-xs sm:text-sm font-black text-gray-200 group-hover:text-white">
                          {rotulo}
                        </span>
                        <span className="w-5 h-5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center opacity-75 group-hover:opacity-100 transition-opacity">
                          <Plus size={11} />
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        Livre
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={slot}
                    className="min-h-[82px] p-2.5 rounded-xl flex flex-col justify-between gap-1.5 border bg-brand-dark-2 border-purple-500/45 shadow-md shadow-purple-950/20 transition-all hover:border-purple-400/70"
                  >
                    <div className="flex items-center justify-between gap-1 border-b border-brand-dark-5/70 pb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs sm:text-sm font-black text-purple-300">
                          {rotulo}
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-purple-500/25 text-purple-200 border border-purple-500/40">
                          {itens.length}
                        </span>
                      </div>
                      {onNovoAgendamentoNaData && horarioParaForm && (
                        <button
                          type="button"
                          onClick={() => onNovoAgendamentoNaData(dataSelecionada, horarioParaForm)}
                          className="w-5 h-5 rounded-md bg-purple-500/20 hover:bg-purple-500/40 text-purple-200 border border-purple-500/40 flex items-center justify-center transition-colors shrink-0"
                          title={`Agendar mais um candidato às ${rotulo}`}
                        >
                          <Plus size={11} />
                        </button>
                      )}
                    </div>

                    <ul className="space-y-0.5 flex-1">
                      {itens.map(ag => (
                        <li key={ag.id}>
                          <button
                            type="button"
                            onClick={() => onSelectAgendamento?.(ag)}
                            className="w-full text-left flex items-center gap-1.5 py-0.5 px-1 -mx-1 rounded hover:bg-white/5 transition-colors group"
                            title={`${ag.clienteNome}${ag.despachante ? ` • ${ag.despachante}` : ''} • ${ag.agendadoDpaBase ? 'Agendado no DPA Base' : 'Agendamento pendente no DPA Base'}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                ag.agendadoDpaBase ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                            />
                            <span className="text-[11px] font-semibold text-gray-100 group-hover:text-white truncate">
                              {ag.clienteNome}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
