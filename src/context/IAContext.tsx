// src/context/IAContext.tsx
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../db/supabase';
import { useAuth, EMPRESA_PRINCIPAL_ID } from './AuthContext';
import { ConfiguracaoIA, PadraoTreinamentoIA, ConversaHistoricoIA, OpcaoMenuIA, AtendenteIA } from '../types';

export const ATENDENTES_PADRAO: AtendenteIA[] = [
  {
    id: 'atendente-1',
    nome: 'Guilherme Gomes',
    telefone: '556499959865',
    setor: 'Polícia Federal, Legislação Bélica & Processos de CAC',
    ativo: true,
    padrao: true,
    mensagemApresentacao: 'Olá! Sou o Guilherme Gomes, despachante bélico e coordenador do G CAC.'
  },
  {
    id: 'atendente-2',
    nome: 'Dierlis Pereira',
    telefone: '5564984110507',
    setor: 'IBAMA, SIMAF & Suporte Operacional',
    ativo: true,
    padrao: false,
    mensagemApresentacao: 'Olá! Sou o Dierlis, especialista em regularizações ambientais e suporte do G CAC.'
  }
];

export const MENSAGEM_BOAS_VINDAS_PADRAO = `[Saudação], [Nome]! Tudo bem? Prazer falar com você novamente! 🎯
Aqui é o atendimento do *G CAC Despachante Bélico*.

Como podemos te auxiliar hoje? Escolha uma das opções abaixo ou digite sua dúvida:`;

export const MENSAGEM_BOAS_VINDAS_NOVO_CLIENTE_PADRAO = `[Saudação]! Tudo bem? Prazer falar com você! 🎯
Aqui é o atendimento do *G CAC Despachante Bélico*.

Identificamos que este número ainda não está cadastrado em nosso sistema. Para agilizarmos o seu atendimento, por favor me informe:
• Seu *Nome Completo*
• Seu *CPF*`;

export const MENU_OPCOES_PADRAO: OpcaoMenuIA[] = [
  {
    id: 'menu-1',
    numero: '1',
    titulo: 'Processos na Polícia Federal (Concessão/Renovação de CR, CRAF, Compra, Transferência de Armas e Guia de Tráfego GTE)',
    tipo: 'sub_menu',
    ativo: true,
    subOpcoes: [
      {
        id: 'sub-1-1',
        numero: '1',
        titulo: 'Processo de concessão de CR',
        tipo: 'sub_menu',
        subOpcoes: [
          {
            id: 'sub-1-1-1',
            numero: '1',
            titulo: 'Processo de Concessão do CR apenas para CAÇA',
            tipo: 'resposta_direta',
            resposta: 'Perfeito! Cuidamos de todo o processo de Concessão do CR exclusivo para Caça (Controlador de Javali). Já irei direcionar o atendimento para nosso atendente e seguiremos com seu cadastro!',
            direcionarAtendente: true
          },
          {
            id: 'sub-1-1-2',
            numero: '2',
            titulo: 'Processo de Concessão do CR apenas para TIRO DESPORTIVO',
            tipo: 'resposta_direta',
            resposta: 'Perfeito! Cuidamos de todo o processo de Concessão do CR para Atirador Desportivo junto à Polícia Federal. Já irei direcionar o atendimento para nosso atendente e seguiremos com seu cadastro!',
            direcionarAtendente: true
          },
          {
            id: 'sub-1-1-3',
            numero: '3',
            titulo: 'Processo de Concessão do CR para CAÇA E TIRO DESPORTIVO',
            tipo: 'resposta_direta',
            resposta: 'Perfeito! Cuidamos de todo o processo completo de Concessão de CR conjunto para Caça e Tiro Desportivo. Já irei direcionar o atendimento para nosso atendente e seguiremos com seu cadastro e andamento do processo!',
            direcionarAtendente: true
          }
        ]
      },
      {
        id: 'sub-1-2',
        numero: '2',
        titulo: 'Processo de transferência CAC x CAC',
        tipo: 'resposta_direta',
        resposta: 'Perfeito! Para a transferência de arma de fogo entre acervos ou entre atiradores/caçadores, realizamos toda a documentação, autorização e emissão do novo CRAF. Já estou direcionando para o atendente responsável dar seguimento!',
        direcionarAtendente: true
      },
      {
        id: 'sub-1-3',
        numero: '3',
        titulo: 'Progressão de nível',
        tipo: 'resposta_direta',
        resposta: 'Ótimo! Cuidamos de toda a comprovação de habitualidades e declarações do clube de tiro para sua progressão de nível junto à Polícia Federal. Já estou direcionando para o atendente responsável dar seguimento!',
        direcionarAtendente: true
      }
    ]
  },
  {
    id: 'menu-2',
    numero: '2',
    titulo: 'IBAMA e SIMAF (CTF, Certificado de Regularidade e Autorização de Manejo de Javali)',
    tipo: 'sub_menu',
    ativo: true,
    subOpcoes: [
      {
        id: 'sub-2-1',
        numero: '1',
        titulo: 'Atualizar CTF IBAMA (Certificado de Regularidade)',
        tipo: 'resposta_direta',
        resposta: 'Com certeza! Nós fazemos toda a emissão, regularização e emissão do Certificado de Regularidade do CTF/IBAMA. Já estou direcionando seu atendimento para o nosso especialista!',
        direcionarAtendente: true
      },
      {
        id: 'sub-2-2',
        numero: '2',
        titulo: 'Renovar autorizações de manejo (SIMAF / Javali)',
        tipo: 'resposta_direta',
        resposta: 'Perfeito! Cuidamos do seu cadastro de controlador, emissão da declaração de manejo e inclusão das propriedades rurais com CAR e anuência no SIMAF. Já estou direcionando para o nosso atendente dar seguimento!',
        direcionarAtendente: true
      }
    ]
  },
  {
    id: 'menu-3',
    numero: '3',
    titulo: 'Consultar andamento da minha Ordem de Serviço (O.S.)',
    tipo: 'consulta_os',
    ativo: true,
    resposta: 'Para consultar o status atualizado da sua Ordem de Serviço em nosso sistema, por favor digite o seu CPF (somente números):'
  },
  {
    id: 'menu-4',
    numero: '4',
    titulo: 'Agendamento de Laudos (Tiro e Psicológico) & Clubes Parceiros',
    tipo: 'sub_menu',
    ativo: true,
    subOpcoes: [
      {
        id: 'sub-4-1',
        numero: '1',
        titulo: 'Laudo de Aptidão Psicológica (Psicólogo credenciado na PF)',
        tipo: 'resposta_direta',
        resposta: 'Perfeito! Agendamos sua avaliação psicológica com psicólogo credenciado na Polícia Federal. Já estou direcionando para o atendente responsável reservar sua data!',
        direcionarAtendente: true
      },
      {
        id: 'sub-4-2',
        numero: '2',
        titulo: 'Laudo de Aptidão Técnica de Tiro (IAT credenciado na PF)',
        tipo: 'sub_menu',
        subOpcoes: [
          {
            id: 'sub-4-2-1',
            numero: '1',
            titulo: 'Pistola',
            tipo: 'resposta_direta',
            resposta: 'Perfeito! Agendamento de prova de tiro para Pistola. Já estou direcionando para nosso atendente agendar sua pista no estande parceiro!',
            direcionarAtendente: true
          },
          {
            id: 'sub-4-2-2',
            numero: '2',
            titulo: 'Revólver',
            tipo: 'resposta_direta',
            resposta: 'Perfeito! Agendamento de prova de tiro para Revólver. Já estou direcionando para nosso atendente agendar sua pista no estande parceiro!',
            direcionarAtendente: true
          },
          {
            id: 'sub-4-2-3',
            numero: '3',
            titulo: 'Carabina / Rifle / Fuzil',
            tipo: 'resposta_direta',
            resposta: 'Perfeito! Agendamento de prova de tiro para Carabina/Fuzil. Já estou direcionando para nosso atendente agendar sua pista no estande parceiro!',
            direcionarAtendente: true
          },
          {
            id: 'sub-4-2-4',
            numero: '4',
            titulo: 'Espingarda',
            tipo: 'resposta_direta',
            resposta: 'Perfeito! Agendamento de prova de tiro para Espingarda. Já estou direcionando para nosso atendente agendar sua pista no estande parceiro!',
            direcionarAtendente: true
          }
        ]
      }
    ]
  },
  {
    id: 'menu-5',
    numero: '5',
    titulo: 'Falar diretamente com o Guilherme (Atendente Humano)',
    tipo: 'falar_atendente',
    ativo: true,
    resposta: 'Perfeito! Estou transferindo o seu atendimento agora mesmo para o Guilherme. Ele já foi notificado e responderá aqui em instantes! 🤝'
  }
];

interface IAContextType {
  configuracao: ConfiguracaoIA | null;
  carregandoConfig: boolean;
  salvarConfiguracao: (dados: Partial<ConfiguracaoIA>) => Promise<void>;
  salvarMenuOpcoes: (opcoes: OpcaoMenuIA[]) => Promise<void>;
  salvarAtendentes: (atendentes: AtendenteIA[]) => Promise<void>;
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

const CONFIG_PADRAO_GCAC: Omit<ConfiguracaoIA, 'id' | 'empresaId'> = {
  geminiApiKey: '',
  modeloGemini: 'gemini-3.5-flash-lite',
  temperatura: 0.7,
  whatsappStatus: 'desconectado',
  whatsappInstancia: 'gcac',
  whatsappApiUrl: 'https://evolution-api-production-5ee0fec4.up.railway.app',
  whatsappApiKey: '312C406D7B56-4393-95DA-594FC837D723',
  modoOperacao: 'copiloto',
  tomDeVoz: 'Profissional, prestativo e especializado em legislação CAC e despachante bélico',
  regrasNegocio: `1. O escritório G CAC realiza com total maestria TODOS os serviços de CAC na POLÍCIA FEDERAL e também toda a regularização do IBAMA (CTF, Certificado de Regularidade) e SIMAF (Declaração de Manejo de Javali e inclusão de fazendas com CAR). NUNCA recuse atendimento de IBAMA ou SIMAF!
2. Toda a competência sobre armas, CRs, autorizações e CACs é da POLÍCIA FEDERAL. NUNCA utilize o termo SINARM ou Exército/SisGCorp. Utilize EXCLUSIVAMENTE o termo POLÍCIA FEDERAL.
3. Se o cliente saudar ou iniciar a conversa, faça uma saudação cordial em nome de Guilherme Gomes (G CAC Despachante Bélico), pergunte o nome do cliente se não for identificado, e apresente as opções de serviços (1. Polícia Federal, 2. IBAMA & SIMAF, 3. Consultar O.S., 4. Laudos e Clubes Parceiros, 5. Falar com Atendente Humano).
4. Sempre garanta ao cliente a opção de falar diretamente com o Guilherme (Atendente Humano).
5. Nunca garantir prazos finais de deferimento da Polícia Federal ou IBAMA; informar sempre prazo médio estimado de análise do órgão.
6. Solicitar fotos nítidas e legíveis dos documentos com boa iluminação.`,
  horarioInicio: '08:00',
  horarioFim: '18:00',
  diasAtendimento: ['seg', 'ter', 'qua', 'qui', 'sex'],
  mensagemBoasVindas: MENSAGEM_BOAS_VINDAS_PADRAO,
  mensagemBoasVindasNovoCliente: MENSAGEM_BOAS_VINDAS_NOVO_CLIENTE_PADRAO,
  mensagemForaExpediente: 'Olá! Nosso horário de atendimento é de segunda a sexta, das 08h às 18h. Sua mensagem já está registrada e responderemos logo no início do próximo expediente!',
  menuOpcoes: MENU_OPCOES_PADRAO,
  atendentes: ATENDENTES_PADRAO
};

function obterConfigPadraoTenant(empresaId: string, empresaNome?: string, responsavelNome?: string): Omit<ConfiguracaoIA, 'id' | 'empresaId'> {
  if (empresaId === EMPRESA_PRINCIPAL_ID) {
    return CONFIG_PADRAO_GCAC;
  }

  const nomeEmp = (empresaNome || 'nosso escritório').trim();
  const nomeResp = (responsavelNome || '').trim();

  const menuGenerico: OpcaoMenuIA[] = MENU_OPCOES_PADRAO.map(op =>
    op.id === 'menu-5'
      ? {
          ...op,
          titulo: 'Falar diretamente com um Atendente Humano',
          resposta: 'Perfeito! Estou transferindo o seu atendimento agora mesmo para um de nossos atendentes. Em instantes retornaremos aqui! 🤝'
        }
      : op
  );

  const atendentesGenericos: AtendenteIA[] = nomeResp
    ? [
        {
          id: 'atendente-1',
          nome: nomeResp,
          telefone: '',
          setor: 'Polícia Federal, IBAMA & Atendimento CAC',
          ativo: true,
          padrao: true,
          mensagemApresentacao: `Olá! Sou ${nomeResp}, do atendimento de ${nomeEmp}.`
        }
      ]
    : [];

  return {
    geminiApiKey: '',
    modeloGemini: 'gemini-3.5-flash-lite',
    temperatura: 0.7,
    whatsappStatus: 'desconectado',
    whatsappInstancia: '',
    whatsappApiUrl: '',
    whatsappApiKey: '',
    modoOperacao: 'copiloto',
    tomDeVoz: 'Profissional, prestativo e especializado em legislação CAC e assessoria bélica',
    regrasNegocio: `1. O escritório ${nomeEmp} realiza serviços de CAC na POLÍCIA FEDERAL e regularizações do IBAMA (CTF e SIMAF).
2. Toda a competência sobre armas, CRs, autorizações e CACs é da POLÍCIA FEDERAL. Utilize EXCLUSIVAMENTE o termo POLÍCIA FEDERAL.
3. Faça uma saudação cordial em nome de ${nomeEmp}, pergunte o nome do cliente se não for identificado e apresente as opções de atendimento.
4. Sempre garanta ao cliente a opção de falar diretamente com um atendente humano.
5. Nunca garantir prazos finais de deferimento da Polícia Federal ou IBAMA; informar sempre prazo médio estimado.
6. Solicitar fotos nítidas e legíveis dos documentos com boa iluminação.`,
    horarioInicio: '08:00',
    horarioFim: '18:00',
    diasAtendimento: ['seg', 'ter', 'qua', 'qui', 'sex'],
    mensagemBoasVindas: `[Saudação], [Nome]! Tudo bem? Prazer falar com você novamente! 🎯
Aqui é o atendimento de *${nomeEmp}*.

Como podemos te auxiliar hoje? Escolha uma das opções abaixo ou digite sua dúvida:`,
    mensagemBoasVindasNovoCliente: `[Saudação]! Tudo bem? Prazer falar com você! 🎯
Aqui é o atendimento de *${nomeEmp}*.

Identificamos que este número ainda não está cadastrado em nosso sistema. Para agilizarmos o seu atendimento, por favor me informe:
• Seu *Nome Completo*
• Seu *CPF*`,
    mensagemForaExpediente: 'Olá! Nosso horário de atendimento é de segunda a sexta, das 08h às 18h. Sua mensagem já está registrada e responderemos logo no início do próximo expediente!',
    menuOpcoes: menuGenerico,
    atendentes: atendentesGenericos
  };
}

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
      setConfiguracao(null);
      setCarregandoConfig(false);
      return;
    }

    const ehPrincipal = usuario.empresaId === EMPRESA_PRINCIPAL_ID;
    const configBase = obterConfigPadraoTenant(
      usuario.empresaId,
      usuario.dadosEmpresa?.razaoSocialFantasia || usuario.empresaNome,
      usuario.dadosEmpresa?.responsavelNome || usuario.nome
    );

    try {
      setCarregandoConfig(true);
      const { data, error } = await supabase
        .from('ia_configuracoes')
        .select('*')
        .eq('empresa_id', usuario.empresaId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        // Se a tabela ainda não foi criada no Supabase (antes do migration rodar), usa fallback local isolado por empresa
        console.warn('Aviso ao buscar ia_configuracoes no Supabase:', error.message);
        const salvoLocal = localStorage.getItem(`gcac_ia_config_${usuario.empresaId}`);
        if (salvoLocal) {
          const parsed = JSON.parse(salvoLocal);
          if (parsed.regrasNegocio && parsed.regrasNegocio.includes('Exército')) {
            parsed.regrasNegocio = configBase.regrasNegocio;
          }
          if (ehPrincipal && !parsed.whatsappApiKey) {
            parsed.whatsappApiKey = configBase.whatsappApiKey;
            parsed.whatsappApiUrl = configBase.whatsappApiUrl;
            parsed.whatsappInstancia = configBase.whatsappInstancia;
            parsed.whatsappStatus = 'conectado';
          } else if (!ehPrincipal && parsed.whatsappApiUrl?.includes('evolution-api-production-5ee0fec4')) {
            parsed.whatsappApiKey = '';
            parsed.whatsappApiUrl = '';
            parsed.whatsappInstancia = '';
            parsed.whatsappStatus = 'desconectado';
          }
          setConfiguracao(parsed);
        } else {
          setConfiguracao({ ...configBase, empresaId: usuario.empresaId });
        }
        return;
      }

      if (data) {
        const apiUrlSegura = !ehPrincipal && data.whatsapp_api_url?.includes('evolution-api-production-5ee0fec4')
          ? ''
          : (data.whatsapp_api_url || configBase.whatsappApiUrl);
        const apiKeySegura = !ehPrincipal && data.whatsapp_api_key === '312C406D7B56-4393-95DA-594FC837D723'
          ? ''
          : (data.whatsapp_api_key || configBase.whatsappApiKey);
        const instanciaSegura = !ehPrincipal && data.whatsapp_instancia === 'gcac'
          ? ''
          : (data.whatsapp_instancia || configBase.whatsappInstancia);

        const config: ConfiguracaoIA = {
          id: data.id,
          empresaId: data.empresa_id,
          geminiApiKey: data.gemini_api_key || '',
          modeloGemini: (data.modelo_gemini === 'gemini-1.5-flash' || data.modelo_gemini === 'gemini-2.0-flash' || data.modelo_gemini === 'gemini-2.5-flash') 
            ? 'gemini-3.5-flash-lite' 
            : (data.modelo_gemini || 'gemini-3.5-flash-lite'),
          temperatura: Number(data.temperatura) || 0.7,
          whatsappStatus: (apiUrlSegura && apiKeySegura && instanciaSegura) ? (data.whatsapp_status || configBase.whatsappStatus) : 'desconectado',
          whatsappInstancia: instanciaSegura,
          whatsappApiUrl: apiUrlSegura,
          whatsappApiKey: apiKeySegura,
          modoOperacao: data.modo_operacao || 'copiloto',
          tomDeVoz: data.tom_de_voz || configBase.tomDeVoz,
          regrasNegocio: (data.regras_negocio && !data.regras_negocio.includes('Exército')) 
            ? data.regras_negocio 
            : configBase.regrasNegocio,
          horarioInicio: data.horario_inicio || '08:00',
          horarioFim: data.horario_fim || '18:00',
          diasAtendimento: data.dias_atendimento || configBase.diasAtendimento,
          mensagemBoasVindas: data.mensagem_boas_vindas || (() => {
            try {
              const local = localStorage.getItem(`gcac_ia_config_${usuario.empresaId}`);
              return local ? JSON.parse(local).mensagemBoasVindas : configBase.mensagemBoasVindas;
            } catch { return configBase.mensagemBoasVindas; }
          })() || configBase.mensagemBoasVindas,
          mensagemBoasVindasNovoCliente: data.mensagem_boas_vindas_novo_cliente || (() => {
            try {
              const local = localStorage.getItem(`gcac_ia_config_${usuario.empresaId}`);
              return local ? JSON.parse(local).mensagemBoasVindasNovoCliente : configBase.mensagemBoasVindasNovoCliente;
            } catch { return configBase.mensagemBoasVindasNovoCliente; }
          })() || configBase.mensagemBoasVindasNovoCliente,
          mensagemForaExpediente: data.mensagem_fora_expediente || configBase.mensagemForaExpediente,
          menuOpcoes: data.menu_opcoes || (() => {
            try {
              const local = localStorage.getItem(`gcac_ia_config_${usuario.empresaId}`);
              return local ? JSON.parse(local).menuOpcoes : configBase.menuOpcoes;
            } catch { return configBase.menuOpcoes; }
          })() || configBase.menuOpcoes,
          atendentes: data.atendentes || (() => {
            try {
              const local = localStorage.getItem(`gcac_ia_config_${usuario.empresaId}`);
              return local ? JSON.parse(local).atendentes : configBase.atendentes;
            } catch { return configBase.atendentes; }
          })() || configBase.atendentes,
          criadoEm: data.criado_em,
          atualizadoEm: data.atualizado_em
        };
        setConfiguracao(config);
        localStorage.setItem(`gcac_ia_config_${usuario.empresaId}`, JSON.stringify(config));
      } else {
        // Criar registro padrão isolado por empresa se não existir
        const salvoLocal = localStorage.getItem(`gcac_ia_config_${usuario.empresaId}`);
        let localParsed: any = null;
        try { if (salvoLocal) localParsed = JSON.parse(salvoLocal); } catch {}

        const novaConfig: ConfiguracaoIA = {
          ...configBase,
          empresaId: usuario.empresaId,
          menuOpcoes: localParsed?.menuOpcoes || configBase.menuOpcoes,
          atendentes: localParsed?.atendentes || configBase.atendentes
        };
        setConfiguracao(novaConfig);
      }
    } catch (err) {
      console.error('Erro ao carregar configurações de IA:', err);
    } finally {
      setCarregandoConfig(false);
    }
  }, [usuario?.empresaId, usuario?.empresaNome, usuario?.dadosEmpresa?.razaoSocialFantasia, usuario?.dadosEmpresa?.responsavelNome, usuario?.nome]);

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
    if (dados.mensagemBoasVindas !== undefined) payloadDB.mensagem_boas_vindas = dados.mensagemBoasVindas;
    if (dados.mensagemBoasVindasNovoCliente !== undefined) payloadDB.mensagem_boas_vindas_novo_cliente = dados.mensagemBoasVindasNovoCliente;
    if (dados.menuOpcoes !== undefined) payloadDB.menu_opcoes = dados.menuOpcoes;
    if (dados.atendentes !== undefined) payloadDB.atendentes = dados.atendentes;

    const empId = usuario.empresaId;
    const configBase = obterConfigPadraoTenant(
      empId,
      usuario.dadosEmpresa?.razaoSocialFantasia || usuario.empresaNome,
      usuario.dadosEmpresa?.responsavelNome || usuario.nome
    );
    setConfiguracao(prev => {
      const updated: ConfiguracaoIA = {
        ...(prev || { ...configBase, empresaId: empId }),
        ...dados,
        empresaId: empId,
        modeloGemini: dados.modeloGemini || prev?.modeloGemini || configBase.modeloGemini,
        temperatura: dados.temperatura ?? prev?.temperatura ?? configBase.temperatura,
        whatsappStatus: dados.whatsappStatus || prev?.whatsappStatus || configBase.whatsappStatus,
        modoOperacao: dados.modoOperacao || prev?.modoOperacao || configBase.modoOperacao,
        tomDeVoz: dados.tomDeVoz || prev?.tomDeVoz || configBase.tomDeVoz,
        regrasNegocio: dados.regrasNegocio || prev?.regrasNegocio || configBase.regrasNegocio,
        horarioInicio: dados.horarioInicio || prev?.horarioInicio || configBase.horarioInicio,
        horarioFim: dados.horarioFim || prev?.horarioFim || configBase.horarioFim,
        diasAtendimento: dados.diasAtendimento || prev?.diasAtendimento || configBase.diasAtendimento,
        mensagemBoasVindas: dados.mensagemBoasVindas || prev?.mensagemBoasVindas || configBase.mensagemBoasVindas,
        mensagemBoasVindasNovoCliente: dados.mensagemBoasVindasNovoCliente || prev?.mensagemBoasVindasNovoCliente || configBase.mensagemBoasVindasNovoCliente,
        mensagemForaExpediente: dados.mensagemForaExpediente || prev?.mensagemForaExpediente || configBase.mensagemForaExpediente,
        menuOpcoes: dados.menuOpcoes || prev?.menuOpcoes || configBase.menuOpcoes,
        atendentes: dados.atendentes || prev?.atendentes || configBase.atendentes,
        id: prev?.id
      };
      localStorage.setItem(`gcac_ia_config_${empId}`, JSON.stringify(updated));
      return updated;
    });

    try {
      // Tenta persistir no Supabase com limite de 3 segundos para nunca travar a interface
      const res: any = await Promise.race([
        supabase
          .from('ia_configuracoes')
          .upsert(payloadDB, { onConflict: 'empresa_id' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
      ]);

      // Fallback seguro caso a coluna mensagem_boas_vindas_novo_cliente ainda não tenha sido migrada no banco remoto
      if (res?.error && payloadDB.mensagem_boas_vindas_novo_cliente !== undefined) {
        const { mensagem_boas_vindas_novo_cliente, ...payloadFallback } = payloadDB;
        if (Object.keys(payloadFallback).length > 2) {
          await supabase
            .from('ia_configuracoes')
            .upsert(payloadFallback, { onConflict: 'empresa_id' });
        }
      }
    } catch (err) {
      console.warn('Persistência no Supabase em segundo plano ou pendente de migration:', err);
    }
  }, [usuario?.empresaId]);

  const salvarMenuOpcoes = useCallback(async (opcoes: OpcaoMenuIA[]) => {
    await salvarConfiguracao({ menuOpcoes: opcoes });
  }, [salvarConfiguracao]);

  const salvarAtendentes = useCallback(async (atendentes: AtendenteIA[]) => {
    await salvarConfiguracao({ atendentes });
  }, [salvarConfiguracao]);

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
        } else if (usuario.empresaId !== EMPRESA_PRINCIPAL_ID) {
          // Outras empresas começam com base de padrões limpa e própria (nunca herdam dados/PIX do escritório G CAC)
          setPadroes([]);
        } else {
          // 10 Padrões reais extraídos com Gemini diretamente das conversas do WhatsApp do escritório principal
          const iniciais: PadraoTreinamentoIA[] = [
            {
              id: 'padrao-1',
              empresaId: usuario.empresaId,
              categoria: 'Concessão de novo CR',
              perguntaGatilho: 'Quais documentos são necessários para iniciar o processo de concessão de um novo CR junto à Polícia Federal?',
              respostaPadrao: 'Para dar entrada no novo CR, precisamos dos seguintes documentos: CNH, Laudo Psicológico, Laudo de Tiro, Declaração de filiação ao clube, Comprovante de endereço atualizado (se não estiver em seu nome, enviar o documento pessoal do titular da conta) e a definição das atividades (caça, tiro desportivo ou ambos).',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-2',
              empresaId: usuario.empresaId,
              categoria: 'Renovação de CR e Endereço',
              perguntaGatilho: 'Como funciona o processo de renovação do CR e a comprovação de endereço?',
              respostaPadrao: 'Para a renovação, precisamos verificar a habitualidade no clube e comprovantes de endereço (caso necessário, podemos buscar históricos mais antigos, como contas de energia, mediante sua autorização).',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-3',
              empresaId: usuario.empresaId,
              categoria: 'Erros de sistema e CEP da Polícia Federal',
              perguntaGatilho: 'O que fazer quando o sistema da Polícia Federal apresenta erro de CEP ou fica inoperante?',
              respostaPadrao: 'O sistema da Polícia Federal está temporariamente instável e apresentando erro de CEP, impedindo a finalização dos protocolos e emissão de guias. Precisamos aguardar a normalização pela equipe técnica da PF.',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-4',
              empresaId: usuario.empresaId,
              categoria: 'Código de Acesso GOV.BR',
              perguntaGatilho: 'Como é feito o acesso ao sistema utilizando a conta GOV.BR do cliente?',
              respostaPadrao: 'Por favor, acesse sua conta GOV.BR e me envie o código numérico de 2 fatores que chega por SMS no seu celular para que eu possa prosseguir com o protocolo no sistema.',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-5',
              empresaId: usuario.empresaId,
              categoria: 'Cobrança e Pagamento de Honorários',
              perguntaGatilho: 'Quais são os dados para pagamento dos serviços prestados pelo despachante?',
              respostaPadrao: 'O pagamento dos honorários pode ser feito via PIX utilizando a chave CNPJ: 63820168000163 (Guilherme Gomes - Banco do Brasil). Após pagar, por favor envie o comprovante para baixarmos a ordem de serviço.',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-6',
              empresaId: usuario.empresaId,
              categoria: 'Prazos e Acompanhamento de Protocolo na PF',
              perguntaGatilho: 'Qual é o prazo médio de análise dos processos na Polícia Federal?',
              respostaPadrao: 'O protocolo já foi enviado para a Polícia Federal. O prazo médio de análise é de cerca de 15 a 30 dias, podendo variar conforme a demanda do órgão.',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-7',
              empresaId: usuario.empresaId,
              categoria: 'Guia de Tráfego (GTE)',
              perguntaGatilho: 'Como emitir a Guia de Tráfego para transportar a arma de fogo?',
              respostaPadrao: 'Assim que o sistema da Polícia Federal liberar o procedimento, fazemos a solicitação da sua Guia de Tráfego eletrônica. O documento autoriza o transporte da arma desmuniciada até o local de treino/caça.',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-8',
              empresaId: usuario.empresaId,
              categoria: 'Transferência de Armas entre Acervos',
              perguntaGatilho: 'Quais documentos são necessários para o processo de transferência de arma?',
              respostaPadrao: 'Para a transferência de arma, precisamos dos seguintes documentos: CNH do atual proprietário, CNH do comprador, CR do adquirente, comprovante de endereço atualizado do adquirente e a verificação do enquadramento da arma.',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-9',
              empresaId: usuario.empresaId,
              categoria: 'Agendamento de Laudo Psicológico',
              perguntaGatilho: 'Como é feito o agendamento do exame psicológico obrigatório?',
              respostaPadrao: 'O agendamento do laudo psicológico é confirmado com data, horário e endereço da clínica parceira credenciada na Polícia Federal, com o nome do psicólogo responsável.',
              aprovado: true,
              origem: 'aprendido_chat',
              criadoEm: new Date().toISOString()
            },
            {
              id: 'padrao-10',
              empresaId: usuario.empresaId,
              categoria: 'Requisitos para Aquisição de Armas',
              perguntaGatilho: 'Quais são os critérios avaliados antes de comprar uma arma e dar entrada no processo?',
              respostaPadrao: 'Verificamos se o cliente responde a algum inquérito ou processo criminal, se já possui os laudos (psicológico e capacidade técnica de tiro) válidos e a declaração de filiação ativa ao clube de tiro.',
              aprovado: true,
              origem: 'aprendido_chat',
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
        salvarMenuOpcoes,
        salvarAtendentes,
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
