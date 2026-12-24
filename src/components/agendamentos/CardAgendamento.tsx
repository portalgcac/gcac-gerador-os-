import React, { useState } from 'react';
import { Agendamento } from '../../types';
import { formatarDataParaWhatsApp } from '../../utils/agendamentoFormatador';
import { MapPin, User, Phone, Crosshair, Calendar, Clock, CheckCircle, Circle, Trash2, Edit2, Users, DollarSign, UserX, RefreshCw, ShieldCheck, AlertTriangle, FileCheck2 } from 'lucide-react';
import { useAgendamentos } from '../../context/AgendamentosContext';
import { useAuth } from '../../context/AuthContext';
import { ModalFinalizarLaudoPsicologa } from './ModalFinalizarLaudoPsicologa';

interface CardAgendamentoProps {
  agendamento: Agendamento;
  onEdit: (a: Agendamento) => void;
  onView: (a: Agendamento) => void;
  onReagendar?: (a: Agendamento) => void;
  onAgendarReteste?: (a: Agendamento) => void;
}

export function CardAgendamento({ agendamento, onEdit, onView, onReagendar, onAgendarReteste }: CardAgendamentoProps) {
  const { usuario } = useAuth();
  const isPsicologa = usuario?.tipoConta === 'psicologa';
  const isInstrutor = usuario?.tipoConta === 'instrutor';
  const isProfissionalAutonomo = isPsicologa || isInstrutor;
  const {
    confirmarAgendamento,
    finalizarLaudo,
    marcarNaoCompareceu,
    alternarLaudoEmitido,
    alternarAgendadoDpaBase,
    registrarPagamentoAgendamento,
    deletarAgendamento,
  } = useAgendamentos();
  const [modalFinalizarAberto, setModalFinalizarAberto] = useState(false);
  const [modoApenasPagamento, setModoApenasPagamento] = useState(false);
  const [alternandoEmitido, setAlternandoEmitido] = useState(false);
  const [alternandoDpaBase, setAlternandoDpaBase] = useState(false);

  const handleToggleConfirmar = (e: React.MouseEvent) => {
    e.stopPropagation();
    confirmarAgendamento(agendamento.id, !agendamento.confirmado);
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm('Tem certeza que deseja excluir este agendamento?')) {
      deletarAgendamento(agendamento.id);
    }
  };

  return (
    <div 
      onClick={() => onView(agendamento)}
      className={`bg-brand-dark-2 border p-3 rounded-xl cursor-pointer transition-all hover:border-brand-blue/50 ${
        agendamento.confirmado ? 'border-brand-green/30 shadow-[0_0_15px_-5px_rgba(34,197,94,0.1)]' : 'border-brand-dark-5'
      }`}
    >
      <div className="flex justify-between items-start mb-2">
        <div className="flex items-center gap-2">
          <div className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
            agendamento.tipo === 'Psicológico' ? 'bg-purple-500/20 text-purple-400' : 'bg-amber-500/20 text-amber-400'
          }`}>
            {agendamento.tipo === 'Tiro' && agendamento.tipoAtendimento === 'reteste' ? 'Reteste' : agendamento.tipo}
          </div>
          {agendamento.confirmado ? (
            <span className="flex items-center gap-1 text-brand-green text-[9px] font-bold">
              <CheckCircle size={10} /> OK
            </span>
          ) : (
            <span className="flex items-center gap-1 text-gray-500 text-[9px] font-bold">
              <Circle size={10} /> AG.
            </span>
          ) }
        </div>
        
        <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
          <button onClick={handleToggleConfirmar} className={`p-1 rounded-lg ${agendamento.confirmado ? 'text-brand-green' : 'text-gray-500'}`}>
            <CheckCircle size={14} />
          </button>
          <button onClick={() => onEdit(agendamento)} className="p-1 text-gray-400 hover:text-white">
            <Edit2 size={13} />
          </button>
          <button onClick={handleDelete} className="p-1 text-gray-400 hover:text-red-400">
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="mb-2">
        <h3 className="font-bold text-white text-sm break-words leading-tight">{agendamento.clienteNome}</h3>
        <div className="flex items-center gap-3 text-[10px] text-gray-400 mt-1">
          <span className="flex items-center gap-1"><Calendar size={10} className="text-brand-blue" /> {formatarDataParaWhatsApp(agendamento.data).split(' ')[0]}</span>
          <span className="flex items-center gap-1"><Clock size={10} className="text-brand-blue" /> {agendamento.horario}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-1 text-[10px] border-t border-brand-dark-5/50 pt-2 mb-2">
        {agendamento.local && (
          <div className="flex items-center gap-1.5 min-w-0">
            <MapPin size={10} className="text-brand-blue flex-shrink-0" />
            <span className="text-gray-400 break-words">{agendamento.local}</span>
          </div>
        )}
        {!isProfissionalAutonomo && (
          <div className="flex items-center gap-1.5 min-w-0">
            <User size={10} className="text-brand-blue flex-shrink-0" />
            <span className="text-gray-400 break-words">{agendamento.profissional}</span>
          </div>
        )}
        {!isPsicologa && agendamento.arma && (
          <div className="flex items-center gap-1.5 min-w-0">
            <Crosshair size={10} className={isInstrutor ? 'text-amber-400 flex-shrink-0' : 'text-brand-blue flex-shrink-0'} />
            <span className="text-gray-300 break-words font-semibold">{agendamento.arma}</span>
          </div>
        )}
        {isProfissionalAutonomo && agendamento.clienteContato?.trim() && (
          <div className="flex items-center gap-1.5 min-w-0">
            <Phone size={10} className={isInstrutor ? 'text-amber-400 flex-shrink-0' : 'text-purple-400 flex-shrink-0'} />
            <span className="text-gray-300 break-words">{agendamento.clienteContato}</span>
          </div>
        )}
        <div className="flex items-center gap-1.5 min-w-0 sm:col-span-1">
          <Users size={10} className="text-brand-green flex-shrink-0" />
          <span className="text-gray-300 break-words text-[9px] uppercase">
            {agendamento.despachante || 'PARTICULAR / DIRETO'}
          </span>
        </div>
      </div>

      {isProfissionalAutonomo && agendamento.status !== 'nao_compareceu' && (
        <div className="flex items-center justify-between gap-2 pb-2 text-[10px]">
          <button
            type="button"
            disabled={alternandoDpaBase}
            onClick={async (e) => {
              e.stopPropagation();
              setAlternandoDpaBase(true);
              try {
                await alternarAgendadoDpaBase(agendamento.id, !agendamento.agendadoDpaBase);
              } catch (err: any) {
                console.error('Erro ao atualizar status DPA Base:', err);
                alert(err?.message || 'Não foi possível atualizar o status no DPA Base.');
              } finally {
                setAlternandoDpaBase(false);
              }
            }}
            className={`w-full px-2.5 py-1.5 rounded-lg font-black uppercase border flex items-center justify-between gap-2 transition-all disabled:opacity-60 ${
              agendamento.agendadoDpaBase
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
                : 'bg-amber-500/10 text-amber-300 border-amber-500/35 hover:bg-amber-500/20'
            }`}
            title={
              agendamento.agendadoDpaBase
                ? 'Candidato agendado no DPA Base (PF). Clique para desmarcar.'
                : 'Clique para marcar que o candidato já foi agendado no DPA Base (PF).'
            }
          >
            <span className="flex items-center gap-1.5 text-left leading-tight">
              {agendamento.agendadoDpaBase ? <ShieldCheck size={12} className="shrink-0" /> : <Clock size={12} className="shrink-0" />}
              {agendamento.agendadoDpaBase ? 'Agendado no DPA Base' : 'Agendamento pendente no DPA Base'}
            </span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
              agendamento.agendadoDpaBase
                ? 'bg-emerald-500/20 text-emerald-200'
                : 'bg-amber-500/20 text-amber-200'
            }`}>
              {alternandoDpaBase ? '...' : agendamento.agendadoDpaBase ? 'PF OK' : 'Marcar'}
            </span>
          </button>
        </div>
      )}

      {isProfissionalAutonomo && agendamento.status === 'nao_compareceu' && (
        <div className="flex items-center justify-between gap-2 pb-2 text-[10px]">
          <span className="px-2 py-0.5 rounded-full font-black uppercase bg-red-500/15 text-red-400 border border-red-500/30 flex items-center gap-1">
            <UserX size={10} /> Não Compareceu
          </span>
          {onReagendar && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReagendar(agendamento);
              }}
              className={`text-[10px] font-bold flex items-center gap-1 ${isInstrutor ? 'text-amber-300 hover:text-amber-200' : 'text-purple-300 hover:text-purple-200'}`}
            >
              <RefreshCw size={11} />
              Reagendar
            </button>
          )}
        </div>
      )}

      {/* Resultado técnico (Apto / Inapto) + Laudo Emitido (Instrutor IAT) */}
      {isInstrutor && agendamento.status === 'realizado' && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 pb-2 text-[10px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            {agendamento.resultadoLaudo === 'apto' ? (
              <span className="px-2 py-0.5 rounded-full font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                <ShieldCheck size={10} /> Apto
              </span>
            ) : agendamento.resultadoLaudo === 'inapto' ? (
              <span className="px-2 py-0.5 rounded-full font-black uppercase bg-red-500/20 text-red-300 border border-red-500/40 flex items-center gap-1">
                <AlertTriangle size={10} /> Inapto
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Em Análise
              </span>
            )}

            <button
              type="button"
              disabled={alternandoEmitido}
              onClick={async (e) => {
                e.stopPropagation();
                setAlternandoEmitido(true);
                try {
                  await alternarLaudoEmitido(agendamento.id, !agendamento.laudoEmitido);
                } catch {
                  // ignore
                } finally {
                  setAlternandoEmitido(false);
                }
              }}
              className={`px-2 py-0.5 rounded-full font-bold uppercase border flex items-center gap-1 transition-all ${
                agendamento.laudoEmitido
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 hover:bg-sky-500/30'
                  : 'bg-brand-dark-3 text-gray-400 border-brand-dark-5 hover:text-white'
              }`}
              title="Clique para marcar/desmarcar se o laudo já foi emitido e enviado"
            >
              <FileCheck2 size={10} />
              {agendamento.laudoEmitido ? 'Laudo Emitido' : 'Pendente Emitir'}
            </button>
          </div>

          {agendamento.resultadoLaudo === 'inapto' && onAgendarReteste && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAgendarReteste(agendamento);
              }}
              className="text-[10px] font-black text-amber-300 hover:text-amber-200 flex items-center gap-1"
            >
              <RefreshCw size={10} /> Reteste
            </button>
          )}
        </div>
      )}

      {isProfissionalAutonomo && agendamento.status === 'realizado' && (
        <div className="flex items-center justify-between gap-2 pb-2 text-[10px]">
          <span className={`px-2 py-0.5 rounded-full font-black uppercase ${
            agendamento.statusPagamento === 'pago'
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              : agendamento.statusPagamento === 'cortesia'
                ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
          }`}>
            {agendamento.statusPagamento === 'pago'
              ? `Pago${agendamento.formaPagamento ? ` • ${agendamento.formaPagamento}` : ''}`
              : agendamento.statusPagamento === 'cortesia'
                ? 'Cortesia / Reteste'
                : 'Pagamento Pendente'}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setModoApenasPagamento(true);
              setModalFinalizarAberto(true);
            }}
            className={`text-[10px] font-bold flex items-center gap-1 ${isInstrutor ? 'text-amber-300 hover:text-amber-200' : 'text-purple-300 hover:text-purple-200'}`}
          >
            <DollarSign size={11} />
            {agendamento.statusPagamento === 'pago' ? 'Editar Pgto' : 'Registrar Pgto'}
          </button>
        </div>
      )}
      
      <div className="flex justify-between items-center bg-brand-dark-3 -mx-3 -mb-3 p-2 rounded-b-xl border-t border-brand-dark-5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`font-black text-xs ${agendamento.status === 'nao_compareceu' ? 'text-gray-500 line-through' : isInstrutor ? 'text-amber-300' : 'text-brand-blue-light'}`}>
            {(agendamento.status === 'realizado' && agendamento.statusPagamento === 'pago' && agendamento.valorPago
              ? agendamento.valorPago
              : agendamento.valor
            ).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </span>
          {isInstrutor && Number(agendamento.taxaPista || 0) > 0 && (
            <span className="text-[9px] font-bold text-gray-400 bg-brand-dark-2 px-1.5 py-0.5 rounded border border-brand-dark-5 truncate">
              pista R$ {Number(agendamento.taxaPista).toFixed(0)}
            </span>
          )}
        </div>

        <div className="flex gap-1.5">
          {agendamento.status === 'pendente' && isProfissionalAutonomo && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm(`Confirmar que ${agendamento.clienteNome} NÃO COMPARECEU?`)) {
                  marcarNaoCompareceu(agendamento.id);
                }
              }}
              className="px-2 py-1 bg-red-500/15 text-red-300 border border-red-500/30 rounded text-[9px] font-black uppercase hover:bg-red-500/25 transition-all"
              title="Marcar que o candidato não compareceu"
            >
              Faltou
            </button>
          )}
          {agendamento.status === 'pendente' && (
            <button 
              onClick={(e) => {
                e.stopPropagation();
                if (isProfissionalAutonomo) {
                  setModoApenasPagamento(false);
                  setModalFinalizarAberto(true);
                } else if (window.confirm('Marcar este laudo como realizado?')) {
                  finalizarLaudo(agendamento.id);
                }
              }}
              className="px-2 py-1 bg-brand-green/20 text-brand-green-light border border-brand-green/30 rounded text-[9px] font-black uppercase hover:bg-brand-green/30 transition-all"
            >
              {isProfissionalAutonomo ? 'Concluir' : 'Finalizar'}
            </button>
          )}
          <button 
            onClick={(e) => { e.stopPropagation(); onView(agendamento); }}
            className="text-[9px] text-brand-blue hover:text-brand-blue-light font-black uppercase"
          >
            Confirmar
          </button>
        </div>
      </div>

      {modalFinalizarAberto && (
        <ModalFinalizarLaudoPsicologa
          agendamento={agendamento}
          modoApenasPagamento={modoApenasPagamento}
          onClose={() => setModalFinalizarAberto(false)}
          onConfirmar={async (dadosPgto) => {
            if (modoApenasPagamento) {
              await registrarPagamentoAgendamento(agendamento.id, dadosPgto);
            } else {
              await finalizarLaudo(agendamento.id, dadosPgto);
            }
          }}
        />
      )}
    </div>
  );
}
