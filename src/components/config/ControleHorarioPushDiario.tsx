import React, { useState, useEffect } from 'react';
import { Clock, Save, Loader2, Bell, BellOff } from 'lucide-react';
import { supabase } from '../../db/supabase';
import { useAuth } from '../../context/AuthContext';

export const HORARIOS_PUSH_DISPONIVEIS: string[] = [
  '07:00', '07:30',
  '08:00', '08:30',
  '09:00', '09:30',
  '10:00', '10:30',
  '11:00', '11:30',
  '12:00', '12:30',
  '13:00', '13:30',
  '14:00', '14:30',
  '15:00', '15:30',
  '16:00', '16:30',
  '17:00', '17:30',
  '18:00', '18:30',
  '19:00', '19:30',
  '20:00', '20:30',
  '21:00', '21:30',
  '22:00', '22:30',
];

const chaveLocal = (empresaId: string) => `gcac_push_diario_cfg_${empresaId}`;

export function lerPreferenciaPushLocal(
  empresaId: string | undefined,
  horarioPadrao: string
): { ativo: boolean; horario: string } {
  if (!empresaId) return { ativo: true, horario: horarioPadrao };
  try {
    const raw = localStorage.getItem(chaveLocal(empresaId));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ativo: parsed.ativo !== false,
        horario: parsed.horario || horarioPadrao,
      };
    }
  } catch {
    // ignore
  }
  return { ativo: true, horario: horarioPadrao };
}

interface Props {
  horarioPadrao: string;
  accent?: 'purple' | 'amber' | 'blue';
  descricaoAtivo: string;
  onNotificar?: (tipo: 'sucesso' | 'erro' | 'info', msg: string) => void;
  onAlterado?: (ativo: boolean, horario: string) => void;
}

export function ControleHorarioPushDiario({
  horarioPadrao,
  accent = 'blue',
  descricaoAtivo,
  onNotificar,
  onAlterado,
}: Props) {
  const { usuario, refreshUsuario } = useAuth();
  const empresaId = usuario?.empresaId;

  const inicialLocal = lerPreferenciaPushLocal(empresaId, horarioPadrao);
  const ativoInicial =
    usuario?.dadosEmpresa?.pushDiarioAtivo !== undefined
      ? usuario.dadosEmpresa.pushDiarioAtivo
      : inicialLocal.ativo;
  const horarioInicial =
    usuario?.dadosEmpresa?.pushDiarioHorario || inicialLocal.horario || horarioPadrao;

  const [ativo, setAtivo] = useState<boolean>(ativoInicial);
  const [horario, setHorario] = useState<string>(horarioInicial);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const loc = lerPreferenciaPushLocal(empresaId, horarioPadrao);
    const novoAtivo =
      usuario?.dadosEmpresa?.pushDiarioAtivo !== undefined
        ? usuario.dadosEmpresa.pushDiarioAtivo
        : loc.ativo;
    const novoHorario =
      usuario?.dadosEmpresa?.pushDiarioHorario || loc.horario || horarioPadrao;
    setAtivo(novoAtivo);
    setHorario(novoHorario);
    onAlterado?.(novoAtivo, novoHorario);
  }, [
    empresaId,
    horarioPadrao,
    usuario?.dadosEmpresa?.pushDiarioAtivo,
    usuario?.dadosEmpresa?.pushDiarioHorario,
  ]);

  const estilos = {
    purple: {
      toggleOn: 'bg-purple-600',
      borda: 'border-purple-500/25 bg-purple-500/5',
      icone: 'text-purple-400',
      botao: 'bg-purple-600 hover:bg-purple-500 text-white',
    },
    amber: {
      toggleOn: 'bg-amber-600',
      borda: 'border-amber-500/25 bg-amber-500/5',
      icone: 'text-amber-400',
      botao: 'bg-amber-600 hover:bg-amber-500 text-white',
    },
    blue: {
      toggleOn: 'bg-brand-blue',
      borda: 'border-brand-blue/25 bg-brand-blue/5',
      icone: 'text-brand-blue',
      botao: 'bg-brand-blue hover:bg-brand-blue-dark text-white',
    },
  }[accent];

  const handleSalvar = async (novoAtivo: boolean, novoHorario: string) => {
    if (!empresaId) return;
    setSalvando(true);
    try {
      localStorage.setItem(
        chaveLocal(empresaId),
        JSON.stringify({ ativo: novoAtivo, horario: novoHorario })
      );

      const { error } = await supabase
        .from('empresas')
        .update({
          push_diario_ativo: novoAtivo,
          push_diario_horario: novoHorario,
        })
        .eq('id', empresaId);

      if (error) {
        const msg = String(error.message || '').toLowerCase();
        if (error.code === '42703' || error.code === 'PGRST204' || msg.includes('push_diario')) {
          onNotificar?.(
            'info',
            'Preferência salva neste dispositivo. Execute a migração 20261228_push_horario_personalizado.sql no Supabase para sincronizar no servidor.'
          );
        } else {
          throw error;
        }
      } else {
        await refreshUsuario();
        onNotificar?.(
          'sucesso',
          novoAtivo
            ? `Lembrete diário programado para às ${novoHorario} (horário de Brasília)!`
            : 'Lembrete diário automático desativado para esta conta.'
        );
      }
      onAlterado?.(novoAtivo, novoHorario);
    } catch (err: any) {
      console.error('[ControleHorarioPushDiario] Erro ao salvar:', err);
      onNotificar?.('erro', err?.message || 'Não foi possível salvar a preferência de horário.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className={`rounded-xl border p-3.5 space-y-3 ${estilos.borda}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {ativo ? (
            <Bell size={15} className={`${estilos.icone} shrink-0`} />
          ) : (
            <BellOff size={15} className="text-gray-500 shrink-0" />
          )}
          <div>
            <p className="text-xs font-bold text-white">
              Agendamento do Lembrete Diário
            </p>
            <p className="text-[11px] text-gray-400">
              {ativo
                ? `${descricaoAtivo} às ${horario} (Brasília).`
                : 'Lembrete diário automático pausado — você não receberá disparos automáticos.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={ativo}
          disabled={salvando}
          onClick={() => {
            const proximo = !ativo;
            setAtivo(proximo);
            void handleSalvar(proximo, horario);
          }}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 focus:outline-none disabled:opacity-50 ${
            ativo ? estilos.toggleOn : 'bg-gray-700'
          }`}
          title={ativo ? 'Desativar lembrete diário' : 'Ativar lembrete diário'}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 mt-0.5 ${
              ativo ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>

      {ativo && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
          <div className="flex items-center gap-2 flex-1 min-w-[180px]">
            <Clock size={14} className={`${estilos.icone} shrink-0`} />
            <label className="text-xs text-gray-300 font-medium whitespace-nowrap">
              Horário:
            </label>
            <select
              value={horario}
              disabled={salvando}
              onChange={(e) => setHorario(e.target.value)}
              className="input py-1.5 px-2.5 text-xs font-bold w-32"
            >
              {HORARIOS_PUSH_DISPONIVEIS.map((h) => (
                <option key={h} value={h} className="bg-brand-dark-2 text-white">
                  {h}h
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={salvando}
            onClick={() => handleSalvar(ativo, horario)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 ${estilos.botao}`}
          >
            {salvando ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            {salvando ? 'Salvando...' : 'Salvar Horário'}
          </button>
        </div>
      )}
    </div>
  );
}
