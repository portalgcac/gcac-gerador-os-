import React, { createContext, useContext, useCallback, useState, useEffect } from 'react';
import { Agendamento, TipoAgendamento, StatusPagamentoAgendamento, ResultadoLaudoTiro, TipoAtendimentoTiro, LocalLaudo, ProfissionalLaudo } from '../types';
import { supabase } from '../db/supabase';
import { useAuth } from './AuthContext';
import { useNotificacoesSistema } from './NotificacoesSistemaContext';

interface AgendamentosContextType {
  agendamentos: Agendamento[];
  estaCarregando: boolean;
  criarAgendamento: (dados: Omit<Agendamento, 'id' | 'confirmado' | 'criadoEm'>) => Promise<string>;
  atualizarAgendamento: (id: string, dados: Partial<Agendamento>) => Promise<void>;
  deletarAgendamento: (id: string) => Promise<void>;
  confirmarAgendamento: (id: string, confirmado: boolean) => Promise<void>;
  confirmarAgendamentoColaborador: (id: string, confirmado: boolean) => Promise<void>;
  finalizarLaudo: (id: string, dadosPagamento?: {
    statusPagamento: StatusPagamentoAgendamento;
    formaPagamento: string;
    valorPago: number;
    dataPagamento?: string;
    observacaoPagamento?: string;
    resultadoLaudo?: ResultadoLaudoTiro;
    laudoEmitido?: boolean;
  }) => Promise<void>;
  marcarNaoCompareceu: (id: string, motivo?: string) => Promise<void>;
  alternarLaudoEmitido: (id: string, emitido: boolean) => Promise<void>;
  alternarAgendadoDpaBase: (id: string, agendado: boolean) => Promise<void>;
  atualizarResultadoLaudo: (id: string, resultado: ResultadoLaudoTiro) => Promise<void>;
  registrarPagamentoAgendamento: (id: string, dadosPagamento: {
    statusPagamento: StatusPagamentoAgendamento;
    formaPagamento: string;
    valorPago: number;
    dataPagamento?: string;
    observacaoPagamento?: string;
    resultadoLaudo?: ResultadoLaudoTiro;
    laudoEmitido?: boolean;
  }) => Promise<void>;
  buscarAgendamentoPorCPF: (cpf: string, tipo?: TipoAgendamento) => Agendamento | undefined;

  // Locais
  locais: LocalLaudo[];
  carregarLocais: () => Promise<void>;
  criarLocal: (dados: Omit<LocalLaudo, 'id' | 'empresaId' | 'criadoEm'>) => Promise<string>;
  atualizarLocal: (id: string, dados: Partial<LocalLaudo>) => Promise<void>;
  deletarLocal: (id: string) => Promise<void>;

  // Profissionais
  profissionais: ProfissionalLaudo[];
  carregarProfissionais: () => Promise<void>;
  criarProfissional: (dados: Omit<ProfissionalLaudo, 'id' | 'empresaId' | 'criadoEm'>) => Promise<string>;
  atualizarProfissional: (id: string, dados: Partial<ProfissionalLaudo>) => Promise<void>;
  deletarProfissional: (id: string) => Promise<void>;
}

const AgendamentosContext = createContext<AgendamentosContextType | null>(null);

const mapFromDB = (row: any): Agendamento => ({
  id: row.id,
  tipo: row.tipo as TipoAgendamento,
  clienteNome: row.cliente_nome,
  clienteCPF: row.cliente_cpf,
  clienteContato: row.cliente_contato,
  clienteEndereco: row.cliente_endereco,
  arma: row.arma,
  data: row.data,
  horario: row.horario,
  local: row.local,
  profissional: row.profissional,
  valor: parseFloat(row.valor),
  dataPsicologico: row.data_psicologico || undefined,
  horarioPsicologico: row.horario_psicologico || undefined,
  confirmado: row.confirmado,
  confirmadoColaborador: row.confirmado_instrutor,
  despachante: row.despachante || '',
  usuarioId: row.usuario_id,
  status: row.status || 'pendente',
  statusPagamento: (row.status_pagamento || 'pendente') as StatusPagamentoAgendamento,
  formaPagamento: row.forma_pagamento || '',
  valorPago: row.valor_pago != null ? parseFloat(row.valor_pago) : 0,
  dataPagamento: row.data_pagamento || undefined,
  observacaoPagamento: row.observacao_pagamento || '',
  concluidoEm: row.concluido_em || undefined,
  taxaPista: row.taxa_pista != null ? parseFloat(row.taxa_pista) : 0,
  taxaPistaRepasse: row.taxa_pista_repasse !== undefined && row.taxa_pista_repasse !== null ? Boolean(row.taxa_pista_repasse) : true,
  tipoAtendimento: (row.tipo_atendimento || 'laudo_pf') as TipoAtendimentoTiro,
  resultadoLaudo: (row.resultado_laudo || 'pendente') as ResultadoLaudoTiro,
  laudoEmitido: Boolean(row.laudo_emitido),
  laudoEmitidoEm: row.laudo_emitido_em || undefined,
  agendadoDpaBase: Boolean(row.agendado_dpa_base),
  agendadoDpaBaseEm: row.agendado_dpa_base_em || undefined,
  criadoEm: row.criado_em,
});

const mapToDB = (dados: any) => {
  const payload: any = {};
  if (dados.tipo !== undefined) payload.tipo = dados.tipo;
  if (dados.clienteNome !== undefined) payload.cliente_nome = String(dados.clienteNome).toUpperCase();
  if (dados.clienteCPF !== undefined) payload.cliente_cpf = dados.clienteCPF;
  if (dados.clienteContato !== undefined) payload.cliente_contato = dados.clienteContato;
  if (dados.clienteEndereco !== undefined) payload.cliente_endereco = dados.clienteEndereco;
  if (dados.arma !== undefined) payload.arma = dados.arma;
  if (dados.data !== undefined) payload.data = dados.data;
  if (dados.horario !== undefined) payload.horario = dados.horario;
  if (dados.local !== undefined) payload.local = dados.local;
  if (dados.profissional !== undefined) payload.profissional = dados.profissional;
  if (dados.valor !== undefined) payload.valor = dados.valor;
  if (dados.dataPsicologico !== undefined) payload.data_psicologico = dados.dataPsicologico || null;
  if (dados.horarioPsicologico !== undefined) payload.horario_psicologico = dados.horarioPsicologico || null;
  if (dados.confirmado !== undefined) payload.confirmado = dados.confirmado;
  if (dados.confirmadoColaborador !== undefined) payload.confirmado_instrutor = dados.confirmadoColaborador;
  if (dados.despachante !== undefined) payload.despachante = dados.despachante;
  if (dados.usuarioId !== undefined) payload.usuario_id = dados.usuarioId;
  if (dados.status !== undefined) payload.status = dados.status;
  if (dados.statusPagamento !== undefined) payload.status_pagamento = dados.statusPagamento;
  if (dados.formaPagamento !== undefined) payload.forma_pagamento = dados.formaPagamento;
  if (dados.valorPago !== undefined) payload.valor_pago = Number(dados.valorPago) || 0;
  if (dados.dataPagamento !== undefined) payload.data_pagamento = dados.dataPagamento || null;
  if (dados.observacaoPagamento !== undefined) payload.observacao_pagamento = dados.observacaoPagamento;
  if (dados.concluidoEm !== undefined) payload.concluido_em = dados.concluidoEm || null;
  if (dados.taxaPista !== undefined) payload.taxa_pista = Number(dados.taxaPista) || 0;
  if (dados.taxaPistaRepasse !== undefined) payload.taxa_pista_repasse = Boolean(dados.taxaPistaRepasse);
  if (dados.tipoAtendimento !== undefined) payload.tipo_atendimento = dados.tipoAtendimento;
  if (dados.resultadoLaudo !== undefined) payload.resultado_laudo = dados.resultadoLaudo;
  if (dados.laudoEmitido !== undefined) payload.laudo_emitido = Boolean(dados.laudoEmitido);
  if (dados.laudoEmitidoEm !== undefined) payload.laudo_emitido_em = dados.laudoEmitidoEm || null;
  if (dados.agendadoDpaBase !== undefined) {
    payload.agendado_dpa_base = Boolean(dados.agendadoDpaBase);
    if (dados.agendadoDpaBaseEm === undefined) {
      payload.agendado_dpa_base_em = dados.agendadoDpaBase ? new Date().toISOString() : null;
    }
  }
  if (dados.agendadoDpaBaseEm !== undefined) payload.agendado_dpa_base_em = dados.agendadoDpaBaseEm || null;
  return payload;
};

// Mapeadores Locais
const mapLocalFromDB = (row: any): LocalLaudo => ({
  id: row.id,
  empresaId: row.empresa_id,
  nome: row.nome,
  taxaPistaDia: row.taxa_pista_dia != null ? Number(row.taxa_pista_dia) : 0,
  ativo: row.ativo,
  criadoEm: row.criado_em,
});

const mapLocalToDB = (dados: Partial<LocalLaudo>) => {
  const payload: any = {};
  if (dados.nome !== undefined) payload.nome = String(dados.nome).toUpperCase();
  if (dados.taxaPistaDia !== undefined) payload.taxa_pista_dia = Number(dados.taxaPistaDia) || 0;
  if (dados.ativo !== undefined) payload.ativo = dados.ativo;
  return payload;
};

// Mapeadores Profissionais
const mapProfissionalFromDB = (row: any): ProfissionalLaudo => ({
  id: row.id,
  empresaId: row.empresa_id,
  nome: row.nome,
  tipo: row.tipo as 'Tiro' | 'Psicológico',
  locaisIds: row.locais_ids || [],
  valorLaudo: row.valor_laudo != null ? Number(row.valor_laudo) : 0,
  ativo: row.ativo,
  criadoEm: row.criado_em,
});

const mapProfissionalToDB = (dados: Partial<ProfissionalLaudo>) => {
  const payload: any = {};
  if (dados.nome !== undefined) payload.nome = String(dados.nome).toUpperCase();
  if (dados.tipo !== undefined) payload.tipo = dados.tipo;
  if (dados.locaisIds !== undefined) payload.locais_ids = dados.locaisIds;
  if (dados.valorLaudo !== undefined) payload.valor_laudo = Number(dados.valorLaudo) || 0;
  if (dados.ativo !== undefined) payload.ativo = dados.ativo;
  return payload;
};

export function AgendamentosProvider({ children }: { children: React.ReactNode }) {
  const { usuario, estaAutenticado } = useAuth();
  const { enviarNotificacao } = useNotificacoesSistema();
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [locais, setLocais] = useState<LocalLaudo[]>([]);
  const [profissionais, setProfissionais] = useState<ProfissionalLaudo[]>([]);
  const [estaCarregando, setEstaCarregando] = useState(true);

  // ─── Métodos de Agendamentos ─────────────────────────────────────────────

  const carregarAgendamentos = useCallback(async () => {
    if (!estaAutenticado || !usuario?.empresaId) {
      setAgendamentos([]);
      setEstaCarregando(false);
      return;
    }
    
    setEstaCarregando(true);
    let query = supabase
      .from('agendamentos')
      .select('*')
      .eq('empresa_id', usuario.empresaId)
      .order('data', { ascending: false });
    
    if (usuario?.role === 'colaborador') {
      query = query.eq('usuario_id', usuario.id);
    }
    
    const { data, error } = await query;
    
    if (!error && data) {
      setAgendamentos(data.map(mapFromDB));
    }
    setEstaCarregando(false);
  }, [estaAutenticado, usuario]);

  // ─── Métodos de Locais ───────────────────────────────────────────────────

  const carregarLocais = useCallback(async () => {
    if (!estaAutenticado || !usuario?.empresaId) {
      setLocais([]);
      return;
    }
    const { data, error } = await supabase
      .from('locais_laudos')
      .select('*')
      .eq('empresa_id', usuario.empresaId)
      .order('nome', { ascending: true });
    if (!error && data) {
      setLocais(data.map(mapLocalFromDB));
    }
  }, [estaAutenticado, usuario]);

  // ─── Métodos de Profissionais ────────────────────────────────────────────

  const carregarProfissionais = useCallback(async () => {
    if (!estaAutenticado || !usuario?.empresaId) {
      setProfissionais([]);
      return;
    }
    const { data, error } = await supabase
      .from('profissionais_laudos')
      .select('*')
      .eq('empresa_id', usuario.empresaId)
      .order('nome', { ascending: true });
    if (!error && data) {
      setProfissionais(data.map(mapProfissionalFromDB));
    }
  }, [estaAutenticado, usuario]);

  // Effects iniciais
  useEffect(() => {
    carregarAgendamentos();
    carregarLocais();
    carregarProfissionais();
  }, [carregarAgendamentos, carregarLocais, carregarProfissionais]);

  const criarAgendamento = useCallback(async (
    dados: Omit<Agendamento, 'id' | 'confirmado' | 'criadoEm'>
  ): Promise<string> => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const payload = {
      ...mapToDB(dados),
      usuario_id: usuario?.id,
      status: 'pendente',
      confirmado: false,
      empresa_id: usuario.empresaId
    };

    let { data, error } = await supabase
      .from('agendamentos')
      .insert([payload])
      .select()
      .single();

    if (error && (error.message?.includes('column') || error.code === '42703')) {
      const fallbackPayload = { ...payload };
      delete fallbackPayload.taxa_pista;
      delete fallbackPayload.taxa_pista_repasse;
      delete fallbackPayload.tipo_atendimento;
      delete fallbackPayload.resultado_laudo;
      delete fallbackPayload.laudo_emitido;
      delete fallbackPayload.laudo_emitido_em;
      delete fallbackPayload.agendado_dpa_base;
      delete fallbackPayload.agendado_dpa_base_em;
      const retry = await supabase
        .from('agendamentos')
        .insert([fallbackPayload])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error('Erro Supabase ao criar agendamento:', error);
      throw error;
    }
    
    if (!data) throw new Error('Falha ao criar agendamento: nenhum dado retornado');
    
    if (usuario?.role === 'colaborador') {
      enviarNotificacao({
        titulo: 'Novo Agendamento por Colaborador',
        mensagem: `${usuario.nome} agendou um laudo para ${dados.clienteNome} no dia ${dados.data.split('-').reverse().join('/')}.`,
        tipo: 'sucesso'
      }).then();
    }

    await carregarAgendamentos();
    return data.id;
  }, [carregarAgendamentos, usuario, enviarNotificacao]);

  const atualizarAgendamento = useCallback(async (id: string, dados: Partial<Agendamento>) => {
    const payload = mapToDB(dados);
    let { error } = await supabase
      .from('agendamentos')
      .update(payload)
      .eq('id', id);

    if (error && (error.message?.includes('column') || error.code === '42703')) {
      const fallbackPayload = { ...payload };
      delete fallbackPayload.taxa_pista;
      delete fallbackPayload.taxa_pista_repasse;
      delete fallbackPayload.tipo_atendimento;
      delete fallbackPayload.resultado_laudo;
      delete fallbackPayload.laudo_emitido;
      delete fallbackPayload.laudo_emitido_em;
      delete fallbackPayload.agendado_dpa_base;
      delete fallbackPayload.agendado_dpa_base_em;
      const retry = await supabase
        .from('agendamentos')
        .update(fallbackPayload)
        .eq('id', id);
      error = retry.error;
    }

    if (error) throw error;

    if (usuario?.role === 'colaborador') {
      enviarNotificacao({
        titulo: 'Agendamento Atualizado',
        mensagem: `${usuario?.nome || 'Um colaborador'} atualizou o agendamento de ${dados.clienteNome || 'um cliente'}.`,
        tipo: 'info'
      }).then();
    }

    await carregarAgendamentos();
  }, [carregarAgendamentos, usuario?.role, enviarNotificacao]);

  const deletarAgendamento = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('agendamentos')
      .delete()
      .eq('id', id);

    if (error) throw error;
    await carregarAgendamentos();
  }, [carregarAgendamentos]);

  const confirmarAgendamento = useCallback(async (id: string, confirmado: boolean) => {
    const { error } = await supabase
      .from('agendamentos')
      .update({ confirmado })
      .eq('id', id);

    if (error) throw error;
    await carregarAgendamentos();
  }, [carregarAgendamentos]);

  const confirmarAgendamentoColaborador = useCallback(async (id: string, confirmado: boolean) => {
    const { error } = await supabase
      .from('agendamentos')
      .update({ confirmado_instrutor: confirmado })
      .eq('id', id);

    if (error) throw error;
    await carregarAgendamentos();
  }, [carregarAgendamentos]);

  const finalizarLaudo = useCallback(async (
    id: string,
    dadosPagamento?: {
      statusPagamento: StatusPagamentoAgendamento;
      formaPagamento: string;
      valorPago: number;
      dataPagamento?: string;
      observacaoPagamento?: string;
      resultadoLaudo?: ResultadoLaudoTiro;
      laudoEmitido?: boolean;
    }
  ) => {
    const updatePayload: any = {
      status: 'realizado',
      concluido_em: new Date().toISOString()
    };

    if (dadosPagamento) {
      updatePayload.status_pagamento = dadosPagamento.statusPagamento;
      updatePayload.forma_pagamento = dadosPagamento.formaPagamento || '';
      updatePayload.valor_pago = dadosPagamento.statusPagamento === 'pago' ? (Number(dadosPagamento.valorPago) || 0) : 0;
      updatePayload.data_pagamento = dadosPagamento.statusPagamento === 'pago'
        ? (dadosPagamento.dataPagamento || new Date().toISOString().split('T')[0])
        : null;
      updatePayload.observacao_pagamento = dadosPagamento.observacaoPagamento || '';
      if (dadosPagamento.resultadoLaudo !== undefined) {
        updatePayload.resultado_laudo = dadosPagamento.resultadoLaudo;
      }
      if (dadosPagamento.laudoEmitido !== undefined) {
        updatePayload.laudo_emitido = Boolean(dadosPagamento.laudoEmitido);
        updatePayload.laudo_emitido_em = dadosPagamento.laudoEmitido ? new Date().toISOString() : null;
      }
    }

    const { error } = await supabase
      .from('agendamentos')
      .update(updatePayload)
      .eq('id', id);

    if (error) {
      // Fallback caso as colunas novas ainda não tenham sido migradas no Supabase
      if (error.message?.includes('column') || error.code === '42703') {
        const basePayload = { ...updatePayload };
        delete basePayload.resultado_laudo;
        delete basePayload.laudo_emitido;
        delete basePayload.laudo_emitido_em;
        const { error: retryErr } = await supabase
          .from('agendamentos')
          .update(basePayload)
          .eq('id', id);
        if (retryErr) {
          const { error: fallbackErr } = await supabase
            .from('agendamentos')
            .update({ status: 'realizado' })
            .eq('id', id);
          if (fallbackErr) throw fallbackErr;
        }
      } else {
        throw error;
      }
    }
    await carregarAgendamentos();
  }, [carregarAgendamentos]);

  const alternarLaudoEmitido = useCallback(async (id: string, emitido: boolean) => {
    const { error } = await supabase
      .from('agendamentos')
      .update({
        laudo_emitido: emitido,
        laudo_emitido_em: emitido ? new Date().toISOString() : null,
      })
      .eq('id', id);
    if (error) throw error;
    await carregarAgendamentos();
  }, [carregarAgendamentos]);

  const alternarAgendadoDpaBase = useCallback(async (id: string, agendado: boolean) => {
    const agora = agendado ? new Date().toISOString() : null;
    const { error } = await supabase
      .from('agendamentos')
      .update({
        agendado_dpa_base: agendado,
        agendado_dpa_base_em: agora,
      })
      .eq('id', id);
    if (error) throw error;
    setAgendamentos(prev =>
      prev.map(a =>
        a.id === id
          ? { ...a, agendadoDpaBase: agendado, agendadoDpaBaseEm: agora || undefined }
          : a
      )
    );
  }, []);

  const atualizarResultadoLaudo = useCallback(async (id: string, resultado: ResultadoLaudoTiro) => {
    const { error } = await supabase
      .from('agendamentos')
      .update({ resultado_laudo: resultado })
      .eq('id', id);
    if (error) throw error;
    await carregarAgendamentos();
  }, [carregarAgendamentos]);

  const marcarNaoCompareceu = useCallback(async (id: string, motivo?: string) => {
    const updatePayload: any = {
      status: 'nao_compareceu',
      status_pagamento: 'pendente',
      valor_pago: 0,
      forma_pagamento: '',
      data_pagamento: null,
      observacao_pagamento: motivo?.trim() || 'Candidato não compareceu',
      concluido_em: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('agendamentos')
      .update(updatePayload)
      .eq('id', id);

    if (error) {
      if (error.message?.includes('column') || error.code === '42703') {
        const { error: fallbackErr } = await supabase
          .from('agendamentos')
          .update({ status: 'nao_compareceu' })
          .eq('id', id);
        if (fallbackErr) throw fallbackErr;
      } else {
        throw error;
      }
    }
    await carregarAgendamentos();
  }, [carregarAgendamentos]);

  const registrarPagamentoAgendamento = useCallback(async (
    id: string,
    dadosPagamento: {
      statusPagamento: StatusPagamentoAgendamento;
      formaPagamento: string;
      valorPago: number;
      dataPagamento?: string;
      observacaoPagamento?: string;
      resultadoLaudo?: ResultadoLaudoTiro;
      laudoEmitido?: boolean;
    }
  ) => {
    const updatePayload: any = {
      status_pagamento: dadosPagamento.statusPagamento,
      forma_pagamento: dadosPagamento.formaPagamento || '',
      valor_pago: dadosPagamento.statusPagamento === 'pago' ? (Number(dadosPagamento.valorPago) || 0) : 0,
      data_pagamento: dadosPagamento.statusPagamento === 'pago'
        ? (dadosPagamento.dataPagamento || new Date().toISOString().split('T')[0])
        : null,
      observacao_pagamento: dadosPagamento.observacaoPagamento || ''
    };
    if (dadosPagamento.resultadoLaudo !== undefined) {
      updatePayload.resultado_laudo = dadosPagamento.resultadoLaudo;
    }
    if (dadosPagamento.laudoEmitido !== undefined) {
      updatePayload.laudo_emitido = Boolean(dadosPagamento.laudoEmitido);
      updatePayload.laudo_emitido_em = dadosPagamento.laudoEmitido ? new Date().toISOString() : null;
    }

    let { error } = await supabase
      .from('agendamentos')
      .update(updatePayload)
      .eq('id', id);

    if (error && (error.message?.includes('column') || error.code === '42703')) {
      const basePayload = { ...updatePayload };
      delete basePayload.resultado_laudo;
      delete basePayload.laudo_emitido;
      delete basePayload.laudo_emitido_em;
      const retry = await supabase
        .from('agendamentos')
        .update(basePayload)
        .eq('id', id);
      error = retry.error;
    }

    if (error) throw error;
    await carregarAgendamentos();
  }, [carregarAgendamentos]);

  const buscarAgendamentoPorCPF = useCallback((cpf: string, tipo?: TipoAgendamento) => {
    return agendamentos.find(a => 
      a.clienteCPF === cpf && (!tipo || a.tipo === tipo)
    );
  }, [agendamentos]);

  // CRUD Locais
  const criarLocal = useCallback(async (dados: Omit<LocalLaudo, 'id' | 'empresaId' | 'criadoEm'>): Promise<string> => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const { data, error } = await supabase
      .from('locais_laudos')
      .insert([{ ...mapLocalToDB(dados), empresa_id: usuario.empresaId }])
      .select()
      .single();
    if (error) throw error;
    await carregarLocais();
    return data.id;
  }, [carregarLocais, usuario]);

  const atualizarLocal = useCallback(async (id: string, dados: Partial<LocalLaudo>) => {
    const { error } = await supabase
      .from('locais_laudos')
      .update(mapLocalToDB(dados))
      .eq('id', id);
    if (error) throw error;
    await carregarLocais();
    await carregarProfissionais();
  }, [carregarLocais, carregarProfissionais]);

  const deletarLocal = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('locais_laudos')
      .delete()
      .eq('id', id);
    if (error) throw error;
    await carregarLocais();
    await carregarProfissionais();
  }, [carregarLocais, carregarProfissionais]);

  // CRUD Profissionais
  const criarProfissional = useCallback(async (dados: Omit<ProfissionalLaudo, 'id' | 'empresaId' | 'criadoEm'>): Promise<string> => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado');
    const { data, error } = await supabase
      .from('profissionais_laudos')
      .insert([{ ...mapProfissionalToDB(dados), empresa_id: usuario.empresaId }])
      .select()
      .single();
    if (error) throw error;
    await carregarProfissionais();
    return data.id;
  }, [carregarProfissionais, usuario]);

  const atualizarProfissional = useCallback(async (id: string, dados: Partial<ProfissionalLaudo>) => {
    const { error } = await supabase
      .from('profissionais_laudos')
      .update(mapProfissionalToDB(dados))
      .eq('id', id);
    if (error) throw error;
    await carregarProfissionais();
  }, [carregarProfissionais]);

  const deletarProfissional = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('profissionais_laudos')
      .delete()
      .eq('id', id);
    if (error) throw error;
    await carregarProfissionais();
  }, [carregarProfissionais]);

  return (
    <AgendamentosContext.Provider value={{
      agendamentos,
      estaCarregando,
      criarAgendamento,
      atualizarAgendamento,
      deletarAgendamento,
      confirmarAgendamento,
      confirmarAgendamentoColaborador,
      finalizarLaudo,
      marcarNaoCompareceu,
      alternarLaudoEmitido,
      alternarAgendadoDpaBase,
      atualizarResultadoLaudo,
      registrarPagamentoAgendamento,
      buscarAgendamentoPorCPF,
      
      // Locais
      locais,
      carregarLocais,
      criarLocal,
      atualizarLocal,
      deletarLocal,

      // Profissionais
      profissionais,
      carregarProfissionais,
      criarProfissional,
      atualizarProfissional,
      deletarProfissional
    }}>
      {children}
    </AgendamentosContext.Provider>
  );
}

export function useAgendamentos(): AgendamentosContextType {
  const ctx = useContext(AgendamentosContext);
  if (!ctx) throw new Error('useAgendamentos deve ser usado dentro de AgendamentosProvider');
  return ctx;
}
