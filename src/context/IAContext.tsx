// src/context/IAContext.tsx
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../db/supabase';
import { useAuth } from './AuthContext';
import { ConfiguracaoIA, PadraoTreinamentoIA, ConversaHistoricoIA } from '../types';

interface IAContextType {
  configuracao: ConfiguracaoIA | null;
  carregandoConfig: boolean;
  salvarConfiguracao: (dados: Partial<ConfiguracaoIA>) => Promise<void>;
  padroes: PadraoTreinamentoIA[];
  carregandoPadroes: boolean;
  carregarPadroes: () => Promise<void>;
  salvarPadrao: (dados: Partial<PadraoTreinamentoIA>) => Promise<void>;
  deletarPadrao: (id: string) => Promise<void>;
  alternarAprovacaoPadrao: (id: string, aprovado: boolean) => Promise<void>;
  historicoConversas: ConversaHistoricoIA[];
  carregandoHistorico: boolean;
  carregarHistorico: (telefone?: string) => Promise<void>;
  salvarMensagemHistorico: (dados: Partial<ConversaHistoricoIA>) => Promise<void>;
}

const IAContext = createContext<IAContextType | null>(null);

const CONFIG_PADRAO: Omit<ConfiguracaoIA, 'id' | 'empresaId'> = {
  geminiApiKey: '',
  modeloGemini: 'gemini-3.8-flash',
  temperatura: 0.7,
  whatsappStatus: 'desconectado',
  whatsappInstancia: '',
  whatsappApiUrl: '',
  whatsappApiKey: '',
  modoOperacao: 'copiloto',
  tomDeVoz: 'Profissional, prestativo e especializado em legislação CAC e despachante bélico',
  regrasNegocio: `1. Nunca garantir prazos finais de deferimento do Exército ou Polícia Federal; informar sempre prazo médio estimado.
2. Nunca conceder descontos em taxas GRU do governo ou repasses obrigatórios.
3. Solicitar fotos nítidas e legíveis dos documentos com boa iluminação.
4. Ao falar sobre renovação de CR, lembrar da habitualidade e comprovação de endereço dos últimos 5 anos.`,
  horarioInicio: '08:00',
  horarioFim: '18:00',
  diasAtendimento: ['seg', 'ter', 'qua', 'qui', 'sex'],
  mensagemForaExpediente: 'Olá! Nosso horário de atendimento é de segunda a sexta, das 08h às 18h. Sua mensagem já está registrada e responderemos logo no início do próximo expediente!'
};

export const IAProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { usuario } = useAuth();
  const [configuracao, setConfiguracao] = useState<ConfiguracaoIA | null>(null);
  const [carregandoConfig, setCarregandoConfig] = useState(true);

  const [padroes, setPadroes] = useState<PadraoTreinamentoIA[]>([]);
  const [carregandoPadroes, setCarregandoPadroes] = useState(true);

  const [historicoConversas, setHistoricoConversas] = useState<ConversaHistoricoIA[]>([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);

  // Carregar Configuração da Empresa
  const carregarConfiguracao = useCallback(async () => {
    if (!usuario?.empresaId) {
      setCarregandoConfig(false);
      return;
    }

    try {
      setCarregandoConfig(true);
      const { data, error } = await supabase
        .from('ia_configuracoes')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        // Se a tabela ainda não foi criada no Supabase (antes do migration rodar), usa fallback local
        console.warn('Aviso ao buscar ia_configuracoes no Supabase:', error.message);
        const salvoLocal = localStorage.getItem(`gcac_ia_config_${usuario.empresaId}`);
        if (salvoLocal) {
          setConfiguracao(JSON.parse(salvoLocal));
        } else {
          setConfiguracao({ ...CONFIG_PADRAO, empresaId: usuario.empresaId });
        }
        return;
      }

      if (data) {
        const config: ConfiguracaoIA = {
          id: data.id,
          empresaId: data.empresa_id,
          geminiApiKey: data.gemini_api_key || '',
          modeloGemini: (data.modelo_gemini === 'gemini-1.5-flash' || data.modelo_gemini === 'gemini-2.0-flash') 
            ? 'gemini-3.8-flash' 
            : (data.modelo_gemini || 'gemini-3.8-flash'),
          temperatura: Number(data.temperatura) || 0.7,
          whatsappStatus: data.whatsapp_status || 'desconectado',
          whatsappInstancia: data.whatsapp_instancia || '',
          whatsappApiUrl: data.whatsapp_api_url || '',
          whatsappApiKey: data.whatsapp_api_key || '',
          modoOperacao: data.modo_operacao || 'copiloto',
          tomDeVoz: data.tom_de_voz || CONFIG_PADRAO.tomDeVoz,
          regrasNegocio: data.regras_negocio || CONFIG_PADRAO.regrasNegocio,
          horarioInicio: data.horario_inicio || '08:00',
          horarioFim: data.horario_fim || '18:00',
          diasAtendimento: data.dias_atendimento || CONFIG_PADRAO.diasAtendimento,
          mensagemForaExpediente: data.mensagem_fora_expediente || CONFIG_PADRAO.mensagemForaExpediente,
          criadoEm: data.criado_em,
          atualizadoEm: data.atualizado_em
        };
        setConfiguracao(config);
        localStorage.setItem(`gcac_ia_config_${usuario.empresaId}`, JSON.stringify(config));
      } else {
        // Criar registro padrão se não existir
        const novaConfig: ConfiguracaoIA = {
          ...CONFIG_PADRAO,
          empresaId: usuario.empresaId
        };
        setConfiguracao(novaConfig);
      }
    } catch (err) {
      console.error('Erro ao carregar configurações de IA:', err);
    } finally {
      setCarregandoConfig(false);
    }
  }, [usuario?.empresaId]);

  // Salvar Configurações
  const salvarConfiguracao = useCallback(async (dados: Partial<ConfiguracaoIA>) => {
    if (!usuario?.empresaId) throw new Error('Usuário não autenticado.');

    const payloadDB: Record<string, any> = {
      empresa_id: usuario.empresaId,
      atualizado_em: new Date().toISOString()
    };

    if (dados.geminiApiKey !== undefined) payloadDB.gemini_api_key = dados.geminiApiKey;
    if (dados.modeloGemini !== undefined) payloadDB.modelo_gemini = dados.modeloGemini;
    if (dados.temperatura !== undefined) payloadDB.temperatura = dados.temperatura;
    if (dados.whatsappStatus !== undefined) payloadDB.whatsapp_status = dados.whatsappStatus;
    if (dados.whatsappInstancia !== undefined) payloadDB.whatsapp_instancia = dados.whatsappInstancia;
    if (dados.whatsappApiUrl !== undefined) payloadDB.whatsapp_api_url = dados.whatsappApiUrl;
    if (dados.whatsappApiKey !== undefined) payloadDB.whatsapp_api_key = dados.whatsappApiKey;
    if (dados.modoOperacao !== undefined) payloadDB.modo_operacao = dados.modoOperacao;
    if (dados.tomDeVoz !== undefined) payloadDB.tom_de_voz = dados.tomDeVoz;
    if (dados.regrasNegocio !== undefined) payloadDB.regras_negocio = dados.regrasNegocio;
    if (dados.horarioInicio !== undefined) payloadDB.horario_inicio = dados.horarioInicio;
    if (dados.horarioFim !== undefined) payloadDB.horario_fim = dados.horarioFim;
    if (dados.diasAtendimento !== undefined) payloadDB.dias_atendimento = dados.diasAtendimento;
    if (dados.mensagemForaExpediente !== undefined) payloadDB.mensagem_fora_expediente = dados.mensagemForaExpediente;

    try {
      const { data, error } = await supabase
        .from('ia_configuracoes')
        .upsert(payloadDB, { onConflict: 'empresa_id' })
        .select()
        .single();

      if (error) {
        console.warn('Fallback para salvamento local de ia_configuracoes:', error.message);
      }

      const empId = usuario.empresaId;
      setConfiguracao(prev => {
        const updated: ConfiguracaoIA = {
          ...(prev || { ...CONFIG_PADRAO, empresaId: empId }),
          ...dados,
          empresaId: empId,
          modeloGemini: dados.modeloGemini || prev?.modeloGemini || CONFIG_PADRAO.modeloGemini,
          temperatura: dados.temperatura ?? prev?.temperatura ?? CONFIG_PADRAO.temperatura,
          whatsappStatus: dados.whatsappStatus || prev?.whatsappStatus || CONFIG_PADRAO.whatsappStatus,
          modoOperacao: dados.modoOperacao || prev?.modoOperacao || CONFIG_PADRAO.modoOperacao,
          tomDeVoz: dados.tomDeVoz || prev?.tomDeVoz || CONFIG_PADRAO.tomDeVoz,
          regrasNegocio: dados.regrasNegocio || prev?.regrasNegocio || CONFIG_PADRAO.regrasNegocio,
          horarioInicio: dados.horarioInicio || prev?.horarioInicio || CONFIG_PADRAO.horarioInicio,
          horarioFim: dados.horarioFim || prev?.horarioFim || CONFIG_PADRAO.horarioFim,
          diasAtendimento: dados.diasAtendimento || prev?.diasAtendimento || CONFIG_PADRAO.diasAtendimento,
          mensagemForaExpediente: dados.mensagemForaExpediente || prev?.mensagemForaExpediente || CONFIG_PADRAO.mensagemForaExpediente,
          id: data?.id || prev?.id
        };
        localStorage.setItem(`gcac_ia_config_${empId}`, JSON.stringify(updated));
        return updated;
      });
    } catch (err) {
      console.error('Erro ao salvar configuração da IA:', err);
      // Fallback local garantido
      const empId = usuario.empresaId;
      setConfiguracao(prev => {
        const updated: ConfiguracaoIA = {
          ...(prev || { ...CONFIG_PADRAO, empresaId: empId }),
          ...dados,
          empresaId: empId,
          modeloGemini: dados.modeloGemini || prev?.modeloGemini || CONFIG_PADRAO.modeloGemini,
          temperatura: dados.temperatura ?? prev?.temperatura ?? CONFIG_PADRAO.temperatura,
          whatsappStatus: dados.whatsappStatus || prev?.whatsappStatus || CONFIG_PADRAO.whatsappStatus,
          modoOperacao: dados.modoOperacao || prev?.modoOperacao || CONFIG_PADRAO.modoOperacao,
          tomDeVoz: dados.tomDeVoz || prev?.tomDeVoz || CONFIG_PADRAO.tomDeVoz,
          regrasNegocio: dados.regrasNegocio || prev?.regrasNegocio || CONFIG_PADRAO.regrasNegocio,
          horarioInicio: dados.horarioInicio || prev?.horarioInicio || CONFIG_PADRAO.horarioInicio,
          horarioFim: dados.horarioFim || prev?.horarioFim || CONFIG_PADRAO.horarioFim,
          diasAtendimento: dados.diasAtendimento || prev?.diasAtendimento || CONFIG_PADRAO.diasAtendimento,
          mensagemForaExpediente: dados.mensagemForaExpediente || prev?.mensagemForaExpediente || CONFIG_PADRAO.mensagemForaExpediente
        };
        localStorage.setItem(`gcac_ia_config_${empId}`, JSON.stringify(updated));
        return updated;
      });
    }
  }, [usuario?.empresaId]);

  // Carregar Padrões de Treinamento
  const carregarPadroes = useCallback(async () => {
    if (!usuario?.empresaId) {
      setCarregandoPadroes(false);
      return;
    }

    try {
      setCarregandoPadroes(true);
      const { data, error } = await supabase
        .from('ia_padroes_treinamento')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .order('criado_em', { ascending: false });

      if (error) {
        console.warn('Fallback local para ia_padroes_treinamento:', error.message);
        const local = localStorage.getItem(`gcac_ia_padroes_${usuario.empresaId}`);
        if (local) {
          setPadroes(JSON.parse(local));
        } else {
          // Exemplos iniciais
          const iniciais: PadraoTreinamentoIA[] = [
            {
              id: '1',
              empresaId: usuario.empresaId,
              categoria: 'Renovação de CR',
              perguntaGatilho: 'Como funciona a renovação do CR e o que eu preciso?',
              respostaPadrao: 'Para a renovação do seu CR precisamos do CR atual, documento de identificação (RG/CNH), comprovante de endereço recente (e declaração dos últimos 5 anos), comprovante de ocupação lícita e as declarações de habitualidade junto ao clube.',
              aprovado: true,
              origem: 'manual',
              criadoEm: new Date().toISOString()
            },
            {
              id: '2',
              empresaId: usuario.empresaId,
              categoria: 'Endereço 5 Anos',
              perguntaGatilho: 'A conta de luz não está no meu nome, como faço para comprovar o endereço?',
              respostaPadrao: 'Sem problemas! Nesse caso emitimos a Declaração de Endereço de 5 Anos assinada pelo titular da conta (ex: cônjuge ou proprietário), que atesta que você reside no imóvel.',
              aprovado: true,
              origem: 'manual',
              criadoEm: new Date().toISOString()
            }
          ];
          setPadroes(iniciais);
          localStorage.setItem(`gcac_ia_padroes_${usuario.empresaId}`, JSON.stringify(iniciais));
        }
        return;
      }

      if (data) {
        const mapped: PadraoTreinamentoIA[] = data.map((d: any) => ({
          id: d.id,
          empresaId: d.empresa_id,
          categoria: d.categoria,
          perguntaGatilho: d.pergunta_gatilho,
          respostaPadrao: d.resposta_padrao,
          aprovado: d.aprovado ?? true,
          origem: d.origem || 'manual',
          criadoEm: d.criado_em
        }));
        setPadroes(mapped);
        localStorage.setItem(`gcac_ia_padroes_${usuario.empresaId}`, JSON.stringify(mapped));
      }
    } catch (err) {
      console.error('Erro ao carregar padrões de treinamento:', err);
    } finally {
      setCarregandoPadroes(false);
    }
  }, [usuario?.empresaId]);

  // Salvar Padrão
  const salvarPadrao = useCallback(async (dados: Partial<PadraoTreinamentoIA>) => {
    if (!usuario?.empresaId) return;

    const payload = {
      empresa_id: usuario.empresaId,
      categoria: dados.categoria || 'Geral',
      pergunta_gatilho: dados.perguntaGatilho || '',
      resposta_padrao: dados.respostaPadrao || '',
      aprovado: dados.aprovado ?? true,
      origem: dados.origem || 'manual'
    };

    try {
      if (dados.id && !dados.id.startsWith('temp_')) {
        await supabase
          .from('ia_padroes_treinamento')
          .update(payload)
          .eq('id', dados.id);
      } else {
        await supabase
          .from('ia_padroes_treinamento')
          .insert([payload]);
      }
      await carregarPadroes();
    } catch (err) {
      console.error('Erro ao salvar padrão de IA:', err);
      // Fallback local
      setPadroes(prev => {
        const novo = [...prev];
        const idx = novo.findIndex(p => p.id === dados.id);
        const empId = usuario.empresaId!;
        const item: PadraoTreinamentoIA = {
          id: dados.id || `local_${Date.now()}`,
          empresaId: empId,
          categoria: dados.categoria || 'Geral',
          perguntaGatilho: dados.perguntaGatilho || '',
          respostaPadrao: dados.respostaPadrao || '',
          aprovado: dados.aprovado ?? true,
          origem: dados.origem || 'manual',
          criadoEm: new Date().toISOString()
        };
        if (idx >= 0) novo[idx] = item;
        else novo.unshift(item);
        localStorage.setItem(`gcac_ia_padroes_${empId}`, JSON.stringify(novo));
        return novo;
      });
    }
  }, [usuario?.empresaId, carregarPadroes]);

  // Deletar Padrão
  const deletarPadrao = useCallback(async (id: string) => {
    if (!usuario?.empresaId) return;
    try {
      await supabase.from('ia_padroes_treinamento').delete().eq('id', id);
    } catch (err) {
      console.warn('Erro ao deletar do Supabase, removendo localmente:', err);
    }
    setPadroes(prev => {
      const atualizados = prev.filter(p => p.id !== id);
      localStorage.setItem(`gcac_ia_padroes_${usuario.empresaId}`, JSON.stringify(atualizados));
      return atualizados;
    });
  }, [usuario?.empresaId]);

  // Alternar aprovação
  const alternarAprovacaoPadrao = useCallback(async (id: string, aprovado: boolean) => {
    if (!usuario?.empresaId) return;
    try {
      await supabase
        .from('ia_padroes_treinamento')
        .update({ aprovado })
        .eq('id', id);
    } catch (err) {
      console.warn('Erro ao alternar aprovação no Supabase:', err);
    }
    setPadroes(prev => {
      const atualizados = prev.map(p => (p.id === id ? { ...p, aprovado } : p));
      localStorage.setItem(`gcac_ia_padroes_${usuario.empresaId}`, JSON.stringify(atualizados));
      return atualizados;
    });
  }, [usuario?.empresaId]);

  // Carregar Histórico
  const carregarHistorico = useCallback(async (telefone?: string) => {
    if (!usuario?.empresaId) return;
    try {
      setCarregandoHistorico(true);
      let query = supabase
        .from('ia_conversas_historico')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .order('criado_em', { ascending: true });

      if (telefone) {
        query = query.eq('telefone', telefone);
      }

      const { data, error } = await query;
      if (!error && data) {
        setHistoricoConversas(
          data.map((d: any) => ({
            id: d.id,
            empresaId: d.empresa_id,
            clienteId: d.cliente_id,
            telefone: d.telefone,
            clienteNome: d.cliente_nome,
            remetente: d.remetente,
            mensagem: d.mensagem,
            status: d.status,
            metadata: d.metadata,
            criadoEm: d.criado_em
          }))
        );
      }
    } catch (err) {
      console.error('Erro ao carregar histórico de conversas:', err);
    } finally {
      setCarregandoHistorico(false);
    }
  }, [usuario?.empresaId]);

  // Salvar mensagem no histórico
  const salvarMensagemHistorico = useCallback(async (dados: Partial<ConversaHistoricoIA>) => {
    if (!usuario?.empresaId) return;
    const payload = {
      empresa_id: usuario.empresaId,
      cliente_id: dados.clienteId,
      telefone: dados.telefone || '',
      cliente_nome: dados.clienteNome,
      remetente: dados.remetente || 'cliente',
      mensagem: dados.mensagem || '',
      status: dados.status || 'enviado',
      metadata: dados.metadata || {}
    };

    try {
      const { data, error } = await supabase
        .from('ia_conversas_historico')
        .insert([payload])
        .select()
        .single();

      if (!error && data) {
        setHistoricoConversas(prev => [
          ...prev,
          {
            id: data.id,
            empresaId: data.empresa_id,
            clienteId: data.cliente_id,
            telefone: data.telefone,
            clienteNome: data.cliente_nome,
            remetente: data.remetente,
            mensagem: data.mensagem,
            status: data.status,
            metadata: data.metadata,
            criadoEm: data.criado_em
          }
        ]);
      }
    } catch (err) {
      console.error('Erro ao salvar mensagem no histórico:', err);
    }
  }, [usuario?.empresaId]);

  useEffect(() => {
    carregarConfiguracao();
    carregarPadroes();
  }, [carregarConfiguracao, carregarPadroes]);

  return (
    <IAContext.Provider
      value={{
        configuracao,
        carregandoConfig,
        salvarConfiguracao,
        padroes,
        carregandoPadroes,
        carregarPadroes,
        salvarPadrao,
        deletarPadrao,
        alternarAprovacaoPadrao,
        historicoConversas,
        carregandoHistorico,
        carregarHistorico,
        salvarMensagemHistorico
      }}
    >
      {children}
    </IAContext.Provider>
  );
};

export const useIA = () => {
  const context = useContext(IAContext);
  if (!context) {
    throw new Error('useIA deve ser usado dentro de um IAProvider');
  }
  return context;
};
