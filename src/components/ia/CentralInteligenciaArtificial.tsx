// src/components/ia/CentralInteligenciaArtificial.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  Bot, Sparkles, MessageSquare, Settings2, ShieldCheck, Check, 
  Trash2, Edit3, Plus, Key, RefreshCw, Send, CheckCircle2, 
  AlertCircle, Wand2, Copy, Sliders, Smartphone, Clock, ArrowRight, User,
  Search, Phone, FileText, CheckCircle, ExternalLink, SendHorizonal, MessageCircle,
  BookOpen, Database, Users, UserCheck, ListOrdered, GitBranch, ChevronRight, 
  ChevronDown, Tag, Star, Layers, MessageSquareCode, CheckSquare
} from 'lucide-react';
import { useIA, ATENDENTES_PADRAO, MENU_OPCOES_PADRAO, MENSAGEM_BOAS_VINDAS_PADRAO, MENSAGEM_BOAS_VINDAS_NOVO_CLIENTE_PADRAO } from '../../context/IAContext';
import { useAuth, EMPRESA_PRINCIPAL_ID } from '../../context/AuthContext';
import { useClientes } from '../../context/ClientesContext';
import { useOrdens } from '../../context/OrdensContext';
import { useAgendamentos } from '../../context/AgendamentosContext';
import { useServicos } from '../../context/ServicosContext';
import { testarChaveGemini, gerarRespostaAtendimento, analisarConversaParaPadroes, PadraoDetectadoIA, formatarMensagemBoasVindas, obterSaudacaoPorHorario } from '../../services/geminiService';
import { 
  verificarConexaoEvolution, 
  obterQrCodeEvolution,
  consultarWebhookEvolution,
  configurarWebhookEvolution,
  buscarConversasEvolution, 
  buscarMensagensChatEvolution, 
  enviarMensagemEvolution, 
  identificarClienteEOS, 
  extrairCpfDeTexto,
  formatarCpf,
  validarCpf,
  WhatsAppChat 
} from '../../services/evolutionService';
import { listarTodosConhecimentos, ConhecimentoItem } from '../../services/knowledgeService';
import { PadraoTreinamentoIA, ModoOperacaoIA, OpcaoMenuIA, SubOpcaoMenuIA, AtendenteIA, TriagemCliente } from '../../types';
import { supabase } from '../../db/supabase';

export interface CentralInteligenciaArtificialProps {
  abaInicial?: 'whatsapp_live' | 'menu_ura' | 'atendentes' | 'base_conhecimento' | 'simulador' | 'padroes' | 'regras' | 'conexoes';
}

export function CentralInteligenciaArtificial({ abaInicial }: CentralInteligenciaArtificialProps = {}) {
  const location = useLocation();
  const { usuario } = useAuth();
  const { clientes } = useClientes();
  const { ordens } = useOrdens();
  const { agendamentos, locais, profissionais } = useAgendamentos();
  const { servicos } = useServicos();
  const { 
    configuracao, 
    salvarConfiguracao, 
    salvarMenuOpcoes,
    salvarAtendentes,
    padroes, 
    salvarPadrao, 
    deletarPadrao, 
    alternarAprovacaoPadrao 
  } = useIA();

  const calcularAbaPadrao = () => {
    if (abaInicial) return abaInicial;
    if (location.pathname.includes('/chat-whatsapp')) return 'whatsapp_live';
    if (location.pathname.includes('/ia-copiloto')) return 'menu_ura';
    return 'whatsapp_live';
  };

  const [abaAtiva, setAbaAtiva] = useState<
    'whatsapp_live' | 'menu_ura' | 'atendentes' | 'base_conhecimento' | 'simulador' | 'padroes' | 'regras' | 'conexoes'
  >(calcularAbaPadrao);

  useEffect(() => {
    if (abaInicial) {
      setAbaAtiva(abaInicial);
    } else if (location.pathname.includes('/chat-whatsapp')) {
      setAbaAtiva('whatsapp_live');
    } else if (location.pathname.includes('/ia-copiloto')) {
      setAbaAtiva('menu_ura');
    }
  }, [abaInicial, location.pathname]);
  const [listaConhecimentos, setListaConhecimentos] = useState<ConhecimentoItem[]>(listarTodosConhecimentos());

  // WhatsApp Evolution Live
  const [chatsWhatsApp, setChatsWhatsApp] = useState<WhatsAppChat[]>([]);
  const [carregandoChats, setCarregandoChats] = useState(false);
  const [filtroChats, setFiltroChats] = useState('');
  const [filtroAtendenteChat, setFiltroAtendenteChat] = useState<string>('todos');
  const [chatSelecionado, setChatSelecionado] = useState<WhatsAppChat | null>(null);
  const [mensagensChatLive, setMensagensChatLive] = useState<Array<{ id: string; fromMe: boolean; texto: string; timestamp: number }>>([]);
  const [carregandoMensagensLive, setCarregandoMensagensLive] = useState(false);
  const [respostaSugeridaLive, setRespostaSugeridaLive] = useState('');
  const [gerandoSugestaoLive, setGerandoSugestaoLive] = useState(false);
  const [enviandoMensagemLive, setEnviandoMensagemLive] = useState(false);
  const [statusEnvioLive, setStatusEnvioLive] = useState<{ ok: boolean; msg: string } | null>(null);
  const ehEmpresaPrincipal = usuario?.empresaId === EMPRESA_PRINCIPAL_ID;
  const nomeEmpresaAtual = usuario?.dadosEmpresa?.razaoSocialFantasia || usuario?.empresaNome || 'Escritório';
  const responsavelAtual = usuario?.dadosEmpresa?.responsavelNome || usuario?.nome || 'Atendente';
  const chaveTriagensLocal = `gcac_triagens_whatsapp_${usuario?.empresaId || 'anon'}`;
  const chaveChatsPausadosLocal = `gcac_chats_ia_pausados_${usuario?.empresaId || 'anon'}`;
  const whatsappConfigurado = Boolean(configuracao?.whatsappApiUrl && configuracao?.whatsappApiKey && configuracao?.whatsappInstancia);

  const [statusEvolution, setStatusEvolution] = useState<{ conectado: boolean; state: string } | null>(
    whatsappConfigurado ? { conectado: false, state: 'checking' } : { conectado: false, state: 'unconfigured' }
  );
  const [testandoEvolution, setTestandoEvolution] = useState(false);
  const [gerandoQrCode, setGerandoQrCode] = useState(false);
  const [qrCodeBase64, setQrCodeBase64] = useState<string | null>(null);
  const [pairingCodeEvolution, setPairingCodeEvolution] = useState<string | null>(null);
  const [erroQrCode, setErroQrCode] = useState<string | null>(null);

  // Estado do Webhook 24/7 na Nuvem (Supabase Edge Function)
  const supabaseUrlBase = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const urlWebhookSupabase = supabaseUrlBase ? `${supabaseUrlBase}/functions/v1/whatsapp-webhook` : '';
  const [webhookStatus, setWebhookStatus] = useState<{ ativo: boolean; url?: string; sincronizado?: boolean }>({ ativo: false });
  const [configurandoWebhook, setConfigurandoWebhook] = useState(false);
  const [feedbackWebhook, setFeedbackWebhook] = useState<{ ok: boolean; msg: string } | null>(null);

  // Importação de conversas reais do WhatsApp no Modal Extrator
  const [filtroExtratorWhatsApp, setFiltroExtratorWhatsApp] = useState<'todos' | 'profissionais' | 'clientes'>('todos');
  const [buscaExtratorWhatsApp, setBuscaExtratorWhatsApp] = useState('');
  const [chatsSelecionadosExtrator, setChatsSelecionadosExtrator] = useState<string[]>([]);
  const [importandoChatsExtrator, setImportandoChatsExtrator] = useState(false);
  const [progressoImportacaoExtrator, setProgressoImportacaoExtrator] = useState<{ atual: number; total: number } | null>(null);
  const [progressoAnaliseIA, setProgressoAnaliseIA] = useState<{ atual: number; total: number } | null>(null);
  const cancelarImportacaoRef = useRef(false);

  // Estado da Chave Gemini e Teste
  const [chaveGemini, setChaveGemini] = useState(configuracao?.geminiApiKey || '');
  const [modeloSelecionado, setModeloSelecionado] = useState(configuracao?.modeloGemini || 'gemini-3.5-flash-lite');
  const [modelosDinamicos, setModelosDinamicos] = useState<string[]>([]);
  const [testandoChave, setTestandoChave] = useState(false);
  const [resultadoTeste, setResultadoTeste] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [salvandoConfig, setSalvandoConfig] = useState(false);

  // Estado do Simulador de Atendimento
  const [mensagensChat, setMensagensChat] = useState<Array<{ id: string; remetente: 'cliente' | 'ia'; texto: string; hora: string }>>([
    {
      id: '1',
      remetente: 'cliente',
      texto: 'Olá! Como faço para renovar meu CR de CAC que vai vencer mês que vem?',
      hora: '14:20'
    },
    {
      id: '2',
      remetente: 'ia',
      texto: 'Olá, tudo bem? Para a renovação do seu CR precisamos dar entrada antes do vencimento para evitar qualquer transtorno junto à Polícia Federal.\n\nVocê vai precisar de:\n1. Foto nítida do seu CR atual\n2. Comprovante de endereço recente (com declaração de 5 anos se a conta não estiver em seu nome)\n3. Declaração de filiação e habitualidade do clube de tiro\n4. RG ou CNH atualizados\n\nMe envia a foto do seu CR aqui que já confiro a validade exata para você!',
      hora: '14:21'
    }
  ]);
  const [inputMensagem, setInputMensagem] = useState('');
  const [gerandoResposta, setGerandoResposta] = useState(false);
  const [clienteSimuladoNome, setClienteSimuladoNome] = useState('João da Silva');

  // Estado de Extração com IA (Treinamento a partir de conversas reais)
  const [modalExtratorAberto, setModalExtratorAberto] = useState(false);
  const [textoConversaReal, setTextoConversaReal] = useState('');
  const [analisandoConversa, setAnalisandoConversa] = useState(false);
  const [padroesDetectados, setPadroesDetectados] = useState<PadraoDetectadoIA[]>([]);

  // Estado de Edição de Padrão
  const [padraoEditando, setPadraoEditando] = useState<Partial<PadraoTreinamentoIA> | null>(null);

  // Estado do Menu e URA WhatsApp em Cascata
  const [opcoesMenu, setOpcoesMenu] = useState<OpcaoMenuIA[]>(() => configuracao?.menuOpcoes || (ehEmpresaPrincipal ? MENU_OPCOES_PADRAO : []));
  const [mensagemBoasVindas, setMensagemBoasVindas] = useState<string>(() => configuracao?.mensagemBoasVindas || (ehEmpresaPrincipal ? MENSAGEM_BOAS_VINDAS_PADRAO : ''));
  const [mensagemBoasVindasNovoCliente, setMensagemBoasVindasNovoCliente] = useState<string>(
    () => configuracao?.mensagemBoasVindasNovoCliente || (ehEmpresaPrincipal ? MENSAGEM_BOAS_VINDAS_NOVO_CLIENTE_PADRAO : '')
  );
  const [salvandoBoasVindas, setSalvandoBoasVindas] = useState(false);
  const [etapaSimulador, setEtapaSimulador] = useState<1 | 2 | 3 | 4>(1);
  const [tipoSimuladorURA, setTipoSimuladorURA] = useState<'cadastrado' | 'novo'>('cadastrado');
  const [opcaoAbertaCascade, setOpcaoAbertaCascade] = useState<Record<string, boolean>>({ 'menu-1': true, 'menu-2': true, 'sub-1-1': true, 'sub-4-2': true });
  const [modalSubOpcaoAberta, setModalSubOpcaoAberta] = useState(false);
  const [subOpcaoEmEdicao, setSubOpcaoEmEdicao] = useState<Partial<OpcaoMenuIA> | null>(null);
  const [opcaoPaiId, setOpcaoPaiId] = useState<string | null>(null);
  const [salvandoMenu, setSalvandoMenu] = useState(false);

  // Estado da Equipe de Atendentes
  const [listaAtendentes, setListaAtendentes] = useState<AtendenteIA[]>(() => configuracao?.atendentes || (ehEmpresaPrincipal ? ATENDENTES_PADRAO : []));
  const [modalAtendenteAberta, setModalAtendenteAberta] = useState(false);
  const [atendenteEmEdicao, setAtendenteEmEdicao] = useState<Partial<AtendenteIA> | null>(null);
  const [salvandoAtendentes, setSalvandoAtendentes] = useState(false);
  const [colaboradoresDisponiveis, setColaboradoresDisponiveis] = useState<Array<{ id: string; nome: string; email: string }>>([]);

  // Carregar colaboradores EXCLUSIVAMENTE da empresa logada para seleção no cadastro de atendentes
  useEffect(() => {
    async function carregarColaboradores() {
      if (!usuario?.empresaId) {
        setColaboradoresDisponiveis([]);
        return;
      }
      try {
        const { data } = await supabase
          .from('usuarios_autorizados')
          .select('id, nome, email, ativo')
          .eq('empresa_id', usuario.empresaId)
          .eq('ativo', true)
          .order('nome');

        const lista: Array<{ id: string; nome: string; email: string }> = [];
        if (usuario?.nome) {
          lista.push({ id: usuario.id || 'admin', nome: usuario.nome, email: usuario.email });
        }
        if (data && data.length > 0) {
          data.forEach((u: any) => {
            if (u.nome && !lista.some(item => item.nome.toLowerCase() === u.nome.toLowerCase())) {
              lista.push({ id: u.id, nome: u.nome, email: u.email });
            }
          });
        }
        setColaboradoresDisponiveis(lista);
      } catch (e) {
        console.warn('Erro ao carregar colaboradores do sistema:', e);
      }
    }
    carregarColaboradores();
  }, [usuario]);

  // Triagens e Demandas de Clientes por Chat (isoladas por empresa)
  const [triagensPorChat, setTriagensPorChat] = useState<Record<string, TriagemCliente>>(() => {
    try {
      const salvo = localStorage.getItem(chaveTriagensLocal);
      return salvo ? JSON.parse(salvo) : {};
    } catch {
      return {};
    }
  });

  // Atualizar caso venha da configuração
  useEffect(() => {
    if (configuracao?.menuOpcoes && configuracao.menuOpcoes.length > 0) {
      setOpcoesMenu(configuracao.menuOpcoes);
    }
    if (configuracao?.atendentes && configuracao.atendentes.length > 0) {
      setListaAtendentes(configuracao.atendentes);
    }
    if (configuracao?.mensagemBoasVindas) {
      setMensagemBoasVindas(configuracao.mensagemBoasVindas);
    }
    if (configuracao?.mensagemBoasVindasNovoCliente) {
      setMensagemBoasVindasNovoCliente(configuracao.mensagemBoasVindasNovoCliente);
    }
  }, [configuracao?.menuOpcoes, configuracao?.atendentes, configuracao?.mensagemBoasVindas, configuracao?.mensagemBoasVindasNovoCliente]);

  const handleSalvarBoasVindas = async () => {
    try {
      setSalvandoBoasVindas(true);
      await salvarConfiguracao({ mensagemBoasVindas, mensagemBoasVindasNovoCliente });
      alert('Mensagens de boas-vindas salvas com sucesso!');
    } catch (err: any) {
      alert('Erro ao salvar boas-vindas: ' + err.message);
    } finally {
      setSalvandoBoasVindas(false);
    }
  };

  const handleSalvarMenu = async () => {
    try {
      setSalvandoMenu(true);
      await salvarMenuOpcoes(opcoesMenu);
      alert('Menu e URA do WhatsApp salvos com sucesso!');
    } catch (err: any) {
      alert('Erro ao salvar menu: ' + err.message);
    } finally {
      setSalvandoMenu(false);
    }
  };

  const handleRestaurarMenuPadrao = async () => {
    if (!confirm('Deseja restaurar as opções e sub-opções para o padrão do escritório?')) return;
    const menuPadrao = ehEmpresaPrincipal
      ? MENU_OPCOES_PADRAO
      : MENU_OPCOES_PADRAO.map(op =>
          op.id === 'menu-5'
            ? {
                ...op,
                titulo: 'Falar diretamente com um Atendente Humano',
                resposta: 'Perfeito! Estou transferindo o seu atendimento agora mesmo para nossa equipe. Em instantes retornaremos aqui! 🤝'
              }
            : op
        );
    const boasVindasPadrao = ehEmpresaPrincipal
      ? MENSAGEM_BOAS_VINDAS_PADRAO
      : `[Saudação], [Nome]! Tudo bem? Prazer falar com você novamente! 🎯\nAqui é o atendimento de *${nomeEmpresaAtual}*.\n\nComo podemos te auxiliar hoje? Escolha uma das opções abaixo ou digite sua dúvida:`;
    const boasVindasNovoPadrao = ehEmpresaPrincipal
      ? MENSAGEM_BOAS_VINDAS_NOVO_CLIENTE_PADRAO
      : `[Saudação]! Tudo bem? Prazer falar com você! 🎯\nAqui é o atendimento de *${nomeEmpresaAtual}*.\n\nIdentificamos que este número ainda não está cadastrado em nosso sistema. Para agilizarmos o seu atendimento, por favor me informe:\n• Seu *Nome Completo*\n• Seu *CPF*`;

    setOpcoesMenu(menuPadrao);
    setMensagemBoasVindas(boasVindasPadrao);
    setMensagemBoasVindasNovoCliente(boasVindasNovoPadrao);
    await salvarMenuOpcoes(menuPadrao);
    await salvarConfiguracao({
      mensagemBoasVindas: boasVindasPadrao,
      mensagemBoasVindasNovoCliente: boasVindasNovoPadrao
    });
    alert('Menu e boas-vindas restaurados para o padrão com sucesso!');
  };

  const handleSalvarAtendentes = async () => {
    try {
      setSalvandoAtendentes(true);
      await salvarAtendentes(listaAtendentes);
      alert('Equipe de atendentes salva com sucesso!');
    } catch (err: any) {
      alert('Erro ao salvar atendentes: ' + err.message);
    } finally {
      setSalvandoAtendentes(false);
    }
  };

  const handleAtribuirAtendente = (remoteJid: string, atendenteNome: string) => {
    setTriagensPorChat(prev => {
      const atual = prev[remoteJid] || {
        remoteJid,
        clienteNome: 'Cliente',
        demandaResumo: 'Atendimento Aberto',
        atualizadoEm: new Date().toISOString()
      };
      const novo = {
        ...prev,
        [remoteJid]: {
          ...atual,
          atendenteDesignado: atendenteNome,
          atualizadoEm: new Date().toISOString()
        }
      };
      try { localStorage.setItem(chaveTriagensLocal, JSON.stringify(novo)); } catch {}
      return novo;
    });
  };

  const alternarOpcaoCascade = (id: string) => {
    setOpcaoAbertaCascade(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Helper para buscar qualquer nó na árvore
  const buscarNoNaArvore = (nos: OpcaoMenuIA[], id: string): OpcaoMenuIA | null => {
    for (const no of nos) {
      if (no.id === id) return no;
      if (no.subOpcoes && no.subOpcoes.length > 0) {
        const achou = buscarNoNaArvore(no.subOpcoes, id);
        if (achou) return achou;
      }
    }
    return null;
  };

  // Helper para adicionar sub-opção a qualquer nó pai na árvore
  const adicionarSubOpcaoRecursivo = (nos: OpcaoMenuIA[], paiId: string, novoItem: OpcaoMenuIA): OpcaoMenuIA[] => {
    return nos.map(no => {
      if (no.id === paiId) {
        const subs = no.subOpcoes ? [...no.subOpcoes] : [];
        const idx = subs.findIndex(s => s.id === novoItem.id);
        if (idx >= 0) {
          subs[idx] = novoItem;
        } else {
          subs.push(novoItem);
        }
        return { ...no, tipo: 'sub_menu', subOpcoes: subs };
      }
      if (no.subOpcoes && no.subOpcoes.length > 0) {
        return {
          ...no,
          subOpcoes: adicionarSubOpcaoRecursivo(no.subOpcoes, paiId, novoItem)
        };
      }
      return no;
    });
  };

  // Helper para editar qualquer nó existente na árvore
  const atualizarNoNaArvore = (nos: OpcaoMenuIA[], itemModificado: OpcaoMenuIA): OpcaoMenuIA[] => {
    return nos.map(no => {
      if (no.id === itemModificado.id) {
        return { ...no, ...itemModificado };
      }
      if (no.subOpcoes && no.subOpcoes.length > 0) {
        return {
          ...no,
          subOpcoes: atualizarNoNaArvore(no.subOpcoes, itemModificado)
        };
      }
      return no;
    });
  };

  // Helper para remover qualquer nó e sua ramificação na árvore
  const removerNoNaArvore = (nos: OpcaoMenuIA[], idParaRemover: string): OpcaoMenuIA[] => {
    return nos
      .filter(no => no.id !== idParaRemover)
      .map(no => {
        if (no.subOpcoes && no.subOpcoes.length > 0) {
          return {
            ...no,
            subOpcoes: removerNoNaArvore(no.subOpcoes, idParaRemover)
          };
        }
        return no;
      });
  };

  const handleAdicionarOpcao = () => {
    const proximoNumero = String(opcoesMenu.length + 1);
    setOpcaoPaiId(null);
    setSubOpcaoEmEdicao({
      id: `menu-${Date.now()}`,
      numero: proximoNumero,
      titulo: '',
      tipo: 'sub_menu',
      resposta: '',
      subOpcoes: [],
      direcionarAtendente: false
    });
    setModalSubOpcaoAberta(true);
  };

  const handleAdicionarSubOpcao = (opcaoPai: OpcaoMenuIA) => {
    const count = (opcaoPai.subOpcoes || []).length + 1;
    setOpcaoPaiId(opcaoPai.id);
    setSubOpcaoEmEdicao({
      id: `sub-${Date.now()}`,
      numero: String(count),
      titulo: '',
      tipo: 'resposta_direta',
      resposta: '',
      direcionarAtendente: true,
      subOpcoes: []
    });
    setModalSubOpcaoAberta(true);
  };

  const handleEditarQualquerNo = (item: OpcaoMenuIA, paiId?: string) => {
    setOpcaoPaiId(paiId || null);
    setSubOpcaoEmEdicao({ ...item });
    setModalSubOpcaoAberta(true);
  };

  const handleSalvarSubOpcao = () => {
    if (!subOpcaoEmEdicao?.titulo?.trim() || !subOpcaoEmEdicao?.numero?.trim()) {
      alert('Preencha o número e o título da opção.');
      return;
    }

    const itemFinal: OpcaoMenuIA = {
      id: subOpcaoEmEdicao.id || `op-${Date.now()}`,
      numero: subOpcaoEmEdicao.numero.trim(),
      titulo: subOpcaoEmEdicao.titulo.trim(),
      tipo: subOpcaoEmEdicao.tipo || 'resposta_direta',
      resposta: subOpcaoEmEdicao.resposta?.trim() || '',
      direcionarAtendente: subOpcaoEmEdicao.direcionarAtendente ?? true,
      subOpcoes: subOpcaoEmEdicao.subOpcoes || []
    };

    setOpcoesMenu(prev => {
      let novo: OpcaoMenuIA[];
      if (opcaoPaiId) {
        const existe = buscarNoNaArvore(prev, itemFinal.id);
        if (existe) {
          novo = atualizarNoNaArvore(prev, itemFinal);
        } else {
          novo = adicionarSubOpcaoRecursivo(prev, opcaoPaiId, itemFinal);
        }
      } else {
        const idx = prev.findIndex(o => o.id === itemFinal.id);
        if (idx >= 0) {
          novo = [...prev];
          novo[idx] = itemFinal;
        } else {
          novo = [...prev, itemFinal];
        }
      }
      salvarMenuOpcoes(novo);
      return novo;
    });

    setModalSubOpcaoAberta(false);
    setSubOpcaoEmEdicao(null);
    setOpcaoPaiId(null);
  };

  const handleRemoverSubOpcao = (idAlvo: string) => {
    if (!confirm('Deseja excluir esta opção/sub-opção e todas as suas ramificações em cascata?')) return;
    setOpcoesMenu(prev => {
      const novo = removerNoNaArvore(prev, idAlvo);
      salvarMenuOpcoes(novo);
      return novo;
    });
  };

  const handleAdicionarAtendente = () => {
    setAtendenteEmEdicao({
      id: `atendente-${Date.now()}`,
      nome: '',
      telefone: '',
      setor: 'Polícia Federal & Processos de CAC',
      ativo: true,
      padrao: false,
      mensagemApresentacao: ''
    });
    setModalAtendenteAberta(true);
  };

  const handleSalvarAtendente = () => {
    if (!atendenteEmEdicao?.nome?.trim()) {
      alert('Informe o nome do atendente.');
      return;
    }
    setListaAtendentes(prev => {
      let novo: AtendenteIA[];
      const idx = prev.findIndex(a => a.id === atendenteEmEdicao.id);
      if (idx >= 0) {
        novo = [...prev];
        novo[idx] = { ...prev[idx], ...atendenteEmEdicao } as AtendenteIA;
      } else {
        novo = [...prev, atendenteEmEdicao as AtendenteIA];
      }
      if (atendenteEmEdicao.padrao) {
        novo = novo.map(a => ({ ...a, padrao: a.id === atendenteEmEdicao.id }));
      }
      salvarAtendentes(novo);
      return novo;
    });
    setModalAtendenteAberta(false);
    setAtendenteEmEdicao(null);
  };

  const handleDefinirPadraoAtendente = (id: string) => {
    setListaAtendentes(prev => {
      const novo = prev.map(a => ({ ...a, padrao: a.id === id }));
      salvarAtendentes(novo);
      return novo;
    });
  };

  const handleAlternarAtivoAtendente = (id: string) => {
    setListaAtendentes(prev => {
      const novo = prev.map(a => a.id === id ? { ...a, ativo: !a.ativo } : a);
      salvarAtendentes(novo);
      return novo;
    });
  };

  const handleRemoverAtendente = (id: string) => {
    if (listaAtendentes.length <= 1) {
      alert('É necessário manter ao menos 1 atendente cadastrado.');
      return;
    }
    if (!confirm('Deseja excluir este atendente?')) return;
    setListaAtendentes(prev => {
      const novo = prev.filter(a => a.id !== id);
      if (novo.length > 0 && !novo.some(a => a.padrao)) {
        novo[0].padrao = true;
      }
      salvarAtendentes(novo);
      return novo;
    });
  };

  // Sincronizar chave quando carregar do banco
  React.useEffect(() => {
    if (configuracao) {
      setChaveGemini(configuracao.geminiApiKey || '');
      const mod = configuracao.modeloGemini;
      const ehLegadoOuDescontinuado = !mod || mod === 'gemini-1.5-flash' || mod === 'gemini-2.0-flash' || mod === 'gemini-2.5-flash';
      setModeloSelecionado(ehLegadoOuDescontinuado ? 'gemini-3.5-flash-lite' : mod);
    }
  }, [configuracao]);

  const handleTestarChave = async () => {
    if (!chaveGemini.trim()) {
      setResultadoTeste({ ok: false, mensagem: 'Por favor, digite ou cole a sua chave do Gemini.' });
      return;
    }
    setTestandoChave(true);
    setResultadoTeste(null);
    try {
      const res = await testarChaveGemini(chaveGemini, modeloSelecionado);
      setResultadoTeste(res);
      if (res.modelosDisponiveis && res.modelosDisponiveis.length > 0) {
        setModelosDinamicos(res.modelosDisponiveis);
      }
      if (res.ok) {
        const mod = res.modeloFuncionando || modeloSelecionado;
        setModeloSelecionado(mod);
        await salvarConfiguracao({
          geminiApiKey: chaveGemini.trim(),
          modeloGemini: mod
        });
      }
    } catch (err: any) {
      setResultadoTeste({ ok: false, mensagem: err?.message || 'Erro ao validar conexão com o Google.' });
    } finally {
      setTestandoChave(false);
    }
  };

  const [extraindoPadroesAutomatico, setExtraindoPadroesAutomatico] = useState(false);

  const handleExtrairPadroesDoWhatsAppConectado = async () => {
    const apiKey = chaveGemini.trim() || configuracao?.geminiApiKey;
    if (!apiKey) {
      alert('Chave da API Gemini não configurada.');
      return;
    }

    setExtraindoPadroesAutomatico(true);
    try {
      const apiUrl = configuracao?.whatsappApiUrl?.trim();
      const evoKey = configuracao?.whatsappApiKey?.trim();
      const instancia = configuracao?.whatsappInstancia?.trim();

      if (!apiUrl || !evoKey || !instancia) {
        alert('Configure a sua própria instância do WhatsApp (Evolution API) na aba Conexões antes de extrair padrões.');
        return;
      }

      let todasMsgs: any[] = [];
      for (let page = 1; page <= 5; page++) {
        const res = await fetch(`${apiUrl}/chat/findMessages/${instancia}`, {
          method: 'POST',
          headers: { apikey: evoKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ page, limit: 100 })
        });
        const data = await res.json();
        const records = data?.messages?.records || [];
        if (records.length === 0) break;
        todasMsgs.push(...records);
      }

      const msgsFiltradas = todasMsgs.filter(m => {
        const jid = m.key?.remoteJid || '';
        if (jid.includes('@g.us')) return false;
        const txt = m.message?.conversation || m.message?.extendedTextMessage?.text || '';
        return txt && txt.length >= 5 && !txt.startsWith('https://');
      });

      const conversasPorContato: Record<string, any[]> = {};
      for (const m of msgsFiltradas) {
        const jid = m.key?.remoteJid;
        if (!conversasPorContato[jid]) conversasPorContato[jid] = [];
        const fromMe = m.key?.fromMe;
        const txt = m.message?.conversation || m.message?.extendedTextMessage?.text || '';
        conversasPorContato[jid].push({ autor: fromMe ? responsavelAtual : 'Cliente', texto: txt });
      }

      let textoParaAnalise = '';
      let contador = 0;
      for (const msgs of Object.values(conversasPorContato)) {
        if (msgs.length >= 2) {
          contador++;
          textoParaAnalise += `\n--- DIÁLOGO ${contador} ---\n`;
          msgs.reverse();
          for (const m of msgs.slice(-8)) {
            textoParaAnalise += `${m.autor}: ${m.texto}\n`;
          }
        }
      }

      if (!textoParaAnalise.trim()) {
        alert('Nenhuma conversa com texto suficiente encontrada.');
        return;
      }

      const detectados = await analisarConversaParaPadroes(apiKey, textoParaAnalise, modeloSelecionado);
      if (detectados.length === 0) {
        alert('A IA analisou as conversas mas não encontrou novos padrões.');
        return;
      }

      for (const p of detectados) {
        await salvarPadrao({
          categoria: p.categoria,
          perguntaGatilho: p.perguntaGatilho,
          respostaPadrao: p.respostaSugerida,
          aprovado: true,
          origem: 'aprendido_chat'
        });
      }

      alert(`Sucesso! ${detectados.length} padrões foram extraídos das suas conversas reais do WhatsApp e adicionados à lista.`);
    } catch (err: any) {
      alert(`Erro ao extrair padrões: ${err.message}`);
    } finally {
      setExtraindoPadroesAutomatico(false);
    }
  };

  const handleSalvarConfiguracaoCompleta = async (novosDados: any) => {
    setSalvandoConfig(true);
    try {
      await salvarConfiguracao({
        ...novosDados,
        geminiApiKey: chaveGemini.trim(),
        modeloGemini: modeloSelecionado
      });
      alert('Configurações salvas com sucesso!');
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar configurações.');
    } finally {
      setSalvandoConfig(false);
    }
  };

  const [mensagensJaRespondidas, setMensagensJaRespondidas] = useState<Set<string>>(new Set());
  const [chatsPausados, setChatsPausados] = useState<Set<string>>(() => {
    try {
      const salvo = localStorage.getItem(chaveChatsPausadosLocal);
      return salvo ? new Set(JSON.parse(salvo)) : new Set();
    } catch {
      return new Set();
    }
  });

  const alternarPausaChat = (jid: string) => {
    setChatsPausados(prev => {
      const novo = new Set(prev);
      if (novo.has(jid)) {
        novo.delete(jid);
      } else {
        novo.add(jid);
      }
      try {
        localStorage.setItem(chaveChatsPausadosLocal, JSON.stringify(Array.from(novo)));
      } catch (e) {}
      return novo;
    });
  };

  // Auto-Responder Engine em background quando o modo é automático ou fora de expediente
  // (Desativado automaticamente se o Webhook 24/7 na nuvem já estiver sincronizado, evitando respostas duplicadas)
  const autoResponderEmExecucaoRef = useRef(false);
  useEffect(() => {
    const modo = configuracao?.modoOperacao;
    if (modo !== 'automatico' && modo !== 'fora_expediente') return;
    if (webhookStatus.ativo && webhookStatus.sincronizado) return;

    const interval = setInterval(async () => {
      if (autoResponderEmExecucaoRef.current) return;
      autoResponderEmExecucaoRef.current = true;
      try {
      const apiUrl = configuracao?.whatsappApiUrl?.trim();
      const apiKey = configuracao?.whatsappApiKey?.trim();
      const instancia = configuracao?.whatsappInstancia?.trim();
      const geminiKey = chaveGemini.trim() || configuracao?.geminiApiKey;

      if (!geminiKey || !apiUrl || !apiKey || !instancia) return;

      // Verificar se é fora de expediente caso modo seja fora_expediente
      if (modo === 'fora_expediente') {
        const agora = new Date();
        const hora = agora.getHours();
        const diaSemana = agora.getDay(); // 0 = domingo, 6 = sabado
        const ehFimDeSemana = diaSemana === 0 || diaSemana === 6;
        const ehForaHorario = hora < 8 || hora >= 18;
        if (!ehFimDeSemana && !ehForaHorario) {
          // Dentro do expediente: permanece em Copiloto supervisionado
          return;
        }
      }

        const chats = await buscarConversasEvolution(apiUrl, apiKey, instancia);
        for (const chat of chats.slice(0, 10)) {
          if (chat.remoteJid.includes('@g.us')) continue; // ignora grupos
          if (chatsPausados.has(chat.remoteJid)) continue; // atendimento humano ativo para este chat
          if (!chat.lastMessage || chat.lastMessage.fromMe) continue;
          const texto = chat.lastMessage.texto;
          if (!texto || texto.length < 1 || texto.startsWith('📷') || texto.startsWith('🎤') || texto.startsWith('📄')) continue;

          // Chave única para evitar responder 2x a mesma mensagem
          const msgHash = `${chat.remoteJid}_${chat.lastMessage.timestamp || texto}`;
          if (mensagensJaRespondidas.has(msgHash)) continue;

          setMensagensJaRespondidas(prev => new Set(prev).add(msgHash));

          // Verificar se o cliente solicitou transbordo para atendente humano (Opção 5 ou palavras-chave)
          const textoMin = texto.toLowerCase().trim();
          const querHumano = 
            textoMin === '5' || 
            textoMin.includes('atendente') || 
            textoMin.includes('guilherme') || 
            textoMin.includes('falar com alguem') ||
            textoMin.includes('falar com alguém') ||
            textoMin.includes('humano');

          if (querHumano) {
            const nomeAtendentePadrao = listaAtendentes.find(a => a.padrao)?.nome || responsavelAtual;
            const msgHandoff = `Perfeito! Estou transferindo o seu atendimento agora mesmo para *${nomeAtendentePadrao}*. Nossa equipe já foi notificada e responderá aqui em instantes! 🤝`;
            await enviarMensagemEvolution(apiUrl, apiKey, instancia, chat.remoteJid, msgHandoff);
            setChatsPausados(prev => {
              const novo = new Set(prev).add(chat.remoteJid);
              try { localStorage.setItem(chaveChatsPausadosLocal, JSON.stringify(Array.from(novo))); } catch {}
              return novo;
            });
            console.log(`[Auto-Responder] Transbordo humano acionado para ${chat.remoteJid}`);
            continue;
          }

          // Buscar histórico recente da conversa para manter contexto multi-turn com a IA
          let historicoRecente: Array<{ remetente: 'cliente' | 'atendente'; texto: string }> = [];
          try {
            const msgsChat = await buscarMensagensChatEvolution(apiUrl, apiKey, instancia, chat.remoteJid, 8);
            historicoRecente = msgsChat
              .filter(m => m.texto && !m.texto.startsWith('📷') && !m.texto.startsWith('🎤') && !m.texto.startsWith('📄'))
              .slice(-6)
              .map(m => ({
                remetente: m.fromMe ? ('atendente' as const) : ('cliente' as const),
                texto: m.texto
              }));
          } catch (e) {
            // prossegue sem historico em caso de timeout
          }

          const triagemAtual = triagensPorChat[chat.remoteJid];
          const textosCliente = [
            ...historicoRecente.filter(h => h.remetente === 'cliente').map(h => h.texto),
            texto
          ];

          const contexto = identificarClienteEOS(chat.remoteJid, clientes, ordens, {
            textosConversa: textosCliente,
            nomeInformado: triagemAtual?.clienteNome,
            cpfInformado: triagemAtual?.cpf
          });

          // Se identificou cliente cadastrado por CPF/Nome (número diferente) ou extraiu CPF de novo contato, registra no card da conversa sem alterar banco de clientes
          if (contexto.clienteEncontrado && contexto.numeroDiferenteDoCadastro) {
            setTriagensPorChat(prev => {
              const existente = prev[chat.remoteJid];
              const novo = {
                ...prev,
                [chat.remoteJid]: {
                  ...existente,
                  remoteJid: chat.remoteJid,
                  clienteNome: contexto.clienteEncontrado!.nome,
                  cpf: contexto.clienteEncontrado!.cpf || contexto.cpfInformado || existente?.cpf,
                  ehNovoCliente: false,
                  numeroDiferenteDoCadastro: true,
                  telefoneCadastrado: contexto.telefoneCadastrado,
                  identificadoPor: contexto.identificadoPor,
                  demandaResumo: existente?.demandaResumo || 'Atendimento em andamento',
                  atendenteDesignado: existente?.atendenteDesignado || listaAtendentes.find(a => a.padrao)?.nome || responsavelAtual,
                  atualizadoEm: new Date().toISOString()
                }
              };
              try { localStorage.setItem(chaveTriagensLocal, JSON.stringify(novo)); } catch {}
              return novo;
            });
          } else if (!contexto.clienteEncontrado && contexto.cpfInformado) {
            setTriagensPorChat(prev => {
              const existente = prev[chat.remoteJid];
              const novo = {
                ...prev,
                [chat.remoteJid]: {
                  ...existente,
                  remoteJid: chat.remoteJid,
                  clienteNome: existente?.clienteNome || chat.pushName || 'Novo Cliente',
                  cpf: contexto.cpfInformado,
                  ehNovoCliente: true,
                  numeroDiferenteDoCadastro: false,
                  identificadoPor: null,
                  demandaResumo: existente?.demandaResumo || 'Triagem de Novo Contato',
                  atendenteDesignado: existente?.atendenteDesignado || listaAtendentes.find(a => a.padrao)?.nome || responsavelAtual,
                  atualizadoEm: new Date().toISOString()
                }
              };
              try { localStorage.setItem(chaveTriagensLocal, JSON.stringify(novo)); } catch {}
              return novo;
            });
          }

          const padroesFormatados = padroes
            .filter(p => p.aprovado)
            .map(p => ({ perguntaGatilho: p.perguntaGatilho, respostaPadrao: p.respostaPadrao }));

          // Detecção de demanda inteligente para resumo rápido ao despachante
          let demandaDetectada = '';
          let subDetectada = '';
          if (textoMin === '1.1' || textoMin.includes('concessão') || textoMin.includes('concessao') || textoMin.includes('tirar cr')) {
            demandaDetectada = 'Concessão de CR';
            subDetectada = '1.1';
          } else if (textoMin === '1.2' || textoMin.includes('transferência') || textoMin.includes('transferencia') || textoMin.includes('cac x cac')) {
            demandaDetectada = 'Transferência de Arma CAC x CAC';
            subDetectada = '1.2';
          } else if (textoMin === '1.3' || textoMin.includes('progressão') || textoMin.includes('progressao') || textoMin.includes('nivel') || textoMin.includes('nível')) {
            demandaDetectada = 'Progressão de Nível';
            subDetectada = '1.3';
          } else if (textoMin === '2.1' || textoMin.includes('ctf') || textoMin.includes('regularidade')) {
            demandaDetectada = 'Atualizar CTF IBAMA';
            subDetectada = '2.1';
          } else if (textoMin === '2.2' || textoMin.includes('manejo') || textoMin.includes('javali') || textoMin.includes('simaf')) {
            demandaDetectada = 'Manejo de Javali SIMAF';
            subDetectada = '2.2';
          } else if (textoMin === '3' || textoMin.includes('ordem') || textoMin.includes('minha os')) {
            demandaDetectada = 'Consulta de O.S.';
            subDetectada = '3';
          } else if (textoMin === '4' || textoMin.includes('laudo') || textoMin.includes('psicologico') || textoMin.includes('tiro')) {
            demandaDetectada = 'Agendamento de Laudos';
            subDetectada = '4';
          } else if (textoMin === '5' || querHumano) {
            demandaDetectada = 'Falar com Atendente';
            subDetectada = '5';
          }

          if (demandaDetectada) {
            setTriagensPorChat(prev => {
              const existente = prev[chat.remoteJid];
              const novo = {
                ...prev,
                [chat.remoteJid]: {
                  ...existente,
                  remoteJid: chat.remoteJid,
                  clienteNome: contexto.clienteEncontrado?.nome || existente?.clienteNome || chat.pushName || 'Cliente',
                  cpf: contexto.clienteEncontrado?.cpf || contexto.cpfInformado || existente?.cpf,
                  ehNovoCliente: !contexto.clienteEncontrado,
                  numeroDiferenteDoCadastro: contexto.numeroDiferenteDoCadastro,
                  telefoneCadastrado: contexto.telefoneCadastrado,
                  identificadoPor: contexto.identificadoPor,
                  demandaResumo: demandaDetectada,
                  subOpcaoEscolhida: subDetectada,
                  atualizadoEm: new Date().toISOString(),
                  atendenteDesignado: existente?.atendenteDesignado || listaAtendentes.find(a => a.padrao)?.nome || responsavelAtual
                }
              };
              try { localStorage.setItem(chaveTriagensLocal, JSON.stringify(novo)); } catch {}
              return novo;
            });
          }

          // Consulta dinâmica de O.S. por CPF caso cliente digite um CPF válido (sem mencionar GRU)
          const cpfExtraidoMsg = extrairCpfDeTexto(texto);
          const cpfDigitos = cpfExtraidoMsg ? cpfExtraidoMsg.replace(/\D/g, '') : texto.replace(/\D/g, '');
          let resumoOSDinamico = contexto.resumoOS;
          if (cpfDigitos.length === 11 && validarCpf(cpfDigitos)) {
            const ordensCpf = ordens.filter(o => o.cpf && o.cpf.replace(/\D/g, '') === cpfDigitos);
            if (ordensCpf.length > 0) {
              resumoOSDinamico = ordensCpf.map(os => {
                const srv = os.servicos?.map(s => `• ${s.nome} [Execução: ${s.statusExecucao || 'Em Andamento'}]`).join(', ') || 'Processamento em andamento';
                return `Ordem de Serviço #${os.numero || os.id.slice(0, 6)}: ${srv}`;
              }).join(' | ');
            }
          }

          const dadosLeadJaColetados = !contexto.clienteEncontrado
            ? {
                nome: triagemAtual?.ehNovoCliente ? triagemAtual?.clienteNome : undefined,
                cpf: triagemAtual?.cpf || contexto.cpfInformado
              }
            : undefined;

          const resposta = await gerarRespostaAtendimento(
            geminiKey,
            {
              empresaNome: nomeEmpresaAtual,
              responsavelNome: responsavelAtual,
              mensagemCliente: texto,
              clienteNome: contexto.clienteEncontrado?.nome || dadosLeadJaColetados?.nome || chat.pushName || '',
              clienteCadastrado: Boolean(contexto.clienteEncontrado),
              identificadoPor: contexto.identificadoPor,
              numeroDiferenteDoCadastro: contexto.numeroDiferenteDoCadastro,
              dadosLeadJaColetados,
              regrasNegocio: `${configuracao?.regrasNegocio || ''}\n\nINFORMAÇÃO DO SISTEMA SOBRE ESTE CLIENTE:\n${resumoOSDinamico}`,
              tomDeVoz: configuracao?.tomDeVoz,
              mensagemBoasVindas: configuracao?.mensagemBoasVindas || mensagemBoasVindas,
              mensagemBoasVindasNovoCliente: configuracao?.mensagemBoasVindasNovoCliente || mensagemBoasVindasNovoCliente,
              padroesAprovados: padroesFormatados,
              historicoRecente,
              menuOpcoes: opcoesMenu,
              atendentes: listaAtendentes,
              ...montarDadosDinamicosParaIA(contexto.clienteEncontrado)
            },
            modeloSelecionado,
            0.5
          );

          if (resposta && resposta.trim()) {
            const matchLead = resposta.match(/\[DADOS_NOVO_CLIENTE\]\s*Nome:\s*([^|\n]+)\|\s*CPF:\s*([^\n]+)/i);
            const matchTriagem = resposta.includes('[FICHA DE TRIAGEM]');

            if (matchLead || matchTriagem) {
              const nomeLead = matchLead ? matchLead[1].trim() : undefined;
              const cpfLeadRaw = matchLead ? matchLead[2].trim() : undefined;
              const cpfLeadFormatado = cpfLeadRaw && validarCpf(cpfLeadRaw) ? formatarCpf(cpfLeadRaw) : (contexto.cpfInformado || undefined);

              // Revalida com os dados recém-informados: se já for cliente cadastrado, apenas sinaliza número diferente (sem alterar banco)
              const ctxPosResposta = identificarClienteEOS(chat.remoteJid, clientes, ordens, {
                textosConversa: textosCliente,
                nomeInformado: nomeLead || triagemAtual?.clienteNome,
                cpfInformado: cpfLeadFormatado || triagemAtual?.cpf
              });

              const matchDemanda = resposta.match(/\[FICHA DE TRIAGEM\].*?Demanda:\s*(.+)/i);
              const demanda = matchDemanda ? matchDemanda[1].trim() : undefined;

              setTriagensPorChat(prev => {
                const existente = prev[chat.remoteJid];
                const novo = {
                  ...prev,
                  [chat.remoteJid]: {
                    ...existente,
                    remoteJid: chat.remoteJid,
                    clienteNome: ctxPosResposta.clienteEncontrado?.nome || nomeLead || existente?.clienteNome || chat.pushName || 'Cliente',
                    cpf: ctxPosResposta.clienteEncontrado?.cpf || cpfLeadFormatado || existente?.cpf,
                    ehNovoCliente: !ctxPosResposta.clienteEncontrado,
                    numeroDiferenteDoCadastro: ctxPosResposta.numeroDiferenteDoCadastro,
                    telefoneCadastrado: ctxPosResposta.telefoneCadastrado,
                    identificadoPor: ctxPosResposta.identificadoPor,
                    demandaResumo: demanda || existente?.demandaResumo || (!ctxPosResposta.clienteEncontrado ? 'Novo Cliente — Dados Coletados' : 'Demanda Identificada'),
                    atualizadoEm: new Date().toISOString(),
                    atendenteDesignado: existente?.atendenteDesignado || listaAtendentes.find(a => a.padrao)?.nome || responsavelAtual
                  }
                };
                try { localStorage.setItem(chaveTriagensLocal, JSON.stringify(novo)); } catch {}
                return novo;
              });
            }

            // Envia ao cliente o texto limpo (removendo todas as tags internas da central)
            const textoParaEnviar = resposta
              .replace(/^\[(?:FICHA DE TRIAGEM|DADOS_NOVO_CLIENTE)\].*$/gim, '')
              .replace(/\[(?:FICHA DE TRIAGEM|DADOS_NOVO_CLIENTE)\][^\n]*/gi, '')
              .trim();
            if (textoParaEnviar) {
              await enviarMensagemEvolution(apiUrl, apiKey, instancia, chat.remoteJid, textoParaEnviar);
              console.log(`[Auto-Responder] Resposta automática enviada para ${chat.remoteJid}`);
            }
          }
        }
      } catch (err) {
        console.error('Erro no Auto-Responder:', err);
      } finally {
        autoResponderEmExecucaoRef.current = false;
      }
    }, 12000); // Checa a cada 12 segundos

    return () => clearInterval(interval);
  }, [
    configuracao?.modoOperacao,
    configuracao?.whatsappApiKey,
    configuracao?.mensagemBoasVindas,
    configuracao?.mensagemBoasVindasNovoCliente,
    webhookStatus.ativo,
    webhookStatus.sincronizado,
    modeloSelecionado,
    chaveGemini,
    clientes,
    ordens,
    padroes,
    mensagensJaRespondidas,
    chatsPausados,
    triagensPorChat,
    mensagemBoasVindas,
    mensagemBoasVindasNovoCliente,
    opcoesMenu,
    listaAtendentes
  ]);

  const handleSalvarModoOperacao = async (novoModo: ModoOperacaoIA) => {
    try {
      await salvarConfiguracao({ modoOperacao: novoModo });
    } catch (err) {
      console.error(err);
    }
  };

  const carregarChatsWhatsApp = async () => {
    const apiUrl = configuracao?.whatsappApiUrl?.trim();
    const apiKey = configuracao?.whatsappApiKey?.trim();
    const instancia = configuracao?.whatsappInstancia?.trim();

    if (!apiUrl || !apiKey || !instancia) {
      setChatsWhatsApp([]);
      setStatusEvolution({ conectado: false, state: 'unconfigured' });
      return;
    }

    setCarregandoChats(true);
    try {
      const chats = await buscarConversasEvolution(apiUrl, apiKey, instancia);
      setChatsWhatsApp(chats);
      if (chats.length > 0 && !chatSelecionado) {
        selecionarChat(chats[0]);
      }
    } catch (err) {
      console.error('Erro ao carregar conversas do WhatsApp:', err);
    } finally {
      setCarregandoChats(false);
    }
  };

  const selecionarChat = async (chat: WhatsAppChat) => {
    setChatSelecionado(chat);
    setRespostaSugeridaLive('');
    setStatusEnvioLive(null);

    const apiUrl = configuracao?.whatsappApiUrl?.trim();
    const apiKey = configuracao?.whatsappApiKey?.trim();
    const instancia = configuracao?.whatsappInstancia?.trim();
    if (!apiUrl || !apiKey || !instancia) {
      setMensagensChatLive([]);
      return;
    }

    setCarregandoMensagensLive(true);

    try {
      const msgs = await buscarMensagensChatEvolution(apiUrl, apiKey, instancia, chat.remoteJid, 20);
      setMensagensChatLive(msgs);
    } catch (err) {
      console.error(err);
    } finally {
      setCarregandoMensagensLive(false);
    }
  };

  const handleTestarConexaoEvolution = async () => {
    const apiUrl = configuracao?.whatsappApiUrl?.trim();
    const apiKey = configuracao?.whatsappApiKey?.trim();
    const instancia = configuracao?.whatsappInstancia?.trim();
    if (!apiUrl || !apiKey || !instancia) {
      setStatusEvolution({ conectado: false, state: 'unconfigured' });
      return;
    }

    setTestandoEvolution(true);

    try {
      const res = await verificarConexaoEvolution(apiUrl, apiKey, instancia);
      setStatusEvolution({ conectado: res.conectado, state: res.state });
      const wh = await consultarWebhookEvolution(apiUrl, apiKey, instancia);
      if (wh.ok) {
        setWebhookStatus({
          ativo: wh.ativo,
          url: wh.url,
          sincronizado: Boolean(wh.ativo && urlWebhookSupabase && wh.url === urlWebhookSupabase)
        });
      }
      if (res.conectado) {
        setQrCodeBase64(null);
        setPairingCodeEvolution(null);
        setErroQrCode(null);
        carregarChatsWhatsApp();
      }
    } catch (err) {
      setStatusEvolution({ conectado: false, state: 'error' });
    } finally {
      setTestandoEvolution(false);
    }
  };

  const handleSincronizarWebhook247 = async (ativar: boolean) => {
    const apiUrl = configuracao?.whatsappApiUrl?.trim();
    const apiKey = configuracao?.whatsappApiKey?.trim();
    const instancia = configuracao?.whatsappInstancia?.trim();
    if (!apiUrl || !apiKey || !instancia || !urlWebhookSupabase) {
      setFeedbackWebhook({ ok: false, msg: 'Verifique a conexão do WhatsApp e o VITE_SUPABASE_URL.' });
      return;
    }

    setConfigurandoWebhook(true);
    setFeedbackWebhook(null);
    try {
      // Primeiro garante que a configuração atual (chave Gemini, modo, etc.) está salva no Supabase
      if (chaveGemini.trim() && chaveGemini.trim() !== (configuracao?.geminiApiKey || '').trim()) {
        await salvarConfiguracao({
          geminiApiKey: chaveGemini.trim(),
          modeloGemini: modeloSelecionado
        });
      }

      const res = await configurarWebhookEvolution(apiUrl, apiKey, instancia, urlWebhookSupabase, ativar);
      if (res.ok) {
        setWebhookStatus({
          ativo: ativar,
          url: ativar ? urlWebhookSupabase : '',
          sincronizado: ativar
        });
        setFeedbackWebhook({
          ok: true,
          msg: ativar
            ? 'Webhook 24/7 sincronizado na Evolution API! Lembre-se de garantir que a função whatsapp-webhook já foi publicada no Supabase.'
            : 'Webhook 24/7 desativado na Evolution API.'
        });
      } else {
        setFeedbackWebhook({ ok: false, msg: res.error || 'Falha ao configurar webhook na Evolution API.' });
      }
    } catch (err: any) {
      setFeedbackWebhook({ ok: false, msg: err?.message || 'Erro ao sincronizar webhook.' });
    } finally {
      setConfigurandoWebhook(false);
    }
  };

  const handleGerarQrCodeEvolution = async () => {
    const apiUrl = configuracao?.whatsappApiUrl?.trim();
    const apiKey = configuracao?.whatsappApiKey?.trim();
    const instancia = configuracao?.whatsappInstancia?.trim();
    if (!apiUrl || !apiKey || !instancia) {
      setErroQrCode('Instância WhatsApp não configurada.');
      return;
    }

    setGerandoQrCode(true);
    setErroQrCode(null);
    setQrCodeBase64(null);
    setPairingCodeEvolution(null);

    try {
      const res = await obterQrCodeEvolution(apiUrl, apiKey, instancia);
      if (res.conectado) {
        setStatusEvolution({ conectado: true, state: 'open' });
        carregarChatsWhatsApp();
      } else if (res.ok && (res.base64 || res.pairingCode)) {
        setQrCodeBase64(res.base64 || null);
        setPairingCodeEvolution(res.pairingCode || null);
        setStatusEvolution({ conectado: false, state: 'connecting' });
      } else {
        setErroQrCode(res.error || 'Não foi possível gerar o QR Code.');
      }
    } catch (err: any) {
      setErroQrCode(err?.message || 'Falha ao solicitar QR Code.');
    } finally {
      setGerandoQrCode(false);
    }
  };

  // Verifica status real da Evolution API ao montar / carregar config
  useEffect(() => {
    if (!whatsappConfigurado) {
      setStatusEvolution({ conectado: false, state: 'unconfigured' });
      return;
    }
    handleTestarConexaoEvolution();
  }, [configuracao?.whatsappApiUrl, configuracao?.whatsappApiKey, configuracao?.whatsappInstancia]);

  // Enquanto o QR Code estiver exibido na tela, verifica a cada 5s se o celular já pareou
  useEffect(() => {
    if (!qrCodeBase64 && !pairingCodeEvolution) return;
    const timer = setInterval(async () => {
      const apiUrl = configuracao?.whatsappApiUrl?.trim();
      const apiKey = configuracao?.whatsappApiKey?.trim();
      const instancia = configuracao?.whatsappInstancia?.trim();
      if (!apiUrl || !apiKey || !instancia) return;
      const res = await verificarConexaoEvolution(apiUrl, apiKey, instancia);
      if (res.conectado) {
        setStatusEvolution({ conectado: true, state: 'open' });
        setQrCodeBase64(null);
        setPairingCodeEvolution(null);
        setErroQrCode(null);
        carregarChatsWhatsApp();
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [qrCodeBase64, pairingCodeEvolution, configuracao?.whatsappApiUrl, configuracao?.whatsappApiKey, configuracao?.whatsappInstancia]);

  const normalizarNomeComparacao = (valor: string) =>
    (valor || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

  const obterNomeExibicaoChat = (chat: WhatsAppChat): string => {
    const cli = identificarClienteEOS(chat.remoteJid, clientes, ordens).clienteEncontrado;
    if (cli?.nome) return cli.nome;
    const push = (chat.pushName || '').trim();
    if (push && push.toLowerCase() !== 'você' && push.toLowerCase() !== 'voce') return push;
    return chat.remoteJid.replace(/@.*/, '');
  };

  const chatPertenceAProfissional = (chat: WhatsAppChat): { match: boolean; tipo?: 'Tiro' | 'Psicológico'; nomeProf?: string } => {
    const pushNorm = normalizarNomeComparacao(obterNomeExibicaoChat(chat));
    if (!pushNorm || pushNorm.length < 3) return { match: false };
    const stopWords = new Set(['dr', 'dra', 'doutor', 'doutora', 'psicologo', 'psicologa', 'psi', 'instrutor', 'instrutora', 'prof', 'iat', 'tiro', 'clube', 'de', 'da', 'do', 'dos', 'das']);
    const tokensChat = pushNorm.split(/[^a-z0-9]+/).filter(t => t.length >= 3 && !stopWords.has(t));

    const ativos = (profissionais || []).filter(p => p.ativo !== false && p.nome);
    for (const p of ativos) {
      const profNorm = normalizarNomeComparacao(p.nome);
      const tokensProf = profNorm.split(/[^a-z0-9]+/).filter(t => t.length >= 3 && !stopWords.has(t));
      const primeiroTokenProf = tokensProf[0] || '';

      if (
        (profNorm.length >= 3 && (pushNorm.includes(profNorm) || profNorm.includes(pushNorm))) ||
        (primeiroTokenProf.length >= 4 && tokensChat.includes(primeiroTokenProf)) ||
        (tokensProf.length >= 2 && tokensProf.filter(t => tokensChat.includes(t)).length >= 2)
      ) {
        return { match: true, tipo: p.tipo, nomeProf: p.nome };
      }
    }
    return { match: false };
  };

  const handleImportarConversasParaExtrator = async () => {
    const apiUrl = configuracao?.whatsappApiUrl?.trim();
    const apiKey = configuracao?.whatsappApiKey?.trim();
    const instancia = configuracao?.whatsappInstancia?.trim();
    if (!apiUrl || !apiKey || !instancia) {
      alert('Conecte sua instância do WhatsApp na aba Conexões primeiro.');
      return;
    }
    if (chatsSelecionadosExtrator.length === 0) {
      alert('Selecione pelo menos uma conversa acima para importar.');
      return;
    }

    setImportandoChatsExtrator(true);
    cancelarImportacaoRef.current = false;
    const total = chatsSelecionadosExtrator.length;
    setProgressoImportacaoExtrator({ atual: 0, total });

    try {
      const blocos: string[] = [];
      const limiteMsgsPorChat = total > 40 ? 10 : 25;
      const tamanhoLote = 5;
      let processados = 0;

      for (let i = 0; i < total; i += tamanhoLote) {
        if (cancelarImportacaoRef.current) break;
        const lote = chatsSelecionadosExtrator.slice(i, i + tamanhoLote);

        const resultadosLote = await Promise.all(
          lote.map(async jid => {
            try {
              const chatInfo = chatsWhatsApp.find(c => c.remoteJid === jid);
              const profMatch = chatInfo ? chatPertenceAProfissional(chatInfo) : { match: false };
              const nomeBase = chatInfo ? obterNomeExibicaoChat(chatInfo) : jid.replace(/@.*/, '');
              const rotuloContato = profMatch.match
                ? `${profMatch.nomeProf} (${profMatch.tipo === 'Psicológico' ? 'Psicólogo' : 'Instrutor de Tiro'})`
                : nomeBase;

              const msgs = await buscarMensagensChatEvolution(apiUrl, apiKey, instancia, jid, limiteMsgsPorChat);
              const linhas = msgs
                .filter(m => m.texto && !m.texto.startsWith('📷') && !m.texto.startsWith('🎤'))
                .map(m => `${m.fromMe ? responsavelAtual : rotuloContato}: ${m.texto}`);

              if (linhas.length > 0) {
                return `=== CONVERSA COM ${rotuloContato.toUpperCase()} ===\n${linhas.join('\n')}`;
              }
              return null;
            } catch {
              return null;
            }
          })
        );

        for (const bloco of resultadosLote) {
          if (bloco) blocos.push(bloco);
        }

        processados = Math.min(total, i + lote.length);
        setProgressoImportacaoExtrator({ atual: processados, total });
      }

      if (blocos.length === 0) {
        alert('Nenhuma mensagem de texto encontrada nas conversas selecionadas.');
      } else {
        setTextoConversaReal(blocos.join('\n\n'));
      }
    } catch (err: any) {
      alert(`Erro ao importar conversas: ${err?.message || 'Falha de comunicação'}`);
    } finally {
      setImportandoChatsExtrator(false);
      setProgressoImportacaoExtrator(null);
    }
  };

  useEffect(() => {
    if (abaAtiva === 'whatsapp_live') {
      carregarChatsWhatsApp();
    }
  }, [abaAtiva]);

  const montarDadosDinamicosParaIA = (clienteEncontrado?: { nome?: string; cpf?: string; filiadoProTiro?: boolean; clubeFiliado?: string } | null) => {
    const tabelaServicos = (servicos || []).map(s => ({
      nome: s.nome,
      valorPadrao: Number(s.valorPadrao) || 0,
      valorFiliado: s.valorFiliado != null ? Number(s.valorFiliado) : undefined,
      taxaPF: s.taxaPF != null ? Number(s.taxaPF) : undefined,
      exigeGRU: s.exigeGRU,
      categoria: s.categoria
    }));

    const tabelaLaudos = {
      profissionais: (profissionais || [])
        .filter(p => p.ativo !== false)
        .map(p => ({
          nome: p.nome,
          tipo: p.tipo,
          valorLaudo: Number(p.valorLaudo) || 0,
          locaisNomes: (p.locaisIds || [])
            .map(id => locais.find(l => l.id === id)?.nome)
            .filter((n): n is string => Boolean(n))
        })),
      locais: (locais || [])
        .filter(l => l.ativo !== false)
        .map(l => ({
          nome: l.nome,
          taxaPistaDia: Number(l.taxaPistaDia) || 0
        }))
    };

    let agendamentosCliente: Array<{
      tipo: string;
      data: string;
      horario: string;
      local: string;
      profissional: string;
      valor?: number;
      confirmado?: boolean;
      status?: string;
    }> = [];

    if (clienteEncontrado && (clienteEncontrado.cpf || clienteEncontrado.nome)) {
      const cpfLimpo = (clienteEncontrado.cpf || '').replace(/\D/g, '');
      const nomeNorm = normalizarNomeComparacao(clienteEncontrado.nome || '');
      agendamentosCliente = (agendamentos || [])
        .filter(ag => {
          const cpfAg = (ag.clienteCPF || '').replace(/\D/g, '');
          if (cpfLimpo.length === 11 && cpfAg.length === 11) return cpfLimpo === cpfAg;
          return nomeNorm.length >= 4 && normalizarNomeComparacao(ag.clienteNome || '') === nomeNorm;
        })
        .slice(0, 6)
        .map(ag => ({
          tipo: ag.tipo,
          data: ag.data,
          horario: ag.horario,
          local: ag.local,
          profissional: ag.profissional,
          valor: ag.valor,
          confirmado: ag.confirmado,
          status: ag.status
        }));
    }

    return {
      clienteFiliado: Boolean(clienteEncontrado?.filiadoProTiro || clienteEncontrado?.clubeFiliado),
      clubeFiliado: clienteEncontrado?.clubeFiliado || (clienteEncontrado?.filiadoProTiro ? (usuario?.dadosEmpresa?.clubeParceiroPadrao || 'Clube Parceiro') : undefined),
      tabelaServicos,
      tabelaLaudos,
      agendamentosCliente
    };
  };

  const handleGerarRespostaCopilotoLive = async () => {
    if (!chatSelecionado) return;
    const apiKey = chaveGemini.trim() || configuracao?.geminiApiKey;
    if (!apiKey) {
      alert('Configure a chave da API Gemini na aba Conexões.');
      return;
    }

    setGerandoSugestaoLive(true);
    try {
      const triagemAtual = triagensPorChat[chatSelecionado.remoteJid];
      const textosClienteLive = mensagensChatLive.filter(m => !m.fromMe).map(m => m.texto);
      const contexto = identificarClienteEOS(chatSelecionado.remoteJid, clientes, ordens, {
        textosConversa: textosClienteLive,
        nomeInformado: triagemAtual?.clienteNome,
        cpfInformado: triagemAtual?.cpf
      });
      const ultimaMensagemCliente = textosClienteLive.slice(-1)[0] || chatSelecionado.lastMessage?.texto || 'Olá, gostaria de informações sobre os serviços de CAC';

      const padroesFormatados = padroes
        .filter(p => p.aprovado)
        .map(p => ({ perguntaGatilho: p.perguntaGatilho, respostaPadrao: p.respostaPadrao }));

      const historicoFormatado = mensagensChatLive.slice(-6).map(m => ({
        remetente: m.fromMe ? ('atendente' as const) : ('cliente' as const),
        texto: m.texto
      }));

      const dadosLeadJaColetados = !contexto.clienteEncontrado
        ? {
            nome: triagemAtual?.ehNovoCliente ? triagemAtual?.clienteNome : undefined,
            cpf: triagemAtual?.cpf || contexto.cpfInformado
          }
        : undefined;

      const resposta = await gerarRespostaAtendimento(
        apiKey,
        {
          empresaNome: nomeEmpresaAtual,
          responsavelNome: responsavelAtual,
          mensagemCliente: ultimaMensagemCliente,
          clienteNome: contexto.clienteEncontrado?.nome || dadosLeadJaColetados?.nome || chatSelecionado.pushName || '',
          clienteCadastrado: Boolean(contexto.clienteEncontrado),
          identificadoPor: contexto.identificadoPor,
          numeroDiferenteDoCadastro: contexto.numeroDiferenteDoCadastro,
          dadosLeadJaColetados,
          regrasNegocio: `${configuracao?.regrasNegocio || ''}\n\nINFORMAÇÃO DO SISTEMA SOBRE ESTE CLIENTE:\n${contexto.resumoOS}`,
          tomDeVoz: configuracao?.tomDeVoz,
          mensagemBoasVindas: configuracao?.mensagemBoasVindas || mensagemBoasVindas,
          mensagemBoasVindasNovoCliente: configuracao?.mensagemBoasVindasNovoCliente || mensagemBoasVindasNovoCliente,
          padroesAprovados: padroesFormatados,
          historicoRecente: historicoFormatado,
          menuOpcoes: opcoesMenu,
          atendentes: listaAtendentes,
          ...montarDadosDinamicosParaIA(contexto.clienteEncontrado)
        },
        modeloSelecionado,
        configuracao?.temperatura || 0.6
      );

      // Processa tags internas (sem enviar ao cliente)
      const matchLead = resposta.match(/\[DADOS_NOVO_CLIENTE\]\s*Nome:\s*([^|\n]+)\|\s*CPF:\s*([^\n]+)/i);
      const matchDemanda = resposta.match(/\[FICHA DE TRIAGEM\].*?Demanda:\s*(.+)/i);
      if (matchLead || matchDemanda) {
        const nomeLead = matchLead ? matchLead[1].trim() : undefined;
        const cpfLeadRaw = matchLead ? matchLead[2].trim() : undefined;
        const cpfLeadFormatado = cpfLeadRaw && validarCpf(cpfLeadRaw) ? formatarCpf(cpfLeadRaw) : (contexto.cpfInformado || undefined);
        const ctxPos = identificarClienteEOS(chatSelecionado.remoteJid, clientes, ordens, {
          textosConversa: textosClienteLive,
          nomeInformado: nomeLead || triagemAtual?.clienteNome,
          cpfInformado: cpfLeadFormatado || triagemAtual?.cpf
        });
        setTriagensPorChat(prev => {
          const existente = prev[chatSelecionado.remoteJid];
          const novo = {
            ...prev,
            [chatSelecionado.remoteJid]: {
              ...existente,
              remoteJid: chatSelecionado.remoteJid,
              clienteNome: ctxPos.clienteEncontrado?.nome || nomeLead || existente?.clienteNome || chatSelecionado.pushName || 'Cliente',
              cpf: ctxPos.clienteEncontrado?.cpf || cpfLeadFormatado || existente?.cpf,
              ehNovoCliente: !ctxPos.clienteEncontrado,
              numeroDiferenteDoCadastro: ctxPos.numeroDiferenteDoCadastro,
              telefoneCadastrado: ctxPos.telefoneCadastrado,
              identificadoPor: ctxPos.identificadoPor,
              demandaResumo: matchDemanda?.[1]?.trim() || existente?.demandaResumo || (!ctxPos.clienteEncontrado ? 'Novo Cliente — Dados Coletados' : 'Demanda Identificada'),
              atualizadoEm: new Date().toISOString(),
              atendenteDesignado: existente?.atendenteDesignado || listaAtendentes.find(a => a.padrao)?.nome || 'Guilherme Gomes'
            }
          };
          try { localStorage.setItem('gcac_triagens_whatsapp', JSON.stringify(novo)); } catch {}
          return novo;
        });
      }

      const respostaLimpa = resposta
        .replace(/^\[(?:FICHA DE TRIAGEM|DADOS_NOVO_CLIENTE)\].*$/gim, '')
        .replace(/\[(?:FICHA DE TRIAGEM|DADOS_NOVO_CLIENTE)\][^\n]*/gi, '')
        .trim();

      setRespostaSugeridaLive(respostaLimpa);
    } catch (err: any) {
      alert(`Erro ao gerar resposta com a IA: ${err.message}`);
    } finally {
      setGerandoSugestaoLive(false);
    }
  };

  const handleEnviarMensagemLive = async () => {
    if (!chatSelecionado || !respostaSugeridaLive.trim()) return;

    setEnviandoMensagemLive(true);
    setStatusEnvioLive(null);

    const apiUrl = configuracao?.whatsappApiUrl?.trim();
    const apiKey = configuracao?.whatsappApiKey?.trim();
    const instancia = configuracao?.whatsappInstancia?.trim();
    if (!apiUrl || !apiKey || !instancia) {
      setStatusEnvioLive({ ok: false, msg: 'Instância do WhatsApp não configurada para sua empresa.' });
      setEnviandoMensagemLive(false);
      return;
    }

    try {
      const res = await enviarMensagemEvolution(
        apiUrl,
        apiKey,
        instancia,
        chatSelecionado.remoteJid,
        respostaSugeridaLive.trim()
      );

      if (res.sucesso) {
        setStatusEnvioLive({ ok: true, msg: 'Mensagem enviada com sucesso pelo WhatsApp!' });
        setMensagensChatLive(prev => [
          ...prev,
          {
            id: String(Date.now()),
            fromMe: true,
            texto: respostaSugeridaLive.trim(),
            timestamp: Date.now() / 1000
          }
        ]);
        setRespostaSugeridaLive('');
      } else {
        setStatusEnvioLive({ ok: false, msg: res.error || 'Erro ao enviar mensagem.' });
      }
    } catch (err: any) {
      setStatusEnvioLive({ ok: false, msg: err.message || 'Erro ao enviar mensagem.' });
    } finally {
      setEnviandoMensagemLive(false);
    }
  };

  const handleEnviarMensagemSimulador = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputMensagem.trim() || gerandoResposta) return;

    const textoUsuario = inputMensagem.trim();
    setInputMensagem('');

    const novaMensagemCliente = {
      id: String(Date.now()),
      remetente: 'cliente' as const,
      texto: textoUsuario,
      hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    };

    setMensagensChat(prev => [...prev, novaMensagemCliente]);
    setGerandoResposta(true);

    try {
      const apiKey = chaveGemini.trim() || configuracao?.geminiApiKey;
      if (!apiKey) {
        throw new Error('Configure e salve a chave da API Gemini na aba Conexões para testar o Copiloto.');
      }

      const padroesFormatados = padroes
        .filter(p => p.aprovado)
        .map(p => ({ perguntaGatilho: p.perguntaGatilho, respostaPadrao: p.respostaPadrao }));

      const historicoRecente = mensagensChat.slice(-6).map(m => ({
        remetente: m.remetente === 'cliente' ? ('cliente' as const) : ('atendente' as const),
        texto: m.texto
      }));

      const clienteSimuladoObj = clientes.find(
        c => c.nome.toLowerCase().trim() === clienteSimuladoNome.toLowerCase().trim()
      ) || null;
      const clienteSimuladoCadastrado = Boolean(clienteSimuladoObj);

      const respostaIA = await gerarRespostaAtendimento(
        apiKey,
        {
          empresaNome: nomeEmpresaAtual,
          responsavelNome: responsavelAtual,
          mensagemCliente: textoUsuario,
          clienteNome: clienteSimuladoNome,
          clienteCadastrado: clienteSimuladoCadastrado,
          regrasNegocio: configuracao?.regrasNegocio,
          tomDeVoz: configuracao?.tomDeVoz,
          mensagemBoasVindas: configuracao?.mensagemBoasVindas || mensagemBoasVindas,
          mensagemBoasVindasNovoCliente: configuracao?.mensagemBoasVindasNovoCliente || mensagemBoasVindasNovoCliente,
          padroesAprovados: padroesFormatados,
          historicoRecente,
          menuOpcoes: opcoesMenu,
          atendentes: listaAtendentes,
          ...montarDadosDinamicosParaIA(clienteSimuladoObj)
        },
        modeloSelecionado,
        configuracao?.temperatura || 0.6
      );

      setMensagensChat(prev => [
        ...prev,
        {
          id: String(Date.now() + 1),
          remetente: 'ia',
          texto: respostaIA,
          hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } catch (err: any) {
      setMensagensChat(prev => [
        ...prev,
        {
          id: String(Date.now() + 1),
          remetente: 'ia',
          texto: `⚠️ Erro ao gerar resposta: ${err?.message || 'Falha na comunicação com a IA'}. Verifique se a sua chave de API está ativa na aba "Conexões".`,
          hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setGerandoResposta(false);
    }
  };

  const handleAnalisarConversaReal = async () => {
    if (!textoConversaReal.trim()) {
      alert('Cole o trecho da conversa do WhatsApp para a IA analisar.');
      return;
    }
    const apiKey = chaveGemini.trim() || configuracao?.geminiApiKey;
    if (!apiKey) {
      alert('Insira sua Chave Gemini na aba Conexões antes de analisar.');
      return;
    }

    setAnalisandoConversa(true);
    setProgressoAnaliseIA(null);
    try {
      // Se o texto importado for muito grande (várias conversas), divide automaticamente em lotes seguros para o Gemini
      const MAX_CHARS_LOTE = 25000;
      const blocosConversa = textoConversaReal.split(/\n\n(?==== CONVERSA COM )/);
      const lotesTexto: string[] = [];
      let loteAtual = '';

      for (const bloco of blocosConversa) {
        if (loteAtual && (loteAtual.length + bloco.length + 2) > MAX_CHARS_LOTE) {
          lotesTexto.push(loteAtual);
          loteAtual = bloco.slice(0, MAX_CHARS_LOTE);
        } else {
          loteAtual = loteAtual ? `${loteAtual}\n\n${bloco}` : bloco.slice(0, MAX_CHARS_LOTE);
        }
      }
      if (loteAtual) lotesTexto.push(loteAtual);

      // Limita a no máximo 10 lotes por rodada para proteger a cota gratuita do Gemini
      const lotesExecucao = lotesTexto.slice(0, 10);
      setProgressoAnaliseIA({ atual: 0, total: lotesExecucao.length });

      const acumulados: PadraoDetectadoIA[] = [];
      const chavesVistas = new Set<string>();

      for (let i = 0; i < lotesExecucao.length; i++) {
        setProgressoAnaliseIA({ atual: i + 1, total: lotesExecucao.length });
        const detectadosLote = await analisarConversaParaPadroes(apiKey, lotesExecucao[i], modeloSelecionado);
        for (const item of detectadosLote) {
          const chave = normalizarNomeComparacao(item.perguntaGatilho || '').slice(0, 60);
          if (chave && !chavesVistas.has(chave)) {
            chavesVistas.add(chave);
            acumulados.push(item);
          }
        }
      }

      setPadroesDetectados(acumulados);
      if (acumulados.length === 0) {
        alert('Nenhum padrão evidente encontrado. Tente colar um trecho maior da conversa.');
      }
    } catch (err: any) {
      console.error(err);
      alert(`Erro na análise: ${err?.message || 'Falha ao processar texto'}`);
    } finally {
      setAnalisandoConversa(false);
      setProgressoAnaliseIA(null);
    }
  };

  const handleAprovarPadraoDetectado = async (item: PadraoDetectadoIA) => {
    await salvarPadrao({
      categoria: item.categoria,
      perguntaGatilho: item.perguntaGatilho,
      respostaPadrao: item.respostaSugerida,
      aprovado: true,
      origem: 'aprendido_chat'
    });
    setPadroesDetectados(prev => prev.filter(p => p !== item));
  };

  // Renderizador recursivo para Árvore de N-Camadas em Cascata
  const renderItemCascata = (item: OpcaoMenuIA, nivel: number, paiId?: string) => {
    const aberta = opcaoAbertaCascade[item.id] ?? true;
    const temSub = Boolean(item.subOpcoes && item.subOpcoes.length > 0);
    const marginIndent = nivel === 1 ? '' : nivel === 2 ? 'ml-4' : nivel === 3 ? 'ml-8' : 'ml-12';

    return (
      <div key={item.id} className={`space-y-2 ${marginIndent}`}>
        <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
          nivel === 1
            ? 'bg-brand-dark-4 border-brand-dark-5'
            : nivel === 2
              ? 'bg-brand-dark-3/90 border-brand-dark-5/80'
              : 'bg-brand-dark-3/60 border-brand-blue/20'
        }`}>
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            {temSub ? (
              <button
                type="button"
                onClick={() => alternarOpcaoCascade(item.id)}
                className="p-1 text-gray-400 hover:text-white rounded shrink-0"
              >
                {aberta ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
            ) : (
              <span className="w-5 shrink-0" />
            )}

            <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
              nivel === 1
                ? 'bg-brand-blue/15 text-brand-blue border border-brand-blue/30'
                : nivel === 2
                  ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                  : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
            }`}>
              {item.numero}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-white truncate">{item.titulo}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono border ${
                  nivel === 1 ? 'bg-brand-blue/10 text-brand-blue border-brand-blue/20' :
                  nivel === 2 ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' :
                  'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                }`}>
                  Camada {nivel}
                </span>
                {item.tipo && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-mono bg-brand-dark-5 text-gray-300 border border-brand-dark-5">
                    {item.tipo === 'sub_menu' && 'Menu em Cascata'}
                    {item.tipo === 'consulta_os' && 'Consulta O.S. (Sem GRU)'}
                    {item.tipo === 'agendamento_laudos' && 'Agendamento Laudos'}
                    {item.tipo === 'falar_atendente' && 'Transbordo Humano'}
                    {item.tipo === 'resposta_direta' && 'Resposta Direta'}
                  </span>
                )}
              </div>
              {item.resposta && (
                <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-1">{item.resposta}</p>
              )}
              {temSub && (
                <span className="text-[10px] text-gray-500 mt-0.5 block">
                  {item.subOpcoes!.length} sub-opção(ões) na Camada {nivel + 1}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleAdicionarSubOpcao(item)}
              className="p-1.5 rounded-lg text-xs text-brand-blue hover:bg-brand-blue/10 border border-brand-blue/30 flex items-center gap-1"
              title={`Adicionar sub-opção filha na Camada ${nivel + 1}`}
            >
              <Plus size={12} />
              <span className="text-[11px] font-bold">+ Sub-opção</span>
            </button>

            <button
              type="button"
              onClick={() => handleEditarQualquerNo(item, paiId)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-brand-dark-5"
              title="Editar esta opção"
            >
              <Edit3 size={13} />
            </button>

            <button
              type="button"
              onClick={() => handleRemoverSubOpcao(item.id)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10"
              title="Excluir"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* Renderização recursiva das sub-opções filhas */}
        {aberta && temSub && (
          <div className="space-y-2 border-l-2 border-brand-dark-5/80 pl-2">
            {item.subOpcoes!.map(sub => renderItemCascata(sub, nivel + 1, item.id))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-brand-dark-5 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            {location.pathname.includes('/chat-whatsapp') || abaAtiva === 'whatsapp_live' ? (
              <>
                <MessageSquare className="text-emerald-400" size={28} />
                Chat WhatsApp & Multiatendimento
              </>
            ) : (
              <>
                <Bot className="text-brand-blue" size={28} />
                Central de Inteligência Artificial & URA
              </>
            )}
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            {location.pathname.includes('/chat-whatsapp') || abaAtiva === 'whatsapp_live'
              ? 'Painel unificado para atendimento com múltiplos atendentes, triagem em cascata e Copiloto IA.'
              : 'Configure o menu em cascata, equipe de atendentes, regras e base de conhecimento da IA.'}
          </p>
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-2">
          <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold ${
            chaveGemini ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
          }`}>
            <span className={`w-2 h-2 rounded-full ${chaveGemini ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            {chaveGemini ? 'Gemini Conectado' : 'Chave Pendente'}
          </div>

          <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold ${
            whatsappConfigurado && statusEvolution?.conectado
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              whatsappConfigurado && statusEvolution?.conectado ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`} />
            {whatsappConfigurado && statusEvolution?.conectado
              ? 'WhatsApp Conectado'
              : whatsappConfigurado
                ? 'WhatsApp Desconectado'
                : 'WhatsApp Pendente'}
          </div>

          <div className="flex items-center gap-1.5 bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-2.5 py-1.5 text-xs shadow-sm">
            <Smartphone size={14} className={
              configuracao?.modoOperacao === 'automatico' 
                ? 'text-emerald-400 animate-pulse' 
                : configuracao?.modoOperacao === 'fora_expediente' 
                ? 'text-purple-400' 
                : 'text-brand-blue'
            } />
            <span className="text-[10px] text-gray-400 font-bold uppercase">Modo:</span>
            <select
              value={configuracao?.modoOperacao || 'copiloto'}
              onChange={e => handleSalvarModoOperacao(e.target.value as ModoOperacaoIA)}
              className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
            >
              <option value="copiloto" className="bg-brand-dark-3 text-brand-blue">Copiloto (Supervisionado)</option>
              <option value="automatico" className="bg-brand-dark-3 text-emerald-400">⚡ 100% Automático (Responde Sozinho)</option>
              <option value="fora_expediente" className="bg-brand-dark-3 text-purple-400">🌙 Auto Fora de Expediente</option>
              <option value="desativado" className="bg-brand-dark-3 text-red-400">Desativado</option>
            </select>
          </div>
        </div>
      </div>

      {/* Navegação por Abas Enxutas e Produtivas */}
      <div className="flex gap-2 border-b border-brand-dark-5 pb-px overflow-x-auto">
        {[
          { id: 'whatsapp_live', label: `💬 Chat WhatsApp (${chatsWhatsApp.length > 0 ? chatsWhatsApp.length : '400+'})`, icon: Smartphone },
          { id: 'padroes', label: `✨ Aprender Padrões (${padroes.length})`, icon: Wand2 },
          { id: 'menu_ura', label: `📋 Menu & URA (${opcoesMenu.length})`, icon: ListOrdered },
          { id: 'atendentes', label: `👥 Atendentes (${listaAtendentes.length})`, icon: Users },
          { id: 'base_conhecimento', label: `🧠 Conhecimento (${listaConhecimentos.length})`, icon: BookOpen },
          { id: 'conexoes', label: '⚙️ Conexões', icon: Settings2 },
        ].map(tab => {
          const Icon = tab.icon;
          const ativo = abaAtiva === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setAbaAtiva(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 -mb-px whitespace-nowrap ${
                ativo 
                  ? 'border-brand-blue text-brand-blue bg-brand-blue/5 rounded-t-xl' 
                  : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-brand-dark-5'
              }`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Conteúdo das Abas */}

      {/* ── ABA 0.5: BASE DE CONHECIMENTO RAG ──────────────────────────── */}
      {abaAtiva === 'base_conhecimento' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-brand-dark-4 p-4 rounded-xl border border-brand-dark-5">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Database size={16} className="text-brand-blue" />
                Base de Conhecimento Estruturada & Regras RAG ({listaConhecimentos.length} Módulos)
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Esta base é consultada dinamicamente pelo Gemini antes de responder qualquer mensagem no WhatsApp.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAbaAtiva('padroes');
                  setModalExtratorAberto(true);
                }}
                className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5 bg-gradient-to-r from-purple-600 to-brand-blue"
              >
                <Wand2 size={13} />
                <span>Aprender Padrões do WhatsApp</span>
              </button>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <CheckCircle2 size={12} />
                IBAMA & SIMAF 100% Integrados
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {listaConhecimentos.map((item, idx) => (
              <div
                key={idx}
                className="card p-4 space-y-3 border border-brand-dark-5 bg-brand-dark-3 hover:border-brand-blue/40 transition-all flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{item.topico}</span>
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-brand-blue/20 text-brand-blue border border-brand-blue/30 font-mono shrink-0">
                      {item.categoria}
                    </span>
                  </div>

                  <div className="bg-brand-dark-4 p-2.5 rounded-lg border border-brand-dark-5 text-xs text-gray-300 leading-relaxed">
                    <label className="text-[10px] font-bold text-brand-blue uppercase tracking-wider block mb-1">
                      Orientação Oficial do Escritório:
                    </label>
                    <p>{item.respostaPadrao}</p>
                  </div>

                  {item.documentosExigidos && item.documentosExigidos.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        Documentos Exigidos:
                      </label>
                      <div className="flex flex-wrap gap-1">
                        {item.documentosExigidos.map((doc, dIdx) => (
                          <span
                            key={dIdx}
                            className="text-[10px] bg-brand-dark-5 px-2 py-0.5 rounded-md text-gray-300 border border-brand-dark-5"
                          >
                            ✓ {doc}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {item.regrasNegocio && item.regrasNegocio.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-amber-400/90 uppercase tracking-wider block">
                        Regras de Ouro:
                      </label>
                      <ul className="text-[11px] text-gray-400 space-y-0.5 list-disc list-inside">
                        {item.regrasNegocio.map((regra, rIdx) => (
                          <li key={rIdx}>{regra}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-brand-dark-5/60 flex items-center justify-between text-[10px] text-gray-500">
                  <span>Dúvidas comuns: {item.perguntasFrequentes?.length || 0} variações</span>
                  <span className="text-emerald-400 font-bold">Ativo no RAG ✓</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── ABA 0: COPILOTO WHATSAPP AO VIVO ───────────────────────────── */}
      {abaAtiva === 'whatsapp_live' && (
        <div className="space-y-4">
          {whatsappConfigurado && statusEvolution && !statusEvolution.conectado && statusEvolution.state !== 'checking' && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold text-amber-200">
                    WhatsApp desconectado no servidor (status: {statusEvolution.state})
                  </p>
                  <p className="text-amber-200/80 mt-0.5">
                    Escaneie o QR Code na aba Conexões para carregar as conversas ao vivo e ativar o Copiloto IA.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAbaAtiva('conexoes');
                  handleGerarQrCodeEvolution();
                }}
                className="btn-primary py-2 px-4 text-xs shrink-0 flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500"
              >
                <Smartphone size={14} />
                <span>Conectar QR Code Agora</span>
              </button>
            </div>
          )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 lg:h-[720px]">
          {/* Coluna 1: Lista de Conversas (4 colunas) */}
          <div className="lg:col-span-4 card p-0 flex flex-col h-[380px] lg:h-full border border-brand-dark-5 overflow-hidden">
            {/* Header da lista de chats */}
            <div className="p-3.5 bg-brand-dark-4 border-b border-brand-dark-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Smartphone size={16} className="text-emerald-400" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Conversas WhatsApp ({chatsWhatsApp.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={carregarChatsWhatsApp}
                  disabled={carregandoChats}
                  title="Atualizar conversas"
                  className="p-1.5 hover:bg-brand-dark-5 rounded-lg text-gray-400 hover:text-white transition-colors"
                >
                  <RefreshCw size={14} className={carregandoChats ? 'animate-spin' : ''} />
                </button>
              </div>

              {/* Input de Busca */}
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  type="text"
                  placeholder="Buscar contato ou número..."
                  value={filtroChats}
                  onChange={e => setFiltroChats(e.target.value)}
                  className="w-full bg-brand-dark-5/80 border border-brand-dark-5 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-blue"
                />
              </div>

              {/* Filtro Rápido por Atendente (Messenger de Equipe) */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1 pt-0.5 scrollbar-thin">
                <button
                  type="button"
                  onClick={() => setFiltroAtendenteChat('todos')}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold whitespace-nowrap transition-colors ${
                    filtroAtendenteChat === 'todos'
                      ? 'bg-brand-blue text-white shadow-sm'
                      : 'bg-brand-dark-5/80 text-gray-400 hover:text-white'
                  }`}
                >
                  Todos ({chatsWhatsApp.length})
                </button>

                <button
                  type="button"
                  onClick={() => setFiltroAtendenteChat('sem_atendente')}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold whitespace-nowrap transition-colors ${
                    filtroAtendenteChat === 'sem_atendente'
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                      : 'bg-brand-dark-5/80 text-gray-400 hover:text-amber-300'
                  }`}
                  title="Contatos que ainda não foram assumidos por nenhum atendente específico"
                >
                  ⏳ Fila / Geral
                </button>

                {listaAtendentes.map(at => {
                  const qtd = chatsWhatsApp.filter(c => triagensPorChat[c.remoteJid]?.atendenteDesignado === at.nome).length;
                  return (
                    <button
                      key={at.id}
                      type="button"
                      onClick={() => setFiltroAtendenteChat(at.nome)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold whitespace-nowrap transition-colors flex items-center gap-1 ${
                        filtroAtendenteChat === at.nome
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-brand-dark-5/80 text-gray-400 hover:text-white'
                      }`}
                    >
                      <span>👤 {at.nome.split(' ')[0]}</span>
                      {qtd > 0 && <span className="bg-brand-dark-3/80 px-1 rounded text-[9px]">{qtd}</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lista com scroll */}
            <div className="flex-1 overflow-y-auto divide-y divide-brand-dark-5/50">
              {carregandoChats && chatsWhatsApp.length === 0 ? (
                <div className="p-8 text-center space-y-2 text-gray-400">
                  <RefreshCw size={20} className="animate-spin mx-auto text-brand-blue" />
                  <p className="text-xs">Sincronizando conversas do WhatsApp...</p>
                </div>
              ) : chatsWhatsApp.length === 0 ? (
                <div className="p-8 text-center text-xs text-gray-500">
                  Nenhuma conversa encontrada.
                </div>
              ) : (
                chatsWhatsApp
                  .filter(c => {
                    // Filtro de texto
                    if (filtroChats) {
                      const termo = filtroChats.toLowerCase();
                      const nome = (c.pushName || '').toLowerCase();
                      const jid = c.remoteJid.toLowerCase();
                      if (!nome.includes(termo) && !jid.includes(termo)) return false;
                    }
                    // Filtro de Atendente
                    if (filtroAtendenteChat === 'todos') return true;
                    const designou = triagensPorChat[c.remoteJid]?.atendenteDesignado;
                    if (filtroAtendenteChat === 'sem_atendente') {
                      return !designou || designou === 'Fila' || designou === 'Aguardando';
                    }
                    return designou === filtroAtendenteChat;
                  })
                  .slice(0, 50)
                  .map(chat => {
                    const selecionado = chatSelecionado?.remoteJid === chat.remoteJid;
                    const triagemItem = triagensPorChat[chat.remoteJid];
                    const ctx = identificarClienteEOS(chat.remoteJid, clientes, ordens, {
                      nomeInformado: triagemItem?.clienteNome,
                      cpfInformado: triagemItem?.cpf
                    });
                    const temOS = ctx.ordensAtivas.length > 0;
                    const numeroLimpo = chat.remoteJid.replace(/@.*$/, '');
                    const atendenteNome = triagemItem?.atendenteDesignado;
                    const numeroDiferente = ctx.numeroDiferenteDoCadastro || Boolean(triagemItem?.numeroDiferenteDoCadastro);

                    return (
                      <button
                        key={chat.remoteJid}
                        type="button"
                        onClick={() => selecionarChat(chat)}
                        className={`w-full p-3 text-left transition-all flex items-start gap-2.5 hover:bg-brand-dark-4/70 ${
                          selecionado ? 'bg-brand-blue/10 border-l-2 border-brand-blue' : ''
                        }`}
                      >
                        {/* Avatar */}
                        <div className="w-9 h-9 rounded-full bg-brand-dark-5 border border-brand-dark-5 shrink-0 flex items-center justify-center overflow-hidden font-bold text-xs text-brand-blue">
                          {chat.profilePicUrl ? (
                            <img src={chat.profilePicUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            (ctx.clienteEncontrado?.nome || triagemItem?.clienteNome || chat.pushName || 'C').charAt(0).toUpperCase()
                          )}
                        </div>

                        {/* Detalhes */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-white truncate">
                              {ctx.clienteEncontrado?.nome || (triagemItem?.ehNovoCliente ? triagemItem.clienteNome : '') || chat.pushName || numeroLimpo}
                            </span>
                            {chat.lastMessage?.timestamp && (
                              <span className="text-[10px] text-gray-500 shrink-0">
                                {new Date(chat.lastMessage.timestamp * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            {atendenteNome ? (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-brand-blue/20 text-brand-blue border border-brand-blue/30 shrink-0">
                                👤 {atendenteNome.split(' ')[0]}
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-400 shrink-0">
                                ⏳ Fila
                              </span>
                            )}
                            {chatsPausados.has(chat.remoteJid) && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 shrink-0">
                                ⏸️ Humano
                              </span>
                            )}
                            {triagemItem?.demandaResumo && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0 flex items-center gap-1">
                                <Tag size={8} />
                                {triagemItem.demandaResumo}
                              </span>
                            )}
                            {temOS && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-brand-blue/20 text-brand-blue shrink-0">
                                OS #{ctx.ordensAtivas[0].numero || ctx.ordensAtivas[0].id.slice(0, 4)}
                              </span>
                            )}
                            {ctx.clienteEncontrado && numeroDiferente && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
                                ⚠️ Nº Diferente
                              </span>
                            )}
                            {ctx.clienteEncontrado && !temOS && !numeroDiferente && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-400 shrink-0">
                                Cadastrado
                              </span>
                            )}
                            {!ctx.clienteEncontrado && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 shrink-0">
                                {triagemItem?.cpf ? 'Novo + CPF' : 'Novo Cliente'}
                              </span>
                            )}
                            <p className="text-[11px] text-gray-400 truncate w-full">
                              {chat.lastMessage?.texto || 'Nenhuma mensagem recente'}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })
              )}
            </div>
          </div>

          {/* Coluna 2: Chat & Copiloto Inteligente (8 colunas) */}
          <div className="lg:col-span-8 card p-0 flex flex-col h-[560px] lg:h-full border border-brand-dark-5 overflow-hidden">
            {chatSelecionado ? (
              <>
                {/* Header do Chat Selecionado + Banners de Identificação */}
                {(() => {
                  const triagemSel = triagensPorChat[chatSelecionado.remoteJid];
                  const textosClienteSel = mensagensChatLive.filter(m => !m.fromMe).map(m => m.texto);
                  const ctx = identificarClienteEOS(chatSelecionado.remoteJid, clientes, ordens, {
                    textosConversa: textosClienteSel,
                    nomeInformado: triagemSel?.clienteNome,
                    cpfInformado: triagemSel?.cpf
                  });
                  const numero = chatSelecionado.remoteJid.replace(/@.*$/, '');
                  const numeroDiferente = ctx.numeroDiferenteDoCadastro || Boolean(triagemSel?.numeroDiferenteDoCadastro);
                  const telefoneCadastrado = ctx.telefoneCadastrado || triagemSel?.telefoneCadastrado;
                  const cpfNovoCliente = !ctx.clienteEncontrado ? (triagemSel?.cpf || ctx.cpfInformado) : undefined;
                  const nomeNovoCliente = !ctx.clienteEncontrado ? (triagemSel?.ehNovoCliente ? triagemSel?.clienteNome : undefined) : undefined;

                  return (
                    <>
                      <div className="p-3.5 bg-brand-dark-4 border-b border-brand-dark-5 flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/30">
                            {chatSelecionado.profilePicUrl ? (
                              <img src={chatSelecionado.profilePicUrl} alt="" className="w-full h-full rounded-full object-cover" />
                            ) : (
                              <User size={18} />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-white">
                                {ctx.clienteEncontrado?.nome || nomeNovoCliente || chatSelecionado.pushName || numero}
                              </span>
                              {ctx.clienteEncontrado ? (
                                <>
                                  <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-mono">
                                    Cliente Cadastrado
                                    {ctx.identificadoPor === 'telefone' ? ' (Telefone)' : ctx.identificadoPor === 'cpf' ? ' (via CPF)' : ctx.identificadoPor === 'nome' ? ' (via Nome)' : ''}
                                  </span>
                                  {numeroDiferente && (
                                    <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full font-bold">
                                      ⚠️ Número Diferente do Cadastro
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-[10px] bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-mono font-bold">
                                  Novo Cliente (Não Cadastrado)
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-gray-400 font-mono flex items-center gap-1.5 mt-0.5">
                              <Phone size={11} className="text-gray-500" />
                              {numero}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* Seletor e Transferência de Atendente */}
                          <div className="flex items-center gap-1.5 bg-brand-dark-3 px-2.5 py-1 rounded-lg border border-brand-dark-5">
                            <UserCheck size={13} className="text-brand-blue shrink-0" />
                            <span className="text-[10px] text-gray-400 font-bold uppercase hidden sm:inline">Atendente:</span>
                            <select
                              value={triagemSel?.atendenteDesignado || listaAtendentes.find(a => a.padrao)?.nome || 'Guilherme Gomes'}
                              onChange={e => handleAtribuirAtendente(chatSelecionado.remoteJid, e.target.value)}
                              className="bg-transparent text-white font-bold text-xs focus:outline-none cursor-pointer"
                              title="Selecione para transferir este cliente para outro atendente"
                            >
                              {listaAtendentes.map(at => (
                                <option key={at.id} value={at.nome} className="bg-brand-dark-3 text-white">
                                  👤 {at.nome} ({at.setor})
                                </option>
                              ))}
                            </select>
                          </div>

                          {chatsPausados.has(chatSelecionado.remoteJid) ? (
                            <button
                              type="button"
                              onClick={() => alternarPausaChat(chatSelecionado.remoteJid)}
                              className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 transition-all flex items-center gap-1 cursor-pointer"
                              title="A IA está pausada para este contato (Atendimento Humano em curso). Clique para reativar."
                            >
                              <span>⏸️ IA Pausada (Humano)</span>
                              <span className="text-white underline ml-1">Reativar IA</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => alternarPausaChat(chatSelecionado.remoteJid)}
                              className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all flex items-center gap-1 cursor-pointer"
                              title="A IA está respondendo este contato. Clique para assumir o atendimento manualmente."
                            >
                              <Bot size={12} />
                              <span>IA Ativa</span>
                              <span className="text-gray-400 text-[9px] ml-1">(Pausar)</span>
                            </button>
                          )}
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                            <CheckCircle2 size={12} />
                            WhatsApp Conectado
                          </span>
                        </div>
                      </div>

                      {/* Aviso de Cliente Cadastrado entrando em contato por NÚMERO DIFERENTE (não atualiza automaticamente) */}
                      {ctx.clienteEncontrado && numeroDiferente && (
                        <div className="px-3.5 py-2.5 bg-amber-500/15 border-b border-amber-500/30 flex items-start gap-2.5 text-xs">
                          <AlertCircle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <p className="font-bold text-amber-300">
                              Cliente já cadastrado chamando de um número diferente!
                            </p>
                            <p className="text-[11px] text-amber-100/90">
                              Identificado via <strong className="text-white">{ctx.identificadoPor === 'cpf' ? 'CPF' : 'Nome Completo'}</strong> ({ctx.clienteEncontrado.nome}
                              {ctx.clienteEncontrado.cpf ? ` • CPF: ${ctx.clienteEncontrado.cpf}` : ''}).{' '}
                              Telefone no cadastro: <strong className="text-white font-mono">{telefoneCadastrado || 'Não informado'}</strong>{' '}
                              | WhatsApp atual: <strong className="text-white font-mono">{numero}</strong>.{' '}
                              <span className="text-amber-200/80">Cadastro não foi alterado — confirme com o cliente se deseja atualizar o telefone.</span>
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Card Informativo de Novo Cliente (Sem Cadastro no Sistema — Apenas Exibição na Central) */}
                      {!ctx.clienteEncontrado && (nomeNovoCliente || cpfNovoCliente) && (
                        <div className="px-3.5 py-2.5 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-between gap-3 text-xs flex-wrap">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              🆕 Novo Cliente
                            </span>
                            <span className="text-gray-200">
                              Nome Completo: <strong className="text-white">{nomeNovoCliente || 'Aguardando confirmação'}</strong>
                            </span>
                            <span className="text-gray-500">|</span>
                            <span className="text-gray-200">
                              CPF: <strong className="text-white font-mono">{cpfNovoCliente || 'Aguardando CPF'}</strong>
                            </span>
                          </div>
                          <span className="text-[10px] text-amber-300/80 font-mono">
                            Não registrado no banco (apenas triagem)
                          </span>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Ficha de Triagem da IA (Demanda Pronta para o Despachante) */}
                {triagensPorChat[chatSelecionado.remoteJid] && (
                  <div className="p-3 bg-gradient-to-r from-brand-blue/15 via-indigo-950/40 to-brand-dark-4 border-b border-brand-blue/30 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-brand-blue/20 text-brand-blue border border-brand-blue/30 flex items-center justify-center font-bold text-xs shrink-0">
                        🎯
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] uppercase font-bold text-gray-400">Demanda Identificada:</span>
                          <span className="font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded text-xs border border-emerald-500/20">
                            {triagensPorChat[chatSelecionado.remoteJid].demandaResumo}
                          </span>
                          {triagensPorChat[chatSelecionado.remoteJid].subOpcaoEscolhida && (
                            <span className="text-[10px] font-mono text-brand-blue bg-brand-blue/10 px-1.5 py-0.2 rounded border border-brand-blue/20">
                              Opção {triagensPorChat[chatSelecionado.remoteJid].subOpcaoEscolhida}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-300 mt-0.5">
                          Atendente Designado:{' '}
                          <strong className="text-white">
                            {triagensPorChat[chatSelecionado.remoteJid].atendenteDesignado || 'Guilherme Gomes'}
                          </strong>
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-emerald-400 font-mono bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20 shrink-0">
                      Triado pela IA ✓
                    </span>
                  </div>
                )}

                {/* Banner de Contexto de O.S. (Inteligência do Portal G CAC) */}
                {(() => {
                  const triagemSel = triagensPorChat[chatSelecionado.remoteJid];
                  const textosClienteSel = mensagensChatLive.filter(m => !m.fromMe).map(m => m.texto);
                  const ctx = identificarClienteEOS(chatSelecionado.remoteJid, clientes, ordens, {
                    textosConversa: textosClienteSel,
                    nomeInformado: triagemSel?.clienteNome,
                    cpfInformado: triagemSel?.cpf
                  });
                  return (
                    <div className="p-3 bg-brand-dark-4/70 border-b border-brand-dark-5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2">
                        <FileText size={15} className="text-brand-blue shrink-0" />
                        <span className="text-gray-300">
                          {ctx.clienteEncontrado && ctx.ordensAtivas.length > 0 ? (
                            <span>
                              <strong className="text-white">O.S. Ativa Detectada:</strong>{' '}
                              <span className="text-brand-blue font-bold">
                                #{ctx.ordensAtivas[0].numero || ctx.ordensAtivas[0].id.slice(0, 4)}
                              </span>{' '}
                              — {ctx.ordensAtivas[0].servicos?.map(s => s.nome).join(', ')} ({ctx.ordensAtivas[0].status})
                            </span>
                          ) : ctx.clienteEncontrado ? (
                            <span className="text-gray-400">Cliente cadastrado no banco, sem Ordens de Serviço em andamento.</span>
                          ) : (
                            <span className="text-amber-400/90 font-medium">
                              Novo cliente (sem cadastro) — A IA solicita Nome Completo e CPF na apresentação inicial para exibição na central.
                            </span>
                          )}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleGerarRespostaCopilotoLive}
                        disabled={gerandoSugestaoLive}
                        className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5 bg-gradient-to-r from-purple-600 to-brand-blue hover:from-purple-500 hover:to-blue-500 shrink-0 shadow-md"
                      >
                        {gerandoSugestaoLive ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
                        <span>Gerar Resposta com Copiloto IA</span>
                      </button>
                    </div>
                  );
                })()}

                {/* Mensagens do Chat Selecionado */}
                <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-brand-dark-3/50">
                  {carregandoMensagensLive ? (
                    <div className="flex items-center justify-center h-full text-xs text-gray-500 gap-2">
                      <RefreshCw size={16} className="animate-spin text-brand-blue" />
                      <span>Carregando mensagens da conversa...</span>
                    </div>
                  ) : mensagensChatLive.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-xs text-gray-500">
                      Nenhuma mensagem histórica recente encontrada neste chat.
                    </div>
                  ) : (
                    mensagensChatLive.map(msg => (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${msg.fromMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[75%] p-3 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                            msg.fromMe
                              ? 'bg-brand-blue text-white rounded-br-none shadow-md'
                              : 'bg-brand-dark-4 text-gray-200 border border-brand-dark-5 rounded-bl-none shadow-sm'
                          }`}
                        >
                          {msg.texto}
                        </div>
                        <span className="text-[10px] text-gray-500 mt-1 px-1">
                          {new Date(msg.timestamp * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {/* Caixa do Copiloto / Envio de Resposta */}
                <div className="p-3.5 bg-brand-dark-4 border-t border-brand-dark-5 space-y-2">
                  {statusEnvioLive && (
                    <div className={`p-2 rounded-lg text-xs font-bold flex items-center gap-2 ${
                      statusEnvioLive.ok ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'
                    }`}>
                      {statusEnvioLive.ok ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
                      <span>{statusEnvioLive.msg}</span>
                    </div>
                  )}

                  <div className="relative">
                    <textarea
                      value={respostaSugeridaLive}
                      onChange={e => setRespostaSugeridaLive(e.target.value)}
                      placeholder="A resposta sugerida pelo Copiloto IA aparecerá aqui, ou digite uma resposta manual..."
                      className="w-full bg-brand-dark-3 border border-brand-dark-5 focus:border-brand-blue rounded-xl p-3 text-xs text-white placeholder-gray-500 focus:outline-none leading-relaxed h-24 resize-none"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-gray-400 flex items-center gap-1">
                        <Bot size={13} className="text-brand-blue" />
                        Você tem controle total: revise ou ajuste antes de enviar.
                      </span>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleGerarRespostaCopilotoLive}
                          disabled={gerandoSugestaoLive}
                          className="btn-ghost py-1.5 px-3 text-xs flex items-center gap-1.5 text-gray-300 hover:text-white border border-brand-dark-5"
                        >
                          {gerandoSugestaoLive ? <RefreshCw size={13} className="animate-spin" /> : <Wand2 size={13} />}
                          <span>Regenerar IA</span>
                        </button>

                        <button
                          type="button"
                          disabled={enviandoMensagemLive || !respostaSugeridaLive.trim()}
                          onClick={handleEnviarMensagemLive}
                          className="btn-primary py-1.5 px-4 text-xs flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500"
                        >
                          {enviandoMensagemLive ? <RefreshCw size={13} className="animate-spin" /> : <Send size={13} />}
                          <span>Aprovar & Enviar pelo WhatsApp</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-gray-400 space-y-3">
                <div className="w-16 h-16 rounded-full bg-brand-dark-4 border border-brand-dark-5 flex items-center justify-center text-gray-500">
                  <MessageCircle size={28} />
                </div>
                <h4 className="text-sm font-bold text-white">Selecione uma conversa do WhatsApp</h4>
                <p className="text-xs text-gray-500 max-w-sm">
                  Escolha um cliente na coluna à esquerda para ver o histórico, consultar as Ordens de Serviço (O.S.) e receber sugestões inteligentes da IA.
                </p>
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* ── ABA: MENU & URA WHATSAPP (CASCATA & SUB-OPÇÕES) ────────────── */}
      {abaAtiva === 'menu_ura' && (
        <div className="space-y-6">
          {/* Header da aba */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-brand-dark-4 p-5 rounded-2xl border border-brand-dark-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2.5">
                <ListOrdered size={20} className="text-brand-blue" />
                Configuração do Menu e Sub-opções em Cascata (URA WhatsApp)
              </h3>
              <p className="text-xs text-gray-400 mt-1">
                Configure os serviços e opções apresentados ao cliente quando ele mandar mensagem. A IA filtra a demanda e entrega o resumo pronto!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRestaurarMenuPadrao}
                className="btn-ghost py-2 px-3.5 text-xs text-gray-400 hover:text-white border border-brand-dark-5"
                title="Restaura as opções oficiais de Polícia Federal, IBAMA, O.S., Laudos e Atendentes"
              >
                <RefreshCw size={13} className="mr-1.5 inline" />
                Restaurar Padrão
              </button>

              <button
                type="button"
                onClick={handleAdicionarOpcao}
                className="btn-ghost py-2 px-3.5 text-xs text-brand-blue hover:bg-brand-blue/10 border border-brand-blue/30"
              >
                <Plus size={14} className="mr-1 inline" />
                Nova Opção Principal
              </button>

              <button
                type="button"
                onClick={handleSalvarMenu}
                disabled={salvandoMenu}
                className="btn-primary py-2 px-4 text-xs font-bold flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-900/20"
              >
                {salvandoMenu ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                Salvar Menu URA
              </button>
            </div>
          </div>

          {/* Card Mensagens de Boas-Vindas Editáveis (Cliente Cadastrado vs. Novo Contato) */}
          <div className="bg-brand-dark-4 p-5 rounded-2xl border border-brand-dark-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                  <MessageSquare size={16} className="text-brand-blue" />
                  Mensagens de Boas-Vindas e Acolhimento Inicial (WhatsApp)
                  <span className="text-[10px] font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    <Clock size={10} className="inline mr-1" />
                    Agora: {obterSaudacaoPorHorario()} (Brasília)
                  </span>
                </h4>
                <p className="text-xs text-gray-400 mt-1">
                  A tag <code className="text-emerald-400 font-bold">[Saudação]</code> alterna automaticamente entre <strong>Bom dia</strong> (05h–12h), <strong>Boa tarde</strong> (12h–18h) e <strong>Boa noite</strong> (18h–05h). A tag <code className="text-brand-blue font-bold">[Nome]</code> usa o nome cadastrado do cliente.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSalvarBoasVindas}
                disabled={salvandoBoasVindas}
                className="btn-primary py-1.5 px-3.5 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto bg-brand-blue hover:bg-brand-blue/90 shrink-0"
              >
                {salvandoBoasVindas ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
                Salvar Boas-Vindas
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 1. Cliente Já Cadastrado */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <UserCheck size={13} />
                    1. Cliente Já Cadastrado (reconhecido pelo telefone)
                  </label>
                  <span className="text-[10px] text-gray-400">Vai direto ao menu sem pedir CPF</span>
                </div>
                <textarea
                  value={mensagemBoasVindas}
                  onChange={e => setMensagemBoasVindas(e.target.value)}
                  rows={5}
                  className="input text-xs font-mono leading-relaxed p-3.5 bg-brand-dark-3/80 border-emerald-500/30 rounded-xl w-full"
                  placeholder="[Saudação], [Nome]! Tudo bem?..."
                />
              </div>

              {/* 2. Novo Contato / Não Cadastrado */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <User size={13} />
                    2. Novo Contato (não encontrado no sistema)
                  </label>
                  <span className="text-[10px] text-gray-400">Solicita Nome Completo + CPF</span>
                </div>
                <textarea
                  value={mensagemBoasVindasNovoCliente}
                  onChange={e => setMensagemBoasVindasNovoCliente(e.target.value)}
                  rows={5}
                  className="input text-xs font-mono leading-relaxed p-3.5 bg-brand-dark-3/80 border-amber-500/30 rounded-xl w-full"
                  placeholder="[Saudação]! Tudo bem?... Por favor informe seu Nome Completo e CPF..."
                />
              </div>
            </div>
          </div>

          {/* Grid Principal: 7 colunas Árvore de Opções + 5 colunas Simulador WhatsApp */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Coluna 1: Árvore Recursiva de Opções em Cascata */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between text-xs text-gray-400 px-1 pb-1">
                <span className="font-semibold text-white">Hierarquia de Serviços (N-Camadas):</span>
                <span>Clique em <strong className="text-brand-blue">+ Sub-opção</strong> para descer mais um nível</span>
              </div>

              {opcoesMenu.map((opcao) => renderItemCascata(opcao, 1))}
            </div>

            {/* Coluna 2: Preview Simulador Interativo WhatsApp */}
            <div className="lg:col-span-5">
              <div className="card p-0 border border-brand-dark-5 rounded-2xl overflow-hidden sticky top-6 shadow-xl">
                {/* Header do Telefone WhatsApp */}
                <div className="bg-[#1f2c34] p-3.5 border-b border-brand-dark-5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-emerald-600 flex items-center justify-center font-bold text-white text-xs">
                      GC
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-white">G CAC Despachante Bélico</h4>
                      <p className="text-[10px] text-emerald-400 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        online (URA em Cascata Ativa)
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] text-gray-400 bg-brand-dark-5 px-2 py-0.5 rounded font-mono">
                    Simulador URA
                  </span>
                </div>

                {/* Seletor de Perfil do Contato no Simulador */}
                <div className="bg-brand-dark-3 border-b border-brand-dark-5 p-2 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-gray-400 font-semibold pl-1">Simular perfil:</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setTipoSimuladorURA('cadastrado')}
                      className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                        tipoSimuladorURA === 'cadastrado'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-brand-dark-4 text-gray-400 hover:text-white'
                      }`}
                    >
                      Cliente Cadastrado
                    </button>
                    <button
                      type="button"
                      onClick={() => setTipoSimuladorURA('novo')}
                      className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                        tipoSimuladorURA === 'novo'
                          ? 'bg-amber-600 text-white'
                          : 'bg-brand-dark-4 text-gray-400 hover:text-white'
                      }`}
                    >
                      Novo Contato (Lead)
                    </button>
                  </div>
                </div>

                {/* Seletor de Etapas da Simulação */}
                <div className="bg-brand-dark-4 border-b border-brand-dark-5 p-2 grid grid-cols-4 gap-1 text-[10px] font-semibold text-center">
                  <button
                    type="button"
                    onClick={() => setEtapaSimulador(1)}
                    className={`py-1.5 px-1 rounded transition-colors ${
                      etapaSimulador === 1 ? 'bg-brand-blue text-white' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    1. Início
                  </button>
                  <button
                    type="button"
                    onClick={() => setEtapaSimulador(2)}
                    className={`py-1.5 px-1 rounded transition-colors ${
                      etapaSimulador === 2 ? 'bg-brand-blue text-white' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    2. Nível 2 (PF)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEtapaSimulador(3)}
                    className={`py-1.5 px-1 rounded transition-colors ${
                      etapaSimulador === 3 ? 'bg-brand-blue text-white' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    3. Nível 3 (CR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEtapaSimulador(4)}
                    className={`py-1.5 px-1 rounded transition-colors ${
                      etapaSimulador === 4 ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    4. Triagem
                  </button>
                </div>

                {/* Corpo do WhatsApp de acordo com a Etapa */}
                <div className="p-4 bg-[#0b141a] min-h-[460px] space-y-3 font-sans text-xs flex flex-col justify-between">
                  <div className="space-y-3">
                    {/* ETAPA 1: Boas-Vindas + APENAS Opções de Nível 1 */}
                    <div className="flex justify-end">
                      <div className="bg-[#005c4b] text-white px-3 py-1.5 rounded-xl rounded-tr-none max-w-[75%] shadow">
                        <p>{obterSaudacaoPorHorario()}</p>
                        <span className="text-[9px] text-gray-300 block text-right mt-0.5">
                          {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} ✓✓
                        </span>
                      </div>
                    </div>

                    {tipoSimuladorURA === 'novo' ? (
                      <>
                        <div className="flex justify-start">
                          <div className="bg-[#202c33] text-gray-100 p-3 rounded-xl rounded-tl-none max-w-[94%] shadow space-y-2 border border-amber-500/30">
                            <p className="whitespace-pre-line text-[11px] leading-relaxed">
                              {formatarMensagemBoasVindas(mensagemBoasVindasNovoCliente, '')}
                            </p>
                            <span className="text-[9px] text-gray-400 block text-right mt-0.5">
                              {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <div className="bg-[#005c4b] text-white px-3 py-1.5 rounded-xl rounded-tr-none max-w-[85%] shadow">
                            <p>João Carlos da Silva - CPF 123.456.789-00</p>
                            <span className="text-[9px] text-gray-300 block text-right mt-0.5">✓✓</span>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[10px] space-y-1">
                          <p className="font-bold text-amber-300">🆕 Card exibido na Central de Chat (sem salvar no banco):</p>
                          <p>Novo Cliente • Nome: <strong className="text-white">João Carlos da Silva</strong> • CPF: <strong className="text-white font-mono">123.456.789-00</strong></p>
                        </div>

                        <div className="flex justify-start">
                          <div className="bg-[#202c33] text-gray-100 p-3 rounded-xl rounded-tl-none max-w-[94%] shadow space-y-2 border border-brand-dark-5/50">
                            <p className="text-[11px] leading-relaxed">
                              Obrigado, João! Como podemos te auxiliar hoje? Escolha uma das opções abaixo:
                            </p>
                            <div className="space-y-1 pt-1 text-[11px] leading-snug">
                              {opcoesMenu.map(op => (
                                <div key={op.id} className="font-bold text-emerald-300">
                                  {op.numero}️⃣ {op.titulo}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-start">
                        <div className="bg-[#202c33] text-gray-100 p-3 rounded-xl rounded-tl-none max-w-[94%] shadow space-y-2 border border-brand-dark-5/50">
                          <p className="whitespace-pre-line text-[11px] leading-relaxed">
                            {formatarMensagemBoasVindas(mensagemBoasVindas, 'João')}
                          </p>

                          <div className="space-y-1 pt-1 text-[11px] leading-snug">
                            {opcoesMenu.map(op => (
                              <div key={op.id} className="font-bold text-emerald-300">
                                {op.numero}️⃣ {op.titulo}
                              </div>
                            ))}
                          </div>

                          <p className="text-gray-400 text-[10px] pt-1">
                            Como posso te ajudar agora? 📋✅
                          </p>
                          <span className="text-[9px] text-gray-400 block text-right mt-0.5">
                            {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* ETAPA 2: João digita 1 (Polícia Federal) -> IA abre Nível 2 */}
                    {etapaSimulador >= 2 && (
                      <>
                        <div className="flex justify-end">
                          <div className="bg-[#005c4b] text-white px-3 py-1.5 rounded-xl rounded-tr-none max-w-[75%] shadow">
                            <p>1</p>
                            <span className="text-[9px] text-gray-300 block text-right mt-0.5">10:01 ✓✓</span>
                          </div>
                        </div>

                        <div className="flex justify-start">
                          <div className="bg-[#202c33] text-gray-100 p-3 rounded-xl rounded-tl-none max-w-[94%] shadow space-y-2 border border-brand-dark-5/50">
                            <p className="text-[11px] text-white font-semibold">
                              Para entender melhor a sua demanda na Polícia Federal, selecione o serviço que procura:
                            </p>
                            <div className="space-y-1 text-[11px] text-emerald-300">
                              <p>1 Processo de concessão de CR</p>
                              <p>2 Processo de transferência CAC x CAC</p>
                              <p>3 Progressão de nível</p>
                            </div>
                            <span className="text-[9px] text-gray-400 block text-right mt-0.5">10:01</span>
                          </div>
                        </div>
                      </>
                    )}

                    {/* ETAPA 3: João digita 1 (Concessão de CR) -> IA abre Nível 3 */}
                    {etapaSimulador >= 3 && (
                      <>
                        <div className="flex justify-end">
                          <div className="bg-[#005c4b] text-white px-3 py-1.5 rounded-xl rounded-tr-none max-w-[75%] shadow">
                            <p>1</p>
                            <span className="text-[9px] text-gray-300 block text-right mt-0.5">10:02 ✓✓</span>
                          </div>
                        </div>

                        <div className="flex justify-start">
                          <div className="bg-[#202c33] text-gray-100 p-3 rounded-xl rounded-tl-none max-w-[94%] shadow space-y-2 border border-brand-dark-5/50">
                            <p className="text-[11px] text-white font-semibold">
                              Para entender melhor a sua demanda selecione o serviço que procura:
                            </p>
                            <div className="space-y-1 text-[11px] text-emerald-300">
                              <p>1 Processo de Concessão do CR apenas para CAÇA</p>
                              <p>2 Processo de Concessão do CR apenas para TIRO DESPORTIVO</p>
                              <p>3 Processo de Concessão do CR para CAÇA E TIRO DESPORTIVO</p>
                            </div>
                            <span className="text-[9px] text-gray-400 block text-right mt-0.5">10:02</span>
                          </div>
                        </div>
                      </>
                    )}

                    {/* ETAPA 4: João digita 3 (Caça e Tiro) -> Resposta Final + Ficha de Triagem */}
                    {etapaSimulador >= 4 && (
                      <>
                        <div className="flex justify-end">
                          <div className="bg-[#005c4b] text-white px-3 py-1.5 rounded-xl rounded-tr-none max-w-[75%] shadow">
                            <p>3</p>
                            <span className="text-[9px] text-gray-300 block text-right mt-0.5">10:03 ✓✓</span>
                          </div>
                        </div>

                        <div className="flex justify-start">
                          <div className="bg-[#202c33] text-gray-100 p-3 rounded-xl rounded-tl-none max-w-[94%] shadow space-y-2 border border-brand-dark-5/50">
                            <p className="text-[11px] text-white leading-relaxed">
                              Perfeito! Cuidamos de todo o processo completo de Concessão de CR conjunto para Caça e Tiro Desportivo. Já irei direcionar o atendimento para nosso atendente e já iremos seguir com seu cadastro e dar andamento em seu processo! 🎯🤝
                            </p>
                            <span className="text-[9px] text-gray-400 block text-right mt-0.5">10:03</span>
                          </div>
                        </div>

                        {/* Ficha de Triagem Gerada para o Escritório */}
                        <div className="p-3 rounded-xl bg-indigo-500/15 border border-indigo-500/40 text-indigo-200 text-[11px] space-y-1.5 shadow-lg">
                          <div className="flex items-center gap-1.5 font-bold text-white">
                            <Tag size={13} className="text-indigo-400" />
                            <span>Ficha de Triagem Gerada para a Equipe:</span>
                          </div>
                          <p className="text-gray-200">
                            Cliente: <strong className="text-white">João</strong>
                          </p>
                          <p className="text-gray-200">
                            Demanda: <strong className="text-emerald-400">Processos na Polícia Federal &gt; Concessão de CR &gt; Caça e Tiro Desportivo (Opção 1.1.3)</strong>
                          </p>
                          <p className="text-gray-300">
                            Atendente Notificado: <strong className="text-white">Guilherme Gomes</strong>
                          </p>
                          <div className="pt-1 text-[10px] text-emerald-300 font-semibold flex items-center gap-1">
                            <CheckCircle2 size={12} />
                            <span>Triagem concluída: demanda mastigada sem perda de tempo!</span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Botões de Avanço / Reset */}
                  <div className="pt-3 border-t border-brand-dark-5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setEtapaSimulador(1)}
                      className="text-[11px] text-gray-400 hover:text-white flex items-center gap-1"
                    >
                      <RefreshCw size={11} /> Reiniciar
                    </button>

                    <button
                      type="button"
                      onClick={() => setEtapaSimulador(prev => (prev < 4 ? ((prev + 1) as any) : 1))}
                      className="btn-primary py-1 px-3 text-[11px] font-bold flex items-center gap-1 bg-brand-blue hover:bg-brand-blue/90"
                    >
                      <span>{etapaSimulador < 4 ? `Ver Passo ${etapaSimulador + 1}` : 'Ver Início'}</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── ABA: EQUIPE DE ATENDENTES ──────────────────────────────────── */}
      {abaAtiva === 'atendentes' && (
        <div className="space-y-6">
          {/* Header da aba */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-brand-dark-4 p-5 rounded-2xl border border-brand-dark-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2.5">
                <Users size={20} className="text-brand-blue" />
                Gestão da Equipe de Atendentes ({listaAtendentes.length})
              </h3>
              <p className="text-xs text-gray-400 mt-1">
                Cadastre os atendentes humanos do escritório para direcionamento inteligente da IA e transbordo por setor (Opção 5).
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAdicionarAtendente}
                className="btn-primary py-2 px-4 text-xs font-bold flex items-center gap-2 bg-brand-blue hover:bg-brand-blue/90"
              >
                <Plus size={14} />
                Cadastrar Novo Atendente
              </button>

              <button
                type="button"
                onClick={handleSalvarAtendentes}
                disabled={salvandoAtendentes}
                className="btn-primary py-2 px-4 text-xs font-bold flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500"
              >
                {salvandoAtendentes ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                Salvar Equipe
              </button>
            </div>
          </div>

          {/* Cards de Atendentes */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {listaAtendentes.map((atendente) => (
              <div
                key={atendente.id}
                className={`card p-5 border rounded-2xl flex flex-col justify-between gap-4 transition-all ${
                  atendente.padrao 
                    ? 'border-brand-blue/40 bg-brand-blue/5' 
                    : 'border-brand-dark-5 bg-brand-dark-4 hover:border-brand-dark-5/80'
                }`}
              >
                <div className="space-y-3">
                  {/* Topo do card: Avatar + Badges */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-blue/20 to-emerald-500/20 text-white font-bold text-base flex items-center justify-center border border-brand-blue/30 shadow">
                        {atendente.nome.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                          {atendente.nome}
                          {atendente.padrao && (
                            <span title="Atendente Padrão do Escritório">
                              <Star size={14} className="text-amber-400 fill-amber-400" />
                            </span>
                          )}
                        </h4>
                        <span className="text-[11px] font-bold text-brand-blue block">
                          {atendente.setor}
                        </span>
                      </div>
                    </div>

                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      atendente.ativo 
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
                        : 'bg-gray-500/10 text-gray-400 border-gray-500/30'
                    }`}>
                      {atendente.ativo ? '✓ Ativo' : 'Pausado'}
                    </span>
                  </div>

                  {/* Informações de contato e apresentação */}
                  <div className="space-y-2 pt-1 border-t border-brand-dark-5/60 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-semibold">
                      <Smartphone size={13} />
                      <span>WhatsApp Central do Escritório</span>
                    </div>
                    {atendente.mensagemApresentacao && (
                      <p className="text-[11px] text-gray-400 italic bg-brand-dark-5/40 p-2.5 rounded-lg border border-brand-dark-5">
                        "{atendente.mensagemApresentacao}"
                      </p>
                    )}
                  </div>
                </div>

                {/* Ações do Card */}
                <div className="pt-3 border-t border-brand-dark-5/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {!atendente.padrao && (
                      <button
                        type="button"
                        onClick={() => handleDefinirPadraoAtendente(atendente.id)}
                        className="text-[11px] font-bold text-amber-400 hover:text-amber-300 p-1.5 rounded hover:bg-amber-400/10"
                        title="Tornar este o atendente principal para transbordo"
                      >
                        Tornar Padrão
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAlternarAtivoAtendente(atendente.id)}
                      className="text-[11px] text-gray-400 hover:text-white p-1.5 rounded hover:bg-brand-dark-5"
                    >
                      {atendente.ativo ? 'Pausar' : 'Ativar'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAtendenteEmEdicao(atendente);
                        setModalAtendenteAberta(true);
                      }}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-brand-dark-5"
                      title="Editar atendente"
                    >
                      <Edit3 size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoverAtendente(atendente.id)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10"
                      title="Excluir atendente"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── ABA 1: SIMULADOR DE ATENDIMENTO ───────────────────────────── */}
      {abaAtiva === 'simulador' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Painel do Chat */}
          <div className="lg:col-span-2 card p-0 overflow-hidden flex flex-col h-[600px] border border-brand-dark-5">
            {/* Header do Chat */}
            <div className="bg-brand-dark-4 p-4 border-b border-brand-dark-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-brand-blue/20 text-brand-blue flex items-center justify-center font-bold border border-brand-blue/30">
                  <User size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{clienteSimuladoNome}</span>
                    <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-mono">
                      Cliente Ativo
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400">Simulação de conversa no WhatsApp</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMensagensChat([])}
                  className="btn-ghost py-1 px-2.5 text-xs text-gray-400 hover:text-white"
                  title="Limpar histórico do teste"
                >
                  Limpar Chat
                </button>
              </div>
            </div>

            {/* Mensagens */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-brand-dark-2/60">
              {mensagensChat.map(m => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.remetente === 'cliente' ? 'items-start' : 'items-end'}`}
                >
                  <div className={`max-w-[80%] rounded-2xl p-3.5 shadow-sm text-xs leading-relaxed whitespace-pre-wrap ${
                    m.remetente === 'cliente'
                      ? 'bg-brand-dark-4 text-gray-200 border border-brand-dark-5 rounded-tl-sm'
                      : 'bg-brand-blue text-white rounded-tr-sm shadow-brand-blue/20'
                  }`}>
                    <p className="font-semibold text-[10px] mb-1 opacity-70 uppercase tracking-wider">
                      {m.remetente === 'cliente' ? clienteSimuladoNome : 'Copiloto G CAC (Gemini)'}
                    </p>
                    {m.texto}
                    <span className="text-[9px] block text-right mt-1 opacity-60 font-mono">
                      {m.hora}
                    </span>
                  </div>
                </div>
              ))}

              {gerandoResposta && (
                <div className="flex items-center gap-2 text-xs text-brand-blue bg-brand-blue/10 p-3 rounded-xl border border-brand-blue/20 w-fit">
                  <RefreshCw size={14} className="animate-spin" />
                  <span>A IA está formulando a resposta ideal com base nas suas regras...</span>
                </div>
              )}
            </div>

            {/* Input de Envio */}
            <form onSubmit={handleEnviarMensagemSimulador} className="p-3 bg-brand-dark-4 border-t border-brand-dark-5 flex items-center gap-2">
              <input
                type="text"
                placeholder="Simule uma pergunta do cliente (Ex: 'Quanto custa a renovação do CR?')"
                value={inputMensagem}
                onChange={e => setInputMensagem(e.target.value)}
                disabled={gerandoResposta}
                className="input py-2 text-xs flex-1"
              />
              <button
                type="submit"
                disabled={!inputMensagem.trim() || gerandoResposta}
                className="btn-primary py-2 px-4 text-xs flex items-center gap-1.5 shrink-0"
              >
                <Send size={14} />
                <span>Enviar</span>
              </button>
            </form>
          </div>

          {/* Dicas e Perguntas Rápidas de Teste */}
          <div className="space-y-4">
            <div className="card space-y-3">
              <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-2">
                <Sparkles size={14} className="text-amber-400" />
                Testar Perguntas Frequentes
              </h3>
              <p className="text-xs text-gray-400">
                Clique em qualquer pergunta rápida para testar como a IA responde:
              </p>
              <div className="space-y-2">
                {[
                  'Como funciona a renovação do CR e quais documentos precisa?',
                  'A conta de energia está no nome da minha esposa, serve como comprovante?',
                  'Saiu uma certidão criminal positiva, ainda consigo meu CR?',
                  'Qual é o prazo da Polícia Federal para deferir meu apostilamento ou renovação?',
                  'Como funciona a declaração de endereço dos últimos 5 anos?'
                ].map(p => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setInputMensagem(p);
                    }}
                    className="w-full text-left p-2.5 bg-brand-dark-4 hover:bg-brand-blue/10 border border-brand-dark-5 hover:border-brand-blue/30 rounded-xl text-xs text-gray-300 hover:text-white transition-all flex items-center justify-between group"
                  >
                    <span className="line-clamp-2">{p}</span>
                    <ArrowRight size={13} className="text-gray-500 group-hover:text-brand-blue shrink-0 ml-2 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>
            </div>

            <div className="card space-y-2.5 bg-brand-dark-4/70 border-brand-blue/30">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-brand-green" />
                Modo Copiloto Ativo
              </h4>
              <p className="text-xs text-gray-400 leading-relaxed">
                As respostas geradas aqui são as mesmas que aparecerão como sugestão para você no WhatsApp. Você tem controle total antes de qualquer envio.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── ABA 2: PADRÕES DE TREINAMENTO (APRENDIZADO) ────────────────── */}
      {abaAtiva === 'padroes' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-brand-dark-4 p-4 rounded-xl border border-brand-dark-5">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Wand2 size={16} className="text-brand-blue" />
                Base de Conhecimento e Padrões de Atendimento
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                A IA consulta estes padrões para responder exatamente como você instrui o seu escritório.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={extraindoPadroesAutomatico}
                onClick={handleExtrairPadroesDoWhatsAppConectado}
                className="btn-primary py-2 px-3 text-xs flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-brand-blue hover:from-emerald-500 hover:to-blue-500 shadow-md"
                title="Lê as conversas do seu WhatsApp na Railway e adiciona novos padrões automaticamente"
              >
                {extraindoPadroesAutomatico ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
                <span>Extrair do WhatsApp Conectado</span>
              </button>

              <button
                type="button"
                onClick={() => setModalExtratorAberto(true)}
                className="btn-primary py-2 px-3 text-xs flex items-center gap-1.5 bg-purple-600 hover:bg-purple-500 shadow-md"
              >
                <Wand2 size={14} />
                <span>Puxar Conversas (Clientes / Instrutores)</span>
              </button>

              <button
                type="button"
                onClick={() => setPadraoEditando({ categoria: 'Geral', perguntaGatilho: '', respostaPadrao: '', aprovado: true })}
                className="btn-ghost py-2 px-3 text-xs flex items-center gap-1.5 border border-brand-dark-5 text-gray-300 hover:text-white"
              >
                <Plus size={14} />
                <span>Novo Padrão Manual</span>
              </button>
            </div>
          </div>

          {/* Lista de Padrões */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {padroes.map(padrao => (
              <div 
                key={padrao.id} 
                className={`card p-4 space-y-3 border transition-all ${
                  padrao.aprovado 
                    ? 'border-brand-dark-5 bg-brand-dark-3 hover:border-brand-blue/40' 
                    : 'border-amber-500/30 bg-amber-500/5 opacity-80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand-blue/20 text-brand-blue border border-brand-blue/30">
                      {padrao.categoria}
                    </span>
                    {padrao.origem === 'aprendido_chat' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                        <Sparkles size={10} /> Aprendido do WhatsApp
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => alternarAprovacaoPadrao(padrao.id, !padrao.aprovado)}
                      className={`text-xs px-2 py-1 rounded-lg font-bold transition-all ${
                        padrao.aprovado ? 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20' : 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                      }`}
                      title={padrao.aprovado ? 'Padrão aprovado e ativo' : 'Padrão pausado'}
                    >
                      {padrao.aprovado ? '✓ Ativo' : 'Pausado'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPadraoEditando(padrao)}
                      className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-colors"
                      title="Editar"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Deseja excluir este padrão de resposta?')) {
                          deletarPadrao(padrao.id);
                        }
                      }}
                      className="p-1.5 hover:bg-red-500/10 text-gray-400 hover:text-red-400 rounded-lg transition-colors"
                      title="Excluir"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Quando o cliente perguntar:</label>
                  <p className="text-xs font-semibold text-white mt-0.5">{padrao.perguntaGatilho}</p>
                </div>

                <div className="bg-brand-dark-4 p-3 rounded-lg border border-brand-dark-5">
                  <label className="text-[10px] font-bold text-brand-blue uppercase tracking-wider block">Resposta recomendada:</label>
                  <p className="text-xs text-gray-300 mt-1 whitespace-pre-wrap leading-relaxed">{padrao.respostaPadrao}</p>
                </div>
              </div>
            ))}
          </div>

          {padroes.length === 0 && (
            <div className="text-center py-12 text-gray-500 card">
              <Bot size={40} className="mx-auto mb-2 opacity-50" />
              <p className="text-sm font-bold text-gray-400">Nenhum padrão cadastrado ainda.</p>
              <p className="text-xs text-gray-500 mt-1">Cole trechos de conversas do WhatsApp no botão acima para a IA aprender automaticamente!</p>
            </div>
          )}
        </div>
      )}

      {/* ── ABA 3: REGRAS DE OURO & TOM DE VOZ ─────────────────────────── */}
      {abaAtiva === 'regras' && (
        <div className="max-w-4xl space-y-6">
          <div className="card space-y-4">
            <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck size={16} className="text-brand-blue" />
              Regras Inegociáveis (Blindagem do Escritório)
            </h3>
            <p className="text-xs text-gray-400">
              Escreva em linguagem natural tudo aquilo que a IA <strong>NUNCA</strong> pode falar ou prometer.
            </p>
            <textarea
              className="input text-xs font-mono p-3 h-44 leading-relaxed"
              placeholder="Ex: 1. Nunca prometa data de deferimento..."
              defaultValue={configuracao?.regrasNegocio}
              id="txtRegrasNegocio"
            />
          </div>

          <div className="card space-y-4">
            <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              <Sliders size={16} className="text-amber-400" />
              Tom de Voz da IA
            </h3>
            <p className="text-xs text-gray-400">
              Como a IA deve soar perante o atirador/cliente:
            </p>
            <input
              type="text"
              className="input text-xs"
              placeholder="Ex: Profissional, acolhedor, conhecedor da legislação bélica e muito prestativo"
              defaultValue={configuracao?.tomDeVoz}
              id="txtTomDeVoz"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={salvandoConfig}
              onClick={() => {
                const r = (document.getElementById('txtRegrasNegocio') as HTMLTextAreaElement)?.value;
                const t = (document.getElementById('txtTomDeVoz') as HTMLInputElement)?.value;
                handleSalvarConfiguracaoCompleta({ regrasNegocio: r, tomDeVoz: t });
              }}
              className="btn-primary py-2.5 px-6 text-xs flex items-center gap-2"
            >
              {salvandoConfig ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
              Salvar Diretrizes
            </button>
          </div>
        </div>
      )}

      {/* ── ABA 4: CONEXÕES (GEMINI & WHATSAPP) ────────────────────────── */}
      {abaAtiva === 'conexoes' && (
        <div className="max-w-4xl space-y-6">
          {/* Card Google Gemini */}
          <div className="card space-y-4 border border-brand-dark-5">
            <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-gradient-to-tr from-blue-500 to-indigo-600 rounded-lg text-white">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider">
                    Google Gemini AI (Chave de API)
                  </h3>
                  <p className="text-xs text-gray-400">
                    Conectada diretamente à sua conta no Google AI Studio (Nível Gratuito).
                  </p>
                </div>
              </div>

              <span className={`text-[10px] font-bold px-2 py-1 rounded-full border ${
                chaveGemini ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}>
                {chaveGemini ? 'Ativa' : 'Não Configurada'}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="label label-required">Cole a sua chave de API do Gemini</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Key size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type="password"
                      placeholder="AIzaSy..."
                      value={chaveGemini}
                      onChange={e => setChaveGemini(e.target.value)}
                      className="input pl-9 font-mono text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={testandoChave}
                    onClick={handleTestarChave}
                    className="btn-primary py-2 px-4 text-xs flex items-center gap-1.5 shrink-0"
                  >
                    {testandoChave ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                    <span>Testar & Salvar</span>
                  </button>
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  Obtida gratuitamente no painel <strong>Google AI Studio</strong> (Projeto: Portal G CAC - Oficial).
                </p>
              </div>

              {resultadoTeste && (
                <div className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs ${
                  resultadoTeste.ok 
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}>
                  {resultadoTeste.ok ? <CheckCircle2 size={16} className="shrink-0" /> : <AlertCircle size={16} className="shrink-0" />}
                  <span>{resultadoTeste.mensagem}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Modelo de Inteligência Artificial
                  </label>
                  <select
                    value={modeloSelecionado}
                    onChange={e => setModeloSelecionado(e.target.value)}
                    className="input text-xs mt-1"
                  >
                    {modelosDinamicos.length > 0 ? (
                      modelosDinamicos.map(m => (
                        <option key={m} value={m}>
                          {m} {m.includes('flash-lite') ? '(Recomendado)' : ''}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite (Ultrarrápido & Estável - Recomendado)</option>
                        <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash-Lite (Alta Velocidade)</option>
                        <option value="gemini-flash-latest">Gemini Flash Latest</option>
                        <option value="gemini-3.8-flash">Gemini 3.8 Flash (Raciocínio Avançado)</option>
                        <option value="gemini-1.5-pro">Gemini 1.5 Pro (Exige conta com faturamento ativo)</option>
                      </>
                    )}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Card WhatsApp Business (Evolution API) */}
          <div className="card space-y-4 border border-brand-dark-5">
            <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-600 rounded-lg text-white">
                  <Smartphone size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider">
                    Conexão WhatsApp Business (Evolution API na Nuvem)
                  </h3>
                  <p className="text-xs text-gray-400">
                    Sincronizado via Railway em tempo real com o número oficial do escritório.
                  </p>
                </div>
              </div>

              <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${
                whatsappConfigurado && statusEvolution?.conectado
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : whatsappConfigurado
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                    : 'bg-gray-500/10 text-gray-400 border-gray-500/20'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  whatsappConfigurado && statusEvolution?.conectado
                    ? 'bg-emerald-400 animate-pulse'
                    : whatsappConfigurado
                      ? 'bg-amber-400'
                      : 'bg-gray-500'
                }`} />
                {whatsappConfigurado && statusEvolution?.conectado
                  ? 'Conectado & Ativo'
                  : whatsappConfigurado
                    ? (statusEvolution?.state === 'checking' ? 'Verificando...' : 'Desconectado (Escanear QR)')
                    : 'Não Configurado'}
              </span>
            </div>

            {whatsappConfigurado ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="bg-brand-dark-4 p-3 rounded-xl border border-brand-dark-5 space-y-1">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Escritório / Telefone:</span>
                    <p className="text-xs font-bold text-white flex items-center gap-1.5 font-mono">
                      <Phone size={12} className="text-emerald-400" />
                      {usuario?.dadosEmpresa?.contatoTelefone || (ehEmpresaPrincipal ? '+55 64 9995-9865' : 'Telefone não informado')}
                    </p>
                    <p className="text-[10px] text-gray-400 truncate">{nomeEmpresaAtual}</p>
                  </div>

                  <div className="bg-brand-dark-4 p-3 rounded-xl border border-brand-dark-5 space-y-1">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Instância & Servidor:</span>
                    <p className="text-xs font-bold text-brand-blue font-mono">{configuracao?.whatsappInstancia}</p>
                    <p className="text-[10px] text-gray-400 truncate">{configuracao?.whatsappApiUrl?.replace(/^https?:\/\//, '')}</p>
                  </div>

                  <div className="bg-brand-dark-4 p-3 rounded-xl border border-brand-dark-5 space-y-1">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Status Operacional:</span>
                    <p className={`text-xs font-bold flex items-center gap-1 ${statusEvolution?.conectado ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {statusEvolution?.conectado ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                      {statusEvolution?.conectado
                        ? 'Sessão Ativa (State: Open)'
                        : statusEvolution?.state === 'checking'
                          ? 'Consultando servidor...'
                          : `Desconectado (${statusEvolution?.state || 'close'})`}
                    </p>
                    <p className="text-[10px] text-gray-400">Conexão exclusiva da sua empresa</p>
                  </div>
                </div>

                {(qrCodeBase64 || pairingCodeEvolution || erroQrCode) && (
                  <div className="p-4 rounded-xl bg-brand-dark-4 border border-emerald-500/30 space-y-3">
                    {erroQrCode ? (
                      <div className="flex items-center gap-2 text-xs text-red-300">
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{erroQrCode}</span>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-center gap-5">
                        {qrCodeBase64 && (
                          <div className="bg-white p-3 rounded-xl shadow-lg shrink-0">
                            <img
                              src={qrCodeBase64}
                              alt="QR Code WhatsApp Evolution API"
                              className="w-52 h-52 object-contain"
                            />
                          </div>
                        )}
                        <div className="space-y-2 text-xs text-gray-300">
                          <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                            <Smartphone size={15} className="text-emerald-400" />
                            Escaneie o QR Code no seu WhatsApp
                          </h4>
                          <ol className="list-decimal list-inside space-y-1 text-gray-300">
                            <li>Abra o <strong>WhatsApp</strong> no celular do escritório;</li>
                            <li>Toque em <strong>Dispositivos conectados</strong> → <strong>Conectar dispositivo</strong>;</li>
                            <li>Aponte a câmera para o QR Code ao lado.</li>
                          </ol>
                          {pairingCodeEvolution && (
                            <p className="text-xs bg-brand-dark-3 px-3 py-1.5 rounded-lg border border-brand-dark-5 font-mono text-emerald-300 inline-block">
                              Código de pareamento: <strong>{pairingCodeEvolution}</strong>
                            </p>
                          )}
                          <p className="text-[11px] text-emerald-400/90 flex items-center gap-1.5">
                            <RefreshCw size={12} className="animate-spin" />
                            Aguardando leitura... a tela atualiza sozinha assim que conectar.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-brand-dark-5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!statusEvolution?.conectado && (
                      <button
                        type="button"
                        disabled={gerandoQrCode}
                        onClick={handleGerarQrCodeEvolution}
                        className="btn-primary py-2 px-3.5 text-xs flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500"
                      >
                        <Smartphone size={13} className={gerandoQrCode ? 'animate-pulse' : ''} />
                        <span>{gerandoQrCode ? 'Gerando QR Code...' : 'Gerar QR Code / Conectar'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={testandoEvolution}
                      onClick={handleTestarConexaoEvolution}
                      className="btn-ghost py-2 px-3 text-xs flex items-center gap-1.5 border border-brand-dark-5 text-gray-300 hover:text-white"
                    >
                      <RefreshCw size={13} className={testandoEvolution ? 'animate-spin' : ''} />
                      <span>Testar Status da Conexão</span>
                    </button>

                    {configuracao?.whatsappApiUrl && (
                      <a
                        href={`${configuracao.whatsappApiUrl.replace(/\/$/, '')}/manager`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost py-2 px-3 text-xs flex items-center gap-1.5 border border-brand-dark-5 text-gray-300 hover:text-white"
                      >
                        <ExternalLink size={13} />
                        <span>Abrir Gerenciador Web</span>
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAbaAtiva('whatsapp_live')}
                    className="btn-primary py-2 px-4 text-xs flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-brand-blue"
                  >
                    <Smartphone size={14} />
                    <span>Ver Conversas ao Vivo & O.S.</span>
                  </button>
                </div>

                {/* Bloco 2B: Motor 24/7 na Nuvem (Webhook Supabase) */}
                <div className="p-4 rounded-xl bg-brand-dark-4 border border-brand-dark-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <ShieldCheck size={15} className={webhookStatus.sincronizado ? 'text-emerald-400' : 'text-brand-blue'} />
                        Automação 24/7 na Nuvem (Webhook Supabase)
                      </h4>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        Mantém o atendimento (Copiloto, Fora de Expediente ou Automático) funcionando <strong>mesmo com o navegador ou PC fechados</strong>, consultando sua Tabela de Preços e Laudos em tempo real.
                      </p>
                    </div>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border shrink-0 w-fit ${
                      webhookStatus.sincronizado
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-gray-500/10 text-gray-400 border-gray-500/20'
                    }`}>
                      {webhookStatus.sincronizado ? '☁️ Ativo 24/7' : 'Desativado na Nuvem'}
                    </span>
                  </div>

                  {urlWebhookSupabase && (
                    <div className="text-[11px] font-mono bg-brand-dark-3 px-3 py-2 rounded-lg border border-brand-dark-5 text-gray-300 break-all">
                      Endpoint: <span className="text-brand-blue-light">{urlWebhookSupabase}</span>
                    </div>
                  )}

                  {feedbackWebhook && (
                    <div className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                      feedbackWebhook.ok
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-red-500/10 border-red-500/30 text-red-300'
                    }`}>
                      {feedbackWebhook.ok ? <CheckCircle2 size={14} className="shrink-0" /> : <AlertCircle size={14} className="shrink-0" />}
                      <span>{feedbackWebhook.msg}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={configurandoWebhook || !urlWebhookSupabase}
                      onClick={() => handleSincronizarWebhook247(true)}
                      className="btn-primary py-1.5 px-3.5 text-xs flex items-center gap-1.5 bg-gradient-to-r from-brand-blue to-purple-600"
                    >
                      {configurandoWebhook ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
                      <span>{webhookStatus.sincronizado ? 'Re-sincronizar Webhook 24/7' : 'Ativar Webhook 24/7 na Evolution API'}</span>
                    </button>

                    {webhookStatus.ativo && (
                      <button
                        type="button"
                        disabled={configurandoWebhook}
                        onClick={() => handleSincronizarWebhook247(false)}
                        className="btn-ghost py-1.5 px-3 text-xs border border-red-500/30 text-red-300 hover:bg-red-500/10"
                      >
                        Desativar Webhook
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="p-4 rounded-xl bg-brand-dark-4 border border-brand-dark-5 text-xs text-gray-300 space-y-2">
                <p className="font-bold text-white">Nenhuma instância de WhatsApp configurada para {nomeEmpresaAtual}.</p>
                <p className="text-gray-400">
                  Cada empresa possui sua própria conexão isolada. Caso deseje conectar o WhatsApp do seu escritório ao Copiloto IA, solicite a ativação de uma instância dedicada ao suporte do Portal G CAC.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL EXTRATOR DE CONVERSAS REAIS DO WHATSAPP ─────────────── */}
      {modalExtratorAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative max-w-3xl w-full max-h-[90vh] bg-brand-dark-3 border border-brand-dark-5 rounded-2xl overflow-hidden flex flex-col shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-brand-dark-5 bg-brand-dark-4">
              <div className="flex items-center gap-2.5">
                <Sparkles size={18} className="text-purple-400" />
                <h3 className="text-sm font-bold text-white">
                  Aprender Padrões Lendo Conversas Reais do WhatsApp
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalExtratorAberto(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {whatsappConfigurado && (
                <div className="p-3.5 rounded-xl bg-brand-dark-4 border border-brand-dark-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Smartphone size={14} className="text-emerald-400" />
                        Puxar Conversas Direto do WhatsApp (API)
                      </h4>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        Filtre conversas de <strong>Clientes</strong> ou dos <strong>Instrutores e Psicólogos cadastrados no app</strong> para mapear dúvidas de CR e queixas de agendamentos.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={carregandoChats}
                      onClick={carregarChatsWhatsApp}
                      className="btn-ghost py-1.5 px-3 text-[11px] border border-brand-dark-5 flex items-center gap-1.5 shrink-0"
                    >
                      <RefreshCw size={12} className={carregandoChats ? 'animate-spin' : ''} />
                      <span>{chatsWhatsApp.length > 0 ? 'Atualizar Lista' : 'Carregar Conversas'}</span>
                    </button>
                  </div>

                  {!statusEvolution?.conectado ? (
                    <p className="text-[11px] text-amber-300">
                      ⚠️ WhatsApp desconectado no momento. Escaneie o QR Code na aba <strong>Conexões</strong> para puxar automaticamente, ou cole o texto manualmente abaixo.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFiltroExtratorWhatsApp('todos')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            filtroExtratorWhatsApp === 'todos'
                              ? 'bg-brand-blue text-white'
                              : 'bg-brand-dark-3 text-gray-400 hover:text-white'
                          }`}
                        >
                          Todas as Conversas
                        </button>
                        <button
                          type="button"
                          onClick={() => setFiltroExtratorWhatsApp('profissionais')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            filtroExtratorWhatsApp === 'profissionais'
                              ? 'bg-purple-600 text-white'
                              : 'bg-brand-dark-3 text-gray-400 hover:text-white'
                          }`}
                        >
                          Instrutores & Psicólogos ({profissionais.filter(p => p.ativo !== false).length} cadastrados)
                        </button>
                        <button
                          type="button"
                          onClick={() => setFiltroExtratorWhatsApp('clientes')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            filtroExtratorWhatsApp === 'clientes'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-brand-dark-3 text-gray-400 hover:text-white'
                          }`}
                        >
                          Clientes Cadastrados
                        </button>
                      </div>

                      <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                        <input
                          type="text"
                          value={buscaExtratorWhatsApp}
                          onChange={e => setBuscaExtratorWhatsApp(e.target.value)}
                          placeholder="Buscar conversa por nome, psicólogo, instrutor ou telefone..."
                          className="input pl-8 py-1.5 text-xs w-full"
                        />
                      </div>

                      {(() => {
                        const termo = normalizarNomeComparacao(buscaExtratorWhatsApp);
                        const filtrados = chatsWhatsApp
                          .filter(c => !c.remoteJid.includes('@g.us'))
                          .filter(c => {
                            if (filtroExtratorWhatsApp === 'profissionais') {
                              return chatPertenceAProfissional(c).match;
                            }
                            if (filtroExtratorWhatsApp === 'clientes') {
                              return Boolean(identificarClienteEOS(c.remoteJid, clientes, ordens).clienteEncontrado);
                            }
                            return true;
                          })
                          .filter(c => {
                            if (!termo) return true;
                            const nomeExib = normalizarNomeComparacao(obterNomeExibicaoChat(c));
                            const jidLimpo = c.remoteJid.replace(/@.*/, '');
                            return nomeExib.includes(termo) || jidLimpo.includes(termo);
                          });

                        if (filtrados.length === 0) {
                          return (
                            <p className="text-[11px] text-gray-500 italic py-2">
                              Nenhuma conversa encontrada nesse filtro. Tente buscar pelo nome acima ou troque para "Todas as Conversas".
                            </p>
                          );
                        }

                        return (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-[11px] text-gray-400">
                              <span>Exibindo <strong>{filtrados.length}</strong> conversa(s) do WhatsApp</span>
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => setChatsSelecionadosExtrator(filtrados.map(c => c.remoteJid))}
                                  className="text-brand-blue-light hover:underline font-bold"
                                  title="Seleciona todas as conversas exibidas nesta lista"
                                >
                                  Selecionar Tudo ({filtrados.length})
                                </button>
                                {chatsSelecionadosExtrator.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setChatsSelecionadosExtrator([])}
                                    className="text-gray-400 hover:text-white"
                                  >
                                    Limpar
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                              {filtrados.map(c => {
                                const selecionado = chatsSelecionadosExtrator.includes(c.remoteJid);
                                const prof = chatPertenceAProfissional(c);
                                const nomeExibicao = obterNomeExibicaoChat(c);
                                return (
                                  <button
                                    key={c.remoteJid}
                                    type="button"
                                    onClick={() =>
                                      setChatsSelecionadosExtrator(prev =>
                                        prev.includes(c.remoteJid)
                                          ? prev.filter(id => id !== c.remoteJid)
                                          : [...prev, c.remoteJid]
                                      )
                                    }
                                    className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors flex items-center justify-between gap-2 ${
                                      selecionado
                                        ? 'bg-brand-blue/20 border-brand-blue text-white'
                                        : 'bg-brand-dark-3 border-brand-dark-5 text-gray-300 hover:border-gray-600'
                                    }`}
                                  >
                                    <span className="truncate font-medium" title={nomeExibicao}>
                                      {nomeExibicao}
                                    </span>
                                    {prof.match && (
                                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 shrink-0 uppercase font-bold">
                                        {prof.tipo}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="text-[11px] text-gray-400">
                                {progressoImportacaoExtrator
                                  ? `Lendo conversas: ${progressoImportacaoExtrator.atual} de ${progressoImportacaoExtrator.total}...`
                                  : `${chatsSelecionadosExtrator.length} conversa(s) selecionada(s)`}
                              </span>
                              <div className="flex items-center gap-2">
                                {importandoChatsExtrator && (
                                  <button
                                    type="button"
                                    onClick={() => { cancelarImportacaoRef.current = true; }}
                                    className="btn-ghost py-1.5 px-2.5 text-[11px] border border-red-500/30 text-red-300 hover:bg-red-500/10"
                                  >
                                    Parar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={importandoChatsExtrator || chatsSelecionadosExtrator.length === 0}
                                  onClick={handleImportarConversasParaExtrator}
                                  className="btn-primary py-1.5 px-3 text-[11px] flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500"
                                >
                                  {importandoChatsExtrator ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12} />}
                                  <span>{importandoChatsExtrator ? 'Importando...' : 'Importar Texto p/ Análise'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              )}

              <p className="text-xs text-gray-300 leading-relaxed">
                Ou cole aqui uma cópia de uma conversa real entre você e um cliente no WhatsApp. A IA vai ler a conversa, extrair as perguntas mais comuns e propor padrões prontos para você aprovar:
              </p>

              <textarea
                value={textoConversaReal}
                onChange={e => setTextoConversaReal(e.target.value)}
                placeholder={`Exemplo:
[14:10] Cliente: Boa tarde, quanto tempo demora para sair meu CR?
[14:12] Guilherme: Boa tarde! O prazo médio da Polícia Federal atualmente tem levado em média de 30 a 60 dias...
[14:15] Cliente: E quais documentos preciso te enviar?
[14:16] Guilherme: Preciso do seu RG, comprovante de residência dos últimos 5 anos...`}
                className="input h-48 text-xs font-mono p-3 leading-relaxed"
              />

              <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={analisandoConversa || !textoConversaReal.trim()}
                    onClick={handleAnalisarConversaReal}
                    className="btn-primary py-2 px-5 text-xs flex items-center gap-2 bg-gradient-to-r from-purple-600 to-brand-blue"
                  >
                    {analisandoConversa ? <RefreshCw size={14} className="animate-spin" /> : <Wand2 size={14} />}
                    <span>
                      {progressoAnaliseIA
                        ? `Analisando lote ${progressoAnaliseIA.atual} de ${progressoAnaliseIA.total} com Gemini...`
                        : 'Analisar Conversa com Gemini'}
                    </span>
                  </button>
              </div>

              {/* Padrões detectados */}
              {padroesDetectados.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-brand-dark-5">
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-emerald-400" />
                    Padrões Identificados pela IA ({padroesDetectados.length})
                  </h4>
                  <p className="text-[11px] text-gray-400">
                    Revise e clique em "Aprovar Padrão" para que a IA passe a responder assim no WhatsApp:
                  </p>

                  <div className="space-y-3">
                    {padroesDetectados.map((item, idx) => (
                      <div key={idx} className="p-3.5 bg-brand-dark-4 rounded-xl border border-brand-dark-5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            type="text"
                            value={item.categoria}
                            onChange={e =>
                              setPadroesDetectados(prev =>
                                prev.map((p, i) => (i === idx ? { ...p, categoria: e.target.value } : p))
                              )
                            }
                            className="text-[10px] font-bold px-2 py-1 rounded bg-brand-blue/20 text-brand-blue-light border border-brand-blue/30 uppercase outline-none focus:border-brand-blue"
                            title="Editar categoria"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPadroesDetectados(prev => prev.filter((_, i) => i !== idx))}
                              className="btn-ghost py-1 px-2.5 text-xs text-gray-400 hover:text-red-400 border border-brand-dark-5"
                              title="Descartar este padrão"
                            >
                              Descartar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAprovarPadraoDetectado(item)}
                              className="btn-primary py-1 px-3 text-xs flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500"
                            >
                              <Check size={12} /> Aprovar Padrão
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                            Pergunta / Gatilho (editável)
                          </label>
                          <input
                            type="text"
                            value={item.perguntaGatilho}
                            onChange={e =>
                              setPadroesDetectados(prev =>
                                prev.map((p, i) => (i === idx ? { ...p, perguntaGatilho: e.target.value } : p))
                              )
                            }
                            className="input text-xs py-1.5 w-full font-semibold text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                            Resposta Padrão (editável antes de aprovar)
                          </label>
                          <textarea
                            value={item.respostaSugerida}
                            onChange={e =>
                              setPadroesDetectados(prev =>
                                prev.map((p, i) => (i === idx ? { ...p, respostaSugerida: e.target.value } : p))
                              )
                            }
                            rows={3}
                            className="input text-xs text-gray-200 p-2.5 w-full leading-relaxed"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL NOVA/EDITAR OPÇÃO OU SUB-OPÇÃO EM CASCATA ────────────────────── */}
      {modalSubOpcaoAberta && subOpcaoEmEdicao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative max-w-lg w-full bg-brand-dark-3 border border-brand-dark-5 rounded-2xl overflow-hidden flex flex-col shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <GitBranch size={16} className="text-brand-blue" />
                {opcaoPaiId ? `Sub-opção em Cascata (${subOpcaoEmEdicao.numero})` : `Opção Principal do Menu (${subOpcaoEmEdicao.numero})`}
              </h3>
              <button
                type="button"
                onClick={() => setModalSubOpcaoAberta(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="label">Dígito</label>
                  <input
                    type="text"
                    placeholder="Ex: 1"
                    className="input font-mono font-bold text-center"
                    value={subOpcaoEmEdicao.numero || ''}
                    onChange={e => setSubOpcaoEmEdicao({ ...subOpcaoEmEdicao, numero: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <label className="label">Título do Serviço</label>
                  <input
                    type="text"
                    placeholder="Ex: Processo de concessão de CR"
                    className="input font-bold"
                    value={subOpcaoEmEdicao.titulo || ''}
                    onChange={e => setSubOpcaoEmEdicao({ ...subOpcaoEmEdicao, titulo: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="label">Tipo de Comportamento</label>
                <select
                  className="input cursor-pointer"
                  value={subOpcaoEmEdicao.tipo || 'resposta_direta'}
                  onChange={e => setSubOpcaoEmEdicao({ ...subOpcaoEmEdicao, tipo: e.target.value as any })}
                >
                  <option value="sub_menu">Menu em Cascata (Permite adicionar sub-opções na próxima camada)</option>
                  <option value="resposta_direta">Resposta Direta / Orientação Conclusiva da IA</option>
                  <option value="consulta_os">Consulta de O.S. por CPF (Verifica status sem GRU)</option>
                  <option value="agendamento_laudos">Agendamento de Laudos (Psicológico ou Tiro)</option>
                  <option value="falar_atendente">Falar com Atendente Humano</option>
                </select>
              </div>

              <div>
                <label className="label">Instrução / Documentos / Resposta da IA</label>
                <textarea
                  placeholder="Texto conclusivo que a IA enviará ou instrução de atendimento ao selecionar este item..."
                  className="input h-28 p-2.5 text-xs leading-relaxed"
                  value={subOpcaoEmEdicao.resposta || ''}
                  onChange={e => setSubOpcaoEmEdicao({ ...subOpcaoEmEdicao, resposta: e.target.value })}
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="chkDirecionarAtendente"
                  checked={subOpcaoEmEdicao.direcionarAtendente ?? true}
                  onChange={e => setSubOpcaoEmEdicao({ ...subOpcaoEmEdicao, direcionarAtendente: e.target.checked })}
                  className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0"
                />
                <label htmlFor="chkDirecionarAtendente" className="text-xs text-gray-300 cursor-pointer">
                  Gerar Ficha de Triagem para a equipe após cliente selecionar esta opção
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-brand-dark-5">
              <button
                type="button"
                onClick={() => setModalSubOpcaoAberta(false)}
                className="btn-ghost py-1.5 px-3 text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarSubOpcao}
                className="btn-primary py-1.5 px-4 text-xs font-bold"
              >
                Salvar Opção
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL NOVO/EDITAR ATENDENTE ───────────────────────────────── */}
      {modalAtendenteAberta && atendenteEmEdicao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative max-w-lg w-full bg-brand-dark-3 border border-brand-dark-5 rounded-2xl overflow-hidden flex flex-col shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Users size={16} className="text-brand-blue" />
                {listaAtendentes.some(a => a.id === atendenteEmEdicao.id) ? 'Editar Atendente' : 'Novo Atendente'}
              </h3>
              <button
                type="button"
                onClick={() => setModalAtendenteAberta(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Seleção de Colaborador Existente da Equipe */}
              {colaboradoresDisponiveis.length > 0 && (
                <div className="p-3 bg-brand-dark-4 rounded-xl border border-brand-dark-5 space-y-1.5">
                  <label className="label flex items-center justify-between font-bold text-white mb-0">
                    <span className="flex items-center gap-1.5">
                      <UserCheck size={14} className="text-brand-blue" />
                      Vincular Colaborador do Sistema
                    </span>
                    <span className="text-[10px] text-brand-blue">Puxa da sua equipe cadastrada</span>
                  </label>
                  <select
                    className="input cursor-pointer font-bold text-white bg-brand-dark-3 border-brand-dark-5"
                    value={colaboradoresDisponiveis.find(c => c.nome.toLowerCase() === (atendenteEmEdicao.nome || '').toLowerCase())?.id || ''}
                    onChange={e => {
                      const colab = colaboradoresDisponiveis.find(c => c.id === e.target.value);
                      if (colab) {
                        setAtendenteEmEdicao(prev => ({
                          ...prev,
                          nome: colab.nome,
                          setor: prev?.setor || 'Processos na Polícia Federal & Atendimento'
                        }));
                      }
                    }}
                  >
                    <option value="">-- Escolha um colaborador da lista ou preencha abaixo --</option>
                    {colaboradoresDisponiveis.map(c => (
                      <option key={c.id} value={c.id}>
                        👤 {c.nome} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="label">Nome Completo do Atendente no Chat</label>
                <input
                  type="text"
                  placeholder="Ex: Guilherme Gomes"
                  className="input font-bold"
                  value={atendenteEmEdicao.nome || ''}
                  onChange={e => setAtendenteEmEdicao({ ...atendenteEmEdicao, nome: e.target.value })}
                />
              </div>

              <div>
                <label className="label flex items-center justify-between">
                  <span>Setor / Especialidade</span>
                  <span className="text-[10px] text-gray-400 font-normal">Selecione uma ou mais opções abaixo</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex: Polícia Federal • Agendamento de Laudos"
                  className="input text-xs"
                  value={atendenteEmEdicao.setor || ''}
                  onChange={e => setAtendenteEmEdicao({ ...atendenteEmEdicao, setor: e.target.value })}
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    'Polícia Federal & Processos de CAC',
                    'IBAMA, SIMAF & Manejo de Javali',
                    'Agendamento de Laudos & Estande de Tiro',
                    'Transferência de Armas & CRAF',
                    'Atendimento Geral & Suporte'
                  ].map(sugestao => {
                    const setorAtual = atendenteEmEdicao.setor || '';
                    const itens = setorAtual
                      .split(/\s*•\s*|\s*,\s*/)
                      .map(s => s.trim().toLowerCase())
                      .filter(Boolean);
                    const selecionado = itens.includes(sugestao.toLowerCase());

                    return (
                      <button
                        key={sugestao}
                        type="button"
                        onClick={() => {
                          const itensAtuais = setorAtual
                            .split(/\s*•\s*|\s*,\s*/)
                            .map(s => s.trim())
                            .filter(Boolean);
                          let novos: string[];
                          if (selecionado) {
                            novos = itensAtuais.filter(it => it.toLowerCase() !== sugestao.toLowerCase());
                          } else {
                            novos = [...itensAtuais, sugestao];
                          }
                          setAtendenteEmEdicao({
                            ...atendenteEmEdicao,
                            setor: novos.join(' • ')
                          });
                        }}
                        className={`text-[10px] px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer ${
                          selecionado
                            ? 'bg-brand-blue/20 text-brand-blue-light border-brand-blue/50 font-bold shadow-sm'
                            : 'bg-brand-dark-4 hover:bg-brand-dark-5 hover:text-gray-200 text-gray-400 border-brand-dark-5'
                        }`}
                      >
                        {selecionado ? (
                          <Check size={11} className="text-brand-blue" />
                        ) : (
                          <Plus size={11} className="opacity-70" />
                        )}
                        {sugestao}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Informação sobre WhatsApp Unificado do Escritório (Sem necessidade de telefone pessoal) */}
              <div className="p-3 rounded-xl bg-brand-blue/10 border border-brand-blue/25 text-brand-blue text-[11px] flex items-start gap-2.5">
                <Smartphone size={16} className="shrink-0 mt-0.5 text-brand-blue" />
                <div>
                  <span className="font-bold block text-white">Número de WhatsApp Central do Escritório</span>
                  <p className="text-gray-300 mt-0.5 leading-relaxed">
                    Não é necessário cadastrar número de telefone pessoal. Este atendente atenderá os clientes diretamente através do WhatsApp central do escritório conectado ao Portal G CAC.
                  </p>
                </div>
              </div>

              <div>
                <label className="label">Mensagem Curta de Apresentação (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ex: Olá! Sou o Guilherme Gomes, despachante responsável pelo G CAC..."
                  className="input"
                  value={atendenteEmEdicao.mensagemApresentacao || ''}
                  onChange={e => setAtendenteEmEdicao({ ...atendenteEmEdicao, mensagemApresentacao: e.target.value })}
                />
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={atendenteEmEdicao.ativo ?? true}
                    onChange={e => setAtendenteEmEdicao({ ...atendenteEmEdicao, ativo: e.target.checked })}
                    className="rounded border-brand-dark-5 bg-brand-dark-4 text-emerald-500 focus:ring-0"
                  />
                  <span className="text-gray-200">Atendente Ativo</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={atendenteEmEdicao.padrao ?? false}
                    onChange={e => setAtendenteEmEdicao({ ...atendenteEmEdicao, padrao: e.target.checked })}
                    className="rounded border-brand-dark-5 bg-brand-dark-4 text-amber-500 focus:ring-0"
                  />
                  <span className="text-gray-200">Atendente Padrão (Principal)</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-brand-dark-5">
              <button
                type="button"
                onClick={() => setModalAtendenteAberta(false)}
                className="btn-ghost py-1.5 px-3 text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarAtendente}
                className="btn-primary py-1.5 px-4 text-xs font-bold"
              >
                Salvar Atendente
              </button>
            </div>
          </div>
        </div>
      )}
      {padraoEditando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative max-w-xl w-full bg-brand-dark-3 border border-brand-dark-5 rounded-2xl overflow-hidden flex flex-col shadow-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">
              {padraoEditando.id ? 'Editar Padrão de Resposta' : 'Novo Padrão de Resposta'}
            </h3>

            <div className="space-y-3">
              <div>
                <label className="label">Categoria do Assunto</label>
                <input
                  type="text"
                  placeholder="Ex: Renovação de CR, Certidões, Guia de Tráfego"
                  className="input text-xs"
                  value={padraoEditando.categoria || ''}
                  onChange={e => setPadraoEditando({ ...padraoEditando, categoria: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Pergunta ou Situação do Cliente</label>
                <input
                  type="text"
                  placeholder="Ex: Como renovar meu CR que está vencendo?"
                  className="input text-xs"
                  value={padraoEditando.perguntaGatilho || ''}
                  onChange={e => setPadraoEditando({ ...padraoEditando, perguntaGatilho: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Resposta Padrão que a IA deve dar</label>
                <textarea
                  placeholder="Escreva como você gosta de responder esse tipo de dúvida..."
                  className="input h-32 text-xs p-3 leading-relaxed"
                  value={padraoEditando.respostaPadrao || ''}
                  onChange={e => setPadraoEditando({ ...padraoEditando, respostaPadrao: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-brand-dark-5">
              <button
                type="button"
                onClick={() => setPadraoEditando(null)}
                className="btn-ghost py-1.5 px-3 text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!padraoEditando.perguntaGatilho || !padraoEditando.respostaPadrao) {
                    alert('Preencha a pergunta e a resposta.');
                    return;
                  }
                  await salvarPadrao(padraoEditando);
                  setPadraoEditando(null);
                }}
                className="btn-primary py-1.5 px-4 text-xs"
              >
                Salvar Padrão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
