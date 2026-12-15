import React, { useState } from 'react';
import { X, CheckCircle2, UserX, Calendar, Clock, Users, RefreshCw, Sparkles, Crosshair } from 'lucide-react';
import { Agendamento } from '../../types';
import { useAgendamentos } from '../../context/AgendamentosContext';
import { useAuth } from '../../context/AuthContext';
import { ModalFinalizarLaudoPsicologa } from './ModalFinalizarLaudoPsicologa';

interface ModalFechamentoDiaPsicologaProps {
  agendamentosPendentes: Agendamento[];
  onClose: () => void;
  onReagendar: (a: Agendamento) => void;
}

export function ModalFechamentoDiaPsicologa({
  agendamentosPendentes,
  onClose,
  onReagendar,
}: ModalFechamentoDiaPsicologaProps) {
  const { usuario } = useAuth();
  const isInstrutor = usuario?.tipoConta === 'instrutor';
  const { finalizarLaudo, marcarNaoCompareceu } = useAgendamentos();
  const [concluindoItem, setConcluindoItem] = useState<Agendamento | null>(null);
  const [processandoId, setProcessandoId] = useState<string | null>(null);

  const hojeIso = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();

  const listaOrdenada = [...agendamentosPendentes].sort((a, b) => {
    if (a.data !== b.data) return a.data.localeCompare(b.data);
    return (a.horario || '').localeCompare(b.horario || '');
  });

  const handleMarcarFalta = async (a: Agendamento) => {
    if (!window.confirm(`Confirmar que ${a.clienteNome} NÃO COMPARECEU ao laudo?`)) return;
    setProcessandoId(a.id);
    try {
      await marcarNaoCompareceu(a.id);
    } catch (err: any) {
      alert(err?.message || 'Erro ao registrar falta.');
    } finally {
      setProcessandoId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className={`bg-brand-dark-2 border ${isInstrutor ? 'border-amber-500/30' : 'border-purple-500/30'} w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-brand-dark-5 bg-brand-dark-3 flex items-center justify-between gap-3">
          <div>
            <span className={`text-[10px] font-black uppercase tracking-widest ${isInstrutor ? 'text-amber-400' : 'text-purple-400'}`}>
              Fechamento Diário de Agenda
            </span>
            <h2 className="text-lg font-bold text-white leading-tight mt-0.5">
              Dar Baixa nos Agendamentos ({listaOrdenada.length})
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {isInstrutor
                ? 'Marque rapidamente Apto / Inapto, pagamento, faltas ou reagende para outra data.'
                : 'Marque rapidamente quem realizou o laudo, quem não compareceu ou reagende para outra data.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Lista */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1">
          {listaOrdenada.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
                <Sparkles size={28} />
              </div>
              <h3 className="text-lg font-bold text-white">Dia 100% fechado!</h3>
              <p className="text-xs text-gray-400 max-w-xs mx-auto">
                Todos os agendamentos de hoje e dias anteriores já receberam baixa.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="btn-primary bg-purple-600 hover:bg-purple-500 mx-auto text-xs px-6"
              >
                Voltar para a Agenda
              </button>
            </div>
          ) : (
            listaOrdenada.map(a => {
              const ehAtrasado = a.data < hojeIso;
              const ocupando = processandoId === a.id;
              return (
                <div
                  key={a.id}
                  className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    ehAtrasado
                      ? 'bg-amber-500/5 border-amber-500/30'
                      : 'bg-brand-dark-3/70 border-brand-dark-5'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-white text-sm truncate">{a.clienteNome}</p>
                      {ehAtrasado ? (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          Dia anterior
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-purple-500/20 text-purple-300 border border-purple-500/30">
                          Hoje
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-400">
                      <span className="flex items-center gap-1">
                        <Calendar size={11} className="text-purple-400" />
                        {a.data.split('-').reverse().join('/')}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={11} className="text-purple-400" />
                        {a.horario}
                      </span>
                      <span className="flex items-center gap-1 uppercase text-gray-300">
                        <Users size={11} className="text-emerald-400" />
                        {a.despachante || 'PARTICULAR'}
                      </span>
                      {isInstrutor && a.arma && (
                        <span className="flex items-center gap-1 uppercase text-amber-300 font-bold">
                          <Crosshair size={11} className="text-amber-400" />
                          {a.arma}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={ocupando}
                      onClick={() => setConcluindoItem(a)}
                      className="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-black uppercase flex items-center justify-center gap-1.5 transition-all"
                    >
                      <CheckCircle2 size={14} />
                      Concluído
                    </button>
                    <button
                      type="button"
                      disabled={ocupando}
                      onClick={() => handleMarcarFalta(a)}
                      className="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 text-[11px] font-black uppercase flex items-center justify-center gap-1.5 transition-all"
                    >
                      <UserX size={14} />
                      {ocupando ? '...' : 'Faltou'}
                    </button>
                    <button
                      type="button"
                      disabled={ocupando}
                      onClick={() => {
                        onClose();
                        onReagendar(a);
                      }}
                      className="px-2.5 py-2 rounded-xl bg-brand-dark-2 hover:bg-brand-dark-4 text-gray-300 hover:text-white border border-brand-dark-5 text-[11px] font-bold flex items-center justify-center gap-1 transition-all"
                      title="Alterar data/horário"
                    >
                      <RefreshCw size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-brand-dark-5 bg-brand-dark-3/70 flex justify-end">
          <button type="button" onClick={onClose} className="btn-ghost text-xs px-5">
            Fechar
          </button>
        </div>
      </div>

      {concluindoItem && (
        <ModalFinalizarLaudoPsicologa
          agendamento={concluindoItem}
          onClose={() => setConcluindoItem(null)}
          onConfirmar={async (dadosPgto) => {
            await finalizarLaudo(concluindoItem.id, dadosPgto);
          }}
        />
      )}
    </div>
  );
}
