import React, { useState } from 'react';
import { X, CheckCircle2, DollarSign, Calendar, CreditCard, FileText, ShieldCheck, AlertTriangle, FileCheck2 } from 'lucide-react';
import { Agendamento, StatusPagamentoAgendamento, ResultadoLaudoTiro } from '../../types';
import { useAuth } from '../../context/AuthContext';

interface ModalFinalizarLaudoPsicologaProps {
  agendamento: Agendamento;
  modoApenasPagamento?: boolean;
  onClose: () => void;
  onConfirmar: (dados: {
    statusPagamento: StatusPagamentoAgendamento;
    formaPagamento: string;
    valorPago: number;
    dataPagamento?: string;
    observacaoPagamento?: string;
    resultadoLaudo?: ResultadoLaudoTiro;
    laudoEmitido?: boolean;
  }) => Promise<void>;
}

const FORMAS_PAGAMENTO_PSICO = [
  'PIX',
  'Dinheiro',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Transferência',
  'Acerto c/ Despachante',
];

export function ModalFinalizarLaudoPsicologa({
  agendamento,
  modoApenasPagamento = false,
  onClose,
  onConfirmar,
}: ModalFinalizarLaudoPsicologaProps) {
  const { usuario } = useAuth();
  const isInstrutor = usuario?.tipoConta === 'instrutor';
  const agoraLocal = new Date();
  const hojeIso = `${agoraLocal.getFullYear()}-${String(agoraLocal.getMonth() + 1).padStart(2, '0')}-${String(agoraLocal.getDate()).padStart(2, '0')}`;

  const [statusPagamento, setStatusPagamento] = useState<StatusPagamentoAgendamento>(
    agendamento.statusPagamento && agendamento.status === 'realizado'
      ? agendamento.statusPagamento
      : 'pago'
  );
  const [resultadoLaudo, setResultadoLaudo] = useState<ResultadoLaudoTiro>(
    agendamento.resultadoLaudo && agendamento.resultadoLaudo !== 'pendente'
      ? agendamento.resultadoLaudo
      : 'apto'
  );
  const [laudoEmitido, setLaudoEmitido] = useState<boolean>(Boolean(agendamento.laudoEmitido));
  const [valorPago, setValorPago] = useState<string>(
    String(
      agendamento.statusPagamento === 'pago' && agendamento.valorPago && agendamento.valorPago > 0
        ? agendamento.valorPago
        : agendamento.valor || 0
    )
  );
  const [formaPagamento, setFormaPagamento] = useState<string>(
    agendamento.formaPagamento || 'PIX'
  );
  const [dataPagamento, setDataPagamento] = useState<string>(
    agendamento.dataPagamento || hojeIso
  );
  const [observacaoPagamento, setObservacaoPagamento] = useState<string>(
    agendamento.observacaoPagamento || ''
  );
  const [salvando, setSalvando] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;

    const valorNumerico = statusPagamento === 'pago' ? (parseFloat(valorPago.replace(',', '.')) || 0) : 0;
    if (statusPagamento === 'pago' && valorNumerico <= 0) {
      alert('Informe um valor recebido maior que zero ou selecione Cortesia / Pendente.');
      return;
    }

    setSalvando(true);
    try {
      await onConfirmar({
        statusPagamento,
        formaPagamento: statusPagamento === 'pago' ? formaPagamento : '',
        valorPago: valorNumerico,
        dataPagamento: statusPagamento === 'pago' ? dataPagamento : undefined,
        observacaoPagamento: observacaoPagamento.trim(),
        ...(isInstrutor ? { resultadoLaudo, laudoEmitido } : {}),
      });
      onClose();
    } catch (err: any) {
      console.error('Erro ao salvar conclusão/pagamento:', err);
      alert(err?.message || 'Erro ao registrar fechamento do laudo.');
      setSalvando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className={`bg-brand-dark-2 border ${isInstrutor ? 'border-amber-500/30' : 'border-purple-500/30'} w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto`}
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 border-b border-brand-dark-5 flex justify-between items-center bg-brand-dark-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={20} className="text-emerald-400" />
            <div>
              <h2 className="text-white font-bold text-base leading-tight">
                {modoApenasPagamento
                  ? 'Registrar / Editar Pagamento'
                  : isInstrutor
                    ? 'Concluir Laudo de Tiro'
                    : 'Concluir Laudo Psicológico'}
              </h2>
              <p className="text-[11px] text-gray-400 truncate max-w-[270px]">
                {agendamento.clienteNome}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors p-1"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-brand-dark-3/70 border border-brand-dark-5 rounded-xl p-3 text-xs text-gray-300 space-y-1">
            <div className="flex justify-between">
              <span className="text-gray-500">Data / Horário:</span>
              <strong className="text-white">
                {agendamento.data.split('-').reverse().join('/')} às {agendamento.horario}
              </strong>
            </div>
            {agendamento.despachante && (
              <div className="flex justify-between">
                <span className="text-gray-500">Despachante:</span>
                <strong className={`${isInstrutor ? 'text-amber-300' : 'text-purple-300'} uppercase`}>{agendamento.despachante}</strong>
              </div>
            )}
            {isInstrutor && agendamento.arma && (
              <div className="flex justify-between gap-2">
                <span className="text-gray-500 shrink-0">Espécie(s):</span>
                <strong className="text-white uppercase text-right">{agendamento.arma}</strong>
              </div>
            )}
            {isInstrutor && agendamento.local && (
              <div className="flex justify-between gap-2">
                <span className="text-gray-500 shrink-0">Clube / Estande:</span>
                <strong className="text-gray-200 uppercase text-right">{agendamento.local}</strong>
              </div>
            )}
            {isInstrutor && Number(agendamento.taxaPista || 0) > 0 && (
              <div className="flex justify-between gap-2 text-amber-300">
                <span>Taxa de Pista ({agendamento.taxaPistaRepasse !== false ? 'repasse clube' : 'direto no clube'}):</span>
                <strong>R$ {Number(agendamento.taxaPista).toFixed(2).replace('.', ',')}</strong>
              </div>
            )}
          </div>

          {isInstrutor && (
            <div className="space-y-3 p-3 rounded-xl bg-brand-dark-3/50 border border-amber-500/20">
              <div>
                <label className="label text-xs text-amber-300">Resultado Técnico da Avaliação</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setResultadoLaudo('apto')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all flex items-center justify-center gap-1 ${
                      resultadoLaudo === 'apto'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                    }`}
                  >
                    <ShieldCheck size={13} /> Apto
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultadoLaudo('inapto')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all flex items-center justify-center gap-1 ${
                      resultadoLaudo === 'inapto'
                        ? 'bg-red-500/20 text-red-300 border-red-500/50'
                        : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                    }`}
                  >
                    <AlertTriangle size={13} /> Inapto
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultadoLaudo('pendente')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all text-center ${
                      resultadoLaudo === 'pendente'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                        : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                    }`}
                  >
                    Em Análise
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-brand-dark-2 border border-brand-dark-5 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-emerald-500 w-4 h-4"
                  checked={laudoEmitido}
                  onChange={e => setLaudoEmitido(e.target.checked)}
                />
                <span className="text-xs text-gray-200 flex items-center gap-1.5 font-medium">
                  <FileCheck2 size={14} className={laudoEmitido ? 'text-emerald-400' : 'text-gray-500'} />
                  Laudo emitido / enviado (PF / Despachante)
                </span>
              </label>
            </div>
          )}

          <div>
            <label className="label text-xs">Situação do Pagamento</label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'pago', label: 'Pago', activeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' },
                { id: 'pendente', label: 'A Receber', activeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/50' },
                { id: 'cortesia', label: 'Cortesia / Reteste', activeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/50' },
              ] as const).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusPagamento(opt.id)}
                  className={`py-2.5 px-2 rounded-xl text-[11px] font-bold border transition-all text-center ${
                    statusPagamento === opt.id
                      ? opt.activeClass
                      : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {statusPagamento === 'pago' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label label-required">Valor Recebido (R$)</label>
                  <div className="relative">
                    <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input pl-9"
                      value={valorPago}
                      onChange={e => setValorPago(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="label label-required">Data do Pagamento</label>
                  <div className="relative">
                    <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type="date"
                      className="input pl-9"
                      value={dataPagamento}
                      onChange={e => setDataPagamento(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="label label-required">Forma de Pagamento</label>
                <div className="relative">
                  <CreditCard size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <select
                    className="input pl-9 bg-brand-dark-3"
                    value={formaPagamento}
                    onChange={e => setFormaPagamento(e.target.value)}
                  >
                    {FORMAS_PAGAMENTO_PSICO.map(fp => (
                      <option key={fp} value={fp}>{fp}</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="label">Observação (Opcional)</label>
            <div className="relative">
              <FileText size={14} className="absolute left-3 top-3 text-gray-500" />
              <input
                type="text"
                className="input pl-9"
                placeholder="Ex: Reteste, acerto mensal com despachante..."
                value={observacaoPagamento}
                onChange={e => setObservacaoPagamento(e.target.value)}
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost flex-1"
              disabled={salvando}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className="btn-primary flex-1 bg-emerald-600 hover:bg-emerald-500"
            >
              <CheckCircle2 size={16} />
              {salvando ? 'Salvando...' : modoApenasPagamento ? 'Salvar Pagamento' : 'Concluir Laudo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
