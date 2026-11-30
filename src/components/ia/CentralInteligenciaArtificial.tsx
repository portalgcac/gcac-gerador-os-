// src/components/ia/CentralInteligenciaArtificial.tsx
import React, { useState, useEffect } from 'react';
import { 
  Bot, Sparkles, MessageSquare, Settings2, ShieldCheck, Check, 
  Trash2, Edit3, Plus, Key, RefreshCw, Send, CheckCircle2, 
  AlertCircle, Wand2, Copy, Sliders, Smartphone, Clock, ArrowRight, User,
  Search, Phone, FileText, CheckCircle, ExternalLink, SendHorizonal, MessageCircle,
  BookOpen, Database, Users, UserCheck, ListOrdered, GitBranch, ChevronRight, 
  ChevronDown, Tag, Star, Layers, MessageSquareCode, CheckSquare
} from 'lucide-react';
import { useIA, ATENDENTES_PADRAO, MENU_OPCOES_PADRAO } from '../../context/IAContext';
import { useAuth } from '../../context/AuthContext';
import { useClientes } from '../../context/ClientesContext';
import { useOrdens } from '../../context/OrdensContext';
import { testarChaveGemini, gerarRespostaAtendimento, analisarConversaParaPadroes, PadraoDetectadoIA } from '../../services/geminiService';
import { 
  verificarConexaoEvolution, 
  buscarConversasEvolution, 
  buscarMensagensChatEvolution, 
  enviarMensagemEvolution, 
  identificarClienteEOS, 
  WhatsAppChat 
} from '../../services/evolutionService';
import { listarTodosConhecimentos, ConhecimentoItem } from '../../services/knowledgeService';
import { PadraoTreinamentoIA, ModoOperacaoIA, OpcaoMenuIA, SubOpcaoMenuIA, AtendenteIA, TriagemCliente } from '../../types';

export function CentralInteligenciaArtificial() {
  const { usuario } = useAuth();
  const { clientes } = useClientes();
  const { ordens } = useOrdens();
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

  const [abaAtiva, setAbaAtiva] = useState<
    'whatsapp_live' | 'menu_ura' | 'atendentes' | 'base_conhecimento' | 'simulador' | 'padroes' | 'regras' | 'conexoes'
  >('whatsapp_live');
  const [listaConhecimentos, setListaConhecimentos] = useState<ConhecimentoItem[]>(listarTodosConhecimentos());

  // WhatsApp Evolution Live
  const [chatsWhatsApp, setChatsWhatsApp] = useState<WhatsAppChat[]>([]);
  const [carregandoChats, setCarregandoChats] = useState(false);
  const [filtroChats, setFiltroChats] = useState('');
  const [chatSelecionado, setChatSelecionado] = useState<WhatsAppChat | null>(null);
  const [mensagensChatLive, setMensagensChatLive] = useState<Array<{ id: string; fromMe: boolean; texto: string; timestamp: number }>>([]);
  const [carregandoMensagensLive, setCarregandoMensagensLive] = useState(false);
  const [respostaSugeridaLive, setRespostaSugeridaLive] = useState('');
  const [gerandoSugestaoLive, setGerandoSugestaoLive] = useState(false);
  const [enviandoMensagemLive, setEnviandoMensagemLive] = useState(false);
  const [statusEnvioLive, setStatusEnvioLive] = useState<{ ok: boolean; msg: string } | null>(null);
  const [statusEvolution, setStatusEvolution] = useState<{ conectado: boolean; state: string } | null>({ conectado: true, state: 'open' });
  const [testandoEvolution, setTestandoEvolution] = useState(false);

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
      texto: 'Olá Guilherme! Como faço para renovar meu CR de CAC que vai vencer mês que vem?',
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
  const [opcoesMenu, setOpcoesMenu] = useState<OpcaoMenuIA[]>(() => configuracao?.menuOpcoes || MENU_OPCOES_PADRAO);
  const [opcaoAbertaCascade, setOpcaoAbertaCascade] = useState<Record<string, boolean>>({ 'menu-1': true, 'menu-2': true });
  const [modalOpcaoAberta, setModalOpcaoAberta] = useState(false);
  const [opcaoEmEdicao, setOpcaoEmEdicao] = useState<Partial<OpcaoMenuIA> | null>(null);
  const [modalSubOpcaoAberta, setModalSubOpcaoAberta] = useState(false);
  const [subOpcaoEmEdicao, setSubOpcaoEmEdicao] = useState<Partial<SubOpcaoMenuIA> | null>(null);
  const [opcaoPaiId, setOpcaoPaiId] = useState<string | null>(null);
  const [salvandoMenu, setSalvandoMenu] = useState(false);

  // Estado da Equipe de Atendentes
  const [listaAtendentes, setListaAtendentes] = useState<AtendenteIA[]>(() => configuracao?.atendentes || ATENDENTES_PADRAO);
  const [modalAtendenteAberta, setModalAtendenteAberta] = useState(false);
  const [atendenteEmEdicao, setAtendenteEmEdicao] = useState<Partial<AtendenteIA> | null>(null);
  const [salvandoAtendentes, setSalvandoAtendentes] = useState(false);

  // Triagens e Demandas de Clientes por Chat
  const [triagensPorChat, setTriagensPorChat] = useState<Record<string, TriagemCliente>>(() => {
    try {
      const salvo = localStorage.getItem('gcac_triagens_whatsapp');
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
  }, [configuracao?.menuOpcoes, configuracao?.atendentes]);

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
    if (!confirm('Deseja restaurar as opções e sub-opções para o padrão oficial do escritório?')) return;
    setOpcoesMenu(MENU_OPCOES_PADRAO);
    await salvarMenuOpcoes(MENU_OPCOES_PADRAO);
    alert('Menu restaurado para o padrão com sucesso!');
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

  const alternarOpcaoCascade = (id: string) => {
    setOpcaoAbertaCascade(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAdicionarOpcao = () => {
    const proximoNumero = String(opcoesMenu.length + 1);
    setOpcaoEmEdicao({
      id: `menu-${Date.now()}`,
      numero: proximoNumero,
      titulo: '',
      tipo: 'sub_menu',
      ativo: true,
      subOpcoes: []
    });
    setModalOpcaoAberta(true);
  };

  const handleSalvarOpcao = () => {
    if (!opcaoEmEdicao?.titulo?.trim() || !opcaoEmEdicao?.numero?.trim()) {
      alert('Preencha o número e o título da opção.');
      return;
    }
    setOpcoesMenu(prev => {
      const idx = prev.findIndex(o => o.id === opcaoEmEdicao.id);
      let novo: OpcaoMenuIA[];
      if (idx >= 0) {
        novo = [...prev];
        novo[idx] = { ...prev[idx], ...opcaoEmEdicao } as OpcaoMenuIA;
      } else {
        novo = [...prev, opcaoEmEdicao as OpcaoMenuIA];
      }
      salvarMenuOpcoes(novo);
      return novo;
    });
    setModalOpcaoAberta(false);
    setOpcaoEmEdicao(null);
  };

  const handleRemoverOpcao = (id: string) => {
    if (!confirm('Deseja excluir esta opção do menu?')) return;
    setOpcoesMenu(prev => {
      const novo = prev.filter(o => o.id !== id);
      salvarMenuOpcoes(novo);
      return novo;
    });
  };

  const handleAdicionarSubOpcao = (opcaoPai: OpcaoMenuIA) => {
    const count = (opcaoPai.subOpcoes || []).length + 1;
    setOpcaoPaiId(opcaoPai.id);
    setSubOpcaoEmEdicao({
      id: `sub-${Date.now()}`,
      numero: `${opcaoPai.numero}.${count}`,
      titulo: '',
      resposta: '',
      direcionarAtendente: true
    });
    setModalSubOpcaoAberta(true);
  };

  const handleSalvarSubOpcao = () => {
    if (!opcaoPaiId || !subOpcaoEmEdicao?.titulo?.trim() || !subOpcaoEmEdicao?.numero?.trim()) {
      alert('Preencha o número e o título da sub-opção.');
      return;
    }
    setOpcoesMenu(prev => {
      const novo = prev.map(op => {
        if (op.id !== opcaoPaiId) return op;
        const subs = op.subOpcoes ? [...op.subOpcoes] : [];
        const idx = subs.findIndex(s => s.id === subOpcaoEmEdicao.id);
        if (idx >= 0) {
          subs[idx] = { ...subs[idx], ...subOpcaoEmEdicao } as SubOpcaoMenuIA;
        } else {
          subs.push(subOpcaoEmEdicao as SubOpcaoMenuIA);
        }
        return { ...op, subOpcoes: subs };
      });
      salvarMenuOpcoes(novo);
      return novo;
    });
    setModalSubOpcaoAberta(false);
    setSubOpcaoEmEdicao(null);
    setOpcaoPaiId(null);
  };

  const handleRemoverSubOpcao = (opcaoPaiIdAlvo: string, subId: string) => {
    setOpcoesMenu(prev => {
      const novo = prev.map(op => {
        if (op.id !== opcaoPaiIdAlvo) return op;
        return {
          ...op,
          subOpcoes: (op.subOpcoes || []).filter(s => s.id !== subId)
        };
      });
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
      const apiUrl = configuracao?.whatsappApiUrl || 'https://evolution-api-production-5ee0fec4.up.railway.app';
      const evoKey = configuracao?.whatsappApiKey || '312C406D7B56-4393-95DA-594FC837D723';
      const instancia = configuracao?.whatsappInstancia || 'gcac';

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
        conversasPorContato[jid].push({ autor: fromMe ? 'Guilherme' : 'Cliente', texto: txt });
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

      const detectados = await analisarConversaParaPadroes(apiKey, textoParaAnalise, configuracao?.regrasNegocio);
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
      const salvo = localStorage.getItem('gcac_chats_ia_pausados');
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
        localStorage.setItem('gcac_chats_ia_pausados', JSON.stringify(Array.from(novo)));
      } catch (e) {}
      return novo;
    });
  };

  // Auto-Responder Engine em background quando o modo é automático ou fora de expediente
  useEffect(() => {
    const modo = configuracao?.modoOperacao;
    if (modo !== 'automatico' && modo !== 'fora_expediente') return;

    const interval = setInterval(async () => {
      const apiUrl = configuracao?.whatsappApiUrl || 'https://evolution-api-production-5ee0fec4.up.railway.app';
      const apiKey = configuracao?.whatsappApiKey || '312C406D7B56-4393-95DA-594FC837D723';
      const instancia = configuracao?.whatsappInstancia || 'gcac';
      const geminiKey = chaveGemini.trim() || configuracao?.geminiApiKey;

      if (!geminiKey) return;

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

      try {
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
            const msgHandoff = 'Perfeito! Estou transferindo o seu atendimento agora mesmo para o *Guilherme*. Ele já foi notificado e responderá aqui em instantes! 🤝';
            await enviarMensagemEvolution(apiUrl, apiKey, instancia, chat.remoteJid, msgHandoff);
            setChatsPausados(prev => {
              const novo = new Set(prev).add(chat.remoteJid);
              try { localStorage.setItem('gcac_chats_ia_pausados', JSON.stringify(Array.from(novo))); } catch {}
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

          const contexto = identificarClienteEOS(chat.remoteJid, clientes, ordens);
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
              const novo = {
                ...prev,
                [chat.remoteJid]: {
                  remoteJid: chat.remoteJid,
                  clienteNome: contexto.clienteEncontrado?.nome || chat.pushName || 'Cliente',
                  demandaResumo: demandaDetectada,
                  subOpcaoEscolhida: subDetectada,
                  atualizadoEm: new Date().toISOString(),
                  atendenteDesignado: listaAtendentes.find(a => a.padrao)?.nome || 'Guilherme Gomes'
                }
              };
              try { localStorage.setItem('gcac_triagens_whatsapp', JSON.stringify(novo)); } catch {}
              return novo;
            });
          }

          // Consulta dinâmica de O.S. por CPF caso cliente digite 11 dígitos (sem mencionar gru paga)
          const cpfDigitos = texto.replace(/\D/g, '');
          let resumoOSDinamico = contexto.resumoOS;
          if (cpfDigitos.length === 11) {
            const ordensCpf = ordens.filter(o => o.cpf && o.cpf.replace(/\D/g, '') === cpfDigitos);
            if (ordensCpf.length > 0) {
              resumoOSDinamico = ordensCpf.map(os => {
                const srv = os.servicos?.map(s => `• ${s.nome} [Execução: ${s.statusExecucao || 'Em Andamento'}]`).join(', ') || 'Processamento em andamento';
                return `Ordem de Serviço #${os.numero || os.id.slice(0, 6)}: ${srv}`;
              }).join(' | ');
            }
          }

          const resposta = await gerarRespostaAtendimento(
            geminiKey,
            {
              mensagemCliente: texto,
              clienteNome: contexto.clienteEncontrado?.nome || chat.pushName || '',
              regrasNegocio: `${configuracao?.regrasNegocio || ''}\n\nINFORMAÇÃO DO SISTEMA SOBRE ESTE CLIENTE:\n${resumoOSDinamico}`,
              tomDeVoz: configuracao?.tomDeVoz,
              padroesAprovados: padroesFormatados,
              historicoRecente,
              menuOpcoes: opcoesMenu,
              atendentes: listaAtendentes
            },
            modeloSelecionado,
            0.5
          );

          if (resposta && resposta.trim()) {
            await enviarMensagemEvolution(apiUrl, apiKey, instancia, chat.remoteJid, resposta.trim());
            console.log(`[Auto-Responder] Resposta automática enviada para ${chat.remoteJid}`);
          }
        }
      } catch (err) {
        console.error('Erro no Auto-Responder:', err);
      }
    }, 12000); // Checa a cada 12 segundos

    return () => clearInterval(interval);
  }, [configuracao?.modoOperacao, configuracao?.whatsappApiKey, chaveGemini, clientes, ordens, padroes, mensagensJaRespondidas, chatsPausados]);

  const handleSalvarModoOperacao = async (novoModo: ModoOperacaoIA) => {
    try {
      await salvarConfiguracao({ modoOperacao: novoModo });
    } catch (err) {
      console.error(err);
    }
  };

  const carregarChatsWhatsApp = async () => {
    const apiUrl = configuracao?.whatsappApiUrl || 'https://evolution-api-production-5ee0fec4.up.railway.app';
    const apiKey = configuracao?.whatsappApiKey || '312C406D7B56-4393-95DA-594FC837D723';
    const instancia = configuracao?.whatsappInstancia || 'gcac';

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
    setCarregandoMensagensLive(true);

    const apiUrl = configuracao?.whatsappApiUrl || 'https://evolution-api-production-5ee0fec4.up.railway.app';
    const apiKey = configuracao?.whatsappApiKey || '312C406D7B56-4393-95DA-594FC837D723';
    const instancia = configuracao?.whatsappInstancia || 'gcac';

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
    setTestandoEvolution(true);
    const apiUrl = configuracao?.whatsappApiUrl || 'https://evolution-api-production-5ee0fec4.up.railway.app';
    const apiKey = configuracao?.whatsappApiKey || '312C406D7B56-4393-95DA-594FC837D723';
    const instancia = configuracao?.whatsappInstancia || 'gcac';

    try {
      const res = await verificarConexaoEvolution(apiUrl, apiKey, instancia);
      setStatusEvolution({ conectado: res.conectado, state: res.state });
      if (res.conectado) {
        carregarChatsWhatsApp();
      }
    } catch (err) {
      setStatusEvolution({ conectado: false, state: 'error' });
    } finally {
      setTestandoEvolution(false);
    }
  };

  useEffect(() => {
    if (abaAtiva === 'whatsapp_live') {
      carregarChatsWhatsApp();
    }
  }, [abaAtiva]);

  const handleGerarRespostaCopilotoLive = async () => {
    if (!chatSelecionado) return;
    const apiKey = chaveGemini.trim() || configuracao?.geminiApiKey;
    if (!apiKey) {
      alert('Configure a chave da API Gemini na aba Conexões.');
      return;
    }

    setGerandoSugestaoLive(true);
    try {
      const contexto = identificarClienteEOS(chatSelecionado.remoteJid, clientes, ordens);
      const ultimaMensagemCliente = mensagensChatLive.filter(m => !m.fromMe).slice(-1)[0]?.texto || chatSelecionado.lastMessage?.texto || 'Olá, gostaria de informações sobre os serviços de CAC';

      const padroesFormatados = padroes
        .filter(p => p.aprovado)
        .map(p => ({ perguntaGatilho: p.perguntaGatilho, respostaPadrao: p.respostaPadrao }));

      const historicoFormatado = mensagensChatLive.slice(-6).map(m => ({
        remetente: m.fromMe ? ('atendente' as const) : ('cliente' as const),
        texto: m.texto
      }));

      const resposta = await gerarRespostaAtendimento(
        apiKey,
        {
          mensagemCliente: ultimaMensagemCliente,
          clienteNome: contexto.clienteEncontrado?.nome || chatSelecionado.pushName || 'Amigo Atirador',
          regrasNegocio: `${configuracao?.regrasNegocio || ''}\n\nINFORMAÇÃO DO SISTEMA SOBRE ESTE CLIENTE:\n${contexto.resumoOS}`,
          tomDeVoz: configuracao?.tomDeVoz,
          padroesAprovados: padroesFormatados,
          historicoRecente: historicoFormatado,
          menuOpcoes: opcoesMenu,
          atendentes: listaAtendentes
        },
        modeloSelecionado,
        configuracao?.temperatura || 0.6
      );

      setRespostaSugeridaLive(resposta);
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

    const apiUrl = configuracao?.whatsappApiUrl || 'https://evolution-api-production-5ee0fec4.up.railway.app';
    const apiKey = configuracao?.whatsappApiKey || '312C406D7B56-4393-95DA-594FC837D723';
    const instancia = configuracao?.whatsappInstancia || 'gcac';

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

      const respostaIA = await gerarRespostaAtendimento(
        apiKey,
        {
          mensagemCliente: textoUsuario,
          clienteNome: clienteSimuladoNome,
          regrasNegocio: configuracao?.regrasNegocio,
          tomDeVoz: configuracao?.tomDeVoz,
          padroesAprovados: padroesFormatados,
          historicoRecente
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
    try {
      const detectados = await analisarConversaParaPadroes(apiKey, textoConversaReal, modeloSelecionado);
      setPadroesDetectados(detectados);
      if (detectados.length === 0) {
        alert('Nenhum padrão evidente encontrado. Tente colar um trecho maior da conversa.');
      }
    } catch (err: any) {
      console.error(err);
      alert(`Erro na análise: ${err?.message || 'Falha ao processar texto'}`);
    } finally {
      setAnalisandoConversa(false);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-brand-dark-5 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Bot className="text-brand-blue" size={28} />
            Central de Inteligência Artificial & Copiloto WhatsApp
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Treine a IA Gemini com o estilo e as regras do seu escritório para atender clientes no WhatsApp como você.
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

          <div className="px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex items-center gap-2 text-xs font-bold text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            WhatsApp Conectado (Railway)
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

      {/* Navegação por Abas */}
      <div className="flex gap-2 border-b border-brand-dark-5 pb-px overflow-x-auto">
        {[
          { id: 'whatsapp_live', label: `WhatsApp Live & Copiloto (${chatsWhatsApp.length > 0 ? chatsWhatsApp.length : '400+'})`, icon: Smartphone },
          { id: 'menu_ura', label: `Menu & URA WhatsApp (${opcoesMenu.length} Opções)`, icon: ListOrdered },
          { id: 'atendentes', label: `Equipe de Atendentes (${listaAtendentes.length})`, icon: Users },
          { id: 'base_conhecimento', label: `Base de Conhecimento RAG (${listaConhecimentos.length})`, icon: BookOpen },
          { id: 'simulador', label: 'Simulador de Atendimento (Chat)', icon: MessageSquare },
          { id: 'padroes', label: `Padrões de Respostas (${padroes.length})`, icon: Wand2 },
          { id: 'regras', label: 'Regras de Ouro & Tom de Voz', icon: ShieldCheck },
          { id: 'conexoes', label: 'Conexões (Gemini & WhatsApp)', icon: Settings2 },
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

            <div className="flex items-center gap-2">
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[720px]">
          {/* Coluna 1: Lista de Conversas (4 colunas) */}
          <div className="lg:col-span-4 card p-0 flex flex-col h-full border border-brand-dark-5 overflow-hidden">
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
                    if (!filtroChats) return true;
                    const termo = filtroChats.toLowerCase();
                    const nome = (c.pushName || '').toLowerCase();
                    const jid = c.remoteJid.toLowerCase();
                    return nome.includes(termo) || jid.includes(termo);
                  })
                  .slice(0, 50)
                  .map(chat => {
                    const selecionado = chatSelecionado?.remoteJid === chat.remoteJid;
                    const ctx = identificarClienteEOS(chat.remoteJid, clientes, ordens);
                    const temOS = ctx.ordensAtivas.length > 0;
                    const numeroLimpo = chat.remoteJid.replace(/@.*$/, '');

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
                            (chat.pushName || 'C').charAt(0).toUpperCase()
                          )}
                        </div>

                        {/* Detalhes */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-white truncate">
                              {ctx.clienteEncontrado?.nome || chat.pushName || numeroLimpo}
                            </span>
                            {chat.lastMessage?.timestamp && (
                              <span className="text-[10px] text-gray-500 shrink-0">
                                {new Date(chat.lastMessage.timestamp * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 mt-0.5">
                            {chatsPausados.has(chat.remoteJid) && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 shrink-0">
                                ⏸️ Humano
                              </span>
                            )}
                            {triagensPorChat[chat.remoteJid]?.demandaResumo && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0 flex items-center gap-1">
                                <Tag size={8} />
                                {triagensPorChat[chat.remoteJid].demandaResumo}
                              </span>
                            )}
                            {temOS && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-brand-blue/20 text-brand-blue shrink-0">
                                OS #{ctx.ordensAtivas[0].numero || ctx.ordensAtivas[0].id.slice(0, 4)}
                              </span>
                            )}
                            {ctx.clienteEncontrado && !temOS && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-400 shrink-0">
                                Cadastrado
                              </span>
                            )}
                            <p className="text-[11px] text-gray-400 truncate">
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
          <div className="lg:col-span-8 card p-0 flex flex-col h-full border border-brand-dark-5 overflow-hidden">
            {chatSelecionado ? (
              <>
                {/* Header do Chat Selecionado */}
                {(() => {
                  const ctx = identificarClienteEOS(chatSelecionado.remoteJid, clientes, ordens);
                  const numero = chatSelecionado.remoteJid.replace(/@.*$/, '');
                  return (
                    <div className="p-3.5 bg-brand-dark-4 border-b border-brand-dark-5 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/30">
                          {chatSelecionado.profilePicUrl ? (
                            <img src={chatSelecionado.profilePicUrl} alt="" className="w-full h-full rounded-full object-cover" />
                          ) : (
                            <User size={18} />
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">
                              {ctx.clienteEncontrado?.nome || chatSelecionado.pushName || numero}
                            </span>
                            {ctx.clienteEncontrado ? (
                              <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-mono">
                                Cliente Cadastrado
                              </span>
                            ) : (
                              <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full font-mono">
                                Novo Contato (Lead)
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
                        <div className="flex items-center gap-2">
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
                  const ctx = identificarClienteEOS(chatSelecionado.remoteJid, clientes, ordens);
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
                            <span className="text-amber-400/90 font-medium">Novo cliente (sem cadastro) — A IA fornecerá o checklist oficial de documentos da Polícia Federal.</span>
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

          {/* Grid Principal: 7 colunas Árvore de Opções + 5 colunas Simulador WhatsApp */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Coluna 1: Lista e Cascata de Opções */}
            <div className="lg:col-span-7 space-y-4">
              {opcoesMenu.map((opcao) => {
                const aberta = opcaoAbertaCascade[opcao.id] ?? true;
                const temSub = opcao.subOpcoes && opcao.subOpcoes.length > 0;

                return (
                  <div
                    key={opcao.id}
                    className="bg-brand-dark-4 border border-brand-dark-5 rounded-xl overflow-hidden transition-all shadow-sm"
                  >
                    {/* Cabeçalho da Opção Principal */}
                    <div className="p-4 flex items-center justify-between gap-3 bg-brand-dark-3/60 border-b border-brand-dark-5">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => alternarOpcaoCascade(opcao.id)}
                          className="p-1 text-gray-400 hover:text-white rounded"
                        >
                          {aberta ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>

                        <div className="w-8 h-8 rounded-lg bg-brand-blue/15 text-brand-blue border border-brand-blue/30 flex items-center justify-center font-bold text-sm">
                          {opcao.numero}
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">{opcao.titulo}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-mono bg-brand-dark-5 text-gray-300 border border-brand-dark-5">
                              {opcao.tipo === 'sub_menu' && 'Menu Cascata'}
                              {opcao.tipo === 'consulta_os' && 'Consulta O.S. (Sem GRU)'}
                              {opcao.tipo === 'agendamento_laudos' && 'Agendamento Laudos'}
                              {opcao.tipo === 'falar_atendente' && 'Transbordo Humano'}
                              {opcao.tipo === 'resposta_direta' && 'Resposta Direta'}
                            </span>
                          </div>
                          <span className="text-xs text-gray-400">
                            {temSub ? `${opcao.subOpcoes!.length} sub-opções cadastradas` : 'Ação automatizada direta'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {opcao.tipo === 'sub_menu' && (
                          <button
                            type="button"
                            onClick={() => handleAdicionarSubOpcao(opcao)}
                            className="p-1.5 rounded-lg text-xs text-brand-blue hover:bg-brand-blue/10 border border-brand-blue/30 flex items-center gap-1"
                            title="Adicionar sub-opção em cascata (ex: 1.1, 1.2)"
                          >
                            <Plus size={13} />
                            <span className="text-[11px] font-bold">Sub-opção</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setOpcaoEmEdicao(opcao);
                            setModalOpcaoAberta(true);
                          }}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-brand-dark-5"
                          title="Editar opção"
                        >
                          <Edit3 size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoverOpcao(opcao.id)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10"
                          title="Excluir opção"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Sub-opções em Cascata */}
                    {aberta && (
                      <div className="p-4 space-y-3 bg-brand-dark-4/40">
                        {temSub ? (
                          <div className="space-y-2.5">
                            {opcao.subOpcoes!.map((sub) => (
                              <div
                                key={sub.id}
                                className="p-3 bg-brand-dark-3/80 border border-brand-dark-5 rounded-lg flex items-start justify-between gap-3 hover:border-brand-dark-5/80 transition-colors"
                              >
                                <div className="flex items-start gap-2.5">
                                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-brand-blue/10 text-brand-blue border border-brand-blue/20 shrink-0">
                                    {sub.numero}
                                  </span>
                                  <div>
                                    <h5 className="text-xs font-bold text-white">{sub.titulo}</h5>
                                    {sub.resposta && (
                                      <p className="text-[11px] text-gray-400 mt-1 line-clamp-2">
                                        {sub.resposta}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpcaoPaiId(opcao.id);
                                      setSubOpcaoEmEdicao(sub);
                                      setModalSubOpcaoAberta(true);
                                    }}
                                    className="p-1.5 text-gray-400 hover:text-white rounded hover:bg-brand-dark-5"
                                    title="Editar sub-opção"
                                  >
                                    <Edit3 size={13} />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleRemoverSubOpcao(opcao.id, sub.id)}
                                    className="p-1.5 text-gray-400 hover:text-red-400 rounded hover:bg-red-500/10"
                                    title="Excluir sub-opção"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p-3 bg-brand-dark-3/40 border border-dashed border-brand-dark-5 rounded-lg text-center text-xs text-gray-500">
                            {opcao.tipo === 'consulta_os' && (
                              <span>Nessa opção a IA solicita o CPF, localiza as Ordens de Serviço do cliente e apresenta os serviços e status de execução <strong>sem mencionar valores ou GRU paga</strong>.</span>
                            )}
                            {opcao.tipo === 'agendamento_laudos' && (
                              <span>Nessa opção a IA coleta Nome e CPF e pergunta se é Laudo Psicológico ou de Tiro (Pistola, Revólver, Carabina, Espingarda).</span>
                            )}
                            {opcao.tipo === 'falar_atendente' && (
                              <span>Nessa opção a IA apresenta a lista de atendentes cadastrados para o cliente escolher nominalmente.</span>
                            )}
                            {opcao.tipo === 'resposta_direta' && (
                              <span>{opcao.resposta || 'Resposta direta configurada.'}</span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Coluna 2: Preview Simulador WhatsApp */}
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
                        online (URA Ativa)
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] text-gray-400 bg-brand-dark-5 px-2 py-0.5 rounded font-mono">
                    Prévia do Cliente
                  </span>
                </div>

                {/* Corpo do WhatsApp */}
                <div className="p-4 bg-[#0b141a] min-h-[480px] space-y-3 font-sans text-xs">
                  {/* Mensagem do Cliente */}
                  <div className="flex justify-end">
                    <div className="bg-[#005c4b] text-white px-3 py-1.5 rounded-xl rounded-tr-none max-w-[75%] shadow">
                      <p>Bom dia!</p>
                      <span className="text-[9px] text-gray-300 block text-right mt-0.5">10:02 ✓✓</span>
                    </div>
                  </div>

                  {/* Resposta de Boas-Vindas da IA com o Menu Dinâmico */}
                  <div className="flex justify-start">
                    <div className="bg-[#202c33] text-gray-100 p-3.5 rounded-xl rounded-tl-none max-w-[92%] shadow space-y-2 border border-brand-dark-5/50">
                      <p className="font-semibold text-white">
                        Olá, João! Tudo bem? Seja muito bem-vindo ao *G CAC Despachante Bélico* por intermédio de Guilherme Gomes! 🎯
                      </p>
                      <p className="text-gray-300">
                        Digite o número das opções a seguir para continuar o atendimento:
                      </p>

                      <div className="space-y-1.5 pt-1 text-[11px] leading-relaxed">
                        {opcoesMenu.map((op) => (
                          <div key={op.id}>
                            <p className="font-bold text-emerald-300">
                              {op.numero}️⃣ *{op.titulo}*
                            </p>
                            {op.subOpcoes && op.subOpcoes.length > 0 && (
                              <div className="pl-4 text-gray-300 space-y-0.5">
                                {op.subOpcoes.map(sub => (
                                  <p key={sub.id}>• {sub.numero}: {sub.titulo}</p>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      <p className="text-gray-400 text-[10px] pt-1">
                        Digite o número da opção desejada ou escreva sua dúvida! 📋✅
                      </p>
                      <span className="text-[9px] text-gray-400 block text-right mt-1">10:02</span>
                    </div>
                  </div>

                  {/* Simulação de Escolha de Sub-opção */}
                  <div className="flex justify-end">
                    <div className="bg-[#005c4b] text-white px-3 py-1.5 rounded-xl rounded-tr-none max-w-[75%] shadow">
                      <p>1.3</p>
                      <span className="text-[9px] text-gray-300 block text-right mt-0.5">10:03 ✓✓</span>
                    </div>
                  </div>

                  {/* Notificação que Aparece para a Equipe */}
                  <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-[11px] space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-white">
                      <Tag size={12} className="text-indigo-400" />
                      <span>Ficha de Triagem Gerada para sua Equipe:</span>
                    </div>
                    <p className="text-gray-300">
                      Cliente: <strong>João</strong> | Demanda: <strong className="text-emerald-400">Progressão de Nível (1.3)</strong>
                    </p>
                    <p className="text-[10px] text-gray-400">
                      Você já recebe o contato com a demanda mastigada, sem perder tempo!
                    </p>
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
                    {atendente.telefone && (
                      <div className="flex items-center gap-2 text-gray-300">
                        <Phone size={13} className="text-gray-500" />
                        <span className="font-mono">{atendente.telefone}</span>
                      </div>
                    )}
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
                className="btn-ghost py-2 px-3 text-xs flex items-center gap-1.5 border border-brand-dark-5 text-gray-300 hover:text-white"
              >
                <Copy size={14} />
                <span>Colar Texto de Chat</span>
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

              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-emerald-500/10 text-emerald-400 border-emerald-500/20 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Conectado & Ativo
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-brand-dark-4 p-3 rounded-xl border border-brand-dark-5 space-y-1">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Número Pareado:</span>
                <p className="text-xs font-bold text-white flex items-center gap-1.5 font-mono">
                  <Phone size={12} className="text-emerald-400" />
                  +55 64 9995-9865
                </p>
                <p className="text-[10px] text-gray-400 truncate">Guilherme Gomes G cac despachante bélico</p>
              </div>

              <div className="bg-brand-dark-4 p-3 rounded-xl border border-brand-dark-5 space-y-1">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Instância & Servidor:</span>
                <p className="text-xs font-bold text-brand-blue font-mono">gcac (v2.3.7)</p>
                <p className="text-[10px] text-gray-400 truncate">evolution-api-production-5ee0fec4.up.railway.app</p>
              </div>

              <div className="bg-brand-dark-4 p-3 rounded-xl border border-brand-dark-5 space-y-1">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Status Operacional:</span>
                <p className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 size={13} />
                  Sessão Ativa (State: Open)
                </p>
                <p className="text-[10px] text-gray-400">Pronto para leitura e envio de mensagens</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-brand-dark-5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={testandoEvolution}
                  onClick={handleTestarConexaoEvolution}
                  className="btn-ghost py-2 px-3 text-xs flex items-center gap-1.5 border border-brand-dark-5 text-gray-300 hover:text-white"
                >
                  <RefreshCw size={13} className={testandoEvolution ? 'animate-spin' : ''} />
                  <span>Testar Status da Conexão</span>
                </button>

                <a
                  href="https://evolution-api-production-5ee0fec4.up.railway.app/manager"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost py-2 px-3 text-xs flex items-center gap-1.5 border border-brand-dark-5 text-gray-300 hover:text-white"
                >
                  <ExternalLink size={13} />
                  <span>Abrir Gerenciador Web</span>
                </a>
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
              <p className="text-xs text-gray-300 leading-relaxed">
                Cole aqui uma cópia de uma conversa real entre você e um cliente no WhatsApp. A IA vai ler a conversa, extrair as perguntas mais comuns e propor padrões prontos para você aprovar:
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
                  <span>Analisar Conversa com Gemini</span>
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
                      <div key={idx} className="p-3.5 bg-brand-dark-4 rounded-xl border border-brand-dark-5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-brand-blue/20 text-brand-blue border border-brand-blue/30 uppercase">
                            {item.categoria}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAprovarPadraoDetectado(item)}
                            className="btn-primary py-1 px-3 text-xs flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500"
                          >
                            <Check size={12} /> Aprovar Padrão
                          </button>
                        </div>
                        <p className="text-xs font-bold text-white">Pergunta: {item.perguntaGatilho}</p>
                        <p className="text-xs text-gray-300 bg-brand-dark-3 p-2.5 rounded-lg border border-brand-dark-5 whitespace-pre-wrap">
                          {item.respostaSugerida}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL NOVA/EDITAR OPÇÃO PRINCIPAL ────────────────────────── */}
      {modalOpcaoAberta && opcaoEmEdicao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative max-w-lg w-full bg-brand-dark-3 border border-brand-dark-5 rounded-2xl overflow-hidden flex flex-col shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ListOrdered size={16} className="text-brand-blue" />
                {opcoesMenu.some(o => o.id === opcaoEmEdicao.id) ? 'Editar Opção do Menu' : 'Nova Opção do Menu'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpcaoAberta(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="label">Número / Dígito</label>
                  <input
                    type="text"
                    placeholder="Ex: 1"
                    className="input font-mono font-bold text-center"
                    value={opcaoEmEdicao.numero || ''}
                    onChange={e => setOpcaoEmEdicao({ ...opcaoEmEdicao, numero: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <label className="label">Título do Serviço</label>
                  <input
                    type="text"
                    placeholder="Ex: Processos na Polícia Federal"
                    className="input font-bold"
                    value={opcaoEmEdicao.titulo || ''}
                    onChange={e => setOpcaoEmEdicao({ ...opcaoEmEdicao, titulo: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="label">Tipo de Comportamento da Opção</label>
                <select
                  className="input cursor-pointer"
                  value={opcaoEmEdicao.tipo || 'sub_menu'}
                  onChange={e => setOpcaoEmEdicao({ ...opcaoEmEdicao, tipo: e.target.value as any })}
                >
                  <option value="sub_menu">Menu em Cascata (Apresenta sub-opções como 1.1, 1.2, 1.3)</option>
                  <option value="consulta_os">Consulta de O.S. por CPF (Verifica status sem GRU)</option>
                  <option value="agendamento_laudos">Agendamento de Laudos (Psicológico ou Tiro)</option>
                  <option value="falar_atendente">Falar com Atendente (Lista a equipe para escolha)</option>
                  <option value="resposta_direta">Resposta Direta / Orientação Imediata</option>
                </select>
              </div>

              {opcaoEmEdicao.tipo === 'resposta_direta' && (
                <div>
                  <label className="label">Resposta Padrão</label>
                  <textarea
                    placeholder="Texto que a IA enviará quando esta opção for escolhida..."
                    className="input h-24 p-2.5 text-xs"
                    value={opcaoEmEdicao.resposta || ''}
                    onChange={e => setOpcaoEmEdicao({ ...opcaoEmEdicao, resposta: e.target.value })}
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-brand-dark-5">
              <button
                type="button"
                onClick={() => setModalOpcaoAberta(false)}
                className="btn-ghost py-1.5 px-3 text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarOpcao}
                className="btn-primary py-1.5 px-4 text-xs font-bold"
              >
                Salvar Opção
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL NOVA/EDITAR SUB-OPÇÃO EM CASCATA ────────────────────── */}
      {modalSubOpcaoAberta && subOpcaoEmEdicao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative max-w-lg w-full bg-brand-dark-3 border border-brand-dark-5 rounded-2xl overflow-hidden flex flex-col shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <GitBranch size={16} className="text-brand-blue" />
                Sub-opção em Cascata ({subOpcaoEmEdicao.numero})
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
                    placeholder="Ex: 1.1"
                    className="input font-mono font-bold text-center"
                    value={subOpcaoEmEdicao.numero || ''}
                    onChange={e => setSubOpcaoEmEdicao({ ...subOpcaoEmEdicao, numero: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <label className="label">Título da Sub-opção</label>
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
                <label className="label">Instrução / Documentos / Resposta da IA</label>
                <textarea
                  placeholder="Instrução detalhada que a IA deve fornecer ao cliente após escolher esta sub-opção..."
                  className="input h-32 p-2.5 text-xs leading-relaxed"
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
                Salvar Sub-opção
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
              <div>
                <label className="label">Nome Completo do Atendente</label>
                <input
                  type="text"
                  placeholder="Ex: Guilherme Gomes"
                  className="input font-bold"
                  value={atendenteEmEdicao.nome || ''}
                  onChange={e => setAtendenteEmEdicao({ ...atendenteEmEdicao, nome: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Setor / Especialidade</label>
                <input
                  type="text"
                  placeholder="Ex: Polícia Federal, Legislação Bélica & Processos de CR"
                  className="input"
                  value={atendenteEmEdicao.setor || ''}
                  onChange={e => setAtendenteEmEdicao({ ...atendenteEmEdicao, setor: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Telefone WhatsApp (com DDD)</label>
                <input
                  type="text"
                  placeholder="Ex: 556499959865"
                  className="input font-mono"
                  value={atendenteEmEdicao.telefone || ''}
                  onChange={e => setAtendenteEmEdicao({ ...atendenteEmEdicao, telefone: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Mensagem Curta de Apresentação</label>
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
