import React, { useState, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { UserPlus, Shield, Mail, User, Trash2, Edit2, CheckCircle, XCircle, ChevronDown, ChevronUp, Lock, Building, ArrowLeft, Settings2, BadgeDollarSign, Calendar, CreditCard, Crosshair, ShieldAlert, Bell, Sparkles, X, Link2, MessageSquare, Target, BarChart3, Scale, Calculator, DollarSign, BookOpen } from 'lucide-react';
import { supabase } from '../../db/supabase';
import { PainelClientesCAC } from '../vinculos/PainelClientesCAC';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { useAuth } from '../../context/AuthContext';
import { DialogConfirmacao } from '../common/DialogConfirmacao';
import { formatarData } from '../../utils/formatters';
import { ModalEmitirVale } from '../financeiro/ModalEmitirVale';
import { ModalGerarManualUsuario } from './ModalGerarManualUsuario';
import { DestinatarioManual, TipoContaManual } from '../../services/manualUsuarioIAService';
import {
  PLANOS_COMERCIAIS,
  CodigoPlano,
  FrequenciaPlano,
  obterValorMensalEquivalente,
  obterValorTotalPlano,
  obterValorSetupPlano,
} from '../../constants/planosComerciais';

interface UsuarioAutorizado {
  id: string;
  nome: string;
  email: string;
  cpf: string | null;
  contato: string | null;
  role: 'admin' | 'colaborador';
  ativo: boolean;
  permissoes: string[];
  empresa_id?: string;
}

const MODULOS = [
  { slug: 'painel', label: 'Painel / Dashboard' },
  { slug: 'rotina', label: 'Rotina Diária' },
  { slug: 'agenda', label: 'Agenda / Lembretes' },
  { slug: 'ponto', label: 'Ponto & NF (PJ)' },
  { slug: 'financeiro', label: 'Financeiro' },
  { slug: 'contabilidade', label: 'Contabilidade' },
  { slug: 'orcamentos', label: 'Orçamentos' },
  { slug: 'ordens', label: 'Ordens de Serviço' },
  { slug: 'recibos', label: 'Recibos' },
  { slug: 'agendamentos', label: 'Agendamentos de Laudos' },
  { slug: 'clientes', label: 'Meus Clientes' },
  { slug: 'relatorios', label: 'Relatórios' },
  { slug: 'config', label: 'Configurações' },
];

const RECURSOS_SISTEMA = [
  { key: 'dash_atencao_diaria', label: 'Dashboard — Resumo de Atenção Diária' },
  { key: 'dash_alertas_vencimento', label: 'Dashboard — Alertas de Vencimentos' },
  { key: 'dash_lembretes', label: 'Dashboard — Lembretes da Equipe' },
  { key: 'dash_resumo_os', label: 'Dashboard — Resumo de Ordens de Serviço' },
  { key: 'dash_margem_operacional', label: 'Dashboard — Margem de Operações e Lucros' },
  { key: 'dash_resumo_operacional', label: 'Dashboard — Resumo Operacional de Serviços' },
  { key: 'dash_resumo_orcamentos', label: 'Dashboard — Resumo de Orçamentos' },
  { key: 'dash_ordens_recentes', label: 'Dashboard — Listagem de Ordens de Serviço Recentes' },
  { key: 'fin_fluxo_caixa', label: 'Financeiro — Fluxo de Caixa e Lançamentos' },
  { key: 'fin_relatorio_equipe', label: 'Financeiro — Relatório de Produtividade da Equipe' },
  { key: 'fin_gestao_colaboradores', label: 'Financeiro / RH — Gestão de Ponto, Cargas Horárias e Pagamento de Colaboradores (NF)' },
  { key: 'fin_exportacao', label: 'Financeiro — Exportação de Relatórios Financeiros' },
  { key: 'modulo_contabilidade', label: 'Contabilidade — Painel Contábil, DRE, Teto MEI/ME e Relatórios Fiscais do Contador' },
  { key: 'modulo_ordens', label: 'Módulo Ordens de Serviço — Emissão e Controle de Ordens de Serviço' },
  { key: 'modulo_orcamentos', label: 'Módulo Orçamentos — Emissão e Controle de Orçamentos' },
  { key: 'modulo_recibos', label: 'Módulo Recibos — Emissão de Recibos de Pagamento' },
  { key: 'modulo_agendamentos', label: 'Módulo Agendamentos de Laudos — Controle de Laudos e Calendário' },
  { key: 'modulo_clientes', label: 'Módulo Clientes — Cadastro e Gestão de Clientes' },
  { key: 'modulo_clientes_cac', label: 'Módulo Clientes CAC — Vinculação e Gestão de Atiradores/Colecionadores' },
  { key: 'modulo_ia_whatsapp', label: 'Módulo IA & WhatsApp — Chat WhatsApp, URA e Copiloto IA (Instância Dedicada)' },
  { key: 'acervo_anexos', label: 'Acervo — Armazenamento de Arquivos e Anexos nos Documentos' },
  { key: 'acervo_gerenciador', label: 'Acervo — Gerenciador de Clientes Vinculados' },
  // ── Configurações (seções internas) ──
  { key: 'config_alertas_vencimento', label: 'Configurações — Alertas de Prazos de Vencimento (CR, CRAF, GT, Manejo)' },
  { key: 'config_notificacoes_push', label: 'Configurações — Notificações Push no Celular' },
  { key: 'config_servicos', label: 'Configurações — Gerenciar Serviços e Taxas' },
  { key: 'config_manual', label: 'Configurações — Manual de Instruções' },
];

const MODULOS_PSICOLOGA = [
  { slug: 'agendamentos', label: 'Agendamentos de Laudos' },
  { slug: 'clientes', label: 'Candidatos / Clientes' },
  { slug: 'financeiro', label: 'Financeiro da Clínica' },
  { slug: 'config', label: 'Configurações' },
];

const MODULOS_INSTRUTOR = [
  { slug: 'agendamentos', label: 'Agendamentos de Laudos de Tiro' },
  { slug: 'cursos', label: 'Cursos & Treinamentos' },
  { slug: 'clientes', label: 'Alunos / Candidatos' },
  { slug: 'financeiro', label: 'Financeiro (Laudos & Cursos)' },
  { slug: 'config', label: 'Configurações' },
];

const RECURSOS_PSICOLOGA = [
  { key: 'modulo_agendamentos', label: 'Agendamentos — Calendário, Pauta do Dia (PDF) e Fechamento do Dia' },
  { key: 'modulo_clientes', label: 'Candidatos / Clientes — Cadastro Rápido e Leitura de CNH/RG (IA)' },
  { key: 'fin_fluxo_caixa', label: 'Financeiro da Clínica — Caixa, A Receber, Faltas e Despesas' },
  { key: 'fin_exportacao', label: 'Financeiro — Exportação de Relatórios (Excel)' },
  { key: 'config_notificacoes_push', label: 'Configurações — Notificações Push Diárias (horário personalizável)' },
];

const RECURSOS_INSTRUTOR = [
  { key: 'modulo_agendamentos', label: 'Agendamentos — Calendário, Pauta do Dia e Laudos de Tiro' },
  { key: 'modulo_cursos', label: 'Cursos & Treinamentos — Turmas, Inscrições e Certificados' },
  { key: 'modulo_clientes', label: 'Alunos / Candidatos — Cadastro Rápido e Leitura de CNH/RG (IA)' },
  { key: 'fin_fluxo_caixa', label: 'Financeiro — Caixa, A Receber, Despesas e Ranking' },
  { key: 'fin_exportacao', label: 'Financeiro — Exportação de Relatórios (Excel)' },
  { key: 'config_notificacoes_push', label: 'Configurações — Notificações Push no Celular' },
];

const obterModulosPorTipoConta = (tipoConta?: string | null) => {
  if (tipoConta === 'psicologa') return MODULOS_PSICOLOGA;
  if (tipoConta === 'instrutor') return MODULOS_INSTRUTOR;
  return MODULOS;
};

const obterRecursosPorTipoConta = (tipoConta?: string | null) => {
  if (tipoConta === 'psicologa') return RECURSOS_PSICOLOGA;
  if (tipoConta === 'instrutor') return RECURSOS_INSTRUTOR;
  return RECURSOS_SISTEMA;
};

const obterPermissoesPadraoPorTipoConta = (tipoConta?: string | null): string[] => {
  if (tipoConta === 'psicologa') {
    return ['agendamentos', 'clientes', 'modulo_agendamentos', 'modulo_clientes'];
  }
  if (tipoConta === 'instrutor') {
    return ['agendamentos', 'cursos', 'clientes', 'modulo_agendamentos', 'modulo_cursos', 'modulo_clientes'];
  }
  return ['ordens'];
};

import { PainelAtiradores } from '../admin/PainelAtiradores';
import { EditorSitePortal } from '../admin/EditorSitePortal';
import { PainelChamadosSite } from '../admin/PainelChamadosSite';
import { GestaoSociosPortal } from '../admin/GestaoSociosPortal';
import { PainelRelatoriosPortal } from '../admin/PainelRelatoriosPortal';
import { PainelAlertasRegulatorios } from '../admin/PainelAlertasRegulatorios';

interface GestaoUsuariosProps {
  abaInicial?: 'empresas' | 'cacs' | 'equipe_interna' | 'faturamento' | 'leads' | 'monitor_cacs' | 'broadcast' | 'site' | 'vinculos' | 'chamados' | 'socios' | 'relatorios' | 'regulatorio';
  modo?: 'escritorio' | 'portal_saas';
}

const PROMPTS_RAPIDOS = [
  { label: '🔧 Manutenção', prompt: 'Sugira uma notificação curta avisando sobre uma manutenção programada no portal hoje à noite.' },
  { label: '🚀 Novidades', prompt: 'Escreva um texto anunciando um novo recurso de importação automática de PDFs do Ibama.' },
  { label: '⚠️ Alertas', prompt: 'Crie uma notificação amigável alertando sobre o vencimento próximo de documentos.' },
  { label: '💡 Profissional', prompt: 'Como posso reescrever esta notificação para deixá-la mais formal e profissional?' }
];

const parseGeminiResponse = (text: string) => {
  let titulo = '';
  let mensagem = '';
  let explicacao = '';

  // Split text into lines
  const lines = text.split('\n');
  
  let currentSection = 'none';

  for (const line of lines) {
    const trimmedLine = line.trim();
    const lowerLine = trimmedLine.toLowerCase();

    if (!trimmedLine) continue;

    // Heuristics to detect header lines
    const hasTituloKeyword = lowerLine.includes('título') || lowerLine.includes('titulo') || lowerLine.includes('title');
    const hasMensagemKeyword = lowerLine.includes('mensagem') || lowerLine.includes('conteúdo') || lowerLine.includes('conteudo') || lowerLine.includes('message') || lowerLine.includes('content');
    const hasExplicacaoKeyword = lowerLine.includes('explicação') || lowerLine.includes('explicacao') || lowerLine.includes('observação') || lowerLine.includes('observacao');

    const isHeaderFormat = 
      (trimmedLine.startsWith('[') && trimmedLine.endsWith(']')) || 
      (trimmedLine.startsWith('**') && trimmedLine.endsWith('**')) ||
      trimmedLine.endsWith(':') ||
      (trimmedLine.includes(':') && trimmedLine.indexOf(':') < 25) ||
      (trimmedLine.includes(']') && trimmedLine.indexOf(']') < 20);

    if (isHeaderFormat && hasTituloKeyword) {
      currentSection = 'titulo';
      const parts = trimmedLine.split(/\]|:/);
      const content = parts.slice(1).join(']').replace(/[*#]/g, '').trim();
      if (content) {
        titulo += (titulo ? '\n' : '') + content;
      }
      continue;
    }
    
    if (isHeaderFormat && hasMensagemKeyword) {
      currentSection = 'mensagem';
      const parts = trimmedLine.split(/\]|:/);
      const content = parts.slice(1).join(']').replace(/[*#]/g, '').trim();
      if (content) {
        mensagem += (mensagem ? '\n' : '') + content;
      }
      continue;
    }

    if (isHeaderFormat && hasExplicacaoKeyword) {
      currentSection = 'explicacao';
      const parts = trimmedLine.split(/\]|:/);
      const content = parts.slice(1).join(']').replace(/[*#]/g, '').trim();
      if (content) {
        explicacao += (explicacao ? '\n' : '') + content;
      }
      continue;
    }

    // Append line to current section
    if (currentSection === 'titulo') {
      titulo += (titulo ? '\n' : '') + trimmedLine;
    } else if (currentSection === 'mensagem') {
      mensagem += (mensagem ? '\n' : '') + trimmedLine;
    } else if (currentSection === 'explicacao') {
      explicacao += (explicacao ? '\n' : '') + trimmedLine;
    } else {
      // Capture preceding text as introduction/explanation
      explicacao += (explicacao ? '\n' : '') + trimmedLine;
    }
  }

  // Clean up formatting
  titulo = titulo.replace(/^["']|["']$/g, '').replace(/[*#]/g, '').trim();
  mensagem = mensagem.replace(/^["']|["']$/g, '').replace(/[*#]/g, '').trim();
  explicacao = explicacao.replace(/[*#]/g, '').trim();

  // If no sections were parsed, check if it has a simple plain text title and message
  if (!titulo && !mensagem) {
    const cleanText = text.replace(/[*#]/g, '').trim();
    const cleanLines = cleanText.split('\n').filter(l => l.trim().length > 0);
    if (cleanLines.length > 0) {
      if (cleanLines[0].length < 60) {
        titulo = cleanLines[0].trim();
        mensagem = cleanLines.slice(1).join('\n').trim();
      } else {
        mensagem = cleanText;
      }
    }
  }

  return {
    isStructured: !!(titulo || mensagem),
    titulo: titulo.substring(0, 80),
    mensagem: mensagem.substring(0, 500),
    explicacao
  };
};

export function GestaoUsuarios({ abaInicial, modo }: GestaoUsuariosProps = {}) {
  const { usuario, contextoAtivo } = useAuth();
  const podeAdminGlobal = usuario?.email === 'gui.gomesassis@gmail.com' || Boolean(usuario?.ehSocioPortal);
  // Se modo='escritorio' for passado (ex.: /equipe ou Configurações), trava estritamente na equipe do escritório
  const isMasterAdmin = modo === 'escritorio'
    ? false
    : modo === 'portal_saas'
      ? podeAdminGlobal
      : (podeAdminGlobal && contextoAtivo !== 'escritorio');

  // Sub-painel ativo para Master Admin / Sócios Portal
  const [subPainelAtivo, setSubPainelAtivo] = useState<'empresas' | 'cacs' | 'equipe_interna' | 'faturamento' | 'leads' | 'monitor_cacs' | 'broadcast' | 'site' | 'vinculos' | 'chamados' | 'socios' | 'relatorios' | 'regulatorio'>(
    abaInicial === 'vinculos' || abaInicial === 'monitor_cacs' ? 'cacs' : (abaInicial || 'empresas')
  );

  // Sub-aba interna do módulo unificado de CACs
  const [subAbaCac, setSubAbaCac] = useState<'usuarios' | 'vinculos' | 'monitor'>(
    abaInicial === 'vinculos' ? 'vinculos' : abaInicial === 'monitor_cacs' ? 'monitor' : 'usuarios'
  );

  useEffect(() => {
    if (abaInicial) {
      if (abaInicial === 'vinculos') {
        setSubPainelAtivo('cacs');
        setSubAbaCac('vinculos');
      } else if (abaInicial === 'monitor_cacs') {
        setSubPainelAtivo('cacs');
        setSubAbaCac('monitor');
      } else if ((abaInicial as any) === 'equipe_interna') {
        setSubPainelAtivo('empresas');
      } else {
        setSubPainelAtivo(abaInicial);
        if (abaInicial === 'cacs') {
          setSubAbaCac('usuarios');
        }
      }
    }
  }, [abaInicial]);
  const [leads, setLeads] = useState<any[]>([]);
  const [carregandoLeads, setCarregandoLeads] = useState(false);
  
  // Empresa ativamente em edição/gestão pelo Master Admin
  const [empresaGerenciada, setEmpresaGerenciada] = useState<any | null>(null);

  const [usuarios, setUsuarios] = useState<UsuarioAutorizado[]>([]);
  const [carregando, setCarregando] = useState(true);
  const { estado: notif, mostrar, fechar } = useNotificacao();

  // Empresas State (apenas para master admin)
  const [empresas, setEmpresas] = useState<any[]>([]);
  const [novaEmpresaNome, setNovaEmpresaNome] = useState('');
  const [novaEmpresaTipo, setNovaEmpresaTipo] = useState<'empresa' | 'cac_individual' | 'psicologa' | 'instrutor'>('empresa');
  const [carregandoEmpresas, setCarregandoEmpresas] = useState(false);
  
  const [empresaEditando, setEmpresaEditando] = useState<any | null>(null);
  const [confirmandoDeleteEmpresa, setConfirmandoDeleteEmpresa] = useState<{ id: string; nome: string } | null>(null);
  const [confirmandoDeleteUsuario, setConfirmandoDeleteUsuario] = useState<{ id: string; nome: string; email?: string; empresa_id?: string } | null>(null);
  const [valeColaboradorAlvo, setValeColaboradorAlvo] = useState<{ id?: string; nome: string; email?: string; cpf?: string } | null>(null);

  // Estados para Gestão de Faturamento & Mensalidades
  const [empresaFaturamentoSelecionada, setEmpresaFaturamentoSelecionada] = useState<any | null>(null);

  // Estados para Central de Broadcast / Notificações
  const [broadcastTitulo, setBroadcastTitulo] = useState('');
  const [broadcastMensagem, setBroadcastMensagem] = useState('');
  const [broadcastLink, setBroadcastLink] = useState('');
  const [enviarParaCacs, setEnviarParaCacs] = useState(true);
  const [enviarParaDespachantes, setEnviarParaDespachantes] = useState(false);
  const [enviandoBroadcast, setEnviandoBroadcast] = useState(false);
  const [progressoBroadcast, setProgressoBroadcast] = useState({ atual: 0, total: 0 });
  const [broadcastModo, setBroadcastModo] = useState<'todos' | 'individual'>('todos');
  const [broadcastDestinatarioId, setBroadcastDestinatarioId] = useState('');
  const [buscaDestinatario, setBuscaDestinatario] = useState('');

  const [historicoEnvios, setHistoricoEnvios] = useState<any[]>([]);
  const [carregandoHistoricoEnvios, setCarregandoHistoricoEnvios] = useState(false);
  const [notificacaoDetalhes, setNotificacaoDetalhes] = useState<any | null>(null);

  const carregarHistoricoEnvios = async () => {
    setCarregandoHistoricoEnvios(true);
    try {
      const { data, error } = await supabase
        .from('notificacoes_sistema')
        .select(`
          id,
          titulo,
          mensagem,
          tipo,
          link,
          criado_em,
          lida,
          empresa_id,
          empresas:empresa_id (nome, tipo_conta)
        `)
        .order('criado_em', { ascending: false })
        .limit(100);

      if (error) throw error;
      if (data) setHistoricoEnvios(data);
    } catch (err) {
      console.error('Erro ao carregar historico de envios:', err);
    } finally {
      setCarregandoHistoricoEnvios(false);
    }
  };

  const [geminiApiKey, setGeminiApiKey] = useState(() => {
    return import.meta.env.VITE_GEMINI_API_KEY || localStorage.getItem('gemini_api_key') || '';
  });
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model'; text: string }[]>([
    { role: 'model', text: 'Olá! Sou o assistente inteligente do Portal G CAC. Posso ajudar você a criar títulos impactantes, redigir o conteúdo das notificações ou sugerir formatações. O que gostaria de enviar hoje?' }
  ]);
  const [geminiInput, setGeminiInput] = useState('');
  const [carregandoGemini, setCarregandoGemini] = useState(false);
  const [tempKey, setTempKey] = useState('');

  const chamarGeminiApi = async (mensagens: { role: 'user' | 'model'; text: string }[]) => {
    const key = geminiApiKey || localStorage.getItem('gemini_api_key');
    if (!key) {
      throw new Error('Chave de API do Gemini não configurada.');
    }

    const systemPrompt = `Você é o assistente de IA do Portal G CAC, uma plataforma para CACs (Atiradores, Caçadores e Colecionadores) e Despachantes de Armas.
Sua tarefa é ajudar o administrador a criar notificações, comunicados e alertas criativos, profissionais e completos.

Nunca use reticências (...) ou placeholders para abreviar as mensagens. Sempre escreva todo o texto sugerido de forma clara e objetiva, adaptada ao público de atiradores e despachantes.

Apresente a sua sugestão estruturada da seguinte forma no final da sua resposta:
Título: [Escreva o título sugerido aqui - máximo de 50 caracteres]
Mensagem: [Escreva a mensagem sugerida aqui - máximo de 250 caracteres]

Você pode adicionar comentários, observações ou explicações adicionais antes da sugestão se desejar. Sempre responda em português brasileiro de forma prestativa.`;

    // Garantir que o histórico enviado à API comece sempre com o papel 'user', 
    // conforme exigido pela especificação da API do Gemini.
    const primeiroIndiceUsuario = mensagens.findIndex(m => m.role === 'user');
    const mensagensFiltradas = primeiroIndiceUsuario !== -1 ? mensagens.slice(primeiroIndiceUsuario) : mensagens;

    const formattedContents = mensagensFiltradas.map(m => ({
      role: m.role,
      parts: [{ text: m.text }]
    }));

    const body = {
      contents: formattedContents,
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1000
      },
      safetySettings: [
        {
          category: 'HARM_CATEGORY_HARASSMENT',
          threshold: 'BLOCK_NONE'
        },
        {
          category: 'HARM_CATEGORY_HATE_SPEECH',
          threshold: 'BLOCK_NONE'
        },
        {
          category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
          threshold: 'BLOCK_NONE'
        },
        {
          category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
          threshold: 'BLOCK_NONE'
        }
      ]
    };

    const endpointsToTry = [
      { version: 'v1', model: 'gemini-3.5-flash' },
      { version: 'v1beta', model: 'gemini-3.5-flash' },
      { version: 'v1', model: 'gemini-2.5-flash' },
      { version: 'v1beta', model: 'gemini-2.5-flash' },
      { version: 'v1', model: 'gemini-1.5-flash' },
      { version: 'v1beta', model: 'gemini-1.5-flash' }
    ];
    let lastError: any = null;

    for (const endpoint of endpointsToTry) {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/${endpoint.version}/models/${endpoint.model}:generateContent?key=${key}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body)
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData?.error?.message || response.statusText;
          if (response.status === 404 || errMsg.toLowerCase().includes('not found') || errMsg.toLowerCase().includes('not supported')) {
            lastError = new Error(errMsg);
            continue;
          }
          throw new Error(errMsg);
        }

        const resData = await response.json();
        const generatedText = resData?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!generatedText) {
          throw new Error('Não foi possível obter uma resposta válida do modelo.');
        }

        console.log(`Sucesso com modelo ${endpoint.model} no endpoint ${endpoint.version}`);
        return generatedText;
      } catch (err: any) {
        lastError = err;
        if (err.message && (err.message.includes('API key') || err.message.includes('KEY_INVALID') || err.message.includes('Chave de API'))) {
          throw err;
        }
      }
    }

    throw lastError || new Error('Falha ao obter resposta do Gemini com os modelos e endpoints disponíveis.');
  };

  const handleEnviarMensagemGemini = async (textoInput?: string) => {
    const texto = (textoInput || geminiInput).trim();
    if (!texto) return;

    const novasMensagens = [...chatMessages, { role: 'user' as const, text: texto }];
    setChatMessages(novasMensagens);
    setGeminiInput('');
    setCarregandoGemini(true);

    try {
      const resposta = await chamarGeminiApi(novasMensagens);
      console.log("Resposta Bruta Gemini:", resposta);
      setChatMessages([...novasMensagens, { role: 'model' as const, text: resposta }]);
    } catch (err: any) {
      console.error(err);
      mostrar('erro', err?.message || 'Erro ao obter resposta do Gemini.');
      setChatMessages([...novasMensagens, { role: 'model' as const, text: `⚠️ Erro: ${err?.message || 'Não foi possível obter resposta do Gemini.'}` }]);
    } finally {
      setCarregandoGemini(false);
    }
  };

  const salvarApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempKey.trim()) return;
    localStorage.setItem('gemini_api_key', tempKey.trim());
    setGeminiApiKey(tempKey.trim());
    mostrar('sucesso', 'Chave do Gemini salva com sucesso!');
  };

  const removerApiKey = () => {
    localStorage.removeItem('gemini_api_key');
    setGeminiApiKey('');
    setTempKey('');
    mostrar('sucesso', 'Chave do Gemini removida.');
  };

  const handleEnviarBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitulo.trim() || !broadcastMensagem.trim()) {
      mostrar('erro', 'Título e Mensagem são obrigatórios.');
      return;
    }
    
    if (broadcastModo === 'todos') {
      if (!enviarParaCacs && !enviarParaDespachantes) {
        mostrar('erro', 'Selecione pelo menos um público-alvo (CAC ou Despachante).');
        return;
      }
    } else {
      if (!broadcastDestinatarioId) {
        mostrar('erro', 'Selecione o destinatário da notificação.');
        return;
      }
    }

    setEnviandoBroadcast(true);
    setProgressoBroadcast({ atual: 0, total: 0 });

    try {
      let targets: { id: string; nome: string }[] = [];
      
      if (broadcastModo === 'individual') {
        const targetObj = empresas.find(emp => emp.id === broadcastDestinatarioId);
        if (targetObj) {
          targets = [{ id: targetObj.id, nome: targetObj.nome }];
        }
      } else {
        const tiposSelecionados: string[] = [];
        if (enviarParaCacs) tiposSelecionados.push('cac_individual');
        if (enviarParaDespachantes) tiposSelecionados.push('empresa');

        const { data: qTargets, error: targetError } = await supabase
          .from('empresas')
          .select('id, nome')
          .in('tipo_conta', tiposSelecionados);

        if (targetError) throw targetError;
        targets = qTargets || [];
      }

      if (targets.length === 0) {
        mostrar('aviso', 'Nenhum destinatário encontrado.');
        setEnviandoBroadcast(false);
        return;
      }

      setProgressoBroadcast({ atual: 0, total: targets.length });

      let enviadosSucesso = 0;
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        
        const { error: notifError } = await supabase
          .from('notificacoes_sistema')
          .insert([{
            titulo: broadcastTitulo.trim(),
            mensagem: broadcastMensagem.trim(),
            tipo: 'info',
            link: broadcastLink.trim() || null,
            empresa_id: target.id
          }]);

        if (notifError) {
          console.error(`Erro ao criar notificação do sistema para ${target.nome}:`, notifError);
        }

        try {
          const { error: pushError } = await supabase.functions.invoke('enviar-push-imediato', {
            body: {
              empresa_id: target.id,
              titulo: broadcastTitulo.trim(),
              mensagem: broadcastMensagem.trim(),
              link: broadcastLink.trim() || '/',
            },
          });
          if (pushError) {
            console.warn(`Erro ao disparar push imediato para ${target.nome}:`, pushError);
          }
        } catch (pushErr) {
          console.error(`Falha ao invocar Edge Function para ${target.nome}:`, pushErr);
        }

        enviadosSucesso++;
        setProgressoBroadcast(p => ({ ...p, atual: enviadosSucesso }));
      }

      mostrar('sucesso', `Envio concluído com sucesso para ${enviadosSucesso} destinatário(s).`);
      setBroadcastTitulo('');
      setBroadcastMensagem('');
      setBroadcastLink('');
      setBroadcastDestinatarioId('');
      setBuscaDestinatario('');
      carregarHistoricoEnvios();
    } catch (err: any) {
      console.error('Erro ao processar broadcast:', err);
      mostrar('erro', err?.message || 'Falha ao processar o envio.');
    } finally {
      setEnviandoBroadcast(false);
    }
  };
  const [historicoPagamentos, setHistoricoPagamentos] = useState<any[]>([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [modalPagamentoManualAberto, setModalPagamentoManualAberto] = useState(false);
  const [formDataPagamento, setFormDataPagamento] = useState({
    valor_pago: '',
    meio_pagamento: 'PIX',
    observacoes: ''
  });
  const [vinculosAtivos, setVinculosAtivos] = useState<any[]>([]);
  const [todosPagamentos, setTodosPagamentos] = useState<any[]>([]);
  const [buscaFaturamento, setBuscaFaturamento] = useState('');
  const [abaFaturamento, setAbaFaturamento] = useState<'empresas' | 'cacs'>('empresas');
  const [filtroFaturamentoStatus, setFiltroFaturamentoStatus] = useState('todos');
  const [filtroFaturamentoPlano, setFiltroFaturamentoPlano] = useState('todos');
  const [filtroFaturamentoFrequencia, setFiltroFaturamentoFrequencia] = useState('todos');
  const [filtroFaturamentoMes, setFiltroFaturamentoMes] = useState('todos');
  const [filtroFaturamentoAno, setFiltroFaturamentoAno] = useState('todos');
  const [selectedCacDetails, setSelectedCacDetails] = useState<{
    e: any;
    cacUser: any;
    despachantesNomes: string;
    ultimoPagamento: any;
    lead: any;
  } | null>(null);

  // Estados para edição inline de cobrança do CAC no modal de detalhes
  const [editandoCobranca, setEditandoCobranca] = useState(false);
  const [editPlano, setEditPlano] = useState('.22LR');
  const [editIsGratis, setEditIsGratis] = useState(false);
  const [editValorAssinaturaPersonalizado, setEditValorAssinaturaPersonalizado] = useState('');
  const [editFrequenciaPagamento, setEditFrequenciaPagamento] = useState('mensal');
  const [editDataVencimento, setEditDataVencimento] = useState('');
  const [editValorImplementacao, setEditValorImplementacao] = useState('1000.00');
  const [editTaxaSetupPaga, setEditTaxaSetupPaga] = useState(false);

  // Sub-aba para a seção de Pré-Cadastro (Leads)
  const [subAbaLeads, setSubAbaLeads] = useState<'pendentes' | 'historico'>('pendentes');

  // Estados para o Modal de Liberação/Ativação de Acesso de Lead
  const [modalAtivacaoAberto, setModalAtivacaoAberto] = useState(false);
  const [leadSelecionadoAtivacao, setLeadSelecionadoAtivacao] = useState<any | null>(null);
  const [ativacaoPlano, setAtivacaoPlano] = useState('.22LR');
  const [ativacaoFrequencia, setAtivacaoFrequencia] = useState('mensal');
  const [ativacaoIsento, setAtivacaoIsento] = useState(false);
  const [ativacaoValorAssinatura, setAtivacaoValorAssinatura] = useState('29.90');
  const [ativacaoValorSetup, setAtivacaoValorSetup] = useState('1000.00');
  const [ativacaoSetupPaga, setAtivacaoSetupPaga] = useState(false);
  const [ativacaoRegistrarPagamento, setAtivacaoRegistrarPagamento] = useState(true);
  const [ativacaoValorPagamento, setAtivacaoValorPagamento] = useState('30.00');
  const [ativacaoMeioPagamento, setAtivacaoMeioPagamento] = useState('PIX');
  const [ativacaoObservacoesPagamento, setAtivacaoObservacoesPagamento] = useState('');
  const [ativacaoDataVencimento, setAtivacaoDataVencimento] = useState('');
  const [ativacaoDataPagamento, setAtivacaoDataPagamento] = useState('');

  // Estados para Edição de Pagamento Existente no Histórico
  const [pagamentoEditando, setPagamentoEditando] = useState<any | null>(null);
  const [formDataEdicaoPagamento, setFormDataEdicaoPagamento] = useState({
    valor_pago: '',
    meio_pagamento: 'PIX',
    data_pagamento: '',
    referencia_vencimento: '',
    observacoes: ''
  });
  
  // Modal State
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<UsuarioAutorizado | null>(null);
  const [manualUsuarioAlvo, setManualUsuarioAlvo] = useState<DestinatarioManual | null>(null);

  const abrirModalManualUsuario = (u: UsuarioAutorizado) => {
    const empAlvo =
      empresaGerenciada ||
      empresas.find((e) => e.id === u.empresa_id) ||
      null;
    const tipoContaBruto = empAlvo?.tipo_conta || usuario?.tipoConta || 'empresa';
    const tipoConta: TipoContaManual =
      tipoContaBruto === 'psicologa' ||
      tipoContaBruto === 'instrutor' ||
      tipoContaBruto === 'cac_individual'
        ? tipoContaBruto
        : 'empresa';

    setManualUsuarioAlvo({
      usuarioId: u.id,
      empresaId: empAlvo?.id || u.empresa_id || usuario?.empresaId,
      nome: u.nome,
      email: u.email,
      role: u.role,
      permissoes: u.permissoes || [],
      empresaNome: empAlvo?.nome || usuario?.empresaNome || 'Portal G-CAC',
      tipoConta,
      recursosEmpresa: empAlvo?.recursos_liberados || [],
    });
  };
  const [buscaUsuario, setBuscaUsuario] = useState('');
  const [formData, setFormData] = useState({
    nome: '',
    email: '',
    cpf: '',
    contato: '',
    role: 'colaborador' as 'admin' | 'colaborador',
    permissoes: ['ordens'] as string[],
    empresa_id: '00000000-0000-0000-0000-000000000001'
  });

  const obterTipoContaAlvoModal = (): string => {
    if (empresaGerenciada?.tipo_conta) return empresaGerenciada.tipo_conta;
    if (formData.empresa_id) {
      const emp = empresas.find((e) => e.id === formData.empresa_id);
      if (emp?.tipo_conta) return emp.tipo_conta;
    }
    return usuario?.tipoConta || 'empresa';
  };

  const getModulosDisponiveis = () => {
    return obterModulosPorTipoConta(obterTipoContaAlvoModal());
  };

  const getRecursosDisponiveis = () => {
    return obterRecursosPorTipoConta(obterTipoContaAlvoModal());
  };

  const carregarEmpresas = async () => {
    if (!isMasterAdmin) return;
    setCarregandoEmpresas(true);
    try {
      const { data, error } = await supabase
        .from('empresas')
        .select('id, nome, tipo_conta, limite_cac_vinculados, recursos_liberados, plano, plano_status, frequencia_pagamento, data_vencimento, taxa_implementacao_paga, valor_implementacao, valor_assinatura_personalizado, is_gratis, limite_usuarios_staff, criado_em')
        .order('nome');
      if (error) {
        console.error('Erro ao carregar empresas:', error);
        mostrar('erro', `Erro ao carregar empresas: ${error.message}. Por favor, certifique-se de executar a migração SQL de faturamento no painel do Supabase.`);
      } else if (data) {
        setEmpresas(data);
      }

      // Buscar vínculos ativos de despachantes com CACs
      const { data: vData } = await supabase
        .from('vinculos_despachante_cac')
        .select('cac_empresa_id, despachante_nome, status')
        .eq('status', 'ativo');
      if (vData) setVinculosAtivos(vData);

      // Buscar todos os pagamentos para exibir a data de último pagamento
      const { data: pData } = await supabase
        .from('historico_pagamentos_empresa')
        .select('id, empresa_id, data_pagamento, valor_pago, plano, frequencia, referencia_vencimento, meio_pagamento, observacoes')
        .order('data_pagamento', { ascending: false });
      if (pData) setTodosPagamentos(pData);
    } catch (err) {
      console.error('Erro no fluxo de carregarEmpresas:', err);
    } finally {
      setCarregandoEmpresas(false);
    }
  };

  const carregarLeads = async () => {
    if (!isMasterAdmin) return;
    setCarregandoLeads(true);
    const { data, error } = await supabase
      .from('leads_pre_cadastro')
      .select('*')
      .order('criado_em', { ascending: false });
    if (error) {
      console.error('Erro ao carregar leads:', error);
      mostrar('erro', 'Erro ao carregar leads de pré-cadastro.');
    } else if (data) {
      setLeads(data);
    }
    setCarregandoLeads(false);
  };

  const handleMarcarContatado = async (leadId: string) => {
    try {
      const { error } = await supabase
        .from('leads_pre_cadastro')
        .update({ status: 'contatado', atualizado_em: new Date().toISOString() })
        .eq('id', leadId);
      if (error) throw error;
      mostrar('sucesso', 'Lead marcado como contatado.');
      carregarLeads();
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao atualizar lead.');
    }
  };

  const handleExcluirLead = async (leadId: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este pré-cadastro?')) return;
    try {
      const { error } = await supabase
        .from('leads_pre_cadastro')
        .delete()
        .eq('id', leadId);
      if (error) throw error;
      mostrar('sucesso', 'Pré-cadastro excluído.');
      carregarLeads();
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao excluir.');
    }
  };

  const handleConfirmarAtivacaoLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadSelecionadoAtivacao) return;
    
    setCarregando(true);
    let empresaCriadaId: string | null = null;
    try {
      const lead = leadSelecionadoAtivacao;
      const isCac = lead.tipo_usuario === 'cac_individual';
      const isPsicologa = lead.tipo_usuario === 'psicologa';
      const isInstrutor = lead.tipo_usuario === 'instrutor';
      const tipoContaNovaEmpresa = isCac
        ? 'cac_individual'
        : isPsicologa
          ? 'psicologa'
          : isInstrutor
            ? 'instrutor'
            : 'empresa';
      const nomeEmpresa = isCac 
        ? `CAC - ${lead.nome.toUpperCase()}`
        : lead.nome.toUpperCase();

      const emailLimpo = (lead.email || '').trim().toLowerCase();
      const cpfLimpo = (lead.cpf || '').replace(/\D/g, '');

      const valorAssinatura = parseFloat(ativacaoValorAssinatura);
      const valorSetup = parseFloat(ativacaoValorSetup);

      if (!ativacaoIsento && isNaN(valorAssinatura)) {
        throw new Error('Por favor, informe um valor de mensalidade válido.');
      }
      if (isNaN(valorSetup)) {
        throw new Error('Por favor, informe um valor de taxa de setup válido.');
      }
      if (ativacaoRegistrarPagamento && !ativacaoIsento) {
        const valorPagamento = parseFloat(ativacaoValorPagamento);
        if (isNaN(valorPagamento) || valorPagamento <= 0) {
          throw new Error('Por favor, insira um valor de pagamento inicial válido.');
        }
      }

      // 0. Proteger conta Master Admin
      if (emailLimpo === 'gui.gomesassis@gmail.com') {
        throw new Error('Não é permitido sobrescrever o e-mail do Administrador Mestre na ativação de lead.');
      }

      // Limpar eventuais empresas órfãs com o mesmo nome criadas por tentativas anteriores que falharam
      const { data: empresasMesmoNome } = await supabase
        .from('empresas')
        .select('id')
        .eq('nome', nomeEmpresa);

      if (empresasMesmoNome && empresasMesmoNome.length > 0) {
        for (const empOrfa of empresasMesmoNome) {
          const { count } = await supabase
            .from('usuarios_autorizados')
            .select('*', { count: 'exact', head: true })
            .eq('empresa_id', empOrfa.id);
          if (count === 0) {
            await supabase.from('empresas').delete().eq('id', empOrfa.id);
          }
        }
      }

      // 1. Criar a empresa/tenant no banco
      const recursosLiberadosPadrao = isCac
        ? [
            'dash_atencao_diaria', 'dash_alertas_vencimento', 'dash_lembretes',
            'modulo_clientes', 'acervo_anexos', 'acervo_gerenciador', 'config_manual'
          ]
        : isPsicologa
          ? RECURSOS_PSICOLOGA.map(r => r.key)
          : isInstrutor
            ? RECURSOS_INSTRUTOR.map(r => r.key)
            : [
                'dash_atencao_diaria', 'dash_alertas_vencimento', 'dash_lembretes', 'dash_resumo_os',
                'dash_margem_operacional', 'dash_resumo_operacional', 'dash_resumo_orcamentos',
                'dash_ordens_recentes', 'fin_fluxo_caixa', 'fin_relatorio_equipe', 'fin_exportacao',
                'modulo_ordens', 'modulo_orcamentos', 'modulo_recibos', 'modulo_agendamentos',
                'modulo_clientes', 'modulo_clientes_cac', 'acervo_anexos', 'acervo_gerenciador',
                'config_alertas_vencimento', 'config_notificacoes_push', 'config_servicos', 'config_manual'
              ];

      const limiteStaffPadrao = isCac
        ? 1
        : (isPsicologa || isInstrutor)
          ? 3
          : (ativacaoPlano === '.22LR' ? 1 : (ativacaoPlano === '.357mag' ? 4 : 9999));

      const permissoesAdminPadrao = isCac
        ? ['painel', 'agenda', 'clientes', 'config']
        : isPsicologa
          ? ['agendamentos', 'clientes', 'financeiro', 'config']
          : isInstrutor
            ? ['agendamentos', 'cursos', 'clientes', 'financeiro', 'config']
            : ['painel', 'rotina', 'agenda', 'financeiro', 'orcamentos', 'ordens', 'recibos', 'agendamentos', 'clientes', 'config'];

      const { data: novaEmp, error: errEmp } = await supabase
        .from('empresas')
        .insert([{
          nome: nomeEmpresa,
          tipo_conta: tipoContaNovaEmpresa,
          plano: ativacaoPlano,
          recursos_liberados: recursosLiberadosPadrao,
          limite_usuarios_staff: limiteStaffPadrao,
          limite_cac_vinculados: isCac ? 1 : 20,
          plano_status: 'ativo',
          frequencia_pagamento: ativacaoFrequencia,
          data_vencimento: ativacaoIsento ? null : ativacaoDataVencimento,
          taxa_implementacao_paga: ativacaoSetupPaga,
          valor_implementacao: valorSetup,
          valor_assinatura_personalizado: ativacaoIsento ? 0 : valorAssinatura,
          is_gratis: ativacaoIsento
        }])
        .select()
        .single();

      if (errEmp || !novaEmp) throw new Error(errEmp?.message || 'Erro ao criar empresa/tenant no banco.');
      empresaCriadaId = novaEmp.id;

      // 2. Criar ou atualizar o usuário administrador no banco (upsert por email evita erro de chave duplicada em reativações/testes)
      const { error: errUser } = await supabase
        .from('usuarios_autorizados')
        .upsert([{
          nome: lead.nome,
          email: emailLimpo,
          cpf: cpfLimpo || lead.cpf,
          contato: lead.contato,
          role: 'admin',
          ativo: true,
          permissoes: permissoesAdminPadrao,
          empresa_id: novaEmp.id
        }], { onConflict: 'email' });

      if (errUser) throw errUser;

      // 2b. Se for CAC Individual, provisionar registro na tabela 'clientes' para o novo workspace
      if (isCac) {
        const novoClienteId = uuidv4();
        await supabase
          .from('clientes')
          .insert([{
            id: novoClienteId,
            nome: lead.nome.toUpperCase(),
            cpf: cpfLimpo || lead.cpf || null,
            email: emailLimpo || null,
            contato: lead.contato || null,
            empresa_id: novaEmp.id,
            observacoes: 'PERFIL INDIVIDUAL CAC (Ativado via Lead)'
          }]);
      }

      // 3. Registrar o pagamento inicial se solicitado e não for isento
      if (ativacaoRegistrarPagamento && !ativacaoIsento) {
        const valorPagamento = parseFloat(ativacaoValorPagamento);

        const { error: errHist } = await supabase
          .from('historico_pagamentos_empresa')
          .insert([{
            empresa_id: novaEmp.id,
            valor_pago: valorPagamento,
            plano: ativacaoPlano,
            frequencia: ativacaoFrequencia,
            referencia_vencimento: ativacaoDataVencimento,
            meio_pagamento: ativacaoMeioPagamento,
            observacoes: ativacaoObservacoesPagamento || null,
            data_pagamento: new Date(ativacaoDataPagamento + 'T12:00:00').toISOString()
          }]);

        if (errHist) throw errHist;
      }

      // 4. Atualizar status do lead para 'ativado'
      const { error: errLead } = await supabase
        .from('leads_pre_cadastro')
        .update({ status: 'ativado', atualizado_em: new Date().toISOString() })
        .eq('id', lead.id);

      if (errLead) throw errLead;

      // Sucesso completo — não fazer rollback da empresa criada
      empresaCriadaId = null;

      mostrar('sucesso', `Cadastro ativado e acesso liberado com sucesso! Workspace "${nomeEmpresa}" criada.`);
      setModalAtivacaoAberto(false);
      setLeadSelecionadoAtivacao(null);
      carregarLeads();
      carregarEmpresas();
      carregarUsuarios();
    } catch (err: any) {
      // Rollback: se a empresa chegou a ser criada mas houve erro nos passos seguintes, removê-la para não deixar órfã
      if (empresaCriadaId) {
        await supabase.from('clientes').delete().eq('empresa_id', empresaCriadaId);
        await supabase.from('usuarios_autorizados').delete().eq('empresa_id', empresaCriadaId);
        await supabase.from('empresas').delete().eq('id', empresaCriadaId);
      }
      mostrar('erro', err.message || 'Erro ao ativar cadastro.');
    } finally {
      setCarregando(false);
    }
  };

  const formatarTelefoneExibicao = (val: string) => {
    const limpo = val.replace(/\D/g, '');
    if (limpo.length === 11) {
      return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 7)}-${limpo.slice(7)}`;
    }
    if (limpo.length === 10) {
      return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 6)}-${limpo.slice(6)}`;
    }
    return val;
  };

  const formatarCpfExibicao = (val: string) => {
    const limpo = val.replace(/\D/g, '');
    if (limpo.length === 11) {
      return `${limpo.slice(0, 3)}.${limpo.slice(3, 6)}.${limpo.slice(6, 9)}-${limpo.slice(9)}`;
    }
    return val;
  };

  const carregarUsuarios = async () => {
    if (!usuario) return;
    setCarregando(true);
    let query = supabase
      .from('usuarios_autorizados')
      .select('*')
      .order('nome');

    if (!isMasterAdmin) {
      query = query.eq('empresa_id', usuario.empresaId);
    }

    const { data, error } = await query;
    
    if (error) {
      mostrar('erro', 'Erro ao carregar usuários.');
    } else {
      setUsuarios(data || []);
    }
    setCarregando(false);
  };

  useEffect(() => {
    if (usuario) {
      setUsuarios([]);
      carregarUsuarios();
      if (isMasterAdmin) {
        carregarEmpresas();
        carregarLeads();
      }
    }
  }, [usuario, isMasterAdmin]);

  useEffect(() => {
    if (isMasterAdmin && subPainelAtivo === 'leads') {
      carregarLeads();
    }
  }, [subPainelAtivo, isMasterAdmin]);

  useEffect(() => {
    if (isMasterAdmin && subPainelAtivo === 'broadcast') {
      carregarHistoricoEnvios();
    }
  }, [subPainelAtivo, isMasterAdmin]);

  const calcularProxVencimento = (dataPartida: string, frequencia: string) => {
    if (!dataPartida) return '';
    try {
      const data = new Date(dataPartida + 'T00:00:00');
      if (frequencia === 'semestral') {
        data.setMonth(data.getMonth() + 6);
      } else if (frequencia === 'anual') {
        data.setFullYear(data.getFullYear() + 1);
      } else {
        data.setMonth(data.getMonth() + 1);
      }
      return data.toISOString().split('T')[0];
    } catch (e) {
      return '';
    }
  };

  const obterPrecosPlanoAtivacao = (planoCodigo: string, freq: string) => {
    const def = PLANOS_COMERCIAIS[planoCodigo as CodigoPlano] || PLANOS_COMERCIAIS['.22LR'];
    const freqNormalizada: FrequenciaPlano =
      freq === 'semestral' || freq === 'anual' ? freq : 'mensal';
    const mensal = obterValorMensalEquivalente(def.codigo, freqNormalizada);
    const total = obterValorTotalPlano(def.codigo, freqNormalizada);
    const setup = obterValorSetupPlano(def.codigo);
    return { mensal, total, setup };
  };

  const abrirModalAtivacao = (lead: any) => {
    setLeadSelecionadoAtivacao(lead);
    const planoDefault =
      lead.plano ||
      (lead.tipo_usuario === 'psicologa'
        ? 'Psicólogo PF'
        : lead.tipo_usuario === 'instrutor'
          ? 'Instrutor IAT'
          : lead.tipo_usuario === 'cac_individual'
            ? '.22LR'
            : '.357mag');
    const freqDefault = lead.frequencia_pagamento || 'mensal';
    setAtivacaoPlano(planoDefault);
    setAtivacaoFrequencia(freqDefault);
    setAtivacaoIsento(false);

    const valores = obterPrecosPlanoAtivacao(planoDefault, freqDefault);
    setAtivacaoValorAssinatura(valores.mensal.toFixed(2));
    setAtivacaoValorSetup(valores.setup.toFixed(2));
    setAtivacaoSetupPaga(valores.setup === 0);
    setAtivacaoRegistrarPagamento(true);
    setAtivacaoValorPagamento(valores.total.toFixed(2));

    setAtivacaoMeioPagamento('PIX');
    setAtivacaoObservacoesPagamento(`Pagamento inicial de ativação do plano ${planoDefault}`);

    const hojeStr = new Date().toISOString().split('T')[0];
    setAtivacaoDataPagamento(hojeStr);
    setAtivacaoDataVencimento(calcularProxVencimento(hojeStr, freqDefault));

    setModalAtivacaoAberto(true);
  };

  useEffect(() => {
    if (!leadSelecionadoAtivacao) return;

    const valores = obterPrecosPlanoAtivacao(ativacaoPlano, ativacaoFrequencia);
    setAtivacaoValorAssinatura(valores.mensal.toFixed(2));
    setAtivacaoValorSetup(valores.setup.toFixed(2));
    setAtivacaoValorPagamento(valores.total.toFixed(2));

    const prox = calcularProxVencimento(ativacaoDataPagamento, ativacaoFrequencia);
    setAtivacaoDataVencimento(prox);
  }, [ativacaoPlano, ativacaoFrequencia, ativacaoDataPagamento, leadSelecionadoAtivacao]);

  // Se o master admin atualizou a lista de empresas, sincroniza o estado de empresaGerenciada
  useEffect(() => {
    if (empresaGerenciada && empresas.length > 0) {
      const atual = empresas.find(e => e.id === empresaGerenciada.id);
      if (atual) {
        setEmpresaGerenciada(atual);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresas]);

  const handleAbrirModal = (user?: UsuarioAutorizado) => {
    if (user) {
      setEditando(user);
      setFormData({
        nome: user.nome,
        email: user.email,
        cpf: user.cpf || '',
        contato: user.contato || '',
        role: user.role,
        permissoes: user.permissoes,
        empresa_id: user.empresa_id || '00000000-0000-0000-0000-000000000001'
      });
    } else {
      let defaultEmpId = '00000000-0000-0000-0000-000000000001';
      if (!isMasterAdmin && usuario?.empresaId) {
        defaultEmpId = usuario.empresaId;
      } else if (empresaGerenciada) {
        defaultEmpId = empresaGerenciada.id;
      } else if (subPainelAtivo === 'equipe_interna') {
        defaultEmpId = '00000000-0000-0000-0000-000000000001';
      }

      const empAlvo =
        empresaGerenciada ||
        empresas.find((e) => e.id === defaultEmpId);
      const tipoContaAlvo = empAlvo?.tipo_conta || (!isMasterAdmin ? usuario?.tipoConta : 'empresa');

      setEditando(null);
      setFormData({
        nome: '',
        email: '',
        cpf: '',
        contato: '',
        role: 'colaborador',
        permissoes: obterPermissoesPadraoPorTipoConta(tipoContaAlvo),
        empresa_id: defaultEmpId
      });
    }
    setModalAberto(true);
  };

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // Validação de duplicidade de CPF em usuarios_autorizados
      if (formData.cpf) {
        const cpfLimpo = formData.cpf.replace(/\D/g, '');
        if (cpfLimpo) {
          const query = supabase
            .from('usuarios_autorizados')
            .select('id, nome')
            .or(`cpf.eq.${cpfLimpo},cpf.eq.${formData.cpf}`);
          
          if (editando) {
            query.neq('id', editando.id);
          }
          
          const { data: cpfDuplicado, error: errCpf } = await query.limit(1);
          if (errCpf) throw errCpf;
          if (cpfDuplicado && cpfDuplicado.length > 0) {
            throw new Error(`Este CPF já está sendo utilizado pelo usuário ${cpfDuplicado[0].nome}.`);
          }
        }
      }

      let targetEmpresaId = formData.empresa_id;

      // Onboarding de CAC Individual criado manualmente pelo Master Admin
      if (isMasterAdmin && subPainelAtivo === 'cacs' && !editando) {
        const { data: novaEmp, error: errEmp } = await supabase
          .from('empresas')
          .insert([{
            nome: `CAC - ${formData.nome.toUpperCase()}`,
            tipo_conta: 'cac_individual',
            recursos_liberados: [
              'dash_atencao_diaria', 'dash_alertas_vencimento', 'dash_lembretes',
              'modulo_clientes', 'acervo_anexos', 'acervo_gerenciador'
            ]
          }])
          .select()
          .single();
        
        if (errEmp || !novaEmp) throw new Error(errEmp?.message || 'Erro ao criar tenant para CAC.');
        targetEmpresaId = novaEmp.id;
      } else if (isMasterAdmin && subPainelAtivo === 'equipe_interna') {
        targetEmpresaId = '00000000-0000-0000-0000-000000000001';
      } else if (isMasterAdmin && empresaGerenciada) {
        targetEmpresaId = empresaGerenciada.id;
      } else if (!isMasterAdmin && usuario?.empresaId) {
        targetEmpresaId = usuario.empresaId;
      }

      // Validação de Limite de Staff (Equipe)
      if (!editando && targetEmpresaId && targetEmpresaId !== '00000000-0000-0000-0000-000000000001') {
        const { data: empLimitData } = await supabase
          .from('empresas')
          .select('limite_usuarios_staff, tipo_conta')
          .eq('id', targetEmpresaId)
          .single();
        
        if (empLimitData && empLimitData.tipo_conta === 'empresa') {
          const limitStaff = empLimitData.limite_usuarios_staff ?? 1;
          const { count: currentStaffCount } = await supabase
            .from('usuarios_autorizados')
            .select('id', { count: 'exact', head: true })
            .eq('empresa_id', targetEmpresaId);
            
          if (currentStaffCount != null && currentStaffCount >= limitStaff) {
            throw new Error(`Limite de membros da equipe atingido (${limitStaff} usuário(s) no plano contratado). Faça um upgrade de calibre para adicionar mais colaboradores.`);
          }
        }
      }

      const payload: any = {
        nome: formData.nome,
        email: formData.email.trim().toLowerCase(),
        cpf: formData.cpf || null,
        contato: formData.contato || null,
        role: formData.role,
        permissoes: formData.permissoes,
        empresa_id: targetEmpresaId
      };

      if (editando) {
        const { error } = await supabase
          .from('usuarios_autorizados')
          .update(payload)
          .eq('id', editando.id);
        
        if (error) throw error;
        mostrar('sucesso', 'Usuário atualizado com sucesso.');
      } else {
        payload.ativo = true;
        const { error } = await supabase
          .from('usuarios_autorizados')
          .insert([payload]);
        
        if (error) throw error;

        // Se foi um CAC Individual criado pelo Master Admin, criar também o registro na tabela 'clientes'
        if (isMasterAdmin && subPainelAtivo === 'cacs' && targetEmpresaId) {
          await supabase
            .from('clientes')
            .insert([{
              id: uuidv4(),
              nome: formData.nome.toUpperCase(),
              cpf: formData.cpf || null,
              email: formData.email ? formData.email.trim().toLowerCase() : null,
              contato: formData.contato || null,
              empresa_id: targetEmpresaId,
              observacoes: 'PERFIL INDIVIDUAL CAC (Criado via Gestão SaaS)'
            }]);
        }

        mostrar('sucesso', 'Usuário cadastrado com sucesso.');
      }
      setModalAberto(false);
      carregarUsuarios();
      if (isMasterAdmin) {
        carregarEmpresas();
      }
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao realizar operação.');
    }
  };

  const handleCriarEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaEmpresaNome.trim()) return;
    try {
      const payloadNovaEmpresa: any = {
        nome: novaEmpresaNome.trim(),
        tipo_conta: novaEmpresaTipo,
      };
      if (novaEmpresaTipo === 'psicologa') {
        payloadNovaEmpresa.recursos_liberados = ['modulo_clientes', 'modulo_agendamentos', 'fin_fluxo_caixa', 'config_notificacoes_push'];
        payloadNovaEmpresa.modulos_ativos = ['agendamentos', 'clientes', 'financeiro', 'config'];
      } else if (novaEmpresaTipo === 'instrutor') {
        payloadNovaEmpresa.recursos_liberados = ['modulo_clientes', 'modulo_agendamentos', 'modulo_cursos', 'fin_fluxo_caixa', 'config_notificacoes_push'];
        payloadNovaEmpresa.modulos_ativos = ['agendamentos', 'cursos', 'clientes', 'financeiro', 'config'];
      }
      const { error } = await supabase
        .from('empresas')
        .insert([payloadNovaEmpresa]);
      
      if (error) throw error;
      
      const labelPerfil =
        novaEmpresaTipo === 'psicologa'
          ? 'Psicóloga Credenciada PF'
          : novaEmpresaTipo === 'instrutor'
            ? 'Instrutor de Tiro (IAT)'
            : novaEmpresaTipo === 'cac_individual'
              ? 'CAC Individual'
              : 'Empresa Limpa';
      mostrar('sucesso', 'Cadastro criado com sucesso (Perfil: ' + labelPerfil + ').');
      setNovaEmpresaNome('');
      setNovaEmpresaTipo('empresa');
      carregarEmpresas();
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao cadastrar empresa.');
    }
  };

  const handleSalvarEdicaoEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empresaEditando || !empresaEditando.nome.trim()) return;
    try {
      const { error } = await supabase
        .from('empresas')
        .update({
          nome: empresaEditando.nome.trim(),
          tipo_conta: empresaEditando.tipo_conta,
          limite_cac_vinculados: empresaEditando.limite_cac_vinculados,
          recursos_liberados: empresaEditando.recursos_liberados,
          plano: empresaEditando.plano || '.22LR',
          plano_status: empresaEditando.plano_status || 'ativo',
          frequencia_pagamento: empresaEditando.frequencia_pagamento || 'mensal',
          data_vencimento: empresaEditando.data_vencimento || null,
          taxa_implementacao_paga: !!empresaEditando.taxa_implementacao_paga,
          valor_implementacao: parseFloat(empresaEditando.valor_implementacao) || 150.00,
          valor_assinatura_personalizado: empresaEditando.valor_assinatura_personalizado != null ? parseFloat(empresaEditando.valor_assinatura_personalizado) : null,
          is_gratis: !!empresaEditando.is_gratis,
          limite_usuarios_staff: parseInt(empresaEditando.limite_usuarios_staff) || 1
        })
        .eq('id', empresaEditando.id);

      if (error) throw error;

      mostrar('sucesso', 'Empresa atualizada com sucesso.');
      setEmpresaEditando(null);
      carregarEmpresas();
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao editar empresa.');
    }
  };

  const handleDeletarEmpresa = async () => {
    if (!confirmandoDeleteEmpresa) return;
    try {
      const { count, error: countError } = await supabase
        .from('usuarios_autorizados')
        .select('*', { count: 'exact', head: true })
        .eq('empresa_id', confirmandoDeleteEmpresa.id);
      
      if (countError) throw countError;
      
      if (count && count > 0) {
        mostrar('erro', 'Não é possível excluir esta empresa pois existem usuários vinculados a ela.');
        setConfirmandoDeleteEmpresa(null);
        return;
      }

      const { error } = await supabase
        .from('empresas')
        .delete()
        .eq('id', confirmandoDeleteEmpresa.id);

      if (error) throw error;

      mostrar('sucesso', 'Empresa excluída com sucesso.');
      setConfirmandoDeleteEmpresa(null);
      carregarEmpresas();
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao excluir empresa. Verifique se existem outros registros vinculados.');
      setConfirmandoDeleteEmpresa(null);
    }
  };

  const handleDeletarUsuario = async () => {
    if (!confirmandoDeleteUsuario) return;
    try {
      const empresaId = confirmandoDeleteUsuario.empresa_id;
      let isCacIndividual = false;

      if (empresaId) {
        const { data: emp } = await supabase
          .from('empresas')
          .select('tipo_conta')
          .eq('id', empresaId)
          .maybeSingle();

        if (emp?.tipo_conta === 'cac_individual') {
          isCacIndividual = true;
        }
      }

      if (isCacIndividual && empresaId) {
        // 1. Reseta os convites para este CAC
        await supabase
          .from('convites_cac')
          .update({ cac_empresa_id: null, status: 'pendente', aceito_em: null })
          .eq('cac_empresa_id', empresaId);

        // 2. Deleta vínculos
        await supabase
          .from('vinculos_despachante_cac')
          .delete()
          .or(`despachante_empresa_id.eq.${empresaId},cac_empresa_id.eq.${empresaId}`);

        // 3. Deleta autorizacoes_manejo
        await supabase
          .from('autorizacoes_manejo')
          .delete()
          .eq('empresa_id', empresaId);

        // 4. Deleta guias_trafego
        await supabase
          .from('guias_trafego')
          .delete()
          .eq('empresa_id', empresaId);

        // 5. Deleta armas
        await supabase
          .from('armas')
          .delete()
          .eq('empresa_id', empresaId);

        // 6. Deleta clientes (perfil do CAC)
        await supabase
          .from('clientes')
          .delete()
          .eq('empresa_id', empresaId);

        // 6b. Deleta histórico de pagamentos da empresa CAC
        await supabase
          .from('historico_pagamentos_empresa')
          .delete()
          .eq('empresa_id', empresaId);

        // 7. Deleta o usuário da tabela usuarios_autorizados
        const { error: errUser } = await supabase
          .from('usuarios_autorizados')
          .delete()
          .eq('id', confirmandoDeleteUsuario.id);

        if (errUser) throw errUser;

        // 8. Deleta a empresa
        const { error: errEmp } = await supabase
          .from('empresas')
          .delete()
          .eq('id', empresaId);

        if (errEmp) throw errEmp;
      } else {
        // Comportamento normal para outros usuários (colaboradores/admins de despachante)
        const { error: errUser } = await supabase
          .from('usuarios_autorizados')
          .delete()
          .eq('id', confirmandoDeleteUsuario.id);

        if (errUser) throw errUser;
      }

      // Se havia pré-cadastro já 'ativado' com o e-mail deste usuário excluído, remover para liberar novo teste/cadastro
      if (confirmandoDeleteUsuario.email) {
        await supabase
          .from('leads_pre_cadastro')
          .delete()
          .ilike('email', confirmandoDeleteUsuario.email.trim())
          .eq('status', 'ativado');
      }

      mostrar('sucesso', 'Usuário excluído com sucesso.');
      setConfirmandoDeleteUsuario(null);
      carregarUsuarios();
      if (isMasterAdmin) {
        carregarEmpresas();
        carregarLeads();
      }
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao excluir usuário.');
      setConfirmandoDeleteUsuario(null);
    }
  };

  const buscarHistoricoPagamentos = async (empresaId: string) => {
    setCarregandoHistorico(true);
    const { data, error } = await supabase
      .from('historico_pagamentos_empresa')
      .select('*')
      .eq('empresa_id', empresaId)
      .order('data_pagamento', { ascending: false });
    
    if (!error && data) {
      setHistoricoPagamentos(data);
    } else {
      setHistoricoPagamentos([]);
    }
    setCarregandoHistorico(false);
  };

  const handleConfirmarPagamentoManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empresaFaturamentoSelecionada) return;
    
    try {
      const valor = parseFloat(formDataPagamento.valor_pago);
      if (isNaN(valor) || valor <= 0) {
        throw new Error('Por favor, informe um valor de pagamento válido.');
      }

      const hoje = new Date();
      hoje.setHours(0,0,0,0);
      
      // Calcular nova data de vencimento
      let novaData = new Date();
      if (empresaFaturamentoSelecionada.data_vencimento) {
        const vencAtual = new Date(empresaFaturamentoSelecionada.data_vencimento + 'T00:00:00');
        // Se já venceu, soma a partir de hoje. Se ainda vai vencer, soma a partir do vencimento atual
        if (vencAtual > hoje) {
          novaData = vencAtual;
        }
      }

      const freq = empresaFaturamentoSelecionada.frequencia_pagamento || 'mensal';
      if (freq === 'mensal') {
        novaData.setMonth(novaData.getMonth() + 1);
      } else if (freq === 'semestral') {
        novaData.setMonth(novaData.getMonth() + 6);
      } else if (freq === 'anual') {
        novaData.setFullYear(novaData.getFullYear() + 1);
      }

      const dataVencString = novaData.toISOString().split('T')[0];

      // 1. Inserir no histórico
      const { error: errHist } = await supabase
        .from('historico_pagamentos_empresa')
        .insert([{
          empresa_id: empresaFaturamentoSelecionada.id,
          valor_pago: valor,
          plano: empresaFaturamentoSelecionada.plano || '.22LR',
          frequencia: freq,
          referencia_vencimento: dataVencString,
          meio_pagamento: formDataPagamento.meio_pagamento,
          observacoes: formDataPagamento.observacoes || null
        }]);

      if (errHist) throw errHist;

      // 2. Atualizar empresa no banco
      const { error: errEmp } = await supabase
        .from('empresas')
        .update({
          data_vencimento: dataVencString,
          plano_status: 'ativo',
          is_gratis: false
        })
        .eq('id', empresaFaturamentoSelecionada.id);

      if (errEmp) throw errEmp;

      mostrar('sucesso', 'Pagamento registrado e vencimento atualizado com sucesso!');
      setModalPagamentoManualAberto(false);
      setFormDataPagamento({ valor_pago: '', meio_pagamento: 'PIX', observacoes: '' });
      carregarEmpresas();
      
      // Recarrega o histórico visual
      buscarHistoricoPagamentos(empresaFaturamentoSelecionada.id);
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao registrar pagamento.');
    }
  };

  const toggleStatus = async (user: UsuarioAutorizado) => {
    if (user.email === 'gui.gomesassis@gmail.com') {
      mostrar('aviso', 'O administrador mestre não pode ser desativado.');
      return;
    }

    const novoStatus = !user.ativo;
    const { error } = await supabase
      .from('usuarios_autorizados')
      .update({ ativo: novoStatus })
      .eq('id', user.id);
    
    if (error) {
      mostrar('erro', 'Erro ao alterar status.');
    } else {
      setUsuarios(usuarios.map(u => u.id === user.id ? { ...u, ativo: novoStatus } : u));
      mostrar('sucesso', `Usuário ${novoStatus ? 'ativado' : 'desativado'} com sucesso.`);
    }
  };

  const handleAlterarStatusLicenca = async (empresaId: string, novoStatus: 'ativo' | 'suspenso') => {
    try {
      const { error } = await supabase
        .from('empresas')
        .update({ plano_status: novoStatus })
        .eq('id', empresaId);
      
      if (error) throw error;
      
      mostrar('sucesso', `Status da licença alterado para ${novoStatus === 'ativo' ? 'Ativo' : 'Suspenso'} com sucesso.`);
      
      // Recarregar os dados das empresas
      await carregarEmpresas();

      // Se o modal de detalhes do CAC estiver aberto para essa empresa, atualiza o status também
      if (selectedCacDetails && selectedCacDetails.e.id === empresaId) {
        setSelectedCacDetails(prev => prev ? { ...prev, e: { ...prev.e, plano_status: novoStatus } } : null);
      }
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao alterar status da licença.');
    }
  };

  const togglePermissao = (slug: string) => {
    setFormData(prev => ({
      ...prev,
      permissoes: prev.permissoes.includes(slug)
        ? prev.permissoes.filter(p => p !== slug)
        : [...prev.permissoes, slug]
    }));
  };

  // Filtros de dados com base na aba ou empresa ativa
  const isEmpresaB2B = (e: any) => e.tipo_conta === 'empresa' || e.tipo_conta === 'despachante' || e.tipo_conta === 'psicologa' || e.tipo_conta === 'instrutor';
  const EMPRESA_CASA_ID = '00000000-0000-0000-0000-000000000001';
  // Lista de gestão B2B inclui a própria GCAC Despachante Bélico como tenant/cliente da plataforma (no topo)
  const empresasB2BGestao = empresas
    .filter(e => isEmpresaB2B(e))
    .sort((a, b) => {
      if (a.id === EMPRESA_CASA_ID) return -1;
      if (b.id === EMPRESA_CASA_ID) return 1;
      return (a.nome || '').localeCompare(b.nome || '');
    });
  // Lista comercial (faturamento / MRR) mantém apenas assinantes externos (exclui conta da casa)
  const empresasClientes = empresas.filter(e => isEmpresaB2B(e) && e.id !== EMPRESA_CASA_ID);
  const cacsClientes = empresas.filter(e => e.tipo_conta === 'cac_individual');

  const calcularMRR = () => {
    return empresasClientes
      .filter(e => e.plano_status === 'ativo' && !e.is_gratis)
      .reduce((soma, e) => {
        let preco = 30.00;
        if (e.valor_assinatura_personalizado != null) {
          preco = parseFloat(e.valor_assinatura_personalizado);
        } else if (e.plano === '.357mag') {
          preco = 50.00;
        } else if (e.plano === '.308win') {
          preco = 100.00;
        }
        
        if (e.frequencia_pagamento === 'semestral') {
          preco = preco / 6;
        } else if (e.frequencia_pagamento === 'anual') {
          preco = preco / 12;
        }
        return soma + (isNaN(preco) ? 0 : preco);
      }, 0);
  };

  const calcularMRRCac = () => {
    return cacsClientes
      .filter(e => e.plano_status === 'ativo' && !e.is_gratis)
      .reduce((soma, e) => {
        let preco = 30.00;
        if (e.valor_assinatura_personalizado != null) {
          preco = parseFloat(e.valor_assinatura_personalizado);
        } else if (e.plano === '.357mag') {
          preco = 50.00;
        } else if (e.plano === '.308win') {
          preco = 100.00;
        }
        
        if (e.frequencia_pagamento === 'semestral') {
          preco = preco / 6;
        } else if (e.frequencia_pagamento === 'anual') {
          preco = preco / 12;
        }
        return soma + (isNaN(preco) ? 0 : preco);
      }, 0);
  };

  const calcularEmpresasEmAtraso = () => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return empresasClientes.filter(e => {
      const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
      return dataVenc && dataVenc < hoje && !e.is_gratis && e.plano_status !== 'suspenso';
    }).length;
  };

  const calcularCacsEmAtraso = () => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return cacsClientes.filter(e => {
      const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
      return dataVenc && dataVenc < hoje && !e.is_gratis && e.plano_status !== 'suspenso';
    }).length;
  };

  const obterEmpresasClientesExibidos = () => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    return empresasClientes.filter(e => {
      // 1. Text Search Filter
      if (buscaFaturamento.trim()) {
        const q = buscaFaturamento.toLowerCase();
        const matchesSearch = e.nome.toLowerCase().includes(q) || e.id.toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      // 2. Status Filter
      const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
      const ehExpirado = dataVenc && dataVenc < hoje && !e.is_gratis;
      const diasAteVencer = dataVenc ? Math.ceil((dataVenc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24)) : null;

      if (filtroFaturamentoStatus !== 'todos') {
        if (filtroFaturamentoStatus === 'isento' && !e.is_gratis) return false;
        if (filtroFaturamentoStatus === 'suspenso' && (e.plano_status !== 'suspenso' || e.is_gratis)) return false;
        if (filtroFaturamentoStatus === 'atrasado' && (!ehExpirado || e.plano_status === 'suspenso')) return false;
        if (filtroFaturamentoStatus === 'expira_breve' && (diasAteVencer === null || diasAteVencer < 0 || diasAteVencer > 5 || e.plano_status === 'suspenso')) return false;
        if (filtroFaturamentoStatus === 'em_dia' && (e.is_gratis || e.plano_status === 'suspenso' || ehExpirado || (diasAteVencer !== null && diasAteVencer <= 5))) return false;
      }

      // 3. Plan Filter
      if (filtroFaturamentoPlano !== 'todos') {
        const planoAtual = e.plano || '.22LR';
        if (planoAtual !== filtroFaturamentoPlano) return false;
      }

      // 4. Frequency Filter
      if (filtroFaturamentoFrequencia !== 'todos') {
        const freqAtual = e.frequencia_pagamento || 'mensal';
        if (freqAtual !== filtroFaturamentoFrequencia) return false;
      }

      // 5. Month Filter
      if (filtroFaturamentoMes !== 'todos') {
        if (!e.data_vencimento) return false;
        const mes = e.data_vencimento.split('-')[1];
        if (mes !== filtroFaturamentoMes) return false;
      }

      // 6. Year Filter
      if (filtroFaturamentoAno !== 'todos') {
        if (!e.data_vencimento) return false;
        const ano = e.data_vencimento.split('-')[0];
        if (ano !== filtroFaturamentoAno) return false;
      }

      return true;
    });
  };

  const obterCacsClientesExibidos = () => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    return cacsClientes.filter(e => {
      const cacUser = usuarios.find(u => u.empresa_id === e.id);
      const vinculados = vinculosAtivos.filter(v => v.cac_empresa_id === e.id);
      const despachantesNomes = vinculados.map(v => v.despachante_nome).join(' ');

      // 1. Text Search Filter
      if (buscaFaturamento.trim()) {
        const q = buscaFaturamento.toLowerCase();
        const nomeMatch = e.nome.toLowerCase().includes(q);
        const userMatch = cacUser ? (
          cacUser.nome.toLowerCase().includes(q) ||
          cacUser.email.toLowerCase().includes(q) ||
          (cacUser.cpf && cacUser.cpf.includes(q))
        ) : false;
        const despachanteMatch = despachantesNomes.toLowerCase().includes(q);

        if (!nomeMatch && !userMatch && !despachanteMatch) return false;
      }

      // 2. Status Filter
      const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
      const ehExpirado = dataVenc && dataVenc < hoje && !e.is_gratis;
      const diasAteVencer = dataVenc ? Math.ceil((dataVenc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24)) : null;

      if (filtroFaturamentoStatus !== 'todos') {
        if (filtroFaturamentoStatus === 'isento' && !e.is_gratis) return false;
        if (filtroFaturamentoStatus === 'suspenso' && (e.plano_status !== 'suspenso' || e.is_gratis)) return false;
        if (filtroFaturamentoStatus === 'atrasado' && (!ehExpirado || e.plano_status === 'suspenso')) return false;
        if (filtroFaturamentoStatus === 'expira_breve' && (diasAteVencer === null || diasAteVencer < 0 || diasAteVencer > 5 || e.plano_status === 'suspenso')) return false;
        if (filtroFaturamentoStatus === 'em_dia' && (e.is_gratis || e.plano_status === 'suspenso' || ehExpirado || (diasAteVencer !== null && diasAteVencer <= 5))) return false;
      }

      // 3. Plan Filter
      if (filtroFaturamentoPlano !== 'todos') {
        const planoAtual = e.plano || '.22LR';
        if (planoAtual !== filtroFaturamentoPlano) return false;
      }

      // 4. Frequency Filter
      if (filtroFaturamentoFrequencia !== 'todos') {
        const freqAtual = e.frequencia_pagamento || 'mensal';
        if (freqAtual !== filtroFaturamentoFrequencia) return false;
      }

      // 5. Month Filter
      if (filtroFaturamentoMes !== 'todos') {
        if (!e.data_vencimento) return false;
        const mes = e.data_vencimento.split('-')[1];
        if (mes !== filtroFaturamentoMes) return false;
      }

      // 6. Year Filter
      if (filtroFaturamentoAno !== 'todos') {
        if (!e.data_vencimento) return false;
        const ano = e.data_vencimento.split('-')[0];
        if (ano !== filtroFaturamentoAno) return false;
      }

      return true;
    });
  };

  const contarPlano = (plano: string) => {
    const lista = abaFaturamento === 'empresas' ? obterEmpresasClientesExibidos() : obterCacsClientesExibidos();
    return lista.filter(e => {
      const p = e.plano || '.22LR';
      return p === plano;
    }).length;
  };

  const calcularPorcentagemPlano = (plano: string) => {
    const total = abaFaturamento === 'empresas' ? obterEmpresasClientesExibidos().length : obterCacsClientesExibidos().length;
    if (total === 0) return 0;
    return Math.round((contarPlano(plano) / total) * 100);
  };

  const contarFrequencia = (freq: string) => {
    const lista = abaFaturamento === 'empresas' ? obterEmpresasClientesExibidos() : obterCacsClientesExibidos();
    return lista.filter(e => {
      const f = e.frequencia_pagamento || 'mensal';
      return f === freq;
    }).length;
  };

  const calcularPorcentagemFrequencia = (freq: string) => {
    const total = abaFaturamento === 'empresas' ? obterEmpresasClientesExibidos().length : obterCacsClientesExibidos().length;
    if (total === 0) return 0;
    return Math.round((contarFrequencia(freq) / total) * 100);
  };

  const contarStatus = (status: string) => {
    const lista = abaFaturamento === 'empresas' ? obterEmpresasClientesExibidos() : obterCacsClientesExibidos();
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return lista.filter(e => {
      const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
      const ehExpirado = dataVenc && dataVenc < hoje && !e.is_gratis;
      const diasAteVencer = dataVenc ? Math.ceil((dataVenc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24)) : null;

      if (status === 'isento') return e.is_gratis;
      if (status === 'suspenso') return e.plano_status === 'suspenso' && !e.is_gratis;
      if (status === 'atrasado') return ehExpirado && e.plano_status !== 'suspenso';
      if (status === 'expira_breve') return diasAteVencer !== null && diasAteVencer >= 0 && diasAteVencer <= 5 && !ehExpirado && e.plano_status !== 'suspenso';
      if (status === 'em_dia') return !e.is_gratis && e.plano_status !== 'suspenso' && !ehExpirado && (diasAteVencer === null || diasAteVencer > 5);
      return false;
    }).length;
  };

  const obterVencimentosProximos = () => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const limite = new Date();
    limite.setDate(hoje.getDate() + 10);
    limite.setHours(23, 59, 59, 999);

    const lista = abaFaturamento === 'empresas' ? empresasClientes : cacsClientes;

    return lista.filter(e => {
      if (e.is_gratis || e.plano_status === 'suspenso') return false;
      if (!e.data_vencimento) return false;
      const dataVenc = new Date(e.data_vencimento + 'T00:00:00');
      return dataVenc >= hoje && dataVenc <= limite;
    }).sort((a, b) => {
      const dateA = new Date(a.data_vencimento + 'T00:00:00').getTime();
      const dateB = new Date(b.data_vencimento + 'T00:00:00').getTime();
      return dateA - dateB;
    });
  };

  const obterLeadsExibidos = () => {
    return leads.filter(lead => {
      const ehHistorico = lead.status === 'ativado' || lead.status === 'cancelado';
      if (subAbaLeads === 'historico') {
        return ehHistorico;
      }
      return !ehHistorico;
    });
  };

  const abrirDetalhesCac = (e: any) => {
    const cacUser = usuarios.find(u => u.empresa_id === e.id);
    const vinculados = vinculosAtivos.filter(v => v.cac_empresa_id === e.id);
    const despachantesNomes = vinculados.length > 0 
      ? vinculados.map(v => v.despachante_nome).join(', ') 
      : 'Nenhum despachante vinculado';

    const pagamentosCac = todosPagamentos.filter(p => p.empresa_id === e.id);
    const ultimoPagamento = pagamentosCac.length > 0 ? pagamentosCac[0] : null;

    const lead = leads.find(l => 
      (l.email && cacUser?.email && l.email.toLowerCase() === cacUser.email.toLowerCase()) || 
      (l.cpf && cacUser?.cpf && l.cpf.replace(/\D/g, '') === cacUser.cpf.replace(/\D/g, ''))
    );

    // Inicializar estados de edição inline
    setEditPlano(e.plano || '.22LR');
    setEditIsGratis(!!e.is_gratis);
    setEditValorAssinaturaPersonalizado(e.valor_assinatura_personalizado != null ? e.valor_assinatura_personalizado.toString() : '');
    setEditFrequenciaPagamento(e.frequencia_pagamento || 'mensal');
    setEditDataVencimento(e.data_vencimento || '');
    setEditValorImplementacao(e.valor_implementacao != null ? e.valor_implementacao.toString() : '150.00');
    setEditTaxaSetupPaga(!!e.taxa_implementacao_paga);
    setEditandoCobranca(false); // Abre o modal em modo de visualização

    setSelectedCacDetails({ e, cacUser, despachantesNomes, ultimoPagamento, lead });
  };

  const handleSalvarCobranca = async () => {
    if (!selectedCacDetails) return;
    const { e } = selectedCacDetails;
    try {
      const valorPersonalizado = editValorAssinaturaPersonalizado.trim() === '' 
        ? null 
        : parseFloat(editValorAssinaturaPersonalizado);

      if (valorPersonalizado != null && isNaN(valorPersonalizado)) {
        throw new Error('Por favor, informe um valor de assinatura válido.');
      }

      const valorSetup = parseFloat(editValorImplementacao);
      if (isNaN(valorSetup)) {
        throw new Error('Por favor, informe um valor de taxa de setup válido.');
      }

      const payload = {
        plano: editPlano,
        frequencia_pagamento: editFrequenciaPagamento,
        is_gratis: editIsGratis,
        valor_assinatura_personalizado: valorPersonalizado,
        data_vencimento: editDataVencimento || null,
        valor_implementacao: valorSetup,
        taxa_implementacao_paga: editTaxaSetupPaga
      };

      const { error } = await supabase
        .from('empresas')
        .update(payload)
        .eq('id', e.id);

      if (error) throw error;

      mostrar('sucesso', 'Dados de faturamento salvos com sucesso.');
      setEditandoCobranca(false);
      
      // Recarregar a lista de empresas
      await carregarEmpresas();

      // Atualizar o estado local do modal
      const updatedEmp = { ...e, ...payload };
      setSelectedCacDetails(prev => prev ? { ...prev, e: updatedEmp } : null);
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao salvar dados de faturamento.');
    }
  };

  const handleExcluirPagamento = async (pagamentoId: string, empresaId: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este registro de pagamento do histórico?')) return;
    try {
      const { error } = await supabase
        .from('historico_pagamentos_empresa')
        .delete()
        .eq('id', pagamentoId);

      if (error) throw error;

      mostrar('sucesso', 'Registro de pagamento excluído com sucesso.');
      
      // Recarregar os dados das empresas
      await carregarEmpresas();

      // Recarregar histórico de mensalidades
      if (empresaFaturamentoSelecionada && empresaFaturamentoSelecionada.id === empresaId) {
        buscarHistoricoPagamentos(empresaId);
      }

      // Atualizar o estado local do modal do CAC
      if (selectedCacDetails && selectedCacDetails.e.id === empresaId) {
        const { data: latestPagamentos } = await supabase
          .from('historico_pagamentos_empresa')
          .select('id, empresa_id, data_pagamento, valor_pago, plano, frequencia, referencia_vencimento, meio_pagamento, observacoes')
          .eq('empresa_id', empresaId)
          .order('data_pagamento', { ascending: false });
        
        const ultimoPagamento = latestPagamentos && latestPagamentos.length > 0 ? latestPagamentos[0] : null;
        setSelectedCacDetails(prev => prev ? { ...prev, ultimoPagamento } : null);
      }
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao excluir registro de pagamento.');
    }
  };

  const abrirEdicaoPagamento = (p: any) => {
    setPagamentoEditando(p);
    
    // Converter data_pagamento para formato input date yyyy-MM-dd
    const dataObj = new Date(p.data_pagamento);
    const dataStr = dataObj.toISOString().split('T')[0];

    setFormDataEdicaoPagamento({
      valor_pago: p.valor_pago.toString(),
      meio_pagamento: p.meio_pagamento || 'PIX',
      data_pagamento: dataStr,
      referencia_vencimento: p.referencia_vencimento || '',
      observacoes: p.observacoes || ''
    });
  };

  const handleSalvarEdicaoPagamento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pagamentoEditando) return;
    
    try {
      const valor = parseFloat(formDataEdicaoPagamento.valor_pago);
      if (isNaN(valor) || valor <= 0) {
        throw new Error('Por favor, informe um valor de pagamento válido.');
      }

      const payload = {
        valor_pago: valor,
        meio_pagamento: formDataEdicaoPagamento.meio_pagamento,
        data_pagamento: new Date(formDataEdicaoPagamento.data_pagamento + 'T12:00:00').toISOString(),
        referencia_vencimento: formDataEdicaoPagamento.referencia_vencimento || null,
        observacoes: formDataEdicaoPagamento.observacoes || null
      };

      const { error } = await supabase
        .from('historico_pagamentos_empresa')
        .update(payload)
        .eq('id', pagamentoEditando.id);

      if (error) throw error;

      mostrar('sucesso', 'Registro de pagamento atualizado com sucesso.');
      
      const empresaId = pagamentoEditando.empresa_id;
      setPagamentoEditando(null);

      // Recarregar os dados das empresas
      await carregarEmpresas();

      // Recarregar histórico de mensalidades
      if (empresaFaturamentoSelecionada && empresaFaturamentoSelecionada.id === empresaId) {
        buscarHistoricoPagamentos(empresaId);
      }

      // Atualizar o estado local do modal do CAC
      if (selectedCacDetails && selectedCacDetails.e.id === empresaId) {
        const { data: latestPagamentos } = await supabase
          .from('historico_pagamentos_empresa')
          .select('id, empresa_id, data_pagamento, valor_pago, plano, frequencia, referencia_vencimento, meio_pagamento, observacoes')
          .eq('empresa_id', empresaId)
          .order('data_pagamento', { ascending: false });
        
        const ultimoPagamento = latestPagamentos && latestPagamentos.length > 0 ? latestPagamentos[0] : null;
        setSelectedCacDetails(prev => prev ? { ...prev, ultimoPagamento } : null);
      }
    } catch (err: any) {
      mostrar('erro', err.message || 'Erro ao atualizar pagamento.');
    }
  };
  
  const cacsUsuarios = usuarios.filter(u => {
    const emp = empresas.find(e => e.id === u.empresa_id);
    return emp?.tipo_conta === 'cac_individual';
  });

  const equipeInternaUsuarios = usuarios.filter(u => u.empresa_id === '00000000-0000-0000-0000-000000000001');

  const getUsuariosExibidos = () => {
    let baseLista: UsuarioAutorizado[] = [];
    if (!isMasterAdmin) {
      // Blindagem estrita: garante que no modo Escritório jamais apareçam usuários de outras empresas ou CACs
      baseLista = usuarios.filter(u => !usuario?.empresaId || u.empresa_id === usuario.empresaId);
    } else if (empresaGerenciada) {
      baseLista = usuarios.filter(u => u.empresa_id === empresaGerenciada.id);
    } else if (subPainelAtivo === 'cacs') {
      baseLista = cacsUsuarios;
    } else if (subPainelAtivo === 'equipe_interna') {
      baseLista = equipeInternaUsuarios;
    }
    
    const termo = buscaUsuario.toLowerCase().trim();
    if (!termo) return baseLista;
    return baseLista.filter(u => 
      (u.nome || '').toLowerCase().includes(termo) ||
      (u.email || '').toLowerCase().includes(termo) ||
      (u.cpf || '').toLowerCase().includes(termo)
    );
  };

  return (
    <div className="space-y-6">
      <Notificacao {...notif} onFechar={fechar} />

      {/* ──────────────── MASTER ADMIN PANEL ──────────────── */}
      {isMasterAdmin && (
        <div className="space-y-4">
          {/* Seletor de Perfis no topo (apenas se nenhuma empresa estiver sendo gerenciada no detalhe) */}
          {/* Seletor de Módulos Estratégicos SaaS (apenas se nenhuma empresa estiver sendo gerenciada no detalhe) */}
          {!empresaGerenciada && (
            <div className="flex flex-wrap gap-2 pb-4 border-b border-brand-dark-5">
              {/* 1. B2B: Profissionais & Escritórios Assinantes */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('empresas'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'empresas'
                    ? 'bg-brand-blue/15 border-brand-blue/30 text-white font-bold shadow-md shadow-brand-blue/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <Building size={14} className={subPainelAtivo === 'empresas' ? 'text-brand-blue-light' : ''} />
                Profissionais & Escritórios (B2B)
              </button>

              {/* 2. B2C: Atiradores & CACs Unificado */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('cacs'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'cacs'
                    ? 'bg-brand-blue/15 border-brand-blue/30 text-white font-bold shadow-md shadow-brand-blue/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <Target size={14} className={subPainelAtivo === 'cacs' ? 'text-brand-blue-light' : ''} />
                Atiradores & CACs (B2C)
              </button>

              {/* 3. Comercial & Faturamento de Licenças */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('faturamento'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'faturamento'
                    ? 'bg-brand-blue/15 border-brand-blue/30 text-white font-bold shadow-md shadow-brand-blue/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <BadgeDollarSign size={14} className={subPainelAtivo === 'faturamento' ? 'text-emerald-400' : ''} />
                Faturamento & Licenças
              </button>

              {/* 4. Relatórios Executivos & BI */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('relatorios'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'relatorios'
                    ? 'bg-purple-500/20 border-purple-500/40 text-purple-300 font-bold shadow-lg shadow-purple-500/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <BarChart3 size={14} className={subPainelAtivo === 'relatorios' ? 'text-purple-400' : ''} />
                Relatórios & Métricas
              </button>

              {/* 5. Pré-Cadastros & Leads */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('leads'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'leads'
                    ? 'bg-brand-blue/15 border-brand-blue/30 text-white font-bold shadow-md shadow-brand-blue/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <UserPlus size={14} className={subPainelAtivo === 'leads' ? 'text-amber-400' : ''} />
                Pré-Cadastros (Leads)
              </button>

              {/* 5. Central de Notificações / Broadcast */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('broadcast'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'broadcast'
                    ? 'bg-brand-blue/15 border-brand-blue/30 text-white font-bold shadow-md shadow-brand-blue/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <Bell size={14} className={subPainelAtivo === 'broadcast' ? 'text-brand-blue-light' : ''} />
                Notificações (Broadcast)
              </button>

              {/* 6. Chamados do Site */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('chamados'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'chamados'
                    ? 'bg-brand-blue/15 border-brand-blue/30 text-white font-bold shadow-md shadow-brand-blue/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <MessageSquare size={14} className={subPainelAtivo === 'chamados' ? 'text-sky-400' : ''} />
                Chamados do Site
              </button>

              {/* 7. Site Institucional */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('site'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'site'
                    ? 'bg-brand-blue/15 border-brand-blue/30 text-white font-bold shadow-md shadow-brand-blue/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <Settings2 size={14} className={subPainelAtivo === 'site' ? 'text-gray-300' : ''} />
                Site Institucional
              </button>

              {/* 8. Sócios do Portal G CAC */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('socios'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'socios'
                    ? 'bg-purple-500/20 border-purple-500/40 text-purple-300 font-bold shadow-lg shadow-purple-500/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <Shield size={14} className="text-purple-400" />
                Sócios do Portal
              </button>

              {/* 9. Alertas Regulatórios & Decretos */}
              <button
                type="button"
                onClick={() => { setSubPainelAtivo('regulatorio'); setBuscaUsuario(''); }}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  subPainelAtivo === 'regulatorio'
                    ? 'bg-purple-500/20 border-purple-500/40 text-purple-300 font-bold shadow-lg shadow-purple-500/10'
                    : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white'
                }`}
              >
                <Scale size={14} className="text-purple-400" />
                Alertas Regulatórios
              </button>
            </div>
          )}

          {/* ABA 1: GERENCIAMENTO GERAL DE EMPRESAS (Se nenhuma empresa específica estiver aberta) */}
          {subPainelAtivo === 'empresas' && !empresaGerenciada && (
            <div className="card space-y-4 animate-fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <Building size={16} className="text-brand-blue" />
                    Profissionais & Escritórios (B2B)
                  </h3>
                  <p className="text-xs text-gray-400 mt-1">Gerencie despachantes bélicos, psicólogos credenciados PF e instrutores de tiro (IAT) assinantes da plataforma, configure licenças, ferramentas e equipes autorizadas.</p>
                </div>
              </div>

              {/* Form Cadastro Empresa */}
              <form onSubmit={handleCriarEmpresa} className="flex flex-col sm:flex-row gap-2 max-w-xl bg-brand-dark-3/50 p-4 rounded-xl border border-brand-dark-5">
                <input
                  type="text"
                  required
                  placeholder="Nome do Novo Profissional / Escritório"
                  value={novaEmpresaNome}
                  onChange={e => setNovaEmpresaNome(e.target.value)}
                  className="input flex-1"
                />
                <select
                  value={novaEmpresaTipo}
                  onChange={e => setNovaEmpresaTipo(e.target.value as any)}
                  className="input sm:w-56"
                >
                  <option value="empresa" className="bg-brand-dark-2 text-white">Perfil Empresa (Despachante)</option>
                  <option value="psicologa" className="bg-brand-dark-2 text-white">Psicóloga Credenciada (PF)</option>
                  <option value="instrutor" className="bg-brand-dark-2 text-white">Instrutor de Tiro (IAT — PF)</option>
                  <option value="cac_individual" className="bg-brand-dark-2 text-white">Perfil CAC Individual</option>
                </select>
                <button type="submit" className="btn-primary px-4 shrink-0">
                  Criar Cadastro
                </button>
              </form>

              {/* Lista Empresas */}
              {carregandoEmpresas ? (
                <div className="text-center py-8">
                  <div className="w-6 h-6 border-2 border-brand-blue border-t-transparent rounded-full animate-spin mx-auto" />
                </div>
              ) : empresasB2BGestao.length === 0 ? (
                <p className="text-sm text-gray-500 italic py-4">Nenhuma conta profissional (B2B) cadastrada.</p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-brand-dark-5">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="bg-brand-dark-3 border-b border-brand-dark-5">
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Profissional / Escritório</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Plano / Cobrança</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Limites (Staff/CACs)</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Vencimento / Setup</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-dark-5">
                       {empresasB2BGestao.map(e => {
                         const ehContaDaCasa = e.id === EMPRESA_CASA_ID;
                         const hoje = new Date();
                         hoje.setHours(0, 0, 0, 0);
                         const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
                         const ehExpirado = dataVenc && dataVenc < hoje && !e.is_gratis && !ehContaDaCasa;
                         
                         const obterPrecoEstilizado = () => {
                           if (ehContaDaCasa) return 'Conta Interna';
                           if (e.is_gratis) return 'Isento';
                           if (e.valor_assinatura_personalizado != null) return `R$ ${parseFloat(e.valor_assinatura_personalizado).toFixed(2)}`;
                           if (e.plano === '.22LR') return 'R$ 30,00';
                           if (e.plano === '.357mag') return 'R$ 50,00';
                           if (e.plano === '.308win') return 'R$ 100,00';
                           return 'R$ 30,00';
                         };
                         
                         const obterFrequenciaLabel = () => {
                           if (ehContaDaCasa) return 'Escritório Matriz';
                           if (e.frequencia_pagamento === 'semestral') return 'Semestral';
                           if (e.frequencia_pagamento === 'anual') return 'Anual';
                           return 'Mensal';
                         };

                         return (
                           <tr key={e.id} className={`transition-colors ${ehContaDaCasa ? 'bg-emerald-500/5 hover:bg-emerald-500/10' : 'bg-brand-dark-4/40 hover:bg-brand-dark-4'}`}>
                             <td className="px-3 py-3">
                               <div className="flex items-center gap-1.5 flex-wrap">
                                 <p className="font-bold text-white text-sm truncate max-w-[180px]" title={e.nome}>{e.nome}</p>
                                 {ehContaDaCasa ? (
                                   <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded-full tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                     Cliente Interno • Casa
                                   </span>
                                 ) : (
                                   <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded-full tracking-wider border ${
                                     e.tipo_conta === 'instrutor'
                                       ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                       : 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                   }`}>
                                    {e.tipo_conta === 'psicologa' ? 'Psicóloga PF' : e.tipo_conta === 'instrutor' ? 'Instrutor PF (IAT)' : 'B2B'}
                                   </span>
                                 )}
                               </div>
                               <p className="text-[10px] text-gray-500 font-mono mt-0.5 select-all truncate max-w-[120px]" title={e.id}>{e.id.substring(0, 8)}...</p>
                             </td>
                             <td className="px-3 py-3">
                               <div className="flex flex-col gap-0.5">
                                 <div className="flex items-center gap-1">
                                   <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${
                                     e.plano === '.308win' ? 'bg-brand-blue/15 text-brand-blue-light border-brand-blue/30' :
                                     e.plano === '.357mag' ? 'bg-brand-green/10 text-brand-green-light border-brand-green/20' :
                                     'bg-gray-600/20 text-gray-400 border-gray-500/20'
                                   }`}>
                                     {e.plano || '.22LR'}
                                   </span>
                                   {e.is_gratis && (
                                     <span className="text-[8px] font-bold uppercase bg-brand-green/15 text-brand-green px-1 py-0.5 rounded border border-brand-green/20">
                                       Isento
                                     </span>
                                   )}
                                   {e.valor_assinatura_personalizado != null && !e.is_gratis && (
                                     <span className="text-[8px] font-bold uppercase bg-yellow-500/10 text-yellow-400 px-1 py-0.5 rounded border border-yellow-500/20">
                                       Custom
                                     </span>
                                   )}
                                 </div>
                                 <span className="text-[10px] text-gray-400 font-semibold">
                                   {obterPrecoEstilizado()} • {obterFrequenciaLabel()}
                                 </span>
                               </div>
                             </td>
                             <td className="px-3 py-3">
                               <div className="text-[11px] text-gray-300 space-y-0.5">
                                 <p>Eq: <strong className="text-white">{e.limite_usuarios_staff ?? 1}</strong></p>
                                 <p>Cac: <strong className="text-white">{e.limite_cac_vinculados ?? 20}</strong></p>
                               </div>
                             </td>
                             <td className="px-3 py-3 text-xs">
                               <div className="space-y-0.5">
                                 <div className="flex items-center gap-1">
                                   <span className={`text-[10px] font-bold ${ehExpirado ? 'text-red-400' : 'text-gray-400'}`}>
                                     Venc: {e.data_vencimento ? formatarData(e.data_vencimento) : 'Sem data'}
                                   </span>
                                   {ehExpirado && (
                                     <span className="text-[8px] font-black uppercase bg-red-500/10 text-red-400 border border-red-500/20 px-1 py-0.5 rounded">
                                       Vencido
                                     </span>
                                   )}
                                 </div>
                                 <p className="text-[10px] flex items-center gap-1 text-gray-500">
                                   Setup: {' '}
                                   <span className={e.taxa_implementacao_paga ? 'text-brand-green font-bold' : 'text-yellow-500 font-bold'}>
                                     {e.taxa_implementacao_paga ? 'Pago' : `Pendente`}
                                   </span>
                                 </p>
                               </div>
                             </td>
                             <td className="px-3 py-3 text-right">
                               <div className="flex items-center justify-end gap-1">
                                 <button
                                   onClick={() => setEmpresaGerenciada(e)}
                                   className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-brand-blue/10 border border-brand-blue/20 hover:bg-brand-blue/20 text-brand-blue-light text-[10px] font-bold uppercase tracking-wider transition-colors"
                                 >
                                   <Settings2 size={12} />
                                   Gerenciar
                                 </button>
                                 <button 
                                   onClick={() => setEmpresaEditando({ ...e })}
                                   className="p-1.5 text-gray-400 hover:text-brand-blue-light hover:bg-brand-dark-3 rounded-xl transition-all"
                                   title="Editar Cadastro Básico"
                                 >
                                   <Edit2 size={14} />
                                 </button>
                                 {!ehContaDaCasa && (
                                   <button 
                                     onClick={() => setConfirmandoDeleteEmpresa({ id: e.id, nome: e.nome })}
                                     className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-brand-dark-3 rounded-xl transition-all"
                                     title="Excluir Empresa"
                                   >
                                     <Trash2 size={14} />
                                   </button>
                                 )}
                               </div>
                             </td>
                           </tr>
                         );
                       })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* DETALHE DA EMPRESA GERENCIADA (Controles da Empresa + Colaboradores dela) */}
          {subPainelAtivo === 'empresas' && empresaGerenciada && (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between">
                <button 
                  onClick={() => setEmpresaGerenciada(null)}
                  className="flex items-center gap-1.5 text-xs font-black uppercase text-gray-400 hover:text-white transition-colors bg-brand-dark-3 px-3 py-1.5 rounded-xl border border-brand-dark-5"
                >
                  <ArrowLeft size={14} />
                  Voltar para Lista de Empresas
                </button>
                <div className="text-right">
                  <h3 className="text-base font-bold text-white uppercase tracking-wide flex items-center gap-2">
                    <Building className="text-brand-blue" size={18} />
                    Gerenciando: {empresaGerenciada.nome}
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Lado Esquerdo: Configuração da Empresa */}
                <div className="card space-y-4 h-fit border border-brand-dark-5 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-1 bg-brand-blue" />
                  <div className="flex items-center justify-between pb-2 border-b border-brand-dark-5">
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Parâmetros do Workspace</span>
                    <Building size={14} className="text-brand-blue" />
                  </div>
                  
                  <form onSubmit={handleSalvarEdicaoEmpresa} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-[10px] text-gray-500 font-bold uppercase">
                        {empresaGerenciada.tipo_conta === 'psicologa'
                          ? 'Nome da Psicóloga / Clínica'
                          : empresaGerenciada.tipo_conta === 'instrutor'
                            ? 'Nome do Instrutor (IAT)'
                            : 'Nome do Despachante'}
                      </label>
                      <input
                        type="text"
                        required
                        value={empresaGerenciada.nome}
                        onChange={e => setEmpresaGerenciada({ ...empresaGerenciada, nome: e.target.value })}
                        className="input text-sm w-full"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-gray-500 font-bold uppercase">Limite de CACs Vinculados</label>
                      <input
                        type="number"
                        min={1} max={1000}
                        required
                        value={empresaGerenciada.limite_cac_vinculados ?? 10}
                        onChange={e => setEmpresaGerenciada({ ...empresaGerenciada, limite_cac_vinculados: parseInt(e.target.value) || 10 })}
                        className="input text-sm w-full font-bold text-brand-blue-light"
                      />
                    </div>

                    <div className="space-y-2 pt-2 border-t border-brand-dark-5">
                      <label className="text-[10px] text-gray-500 font-bold uppercase block mb-1">
                        Ferramentas / Recursos Habilitados
                      </label>
                      <div className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                        {obterRecursosPorTipoConta(empresaGerenciada.tipo_conta).map(rec => {
                          const ativo = empresaGerenciada.recursos_liberados?.includes(rec.key);
                          return (
                            <button
                              key={rec.key}
                              type="button"
                              onClick={() => {
                                const novosRecursos = ativo
                                  ? (empresaGerenciada.recursos_liberados || []).filter((r: string) => r !== rec.key)
                                  : [...(empresaGerenciada.recursos_liberados || []), rec.key];
                                setEmpresaGerenciada({
                                  ...empresaGerenciada,
                                  recursos_liberados: novosRecursos
                                });
                              }}
                              className={`flex items-center justify-between p-2 rounded-lg border text-[11px] transition-all text-left ${
                                ativo
                                  ? 'bg-brand-blue/10 border-brand-blue/30 text-white font-bold'
                                  : 'bg-brand-dark-4 border-brand-dark-5 text-gray-400 hover:border-gray-700'
                              }`}
                            >
                              <span className="break-words pr-3 leading-tight">{rec.label}</span>
                              {ativo ? (
                                <CheckCircle size={13} className="text-brand-green shrink-0 ml-1" />
                              ) : (
                                <div className="w-3.5 h-3.5 rounded-full border border-gray-700 shrink-0 ml-1" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const { error } = await supabase
                            .from('empresas')
                            .update({
                              nome: empresaGerenciada.nome.trim(),
                              limite_cac_vinculados: empresaGerenciada.limite_cac_vinculados,
                              recursos_liberados: empresaGerenciada.recursos_liberados
                            })
                            .eq('id', empresaGerenciada.id);
                          if (error) throw error;
                          mostrar('sucesso', 'Configurações da empresa salvas com sucesso.');
                          carregarEmpresas();
                        } catch (err: any) {
                          mostrar('erro', err.message || 'Erro ao salvar alterações.');
                        }
                      }}
                      className="btn-primary w-full py-2.5 font-bold uppercase tracking-wider text-xs"
                    >
                      Salvar Alterações
                    </button>
                  </form>
                </div>

                {/* Lado Direito: Usuários vinculados a este Despachante */}
                <div className="lg:col-span-2 card space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-brand-dark-5">
                    <div>
                      <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">
                        {empresaGerenciada.tipo_conta === 'psicologa'
                          ? 'Colaboradores & Acessos da Psicóloga'
                          : empresaGerenciada.tipo_conta === 'instrutor'
                            ? 'Colaboradores & Acessos do Instrutor'
                            : 'Colaboradores & Acessos do Despachante'}
                      </span>
                      <p className="text-xs text-gray-400 mt-0.5">Gerencie os funcionários que acessam o workspace deste cliente</p>
                    </div>
                    <button 
                      onClick={() => handleAbrirModal()} 
                      className="btn-primary btn-sm px-3 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider"
                    >
                      <UserPlus size={13} /> Adicionar Membro
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={buscaUsuario}
                      onChange={e => setBuscaUsuario(e.target.value)}
                      placeholder="Buscar por nome, e-mail ou CPF..."
                      className="input w-full text-xs"
                    />
                  </div>

                  {getUsuariosExibidos().length === 0 ? (
                    <p className="text-sm text-gray-500 italic text-center py-8">Nenhum funcionário cadastrado para esta conta.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {getUsuariosExibidos().map(u => (
                        <div
                          key={u.id}
                          className="rounded-xl border border-brand-dark-5 bg-brand-dark-4/50 hover:bg-brand-dark-4 p-3.5 transition-colors flex flex-col gap-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-bold text-white text-sm break-words">{u.nome}</p>
                                {u.role === 'admin' ? (
                                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider bg-purple-500/10 text-purple-400 border border-purple-500/20">
                                    Admin
                                  </span>
                                ) : (u.permissoes?.includes('modulo_contabilidade') || u.permissoes?.includes('contabilidade')) ? (
                                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
                                    <Calculator size={10} /> Contabilidade
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider bg-brand-blue/10 text-brand-blue-light border border-brand-blue/20">
                                    Colaborador
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-400 font-mono mt-0.5 break-all">{u.email}</p>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleStatus(u)}
                              className="shrink-0 flex items-center gap-1 text-[10px] font-black uppercase transition-all px-2.5 py-1 rounded-lg bg-brand-dark-3 border border-brand-dark-5 hover:border-gray-600"
                              title="Alternar status Ativo/Inativo"
                            >
                              <span className={u.ativo ? 'text-brand-green' : 'text-red-400'}>
                                {u.ativo ? 'Ativo' : 'Inativo'}
                              </span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-brand-dark-5/70">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-300">
                              <span>
                                <span className="text-[10px] uppercase text-gray-500 font-bold mr-1">CPF:</span>
                                {u.cpf ? <span className="font-mono">{u.cpf}</span> : <span className="text-gray-500 italic">Não informado</span>}
                              </span>
                              {u.contato && (
                                <span>
                                  <span className="text-[10px] uppercase text-gray-500 font-bold mr-1">Tel:</span>
                                  <span className="text-gray-300">{u.contato}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => abrirModalManualUsuario(u)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/25 rounded-lg transition-all"
                                title="Gerar Manual de Instruções personalizado em PDF (IA)"
                              >
                                <BookOpen size={12} /> Manual PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAbrirModal(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-300 hover:text-white bg-brand-dark-3 hover:bg-brand-dark-2 border border-brand-dark-5 rounded-lg transition-all"
                                title="Editar Acessos"
                              >
                                <Edit2 size={12} /> Editar
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ABA 2: ATIRADORES E CACS (B2C) - UNIFICADO */}
          {subPainelAtivo === 'cacs' && (
            <div className="space-y-4 animate-fade-in">
              {/* Seletor de Sub-Abas do Ecossistema CAC */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-dark-3/60 p-2.5 rounded-2xl border border-brand-dark-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setSubAbaCac('usuarios'); setBuscaUsuario(''); }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                      subAbaCac === 'usuarios'
                        ? 'bg-brand-blue text-white shadow-md shadow-brand-blue/20'
                        : 'text-gray-400 hover:text-white hover:bg-brand-dark-4'
                    }`}
                  >
                    <User size={14} />
                    Contas de Atiradores (CAC Individual)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSubAbaCac('vinculos'); setBuscaUsuario(''); }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                      subAbaCac === 'vinculos'
                        ? 'bg-brand-blue text-white shadow-md shadow-brand-blue/20'
                        : 'text-gray-400 hover:text-white hover:bg-brand-dark-4'
                    }`}
                  >
                    <Link2 size={14} />
                    Vínculos com Despachantes
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSubAbaCac('monitor'); setBuscaUsuario(''); }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                      subAbaCac === 'monitor'
                        ? 'bg-brand-blue text-white shadow-md shadow-brand-blue/20'
                        : 'text-gray-400 hover:text-white hover:bg-brand-dark-4'
                    }`}
                  >
                    <Crosshair size={14} />
                    Monitor de Acervo & Alertas
                  </button>
                </div>

                {subAbaCac === 'usuarios' && (
                  <button 
                    onClick={() => handleAbrirModal()} 
                    className="btn-primary btn-sm px-3 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider"
                  >
                    <UserPlus size={13} /> Cadastrar CAC Manual
                  </button>
                )}
              </div>

              {/* Sub-Aba 1: Contas de Usuários CAC */}
              {subAbaCac === 'usuarios' && (
                <div className="card space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between pb-2 border-b border-brand-dark-5">
                    <div>
                      <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                        <User size={16} className="text-brand-blue" />
                        Atiradores e Caçadores (CAC Individual - B2C)
                      </h3>
                      <p className="text-xs text-gray-400 mt-0.5">Gerencie os usuários finais CPF que usam o portal de forma autônoma</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={buscaUsuario}
                      onChange={e => setBuscaUsuario(e.target.value)}
                      placeholder="Buscar atirador por nome, e-mail ou CPF..."
                      className="input w-full text-xs"
                    />
                  </div>

                  {getUsuariosExibidos().length === 0 ? (
                    <p className="text-sm text-gray-500 italic text-center py-8">Nenhum atirador ou caçador individual cadastrado no sistema.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-brand-dark-5">
                      <table className="w-full text-left border-collapse min-w-[850px]">
                        <thead>
                          <tr className="bg-brand-dark-3 border-b border-brand-dark-5">
                            <th className="p-3 text-xs font-black text-gray-400 uppercase tracking-wider">Atirador / Caçador</th>
                            <th className="p-3 text-xs font-black text-gray-400 uppercase tracking-wider">Vínculo de Sistema (ID Workspace)</th>
                            <th className="p-3 text-xs font-black text-gray-400 uppercase tracking-wider">Contatos / CPF</th>
                            <th className="p-3 text-xs font-black text-gray-400 uppercase tracking-wider">Status</th>
                            <th className="p-3 text-xs font-black text-gray-400 uppercase tracking-wider text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-dark-5">
                          {getUsuariosExibidos().map(u => (
                            <tr key={u.id} className="bg-brand-dark-4/40 hover:bg-brand-dark-4 transition-colors">
                              <td className="p-3">
                                <p className="font-bold text-white text-sm">{u.nome}</p>
                                <p className="text-xs text-gray-400 font-mono mt-0.5">{u.email}</p>
                              </td>
                              <td className="p-3 text-xs font-mono text-gray-400">
                                {u.empresa_id ? (
                                  <span className="bg-brand-dark-3 px-2 py-1 rounded text-xs select-all hover:text-white transition-colors animate-fade-in" title={u.empresa_id}>
                                    {u.empresa_id.substring(0, 8)}...
                                  </span>
                                ) : (
                                  <span className="text-gray-600 italic">Não Vinculado</span>
                                )}
                              </td>
                              <td className="p-3 text-xs text-gray-300">
                                {u.cpf ? <p className="font-mono">{u.cpf}</p> : <p className="text-gray-500 italic">Sem CPF</p>}
                                {u.contato && <p className="text-gray-400 mt-0.5">{u.contato}</p>}
                              </td>
                              <td className="p-3">
                                <button
                                  type="button"
                                  onClick={() => toggleStatus(u)}
                                  className="flex items-center gap-1 text-[10px] font-black uppercase transition-all px-2.5 py-1 rounded-lg bg-brand-dark-3 border border-brand-dark-5 hover:border-gray-600"
                                >
                                  <span className={u.ativo ? 'text-brand-green' : 'text-red-400'}>
                                    {u.ativo ? 'Ativo' : 'Inativo'}
                                  </span>
                                </button>
                              </td>
                              <td className="p-3 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleAbrirModal(u)}
                                    className="p-1.5 text-gray-400 hover:text-brand-blue-light hover:bg-brand-dark-3 rounded-xl transition-all"
                                    title="Editar Acessos"
                                  >
                                    <Edit2 size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmandoDeleteUsuario({ id: u.id, nome: u.nome, empresa_id: u.empresa_id })}
                                    className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-brand-dark-3 rounded-xl transition-all"
                                    title="Excluir Usuário"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-Aba 2: Vínculos com Despachantes */}
              {subAbaCac === 'vinculos' && (
                <div className="animate-fade-in">
                  <PainelClientesCAC />
                </div>
              )}

              {/* Sub-Aba 3: Monitor de Acervo & Alertas */}
              {subAbaCac === 'monitor' && (
                <div className="animate-fade-in pt-1">
                  <PainelAtiradores />
                </div>
              )}
            </div>
          )}
          {/* ABA 4: GESTÃO DE FATURAMENTO & LICENÇAS */}
          {subPainelAtivo === 'faturamento' && (
            <div className="space-y-6 animate-fade-in">
              {/* Cards de Resumo */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">MRR Previsto (Recorrência)</p>
                    <p className="text-xl font-black text-brand-blue-light mt-1">
                      R$ {(abaFaturamento === 'empresas' ? calcularMRR() : calcularMRRCac()).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="p-3 bg-brand-blue/10 rounded-xl text-brand-blue-light">
                    <BadgeDollarSign size={20} />
                  </div>
                </div>

                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                      {abaFaturamento === 'empresas' ? 'Empresas em Atraso' : 'Atiradores em Atraso'}
                    </p>
                    <p className="text-xl font-black text-red-400 mt-1 font-mono">
                      {abaFaturamento === 'empresas' ? calcularEmpresasEmAtraso() : calcularCacsEmAtraso()}
                    </p>
                  </div>
                  <div className="p-3 bg-red-500/10 rounded-xl text-red-400">
                    <XCircle size={20} />
                  </div>
                </div>

                <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                      {abaFaturamento === 'empresas' ? 'Total de Empresas B2B' : 'Total de Atiradores B2C'}
                    </p>
                    <p className="text-xl font-black text-white mt-1">
                      {abaFaturamento === 'empresas' ? empresasClientes.length : cacsClientes.length}
                    </p>
                  </div>
                  <div className="p-3 bg-brand-dark-3 rounded-xl text-gray-400">
                    {abaFaturamento === 'empresas' ? <Building size={20} /> : <User size={20} />}
                  </div>
                </div>
              </div>

              {/* Painel de Estatísticas / Relatórios */}
              <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <BadgeDollarSign size={16} className="text-brand-blue" />
                    Métricas e Distribuição de Assinaturas ({abaFaturamento === 'empresas' ? 'B2B' : 'B2C'})
                  </h4>
                  <span className="text-[10px] bg-brand-dark-3 text-gray-400 font-mono px-2.5 py-0.5 rounded-full border border-brand-dark-5">
                    Tempo real
                  </span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Distribuição por Plano */}
                  <div className="space-y-2.5">
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Distribuição por Plano</p>
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-gray-300">.22LR (Básico)</span>
                          <span className="text-white font-mono">{contarPlano('.22LR')} ({calcularPorcentagemPlano('.22LR')}%)</span>
                        </div>
                        <div className="w-full bg-brand-dark-5 h-2 rounded-full overflow-hidden">
                          <div className="bg-gray-500 h-full rounded-full" style={{ width: `${calcularPorcentagemPlano('.22LR')}%` }}></div>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-brand-green-light">.357mag (Intermediário)</span>
                          <span className="text-white font-mono">{contarPlano('.357mag')} ({calcularPorcentagemPlano('.357mag')}%)</span>
                        </div>
                        <div className="w-full bg-brand-dark-5 h-2 rounded-full overflow-hidden">
                          <div className="bg-brand-green h-full rounded-full" style={{ width: `${calcularPorcentagemPlano('.357mag')}%` }}></div>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-brand-blue-light">.308win (Premium)</span>
                          <span className="text-white font-mono">{contarPlano('.308win')} ({calcularPorcentagemPlano('.308win')}%)</span>
                        </div>
                        <div className="w-full bg-brand-dark-5 h-2 rounded-full overflow-hidden">
                          <div className="bg-brand-blue h-full rounded-full" style={{ width: `${calcularPorcentagemPlano('.308win')}%` }}></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Distribuição por Frequência */}
                  <div className="space-y-2.5">
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Recorrência / Ciclos</p>
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-gray-300">Mensal</span>
                          <span className="text-white font-mono">{contarFrequencia('mensal')} ({calcularPorcentagemFrequencia('mensal')}%)</span>
                        </div>
                        <div className="w-full bg-brand-dark-5 h-2 rounded-full overflow-hidden">
                          <div className="bg-brand-blue-light h-full rounded-full" style={{ width: `${calcularPorcentagemFrequencia('mensal')}%` }}></div>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-gray-300">Semestral</span>
                          <span className="text-white font-mono">{contarFrequencia('semestral')} ({calcularPorcentagemFrequencia('semestral')}%)</span>
                        </div>
                        <div className="w-full bg-brand-dark-5 h-2 rounded-full overflow-hidden">
                          <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${calcularPorcentagemFrequencia('semestral')}%` }}></div>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-gray-300">Anual</span>
                          <span className="text-white font-mono">{contarFrequencia('anual')} ({calcularPorcentagemFrequencia('anual')}%)</span>
                        </div>
                        <div className="w-full bg-brand-dark-5 h-2 rounded-full overflow-hidden">
                          <div className="bg-purple-500 h-full rounded-full" style={{ width: `${calcularPorcentagemFrequencia('anual')}%` }}></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Saúde Geral da Carteira */}
                  <div className="space-y-2.5">
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Situação da Carteira</p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-brand-dark-5 border border-brand-dark-5 rounded-xl p-2 text-center">
                        <span className="text-[9px] text-gray-500 font-bold uppercase block">Em Dia</span>
                        <span className="text-sm font-black text-brand-green font-mono">{contarStatus('em_dia')}</span>
                      </div>
                      <div className="bg-brand-dark-5 border border-brand-dark-5 rounded-xl p-2 text-center">
                        <span className="text-[9px] text-gray-500 font-bold uppercase block">Em Atraso</span>
                        <span className="text-sm font-black text-red-400 font-mono">{contarStatus('atrasado')}</span>
                      </div>
                      <div className="bg-brand-dark-5 border border-brand-dark-5 rounded-xl p-2 text-center">
                        <span className="text-[9px] text-gray-500 font-bold uppercase block">Suspensos</span>
                        <span className="text-sm font-black text-orange-400 font-mono">{contarStatus('suspenso')}</span>
                      </div>
                      <div className="bg-brand-dark-5 border border-brand-dark-5 rounded-xl p-2 text-center">
                        <span className="text-[9px] text-gray-500 font-bold uppercase block">Isentos</span>
                        <span className="text-sm font-black text-gray-300 font-mono">{contarStatus('isento')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Seção de Alertas de Vencimento Crítico */}
              <div className="bg-brand-dark-4 border border-brand-dark-5 rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-bold text-yellow-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldAlert size={14} className="text-yellow-400" />
                  Alertas de Vencimento (Próximos 10 dias)
                </h4>
                
                {obterVencimentosProximos().length === 0 ? (
                  <div className="p-3 bg-brand-green/5 border border-brand-green/10 rounded-xl text-center">
                    <p className="text-xs text-brand-green font-medium">✅ Excelente! Todas as assinaturas estão com vencimento superior a 10 dias ou regularizadas.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {obterVencimentosProximos().map(item => {
                      const dataVenc = new Date(item.data_vencimento + 'T00:00:00');
                      const hoje = new Date();
                      hoje.setHours(0,0,0,0);
                      const restam = Math.ceil((dataVenc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
                      
                      return (
                        <div key={item.id} className="bg-brand-dark-5 border border-brand-dark-5 rounded-xl p-3 flex items-center justify-between hover:border-yellow-500/30 transition-all">
                          <div>
                            <p className="text-xs font-bold text-white truncate max-w-[180px]">{item.nome}</p>
                            <p className="text-[10px] text-gray-400 mt-0.5">Vence em: <span className="font-bold text-yellow-400">{formatarData(item.data_vencimento)}</span> ({restam}d restantes)</p>
                          </div>
                          
                          <button
                            type="button"
                            onClick={() => {
                              setEmpresaFaturamentoSelecionada(item);
                              let precoPadrao = '30';
                              if (item.plano === '.357mag') precoPadrao = '50';
                              else if (item.plano === '.308win') precoPadrao = '100';
                              
                              const valorAssinatura = item.valor_assinatura_personalizado != null 
                                ? item.valor_assinatura_personalizado.toString()
                                : precoPadrao;

                              setFormDataPagamento({
                                valor_pago: valorAssinatura,
                                meio_pagamento: 'PIX',
                                observacoes: `Renovação preventiva do plano ${item.plano || '.22LR'}`
                              });
                              setModalPagamentoManualAberto(true);
                            }}
                            className="bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-400 text-[9px] font-black uppercase px-2.5 py-1.5 rounded-lg border border-yellow-500/20 transition-all"
                          >
                            Baixar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Lista de Empresas/Atiradores para Faturamento */}
              <div className="card space-y-4">
                <div className="flex flex-col gap-4 pb-2 border-b border-brand-dark-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex border-b border-transparent gap-4">
                      <button
                        type="button"
                        onClick={() => { 
                          setAbaFaturamento('empresas'); 
                          setBuscaFaturamento('');
                          setFiltroFaturamentoStatus('todos');
                          setFiltroFaturamentoPlano('todos');
                          setFiltroFaturamentoFrequencia('todos');
                          setFiltroFaturamentoMes('todos');
                          setFiltroFaturamentoAno('todos');
                        }}
                        className={`pb-2 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${
                          abaFaturamento === 'empresas' 
                            ? 'border-brand-blue text-white font-extrabold' 
                            : 'border-transparent text-gray-400 hover:text-white'
                        }`}
                      >
                        Empresas Despachantes (B2B)
                      </button>
                      <button
                        type="button"
                        onClick={() => { 
                          setAbaFaturamento('cacs'); 
                          setBuscaFaturamento('');
                          setFiltroFaturamentoStatus('todos');
                          setFiltroFaturamentoPlano('todos');
                          setFiltroFaturamentoFrequencia('todos');
                          setFiltroFaturamentoMes('todos');
                          setFiltroFaturamentoAno('todos');
                        }}
                        className={`pb-2 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${
                          abaFaturamento === 'cacs' 
                            ? 'border-brand-blue text-white font-extrabold' 
                            : 'border-transparent text-gray-400 hover:text-white'
                        }`}
                      >
                        Atiradores CAC (B2C)
                      </button>
                    </div>

                    <input
                      type="text"
                      value={buscaFaturamento}
                      onChange={e => setBuscaFaturamento(e.target.value)}
                      placeholder={abaFaturamento === 'empresas' ? "Buscar empresa..." : "Buscar atirador, email, CPF ou despachante..."}
                      className="input text-xs w-full sm:max-w-xs"
                    />
                  </div>

                  {/* Painel de Filtros Avançados */}
                  <div className="bg-brand-dark-3/40 border border-brand-dark-5 rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Situação</label>
                      <select
                        value={filtroFaturamentoStatus}
                        onChange={e => setFiltroFaturamentoStatus(e.target.value)}
                        className="input w-full text-[11px] py-1 bg-brand-dark-3 text-white border-brand-dark-5"
                      >
                        <option value="todos">Todos</option>
                        <option value="em_dia">Em Dia</option>
                        <option value="atrasado">Atrasados</option>
                        <option value="expira_breve">Expira breve (≤ 5 dias)</option>
                        <option value="suspenso">Suspensos</option>
                        <option value="isento">Isentos</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Plano</label>
                      <select
                        value={filtroFaturamentoPlano}
                        onChange={e => setFiltroFaturamentoPlano(e.target.value)}
                        className="input w-full text-[11px] py-1 bg-brand-dark-3 text-white border-brand-dark-5"
                      >
                        <option value="todos">Todos os Planos</option>
                        <option value=".22LR">.22LR (CAC Individual)</option>
                        <option value="Psicólogo PF">Psicólogo Credenciado PF</option>
                        <option value="Instrutor IAT">Instrutor de Tiro (IAT)</option>
                        <option value=".357mag">.357mag (Despachante Essencial)</option>
                        <option value=".308win">.308win (Despachante Pro)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Ciclo</label>
                      <select
                        value={filtroFaturamentoFrequencia}
                        onChange={e => setFiltroFaturamentoFrequencia(e.target.value)}
                        className="input w-full text-[11px] py-1 bg-brand-dark-3 text-white border-brand-dark-5"
                      >
                        <option value="todos">Todos</option>
                        <option value="mensal">Mensal</option>
                        <option value="semestral">Semestral</option>
                        <option value="anual">Anual</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Mês Venc.</label>
                      <select
                        value={filtroFaturamentoMes}
                        onChange={e => setFiltroFaturamentoMes(e.target.value)}
                        className="input w-full text-[11px] py-1 bg-brand-dark-3 text-white border-brand-dark-5"
                      >
                        <option value="todos">Qualquer Mês</option>
                        <option value="01">Janeiro</option>
                        <option value="02">Fevereiro</option>
                        <option value="03">Março</option>
                        <option value="04">Abril</option>
                        <option value="05">Maio</option>
                        <option value="06">Junho</option>
                        <option value="07">Julho</option>
                        <option value="08">Agosto</option>
                        <option value="09">Setembro</option>
                        <option value="10">Outubro</option>
                        <option value="11">Novembro</option>
                        <option value="12">Dezembro</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Ano Venc.</label>
                      <select
                        value={filtroFaturamentoAno}
                        onChange={e => setFiltroFaturamentoAno(e.target.value)}
                        className="input w-full text-[11px] py-1 bg-brand-dark-3 text-white border-brand-dark-5"
                      >
                        <option value="todos">Qualquer Ano</option>
                        <option value="2025">2025</option>
                        <option value="2026">2026</option>
                        <option value="2027">2027</option>
                        <option value="2028">2028</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-gray-400 mt-1">
                    {abaFaturamento === 'empresas' 
                      ? 'Registre pagamentos manuais, controle vencimentos e suspenda workspaces de despachantes.' 
                      : 'Monitore pagamentos, vencimentos e despachantes parceiros dos atiradores individuais (B2C).'}
                  </p>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-brand-dark-5">
                  {abaFaturamento === 'empresas' ? (
                    <table className="w-full text-left border-collapse min-w-[700px]">
                      <thead>
                        <tr className="bg-brand-dark-3 border-b border-brand-dark-5">
                          <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Empresa</th>
                          <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Plano</th>
                          <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Preço Custom / Período</th>
                          <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Situação</th>
                          <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Vencimento</th>
                          <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider text-right">Ações Rápidas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-brand-dark-5">
                        {obterEmpresasClientesExibidos().map(e => {
                          const hoje = new Date();
                          hoje.setHours(0,0,0,0);
                          const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
                          const ehExpirado = dataVenc && dataVenc < hoje && !e.is_gratis;
                          const diasAteVencer = dataVenc ? Math.ceil((dataVenc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24)) : null;
                          
                          const obterPrecoEstilizado = () => {
                            if (e.is_gratis) return 'Isento';
                            if (e.valor_assinatura_personalizado != null) return `R$ ${parseFloat(e.valor_assinatura_personalizado).toFixed(2)}`;
                            if (e.plano === '.22LR') return 'R$ 30,00';
                            if (e.plano === '.357mag') return 'R$ 50,00';
                            if (e.plano === '.308win') return 'R$ 100,00';
                            return 'R$ 30,00';
                          };

                          const obterFrequenciaLabel = () => {
                            if (e.frequencia_pagamento === 'semestral') return 'Semestral';
                            if (e.frequencia_pagamento === 'anual') return 'Anual';
                            return 'Mensal';
                          };

                          const obterStatusBadge = () => {
                            if (e.is_gratis) {
                              return <span className="px-2 py-0.5 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 font-bold text-[9px] uppercase tracking-wider">Isento</span>;
                            }
                            if (e.plano_status === 'suspenso') {
                              return <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-bold text-[9px] uppercase tracking-wider">Suspenso</span>;
                            }
                            if (ehExpirado) {
                              return <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-bold text-[9px] uppercase tracking-wider">Atrasado</span>;
                            }
                            if (diasAteVencer !== null && diasAteVencer <= 5) {
                              return <span className="px-2 py-0.5 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 font-bold text-[9px] uppercase tracking-wider">Expira em {diasAteVencer}d</span>;
                            }
                            return <span className="px-2 py-0.5 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 font-bold text-[9px] uppercase tracking-wider">Em dia</span>;
                          };

                          return (
                            <tr key={e.id} className="bg-brand-dark-4/40 hover:bg-brand-dark-4 transition-colors">
                              <td className="px-3 py-3">
                                <p className="font-bold text-white text-sm truncate max-w-[150px]" title={e.nome}>{e.nome}</p>
                                <p className="text-[10px] text-gray-500 font-mono mt-0.5 select-all truncate max-w-[120px]" title={e.id}>{e.id.substring(0, 8)}...</p>
                              </td>
                              <td className="px-3 py-3">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                  e.plano === '.308win' ? 'bg-brand-blue/15 text-brand-blue-light border-brand-blue/30' :
                                  e.plano === '.357mag' ? 'bg-brand-green/10 text-brand-green-light border-brand-green/20' :
                                  'bg-gray-600/20 text-gray-400 border-gray-500/20'
                                }`}>
                                  {e.plano || '.22LR'}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-xs text-gray-300">
                                <p className="font-bold text-white">{obterPrecoEstilizado()}</p>
                                <p className="text-gray-500 text-[10px] uppercase font-semibold">{obterFrequenciaLabel()}</p>
                              </td>
                              <td className="px-3 py-3">
                                {obterStatusBadge()}
                              </td>
                              <td className="px-3 py-3 text-xs text-gray-300">
                                {e.data_vencimento ? formatarData(e.data_vencimento) : <span className="text-gray-500 italic">Sem vencimento</span>}
                              </td>
                              <td className="px-3 py-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEmpresaFaturamentoSelecionada(e);
                                      let precoPadrao = '30';
                                      if (e.plano === '.357mag') precoPadrao = '50';
                                      else if (e.plano === '.308win') precoPadrao = '100';
                                      
                                      const valorAssinatura = e.valor_assinatura_personalizado != null 
                                        ? e.valor_assinatura_personalizado.toString()
                                        : precoPadrao;

                                      setFormDataPagamento({
                                        valor_pago: valorAssinatura,
                                        meio_pagamento: 'PIX',
                                        observacoes: `Renovação de plano ${e.plano || '.22LR'}`
                                      });
                                      setModalPagamentoManualAberto(true);
                                    }}
                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-brand-green/10 border border-brand-green/20 hover:bg-brand-green/20 text-brand-green-light text-[10px] font-bold uppercase tracking-wider transition-colors"
                                  >
                                    <BadgeDollarSign size={12} />
                                    Confirmar Pago
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      setEmpresaFaturamentoSelecionada(e);
                                      buscarHistoricoPagamentos(e.id);
                                    }}
                                    className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-brand-dark-3 border border-brand-dark-5 hover:border-gray-600 text-gray-300 hover:text-white text-[10px] font-bold uppercase tracking-wider transition-colors"
                                  >
                                    <Calendar size={12} />
                                    Histórico
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAlterarStatusLicenca(e.id, e.plano_status === 'suspenso' ? 'ativo' : 'suspenso')}
                                    className={`p-1.5 rounded-xl border transition-colors flex items-center justify-center ${
                                      e.plano_status === 'suspenso'
                                        ? 'bg-brand-blue/10 border-brand-blue/20 hover:bg-brand-blue/20 text-brand-blue-light'
                                        : 'bg-yellow-500/10 border-yellow-500/20 hover:bg-yellow-500/20 text-yellow-400'
                                    }`}
                                    title={e.plano_status === 'suspenso' ? 'Ativar Licença' : 'Suspender/Desativar Licença'}
                                  >
                                    {e.plano_status === 'suspenso' ? <CheckCircle size={12} /> : <XCircle size={12} />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmandoDeleteEmpresa({ id: e.id, nome: e.nome })}
                                    className="p-1.5 rounded-xl bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-red-400 flex items-center justify-center transition-colors"
                                    title="Excluir Empresa"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <div className="w-full">
                      {/* Cabeçalho Grid - visível apenas em telas médias ou maiores */}
                      <div className="hidden md:grid grid-cols-12 bg-brand-dark-3 border-b border-brand-dark-5 px-4 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">
                        <div className="col-span-5">Cliente (Atirador)</div>
                        <div className="col-span-2">Situação</div>
                        <div className="col-span-2">Vencimento</div>
                        <div className="col-span-3 text-right">Ações Rápidas</div>
                      </div>

                      {/* Lista de Registros */}
                      <div className="divide-y divide-brand-dark-5">
                        {obterCacsClientesExibidos().map(e => {
                          const hoje = new Date();
                          hoje.setHours(0,0,0,0);
                          const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
                          const ehExpirado = dataVenc && dataVenc < hoje && !e.is_gratis;
                          const diasAteVencer = dataVenc ? Math.ceil((dataVenc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24)) : null;
                          
                          const cacUser = usuarios.find(u => u.empresa_id === e.id);

                          const obterStatusBadge = () => {
                            if (e.is_gratis) {
                              return <span className="px-2 py-0.5 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 font-bold text-[9px] uppercase tracking-wider">Isento</span>;
                            }
                            if (e.plano_status === 'suspenso') {
                              return <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-bold text-[9px] uppercase tracking-wider">Suspenso</span>;
                            }
                            if (ehExpirado) {
                              return <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-bold text-[9px] uppercase tracking-wider">Atrasado</span>;
                            }
                            if (diasAteVencer !== null && diasAteVencer <= 5) {
                              return <span className="px-2 py-0.5 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 font-bold text-[9px] uppercase tracking-wider">Expira em {diasAteVencer}d</span>;
                            }
                            return <span className="px-2 py-0.5 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 font-bold text-[9px] uppercase tracking-wider">Em dia</span>;
                          };

                          return (
                            <div key={e.id} className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 md:gap-0 bg-brand-dark-4/40 hover:bg-brand-dark-4 transition-colors px-4 py-4 md:py-3">
                              {/* Nome e CPF (uma linha abaixo da outra) */}
                              <div className="col-span-1 md:col-span-5 flex flex-col justify-center text-left">
                                <button
                                  type="button"
                                  onClick={() => abrirDetalhesCac(e)}
                                  className="font-bold text-brand-blue-light hover:text-white hover:underline transition-colors text-sm text-left block w-fit"
                                >
                                  {cacUser?.nome || e.nome.replace('CAC - ', '')}
                                </button>
                                <p className="text-[10px] text-gray-400 mt-0.5 font-mono select-all">
                                  {cacUser?.cpf ? formatarCpfExibicao(cacUser.cpf) : 'CPF não informado'}
                                </p>
                              </div>

                              {/* Situação */}
                              <div className="col-span-1 md:col-span-2 flex items-center md:block">
                                <span className="text-gray-500 text-[10px] md:hidden font-bold uppercase tracking-wider mr-2">Situação:</span>
                                {obterStatusBadge()}
                              </div>

                              {/* Vencimento */}
                              <div className="col-span-1 md:col-span-2 flex items-center md:block text-xs text-gray-300">
                                <span className="text-gray-500 text-[10px] md:hidden font-bold uppercase tracking-wider mr-2">Vencimento:</span>
                                {e.data_vencimento ? formatarData(e.data_vencimento) : <span className="text-gray-500 italic">Sem vencimento</span>}
                              </div>

                              {/* Ações */}
                              <div className="col-span-1 md:col-span-3 flex items-center justify-start md:justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEmpresaFaturamentoSelecionada(e);
                                    let precoPadrao = '30';
                                    if (e.plano === '.357mag') precoPadrao = '50';
                                    else if (e.plano === '.308win') precoPadrao = '100';
                                    
                                    const valorAssinatura = e.valor_assinatura_personalizado != null 
                                      ? e.valor_assinatura_personalizado.toString()
                                      : precoPadrao;

                                    setFormDataPagamento({
                                      valor_pago: valorAssinatura,
                                      meio_pagamento: 'PIX',
                                      observacoes: `Renovação de plano CAC ${e.plano || '.22LR'}`
                                    });
                                    setModalPagamentoManualAberto(true);
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-brand-green/10 border border-brand-green/20 hover:bg-brand-green/20 text-brand-green-light text-[10px] font-bold uppercase tracking-wider transition-colors"
                                  title="Confirmar pagamento Pix"
                                >
                                  <BadgeDollarSign size={12} />
                                  Confirmar Pago
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setEmpresaFaturamentoSelecionada(e);
                                    buscarHistoricoPagamentos(e.id);
                                  }}
                                  className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-brand-dark-3 border border-brand-dark-5 hover:border-gray-600 text-gray-300 hover:text-white text-[10px] font-bold uppercase tracking-wider transition-colors"
                                  title="Ver Histórico de Pagamentos"
                                >
                                  <Calendar size={12} />
                                  Histórico
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAlterarStatusLicenca(e.id, e.plano_status === 'suspenso' ? 'ativo' : 'suspenso')}
                                  className={`p-1.5 rounded-xl border transition-colors flex items-center justify-center ${
                                    e.plano_status === 'suspenso'
                                      ? 'bg-brand-blue/10 border-brand-blue/20 hover:bg-brand-blue/20 text-brand-blue-light'
                                      : 'bg-yellow-500/10 border-yellow-500/20 hover:bg-yellow-500/20 text-yellow-400'
                                  }`}
                                  title={e.plano_status === 'suspenso' ? 'Ativar Acesso' : 'Suspender/Desativar Acesso'}
                                >
                                  {e.plano_status === 'suspenso' ? <CheckCircle size={12} /> : <XCircle size={12} />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (cacUser) {
                                      setConfirmandoDeleteUsuario({ id: cacUser.id, nome: cacUser.nome, empresa_id: cacUser.empresa_id });
                                    } else {
                                      setConfirmandoDeleteEmpresa({ id: e.id, nome: e.nome });
                                    }
                                  }}
                                  className="p-1.5 rounded-xl bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-red-400 flex items-center justify-center transition-colors"
                                  title="Excluir Atirador/CAC"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          {/* ABA 5: SOLICITAÇÕES DE PRÉ-CADASTRO (LEADS) */}
          {subPainelAtivo === 'leads' && (
            <div className="card space-y-4 animate-fade-in">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <UserPlus size={16} className="text-brand-blue" />
                  Solicitações de Pré-Cadastro (Leads)
                </h3>
                <p className="text-xs text-gray-500 mt-1">Gerencie os novos despachantes e clientes individuais que solicitaram acesso pelo site</p>
              </div>

              {/* Abas secundárias de Leads */}
              <div className="flex border-b border-brand-dark-5 gap-4 pb-1">
                <button
                  type="button"
                  onClick={() => setSubAbaLeads('pendentes')}
                  className={`pb-2 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${
                    subAbaLeads === 'pendentes' 
                      ? 'border-brand-blue text-white font-extrabold' 
                      : 'border-transparent text-gray-400 hover:text-white'
                  }`}
                >
                  Novos / Em Contato ({leads.filter(l => l.status !== 'ativado' && l.status !== 'cancelado').length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubAbaLeads('historico')}
                  className={`pb-2 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${
                    subAbaLeads === 'historico' 
                      ? 'border-brand-blue text-white font-extrabold' 
                      : 'border-transparent text-gray-400 hover:text-white'
                  }`}
                >
                  Histórico ({leads.filter(l => l.status === 'ativado' || l.status === 'cancelado').length})
                </button>
              </div>

              {carregandoLeads ? (
                <div className="text-center py-8">
                  <div className="w-6 h-6 border-2 border-brand-blue border-t-transparent rounded-full animate-spin mx-auto" />
                </div>
              ) : obterLeadsExibidos().length === 0 ? (
                <p className="text-sm text-gray-500 italic py-4">Nenhuma solicitação de pré-cadastro encontrada nesta aba.</p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-brand-dark-5">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr className="bg-brand-dark-3 border-b border-brand-dark-5">
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Perfil Solicitante</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">E-mail / Contato</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">CPF / Documento</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Plano</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Data Cadastro</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider">Status</th>
                        <th className="px-3 py-3 text-xs font-black text-gray-400 uppercase tracking-wider text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-dark-5">
                      {obterLeadsExibidos().map(lead => {
                        const ehCac = lead.tipo_usuario === 'cac_individual';
                        const ehPsicologa = lead.tipo_usuario === 'psicologa';
                        const ehInstrutor = lead.tipo_usuario === 'instrutor';
                        return (
                          <tr key={lead.id} className="bg-brand-dark-4/40 hover:bg-brand-dark-4 transition-colors">
                            <td className="px-3 py-3">
                              <p className="font-bold text-white text-sm">{lead.nome}</p>
                              <span className={`inline-block mt-0.5 text-[8px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider ${
                                ehCac
                                  ? 'bg-brand-green/20 text-brand-green border border-brand-green/30'
                                  : ehPsicologa
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                    : ehInstrutor
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : 'bg-brand-blue/20 text-brand-blue-light border border-brand-blue/30'
                              }`}>
                                {ehCac ? 'CAC Individual' : ehPsicologa ? 'Psicólogo PF' : ehInstrutor ? 'Instrutor IAT' : 'Despachante'}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-xs">
                              <p className="text-white font-medium">{lead.email}</p>
                              <p className="text-gray-400 font-mono mt-0.5">{lead.contato ? formatarTelefoneExibicao(lead.contato) : 'Sem contato'}</p>
                            </td>
                            <td className="px-3 py-3 text-xs font-mono text-gray-300">
                              {lead.cpf ? formatarCpfExibicao(lead.cpf) : 'Sem CPF'}
                            </td>
                            <td className="px-3 py-3">
                              <span className="text-xs font-bold text-white bg-brand-dark-5 px-2 py-1 rounded-md border border-brand-dark-5">
                                {lead.plano}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-xs text-gray-400">
                              {lead.criado_em ? formatarData(lead.criado_em) : 'Sem data'}
                            </td>
                            <td className="px-3 py-3">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                lead.status === 'ativado' ? 'bg-brand-green/20 text-brand-green border-brand-green/30' :
                                lead.status === 'contatado' ? 'bg-brand-blue/20 text-brand-blue-light border-brand-blue/30' :
                                lead.status === 'cancelado' ? 'bg-red-500/20 text-red-400 border-red-500/30' :
                                'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
                              }`}>
                                {lead.status === 'ativado' ? 'Ativado' :
                                 lead.status === 'contatado' ? 'Contatado' :
                                 lead.status === 'cancelado' ? 'Cancelado' : 'Pendente'}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {lead.status !== 'ativado' && (
                                  <button
                                    onClick={() => abrirModalAtivacao(lead)}
                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-brand-green hover:bg-brand-green-light text-black text-[10px] font-black uppercase tracking-wider transition-colors shadow-md animate-pulse"
                                    title="Configurar liberação comercial e ativar acesso"
                                  >
                                    <CheckCircle size={12} />
                                    Ativar
                                  </button>
                                )}
                                {lead.status === 'pendente' && (
                                  <button
                                    onClick={() => handleMarcarContatado(lead.id)}
                                    className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-brand-dark-3 border border-brand-dark-5 hover:border-brand-blue text-brand-blue-light text-[10px] font-bold uppercase tracking-wider transition-colors"
                                  >
                                    Contatar
                                  </button>
                                )}
                                <button
                                  onClick={() => handleExcluirLead(lead.id)}
                                  className="p-1.5 text-gray-500 hover:text-red-400 hover:bg-brand-dark-3 rounded-xl transition-all"
                                  title="Excluir Pré-Cadastro"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ABA 5: ENVIO DE NOTIFICAÇÕES (BROADCAST) */}
          {subPainelAtivo === 'broadcast' && (
            <div className="card space-y-6 animate-fade-in">
              <div className="pb-2 border-b border-brand-dark-5">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Bell size={16} className="text-brand-blue" />
                  Central de Lançamento de Notificações (Broadcast)
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">Envie alertas em tempo real e push notifications para os dispositivos conectados à plataforma</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Lado Esquerdo: Formulário */}
                <div className="lg:col-span-7 space-y-4">
                  <form onSubmit={handleEnviarBroadcast} className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-500 uppercase font-black tracking-wider">Modo de Envio</label>
                      <div className="flex gap-6">
                        <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300 font-semibold">
                          <input 
                            type="radio"
                            name="broadcastModo"
                            checked={broadcastModo === 'todos'}
                            onChange={() => setBroadcastModo('todos')}
                            disabled={enviandoBroadcast}
                            className="rounded-full border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-4 h-4"
                          />
                          Todos os Usuários (Massa)
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300 font-semibold">
                          <input 
                            type="radio"
                            name="broadcastModo"
                            checked={broadcastModo === 'individual'}
                            onChange={() => setBroadcastModo('individual')}
                            disabled={enviandoBroadcast}
                            className="rounded-full border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-4 h-4"
                          />
                          Apenas um Usuário Específico
                        </label>
                      </div>
                    </div>

                    {broadcastModo === 'todos' ? (
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 uppercase font-black tracking-wider">Público-Alvo Destinatário</label>
                        <div className="flex gap-6">
                          <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300 font-semibold">
                            <input 
                              type="checkbox"
                              checked={enviarParaCacs}
                              onChange={e => setEnviarParaCacs(e.target.checked)}
                              disabled={enviandoBroadcast}
                              className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-4 h-4"
                            />
                            Clientes CAC Individual (B2C)
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-300 font-semibold">
                            <input 
                              type="checkbox"
                              checked={enviarParaDespachantes}
                              onChange={e => setEnviarParaDespachantes(e.target.checked)}
                              disabled={enviandoBroadcast}
                              className="rounded border-brand-dark-5 bg-brand-dark-4 text-brand-blue focus:ring-0 w-4 h-4"
                            />
                            Empresas Despachantes (B2B)
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 uppercase font-black tracking-wider">Selecionar Destinatário</label>
                        <div className="flex flex-col gap-2">
                          <input 
                            type="text"
                            placeholder="Filtrar destinatários por nome..."
                            value={buscaDestinatario}
                            onChange={e => setBuscaDestinatario(e.target.value)}
                            disabled={enviandoBroadcast}
                            className="input w-full text-xs"
                          />
                          <select
                            value={broadcastDestinatarioId}
                            onChange={e => setBroadcastDestinatarioId(e.target.value)}
                            disabled={enviandoBroadcast}
                            className="input w-full text-sm"
                          >
                            <option value="" className="bg-brand-dark-2 text-gray-500 text-xs">
                              Selecione o destinatário...
                            </option>
                            {empresas
                              .filter(emp => {
                                if (!buscaDestinatario.trim()) return true;
                                return emp.nome.toLowerCase().includes(buscaDestinatario.toLowerCase());
                              })
                              .map(emp => (
                                <option key={emp.id} value={emp.id} className="bg-brand-dark-2 text-white text-xs">
                                  {emp.tipo_conta === 'cac_individual' ? '👤 [CAC] ' : emp.tipo_conta === 'psicologa' ? '🧠 [Psicóloga PF] ' : emp.tipo_conta === 'instrutor' ? '🎯 [Instrutor IAT] ' : '🏢 [Despachante] '} {emp.nome}
                                </option>
                              ))
                            }
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase label-required font-black tracking-wider">Título da Notificação</label>
                      <input
                        type="text"
                        required
                        value={broadcastTitulo}
                        onChange={e => setBroadcastTitulo(e.target.value)}
                        disabled={enviandoBroadcast}
                        placeholder="Ex: Nova Atualização no Portal G CAC"
                        className="input w-full text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase label-required font-black tracking-wider">Mensagem / Conteúdo</label>
                      <textarea
                        required
                        value={broadcastMensagem}
                        onChange={e => setBroadcastMensagem(e.target.value)}
                        disabled={enviandoBroadcast}
                        placeholder="Escreva a mensagem que aparecerá no celular dos usuários..."
                        className="input min-h-[120px] py-3 resize-none text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase font-black tracking-wider">Link de Destino (Opcional)</label>
                      <input
                        type="text"
                        value={broadcastLink}
                        onChange={e => setBroadcastLink(e.target.value)}
                        disabled={enviandoBroadcast}
                        placeholder="Ex: /clientes ou /config"
                        className="input w-full text-sm"
                      />
                      <p className="text-[10px] text-gray-500 mt-1 uppercase font-bold tracking-wider">Ao clicar na notificação, o usuário será direcionado para este caminho interno no sistema</p>
                    </div>

                    {enviandoBroadcast && (
                      <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-2xl p-4 space-y-2">
                        <div className="flex justify-between items-center text-xs text-white font-bold uppercase tracking-wider">
                          <span className="flex items-center gap-2">
                            <span className="w-3 h-3 border-2 border-brand-blue border-t-transparent rounded-full animate-spin" />
                            Disparando notificações...
                          </span>
                          <span>{progressoBroadcast.atual} / {progressoBroadcast.total}</span>
                        </div>
                        <div className="w-full bg-brand-dark-5 rounded-full h-1.5 overflow-hidden">
                          <div 
                            className="bg-brand-blue h-1.5 rounded-full transition-all duration-300"
                            style={{ width: `${(progressoBroadcast.atual / (progressoBroadcast.total || 1)) * 100}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={enviandoBroadcast}
                        className="btn-primary w-full sm:w-auto px-6 h-11 flex items-center justify-center gap-2 font-bold uppercase tracking-wider text-xs"
                      >
                        <Bell size={14} />
                        {enviandoBroadcast ? 'Enviando Mensagens...' : 'Disparar Notificações em Massa'}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Lado Direito: Assistente Gemini */}
                <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-brand-dark-5 pt-6 lg:pt-0 lg:pl-6 flex flex-col min-h-[450px]">
                  <div className="flex items-center justify-between pb-3 border-b border-brand-dark-5/50 mb-4">
                    <div className="flex items-center gap-2">
                      <Sparkles size={16} className="text-brand-blue-light animate-pulse" />
                      <h4 className="text-xs font-bold text-white uppercase tracking-wider">Pergunte ao Gemini</h4>
                    </div>
                    <div className="flex items-center gap-3">
                      {chatMessages.length > 1 && (
                        <button
                          onClick={() => {
                            setChatMessages([
                              { role: 'model', text: 'Olá! Sou o assistente inteligente do Portal G CAC. Posso ajudar você a criar títulos impactantes, redigir o conteúdo das notificações ou sugerir formatações. O que gostaria de enviar hoje?' }
                            ]);
                            mostrar('sucesso', 'Chat reiniciado!');
                          }}
                          type="button"
                          className="text-[9px] text-brand-blue-light hover:text-white font-bold uppercase tracking-wider transition-colors"
                        >
                          Limpar Chat
                        </button>
                      )}
                      {geminiApiKey && (
                        <button 
                          onClick={removerApiKey}
                          type="button"
                          className="text-[9px] text-gray-500 hover:text-red-400 font-bold uppercase tracking-wider transition-colors"
                          title="Remover Chave de API"
                        >
                          Desconectar
                        </button>
                      )}
                    </div>
                  </div>

                  {!geminiApiKey ? (
                    <div className="flex-1 flex flex-col justify-center items-center text-center p-4 bg-brand-dark-3/30 border border-dashed border-brand-dark-5 rounded-2xl space-y-3">
                      <Sparkles size={32} className="text-brand-blue-light opacity-50" />
                      <div>
                        <p className="text-xs font-bold text-white uppercase">Chave de API do Gemini</p>
                        <p className="text-[10px] text-gray-400 mt-1 max-w-[280px]">
                          Para usar o assistente de IA, insira sua chave do Gemini. Você pode obter uma chave gratuita no <a href="https://aistudio.google.com/" target="_blank" rel="noopener noreferrer" className="text-brand-blue-light underline hover:text-white transition-colors">Google AI Studio</a>.
                        </p>
                      </div>
                      <form onSubmit={salvarApiKey} className="w-full max-w-[280px] flex gap-2 mt-2">
                        <input 
                          type="password"
                          placeholder="Cole sua API Key aqui..."
                          value={tempKey}
                          onChange={e => setTempKey(e.target.value)}
                          className="input flex-1 text-xs py-1.5"
                          required
                        />
                        <button type="submit" className="btn-primary px-3 text-xs h-8">
                          Salvar
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col h-full space-y-4 justify-between">
                      {/* Chat Messages */}
                      <div className="flex-1 overflow-y-auto max-h-[500px] space-y-3 p-3 rounded-2xl bg-brand-dark-3/50 border border-brand-dark-5 scrollbar-thin scrollbar-thumb-brand-dark-5 scrollbar-track-transparent flex flex-col">
                        {chatMessages.map((msg, idx) => (
                          <div 
                            key={idx}
                            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} w-full`}
                          >
                            <div className={`p-2.5 rounded-2xl text-xs leading-relaxed ${
                              msg.role === 'user' 
                                ? 'bg-brand-blue/15 border border-brand-blue/20 text-white rounded-tr-none max-w-[85%]' 
                                : 'bg-brand-dark-4 border border-brand-dark-5 text-gray-200 rounded-tl-none max-w-[85%]'
                            }`}>
                              <p className="whitespace-pre-line">{msg.text}</p>
                              
                              {msg.role === 'model' && idx > 0 && (() => {
                                const parsed = parseGeminiResponse(msg.text);
                                if (parsed.titulo || parsed.mensagem) {
                                  return (
                                    <div className="mt-3 pt-2.5 border-t border-brand-dark-5/50 space-y-2">
                                      <span className="text-[9px] font-bold text-brand-blue-light uppercase tracking-wider block">Sugestão Detectada:</span>
                                      
                                      <div className="bg-brand-dark-3/50 p-2.5 rounded-lg border border-brand-dark-5/50 text-[11px] space-y-1.5">
                                        {parsed.titulo && (
                                          <div>
                                            <span className="text-[8px] font-bold text-gray-400 uppercase tracking-wider block">Título:</span>
                                            <span className="text-white font-medium">{parsed.titulo}</span>
                                          </div>
                                        )}
                                        {parsed.mensagem && (
                                          <div className={parsed.titulo ? "pt-1 border-t border-brand-dark-5/30" : ""}>
                                            <span className="text-[8px] font-bold text-gray-400 uppercase tracking-wider block">Mensagem:</span>
                                            <span className="text-white whitespace-pre-line leading-relaxed">{parsed.mensagem}</span>
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex gap-1.5 flex-wrap">
                                        {parsed.titulo && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setBroadcastTitulo(parsed.titulo);
                                              mostrar('sucesso', 'Título aplicado!');
                                            }}
                                            className="text-[9px] bg-brand-dark-3 hover:bg-brand-blue/20 border border-brand-dark-5 hover:border-brand-blue text-brand-blue-light hover:text-white px-2 py-1 rounded transition-all font-bold uppercase tracking-wider"
                                          >
                                            Aplicar Título
                                          </button>
                                        )}
                                        {parsed.mensagem && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setBroadcastMensagem(parsed.mensagem);
                                              mostrar('sucesso', 'Mensagem aplicada!');
                                            }}
                                            className="text-[9px] bg-brand-dark-3 hover:bg-brand-blue/20 border border-brand-dark-5 hover:border-brand-blue text-brand-blue-light hover:text-white px-2 py-1 rounded transition-all font-bold uppercase tracking-wider"
                                          >
                                            Aplicar Mensagem
                                          </button>
                                        )}
                                        {parsed.titulo && parsed.mensagem && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setBroadcastTitulo(parsed.titulo);
                                              setBroadcastMensagem(parsed.mensagem);
                                              mostrar('sucesso', 'Título e Mensagem aplicados!');
                                            }}
                                            className="text-[9px] bg-brand-blue hover:bg-brand-blue-light text-white px-2 py-1 rounded transition-all font-bold uppercase tracking-wider"
                                          >
                                            Aplicar Ambos
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                }
                                
                                // Fallback buttons for non-structured model responses
                                return (
                                  <div className="mt-2.5 pt-2 border-t border-brand-dark-5 flex gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const text = msg.text.replace(/["']/g, '').trim();
                                        setBroadcastTitulo(text.substring(0, 50));
                                        mostrar('sucesso', 'Texto aplicado ao Título!');
                                      }}
                                      className="text-[9px] bg-brand-dark-3 hover:bg-brand-blue/20 border border-brand-dark-5 hover:border-brand-blue text-brand-blue-light hover:text-white px-2 py-1 rounded transition-all font-bold uppercase tracking-wider"
                                    >
                                      Usar como Título
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setBroadcastMensagem(msg.text.trim());
                                        mostrar('sucesso', 'Texto aplicado à Mensagem!');
                                      }}
                                      className="text-[9px] bg-brand-dark-3 hover:bg-brand-blue/20 border border-brand-dark-5 hover:border-brand-blue text-brand-blue-light hover:text-white px-2 py-1 rounded transition-all font-bold uppercase tracking-wider"
                                    >
                                      Usar como Mensagem
                                    </button>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        ))}
                        {carregandoGemini && (
                          <div className="flex items-center gap-2 text-xs text-gray-500 italic p-2.5">
                            <span className="w-3.5 h-3.5 border-2 border-brand-blue-light border-t-transparent rounded-full animate-spin shrink-0" />
                            Gemini está pensando...
                          </div>
                        )}
                      </div>

                      {/* Prompts Rápidos */}
                      {chatMessages.length === 1 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Sugestões de Prompts</p>
                          <div className="flex flex-wrap gap-1.5">
                            {PROMPTS_RAPIDOS.map((p, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => handleEnviarMensagemGemini(p.prompt)}
                                disabled={carregandoGemini}
                                className="text-[9px] font-bold bg-brand-dark-3 hover:bg-brand-dark-4 border border-brand-dark-5 hover:border-gray-600 text-gray-300 px-2 py-1 rounded-xl transition-all uppercase tracking-wide"
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Chat Input */}
                      <div className="flex gap-2">
                        <input 
                          type="text"
                          value={geminiInput}
                          onChange={e => setGeminiInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleEnviarMensagemGemini();
                            }
                          }}
                          disabled={carregandoGemini}
                          placeholder="Pergunte ou peça sugestões ao Gemini..."
                          className="input flex-1 text-xs py-2"
                        />
                        <button
                          type="button"
                          onClick={() => handleEnviarMensagemGemini()}
                          disabled={carregandoGemini || !geminiInput.trim()}
                          className="btn-primary px-3 text-xs h-9 flex items-center justify-center shrink-0"
                        >
                          Enviar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Seção de Histórico de Envios */}
              <div className="pt-6 border-t border-brand-dark-5 space-y-4">
                <div className="pb-2">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">Histórico de Notificações Enviadas</h4>
                  <p className="text-[10px] text-gray-500 mt-0.5">Veja abaixo os últimos envios efetuados pelo sistema, incluindo status de leitura dos destinatários</p>
                </div>

                {carregandoHistoricoEnvios ? (
                  <div className="flex justify-center py-6">
                    <span className="w-5 h-5 border-2 border-brand-blue border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : historicoEnvios.length === 0 ? (
                  <p className="text-xs text-gray-500 italic py-6 text-center bg-brand-dark-2/20 rounded-2xl border border-dashed border-brand-dark-5">
                    Nenhuma notificação enviada encontrada.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-brand-dark-5 bg-brand-dark-3/20">
                    <table className="w-full text-left border-collapse min-w-[750px] text-xs text-gray-300">
                      <thead>
                        <tr className="bg-brand-dark-3 border-b border-brand-dark-5">
                          <th className="p-3 font-black text-gray-400 uppercase tracking-wider">Data / Hora Envio</th>
                          <th className="p-3 font-black text-gray-400 uppercase tracking-wider">Destinatário</th>
                          <th className="p-3 font-black text-gray-400 uppercase tracking-wider">Título</th>
                          <th className="p-3 font-black text-gray-400 uppercase tracking-wider">Conteúdo</th>
                          <th className="p-3 font-black text-gray-400 uppercase tracking-wider">Destino (Link)</th>
                          <th className="p-3 font-black text-gray-400 uppercase tracking-wider">Status Recebimento</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historicoEnvios.map((h) => {
                          const emp = Array.isArray(h.empresas) ? h.empresas[0] : h.empresas;
                          const destinoNome = emp 
                            ? `${emp.tipo_conta === 'cac_individual' ? '👤 [CAC] ' : emp.tipo_conta === 'psicologa' ? '🧠 [Psicóloga PF] ' : emp.tipo_conta === 'instrutor' ? '🎯 [Instrutor IAT] ' : '🏢 [Despachante] '} ${emp.nome}`
                            : 'Desconhecido';
                          
                          const dataEnvio = new Date(h.criado_em);
                          const dataFormatada = dataEnvio.toLocaleDateString('pt-BR');
                          const horaFormatada = dataEnvio.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

                          return (
                            <tr 
                              key={h.id} 
                              onClick={() => setNotificacaoDetalhes(h)}
                              className="border-b border-brand-dark-5 last:border-0 hover:bg-white/10 cursor-pointer transition-colors"
                              title="Clique para ver os detalhes completos desta notificação"
                            >
                              <td className="p-3 font-semibold whitespace-nowrap">
                                <div>{dataFormatada}</div>
                                <div className="text-[10px] text-gray-500 font-bold mt-0.5">{horaFormatada}</div>
                              </td>
                              <td className="p-3 font-bold text-white max-w-[150px] truncate" title={destinoNome}>
                                {destinoNome}
                              </td>
                              <td className="p-3 font-semibold text-gray-200 max-w-[150px] truncate" title={h.titulo}>
                                {h.titulo}
                              </td>
                              <td className="p-3 text-gray-400 max-w-[250px] truncate" title={h.mensagem}>
                                {h.mensagem}
                              </td>
                              <td className="p-3 text-gray-500 font-mono text-[10px] whitespace-nowrap">
                                {h.link || '—'}
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[9px] font-bold uppercase tracking-wider border ${
                                  h.lida 
                                    ? 'bg-brand-green/20 text-brand-green border-brand-green/30' 
                                    : 'bg-orange-500/20 text-orange-400 border-orange-500/30'
                                }`}>
                                  <div className={`w-1.5 h-1.5 rounded-full ${h.lida ? 'bg-brand-green' : 'bg-orange-400'}`} />
                                  {h.lida ? 'Lida / Recebida' : 'Enviada (Não Lida)'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ABA 8: SITE PORTAL G CAC */}
          {subPainelAtivo === 'site' && (
            <div className="card space-y-6 animate-fade-in">
              <div className="pb-2 border-b border-brand-dark-5">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Settings2 size={16} className="text-brand-blue" />
                  SITE PORTAL G CAC - Gerenciamento de Conteúdo
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">Gerencie os blocos, textos, imagens, planos e vídeos exibidos na página inicial pública do Portal GCAC</p>
              </div>
              <EditorSitePortal />
            </div>
          )}

          {/* ABA 6: CHAMADOS DO SITE */}
          {subPainelAtivo === 'chamados' && (
            <div className="card space-y-6 animate-fade-in">
              <div className="pb-2 border-b border-brand-dark-5">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <MessageSquare size={16} className="text-brand-blue" />
                  CHAMADOS E LEADS DO SITE
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">Gerencie as solicitações de serviço de despachante enviadas pelos clientes no site e converta-as em clientes cadastrados</p>
              </div>
              <PainelChamadosSite />
            </div>
          )}

          {/* ABA 11: SÓCIOS DO PORTAL G CAC */}
          {subPainelAtivo === 'socios' && (
            <div className="animate-fade-in">
              <GestaoSociosPortal />
            </div>
          )}

          {/* ABA 12: RELATÓRIOS E INTELIGÊNCIA EXECUTIVA (BI) */}
          {subPainelAtivo === 'relatorios' && (
            <div className="animate-fade-in">
              <PainelRelatoriosPortal />
            </div>
          )}

          {/* ABA 13: CENTRAL DE INTELIGÊNCIA REGULATÓRIA & DECRETOS */}
          {subPainelAtivo === 'regulatorio' && (
            <div className="animate-fade-in">
              <PainelAlertasRegulatorios />
            </div>
          )}
        </div>
      )}

      {/* ──────────────── CO-ADMIN (TENANT ADMIN) PANEL ──────────────── */}
      {!isMasterAdmin && (
        <div className="card space-y-4 animate-fade-in">
          <div className="flex items-center justify-between pb-2 border-b border-brand-dark-5">
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Shield size={16} className="text-brand-blue" />
                Painel de Controle de Usuários
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">Gerencie os colaboradores autorizados a acessar as informações da sua empresa</p>
            </div>
            <button 
              onClick={() => handleAbrirModal()} 
              className="btn-primary btn-sm px-3 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider"
            >
              <UserPlus size={13} /> Adicionar Colaborador
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={buscaUsuario}
              onChange={e => setBuscaUsuario(e.target.value)}
              placeholder="Buscar colaborador por nome, e-mail ou CPF..."
              className="input w-full text-xs"
            />
          </div>

          {getUsuariosExibidos().length === 0 ? (
            <p className="text-sm text-gray-500 italic text-center py-8">Nenhum colaborador cadastrado para esta empresa.</p>
          ) : (
            <div className="space-y-2.5">
              {getUsuariosExibidos().map(u => (
                <div
                  key={u.id}
                  className="rounded-xl border border-brand-dark-5 bg-brand-dark-4/50 hover:bg-brand-dark-4 p-3.5 transition-colors flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-white text-sm break-words">{u.nome}</p>
                        {u.role === 'admin' ? (
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider bg-purple-500/10 text-purple-400 border border-purple-500/20">
                            Admin
                          </span>
                        ) : (u.permissoes?.includes('modulo_contabilidade') || u.permissoes?.includes('contabilidade')) ? (
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
                            <Calculator size={10} /> Contabilidade
                          </span>
                        ) : (
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider bg-brand-blue/10 text-brand-blue-light border border-brand-blue/20">
                            Colaborador
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 font-mono mt-0.5 break-all">{u.email}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleStatus(u)}
                      className="shrink-0 flex items-center gap-1 text-[10px] font-black uppercase transition-all px-2.5 py-1 rounded-lg bg-brand-dark-3 border border-brand-dark-5 hover:border-gray-600"
                    >
                      <span className={u.ativo ? 'text-brand-green' : 'text-red-400'}>
                        {u.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-brand-dark-5/70">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-300">
                      <span>
                        <span className="text-[10px] uppercase text-gray-500 font-bold mr-1">CPF:</span>
                        {u.cpf ? <span className="font-mono">{u.cpf}</span> : <span className="text-gray-500 italic">Não informado</span>}
                      </span>
                      {u.contato && (
                        <span>
                          <span className="text-[10px] uppercase text-gray-500 font-bold mr-1">Tel:</span>
                          <span>{u.contato}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => abrirModalManualUsuario(u)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/25 rounded-lg transition-all"
                        title="Gerar Manual de Instruções em PDF (IA)"
                      >
                        <BookOpen size={12} /> Manual PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setValeColaboradorAlvo({
                          id: u.id,
                          nome: u.nome,
                          email: u.email,
                          cpf: u.cpf || undefined
                        })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 rounded-lg transition-all"
                        title="Emitir Vale / Adiantamento para este colaborador"
                      >
                        <DollarSign size={12} /> Vale
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAbrirModal(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-300 hover:text-white bg-brand-dark-3 hover:bg-brand-dark-2 border border-brand-dark-5 rounded-lg transition-all"
                        title="Editar Acessos"
                      >
                        <Edit2 size={12} /> Editar
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ──────────────── MODAL CADASTRO/EDIÇÃO DE USUÁRIO ──────────────── */}
      {modalAberto && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-scale-in">
            <div className="bg-brand-dark-2 px-6 py-4 border-b border-brand-dark-5 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <Shield size={18} className="text-brand-blue" />
                {editando ? 'Editar Usuário' : 'Novo Usuário Autorizado'}
              </h3>
              <button onClick={() => setModalAberto(false)} className="text-gray-500 hover:text-white">
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleSalvar} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">Nome Completo</label>
                  <input
                    type="text"
                    required
                    value={formData.nome}
                    onChange={e => setFormData({ ...formData, nome: e.target.value })}
                    className="input w-full text-sm"
                    placeholder="Ex: João Silva"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">E-mail (Google)</label>
                  <input
                    type="email"
                    required
                    disabled={!!editando && editando.email === 'gui.gomesassis@gmail.com'}
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="input w-full text-sm"
                    placeholder="email@gmail.com"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">CPF</label>
                  <input
                    type="text"
                    value={formData.cpf}
                    onChange={e => setFormData({ ...formData, cpf: e.target.value })}
                    className="input w-full text-sm"
                    placeholder="000.000.000-00"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">Contato</label>
                  <input
                    type="text"
                    value={formData.contato}
                    onChange={e => setFormData({ ...formData, contato: e.target.value })}
                    className="input w-full text-sm"
                    placeholder="(00) 00000-0000"
                  />
                </div>
              </div>

              {/* Se for Master Admin e não houver empresa selecionada, nem for aba interna/CAC, exibe dropdown de Empresa */}
              {isMasterAdmin && !empresaGerenciada && subPainelAtivo === 'empresas' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase">Empresa (Tenant)</label>
                  <select
                    value={formData.empresa_id}
                    onChange={e => {
                      const novoEmpId = e.target.value;
                      const empSel = empresas.find(emp => emp.id === novoEmpId);
                      setFormData(prev => ({
                        ...prev,
                        empresa_id: novoEmpId,
                        ...(!editando ? { permissoes: obterPermissoesPadraoPorTipoConta(empSel?.tipo_conta) } : {}),
                      }));
                    }}
                    className="input w-full text-sm"
                  >
                    {empresasB2BGestao.map(emp => (
                      <option key={emp.id} value={emp.id} className="bg-brand-dark-2 text-white text-xs">
                        {emp.nome}{emp.id === EMPRESA_CASA_ID ? ' (Cliente Interno • Casa)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(() => {
                const tipoContaModal = obterTipoContaAlvoModal();
                const isPerfilEnxutoModal = tipoContaModal === 'psicologa' || tipoContaModal === 'instrutor';
                const modulosModal = getModulosDisponiveis();
                const recursosModal = getRecursosDisponiveis();

                return (
                  <>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-bold text-gray-500 uppercase">Perfil / Nível de Acesso</label>
                  <span className="text-[11px] text-gray-400 font-medium">
                    {tipoContaModal === 'psicologa'
                      ? 'Perfil Psicóloga Credenciada PF'
                      : tipoContaModal === 'instrutor'
                        ? 'Perfil Instrutor de Tiro (IAT)'
                        : 'Selecione o perfil base ou personalize os módulos abaixo'}
                  </span>
                </div>
                <div className={`grid grid-cols-1 ${isPerfilEnxutoModal ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                  {/* Perfil 1: Colaborador Operacional */}
                  <label className="cursor-pointer group">
                    <input
                      type="radio"
                      className="hidden"
                      checked={formData.role === 'colaborador' && (isPerfilEnxutoModal || (!formData.permissoes.includes('modulo_contabilidade') && !formData.permissoes.includes('contabilidade')))}
                      onChange={() => {
                        const basePerfil = obterPermissoesPadraoPorTipoConta(tipoContaModal);
                        const novasPerms = isPerfilEnxutoModal
                          ? Array.from(new Set([...formData.permissoes.filter(p => modulosModal.some(m => m.slug === p) || recursosModal.some(r => r.key === p) || p === 'excluir_registros'), ...basePerfil]))
                          : Array.from(new Set([
                              ...formData.permissoes.filter(p => p !== 'modulo_contabilidade' && p !== 'contabilidade'),
                              'ordens'
                            ]));
                        setFormData({ ...formData, role: 'colaborador', permissoes: novasPerms });
                      }}
                    />
                    <div className={`p-3 rounded-xl border-2 transition-all flex flex-col items-center gap-1 text-center ${
                      formData.role === 'colaborador' && (isPerfilEnxutoModal || (!formData.permissoes.includes('modulo_contabilidade') && !formData.permissoes.includes('contabilidade')))
                        ? 'border-brand-blue bg-brand-blue/10 shadow-sm'
                        : 'border-brand-dark-5 bg-brand-dark-4 hover:border-gray-700'
                    }`}>
                      <User size={18} className={formData.role === 'colaborador' && (isPerfilEnxutoModal || (!formData.permissoes.includes('modulo_contabilidade') && !formData.permissoes.includes('contabilidade'))) ? 'text-brand-blue' : 'text-gray-500'} />
                      <span className={`text-[10px] font-black uppercase ${formData.role === 'colaborador' && (isPerfilEnxutoModal || (!formData.permissoes.includes('modulo_contabilidade') && !formData.permissoes.includes('contabilidade'))) ? 'text-white' : 'text-gray-400'}`}>Colaborador</span>
                      <span className="text-[9px] text-gray-500">
                        {isPerfilEnxutoModal ? 'Recepção / Apoio' : 'Operação diária'}
                      </span>
                    </div>
                  </label>

                  {/* Perfil 2: Contabilidade / Contador (apenas Despachante/Empresa) */}
                  {!isPerfilEnxutoModal && (
                  <label className="cursor-pointer group">
                    <input
                      type="radio"
                      className="hidden"
                      checked={formData.role === 'colaborador' && (formData.permissoes.includes('modulo_contabilidade') || formData.permissoes.includes('contabilidade'))}
                      onChange={() => {
                        const baseContador = ['contabilidade', 'modulo_contabilidade', 'financeiro', 'fin_exportacao', 'recibos', 'relatorios'];
                        const unificadas = Array.from(new Set([...formData.permissoes, ...baseContador]));
                        setFormData({ ...formData, role: 'colaborador', permissoes: unificadas });
                      }}
                    />
                    <div className={`p-3 rounded-xl border-2 transition-all flex flex-col items-center gap-1 text-center ${
                      formData.role === 'colaborador' && (formData.permissoes.includes('modulo_contabilidade') || formData.permissoes.includes('contabilidade'))
                        ? 'border-emerald-500 bg-emerald-500/10 shadow-sm'
                        : 'border-brand-dark-5 bg-brand-dark-4 hover:border-gray-700'
                    }`}>
                      <Calculator size={18} className={formData.role === 'colaborador' && (formData.permissoes.includes('modulo_contabilidade') || formData.permissoes.includes('contabilidade')) ? 'text-emerald-400' : 'text-gray-500'} />
                      <span className={`text-[10px] font-black uppercase ${formData.role === 'colaborador' && (formData.permissoes.includes('modulo_contabilidade') || formData.permissoes.includes('contabilidade')) ? 'text-emerald-300' : 'text-gray-400'}`}>Contabilidade</span>
                      <span className="text-[9px] text-gray-500">Acesso contábil/fiscal</span>
                    </div>
                  </label>
                  )}

                  {/* Perfil 3: Administrador */}
                  <label className="cursor-pointer group">
                    <input
                      type="radio"
                      className="hidden"
                      checked={formData.role === 'admin'}
                      onChange={() => setFormData({ ...formData, role: 'admin' })}
                    />
                    <div className={`p-3 rounded-xl border-2 transition-all flex flex-col items-center gap-1 text-center ${
                      formData.role === 'admin' ? 'border-purple-500 bg-purple-500/10 shadow-sm' : 'border-brand-dark-5 bg-brand-dark-4 hover:border-gray-700'
                    }`}>
                      <Shield size={18} className={formData.role === 'admin' ? 'text-purple-400' : 'text-gray-500'} />
                      <span className={`text-[10px] font-black uppercase ${formData.role === 'admin' ? 'text-white' : 'text-gray-400'}`}>Administrador</span>
                      <span className="text-[9px] text-gray-500">
                        {tipoContaModal === 'psicologa'
                          ? 'Acesso total da clínica'
                          : tipoContaModal === 'instrutor'
                            ? 'Acesso total do instrutor'
                            : 'Acesso irrestrito'}
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 uppercase block mb-3">Módulos Permitidos</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {modulosModal.map(m => (
                    <button
                      key={m.slug}
                      type="button"
                      onClick={() => togglePermissao(m.slug)}
                      className={`flex items-center justify-between p-2.5 rounded-lg border text-sm transition-all ${
                        formData.permissoes.includes(m.slug)
                          ? 'bg-brand-blue/10 border-brand-blue/30 text-white font-bold'
                          : 'bg-brand-dark-4 border-brand-dark-5 text-gray-500 hover:border-gray-700'
                      }`}
                    >
                      {m.label}
                      {formData.permissoes.includes(m.slug) ? <CheckCircle size={14} className="text-brand-green" /> : <div className="w-3.5 h-3.5 rounded-full border border-gray-700" />}
                    </button>
                  ))}
                </div>
              </div>

              {formData.role === 'colaborador' && (
                <div className="space-y-2 border-t border-brand-dark-5 pt-3">
                  <label className="text-xs font-bold text-gray-500 uppercase block mb-2">Permissões Especiais</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {!isPerfilEnxutoModal && (
                      <button
                        type="button"
                        onClick={() => togglePermissao('fat_geral')}
                        className={`flex items-center justify-between p-2.5 rounded-lg border text-sm transition-all ${
                          formData.permissoes.includes('fat_geral')
                            ? 'bg-brand-blue/10 border-brand-blue/30 text-white font-bold'
                            : 'bg-brand-dark-4 border-brand-dark-5 text-gray-500 hover:border-gray-700'
                        }`}
                      >
                        Ver Faturamento Geral
                        {formData.permissoes.includes('fat_geral') ? <CheckCircle size={14} className="text-brand-green" /> : <div className="w-3.5 h-3.5 rounded-full border border-gray-700" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => togglePermissao('excluir_registros')}
                      className={`${isPerfilEnxutoModal ? 'sm:col-span-2' : ''} flex items-center justify-between p-2.5 rounded-lg border text-sm transition-all ${
                        formData.permissoes.includes('excluir_registros')
                          ? 'bg-brand-blue/10 border-brand-blue/30 text-white font-bold'
                          : 'bg-brand-dark-4 border-brand-dark-5 text-gray-500 hover:border-gray-700'
                      }`}
                    >
                      {tipoContaModal === 'psicologa'
                        ? 'Excluir Registros (Agendamentos / Financeiro)'
                        : tipoContaModal === 'instrutor'
                          ? 'Excluir Registros (Agendamentos / Cursos / Financeiro)'
                          : 'Excluir Registros (OS/Fin/etc.)'}
                      {formData.permissoes.includes('excluir_registros') ? <CheckCircle size={14} className="text-brand-green" /> : <div className="w-3.5 h-3.5 rounded-full border border-gray-700" />}
                    </button>
                    {!isPerfilEnxutoModal && (
                      <button
                        type="button"
                        onClick={() => togglePermissao('fin_gestao_colaboradores')}
                        className={`sm:col-span-2 flex items-center justify-between p-2.5 rounded-lg border text-sm transition-all ${
                          formData.permissoes.includes('fin_gestao_colaboradores')
                            ? 'bg-brand-green/15 border-brand-green/40 text-brand-green font-bold'
                            : 'bg-brand-dark-4 border-brand-dark-5 text-gray-500 hover:border-gray-700'
                        }`}
                      >
                        Gerir Ponto, Cargas Horárias e Pagamentos de Colaboradores (NF)
                        {formData.permissoes.includes('fin_gestao_colaboradores') ? <CheckCircle size={14} className="text-brand-green" /> : <div className="w-3.5 h-3.5 rounded-full border border-gray-700" />}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2 border-t border-brand-dark-5 pt-3">
                <label className="text-xs font-bold text-gray-500 uppercase block mb-1">
                  Ferramentas / Recursos Liberados
                </label>
                <div className="flex flex-col gap-2 max-h-[200px] overflow-y-auto pr-1 custom-scrollbar">
                  {recursosModal.map(rec => {
                    const ativo = formData.permissoes.includes(rec.key);
                    return (
                      <button
                        key={rec.key}
                        type="button"
                        onClick={() => {
                          const novasPermissoes = ativo
                            ? formData.permissoes.filter(p => p !== rec.key)
                            : [...formData.permissoes, rec.key];
                          setFormData({
                            ...formData,
                            permissoes: novasPermissoes
                          });
                        }}
                        className={`flex items-center justify-between p-2.5 rounded-lg border text-xs transition-all text-left ${
                          ativo
                            ? 'bg-brand-blue/10 border-brand-blue/30 text-white font-bold'
                            : 'bg-brand-dark-4 border-brand-dark-5 text-gray-400 hover:border-gray-700'
                        }`}
                      >
                        <span className="break-words pr-4">{rec.label}</span>
                        {ativo ? (
                          <CheckCircle size={14} className="text-brand-green shrink-0 ml-1" />
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border border-gray-700 shrink-0 ml-1" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
                  </>
                );
              })()}

              <div className="pt-4 flex gap-3 border-t border-brand-dark-5">
                <button
                  type="button"
                  onClick={() => setModalAberto(false)}
                  className="btn-ghost flex-1 justify-center py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary flex-1 justify-center py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  {editando ? 'Salvar Alterações' : 'Cadastrar Usuário'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Detalhes de Faturamento CAC (B2C) */}
      {selectedCacDetails && (() => {
        const { e, cacUser, despachantesNomes, ultimoPagamento, lead } = selectedCacDetails;
        
        const obterPrecoEstilizado = () => {
          if (e.is_gratis) return 'Isento';
          if (e.valor_assinatura_personalizado != null) return `R$ ${parseFloat(e.valor_assinatura_personalizado).toFixed(2)}`;
          if (e.plano === '.22LR') return 'R$ 30,00';
          if (e.plano === '.357mag') return 'R$ 50,00';
          if (e.plano === '.308win') return 'R$ 100,00';
          return 'R$ 30,00';
        };

        const obterFrequenciaLabel = () => {
          if (e.frequencia_pagamento === 'semestral') return 'Semestral';
          if (e.frequencia_pagamento === 'anual') return 'Anual';
          return 'Mensal';
        };

        const obterStatusBadge = () => {
          const hoje = new Date();
          hoje.setHours(0,0,0,0);
          const dataVenc = e.data_vencimento ? new Date(e.data_vencimento + 'T00:00:00') : null;
          const ehExpirado = dataVenc && dataVenc < hoje && !e.is_gratis;
          
          if (e.is_gratis) {
            return <span className="px-2.5 py-1 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 font-bold text-xs uppercase tracking-wider">Isento</span>;
          }
          if (e.plano_status === 'suspenso') {
            return <span className="px-2.5 py-1 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-bold text-xs uppercase tracking-wider">Suspenso</span>;
          }
          if (ehExpirado) {
            return <span className="px-2.5 py-1 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-bold text-xs uppercase tracking-wider">Atrasado</span>;
          }
          return <span className="px-2.5 py-1 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 font-bold text-xs uppercase tracking-wider">Em dia</span>;
        };

        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm border border-brand-dark-5">
            <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl animate-scale-in">
              <div className="bg-brand-dark-2 px-6 py-4 border-b border-brand-dark-5 flex items-center justify-between">
                <h3 className="font-bold text-white flex items-center gap-2 text-base">
                  <User size={18} className="text-brand-blue" />
                  Informações de Faturamento: {cacUser?.nome || e.nome.replace('CAC - ', '')}
                </h3>
                <button onClick={() => setSelectedCacDetails(null)} className="text-gray-500 hover:text-white">
                  <XCircle size={20} />
                </button>
              </div>

              <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
                
                {/* 1. Status Geral */}
                <div className="flex items-center justify-between bg-brand-dark-4 p-4 rounded-xl border border-brand-dark-5">
                  <div>
                    <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">Situação Atual da Conta</span>
                    <div className="mt-1 flex items-center gap-2">
                      {obterStatusBadge()}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">Plano Contratado</span>
                    <p className="text-sm font-black text-white mt-0.5">
                      <span className="bg-brand-blue/15 text-brand-blue-light border border-brand-blue/20 text-[11px] font-bold px-2 py-0.5 rounded mr-1">
                        {e.plano || '.22LR'}
                      </span>
                      ({obterFrequenciaLabel()})
                    </p>
                  </div>
                </div>

                {/* 2. Informações Cadastrais */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-brand-blue-light uppercase tracking-wider border-b border-brand-dark-5 pb-1">
                    Dados Cadastrais do Cliente
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-gray-500">Nome:</span>
                      <p className="font-bold text-white mt-0.5">{cacUser?.nome || e.nome}</p>
                    </div>
                    <div>
                      <span className="text-gray-500">CPF:</span>
                      <p className="font-bold text-white mt-0.5 font-mono">{cacUser?.cpf || 'Não cadastrado'}</p>
                    </div>
                    <div>
                      <span className="text-gray-500">E-mail:</span>
                      <p className="font-bold text-white mt-0.5 select-all">{cacUser?.email || 'Não cadastrado'}</p>
                    </div>
                    <div>
                      <span className="text-gray-500">Contato:</span>
                      <p className="font-bold text-white mt-0.5 font-mono">{cacUser?.contato || 'Não cadastrado'}</p>
                    </div>
                  </div>
                </div>

                {/* 3. Vínculo despachante */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-brand-blue-light uppercase tracking-wider border-b border-brand-dark-5 pb-1">
                    Vínculos com Despachantes
                  </h4>
                  <div className="text-xs">
                    <span className="text-gray-500">Despachante Parceiro:</span>
                    <p className="font-bold text-white mt-0.5">{despachantesNomes}</p>
                  </div>
                </div>

                {/* 4. Valores & Prazos */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-brand-dark-5 pb-1">
                    <h4 className="text-xs font-bold text-brand-blue-light uppercase tracking-wider">
                      Informações de Cobrança & Prazos
                    </h4>
                    {editandoCobranca ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={handleSalvarCobranca}
                          className="px-2 py-1 rounded-xl bg-brand-green hover:bg-brand-green/80 text-black text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 shadow-sm"
                        >
                          <CheckCircle size={10} />
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditandoCobranca(false)}
                          className="px-2 py-1 rounded-xl bg-brand-dark-5 hover:bg-brand-dark-4 text-gray-300 text-[10px] font-bold uppercase tracking-wider transition-colors"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditandoCobranca(true)}
                        className="px-2 py-1 rounded-xl bg-brand-blue/20 hover:bg-brand-blue/35 text-brand-blue-light text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center gap-1 border border-brand-blue/20"
                      >
                        <Edit2 size={10} />
                        Editar Cobrança
                      </button>
                    )}
                  </div>

                  {editandoCobranca ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-brand-dark-4 p-4 rounded-xl border border-brand-dark-5 animate-fade-in">
                      {/* Plano */}
                      <div className="space-y-1">
                        <label className="text-gray-500 font-bold uppercase text-[9px] block">Plano</label>
                        <select
                          value={editPlano}
                          onChange={e => setEditPlano(e.target.value)}
                          className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5"
                        >
                          <option value=".22LR">.22LR — CAC (R$ 29,90)</option>
                          <option value="Psicólogo PF">Psicólogo PF (R$ 59,90)</option>
                          <option value="Instrutor IAT">Instrutor IAT (R$ 69,90)</option>
                          <option value=".357mag">.357mag — Despachante (R$ 79,90)</option>
                          <option value=".308win">.308win — Despachante Pro (R$ 129,90)</option>
                        </select>
                      </div>

                      {/* Frequência */}
                      <div className="space-y-1">
                        <label className="text-gray-500 font-bold uppercase text-[9px] block">Frequência de Pagamento</label>
                        <select
                          value={editFrequenciaPagamento}
                          onChange={e => setEditFrequenciaPagamento(e.target.value)}
                          className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5"
                        >
                          <option value="mensal">Mensal</option>
                          <option value="semestral">Semestral</option>
                          <option value="anual">Anual</option>
                        </select>
                      </div>

                      {/* Valor Assinatura (Isento / Personalizado) */}
                      <div className="space-y-2 col-span-1 sm:col-span-2 border-t border-brand-dark-5/50 pt-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="editIsGratis"
                            checked={editIsGratis}
                            onChange={e => setEditIsGratis(e.target.checked)}
                            className="rounded bg-brand-dark-3 border-brand-dark-5 text-brand-blue focus:ring-0"
                          />
                          <label htmlFor="editIsGratis" className="text-white font-bold cursor-pointer select-none text-[11px]">
                            Isento de mensalidade (Conta Grátis)
                          </label>
                        </div>
                        
                        {!editIsGratis && (
                          <div className="space-y-1 max-w-[200px]">
                            <label className="text-gray-500 font-bold uppercase text-[9px] block">Valor Personalizado (opcional)</label>
                            <div className="relative">
                              <span className="absolute left-2.5 top-1.5 text-gray-500 font-mono">R$</span>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Valor padrão do plano"
                                value={editValorAssinaturaPersonalizado}
                                onChange={e => setEditValorAssinaturaPersonalizado(e.target.value)}
                                className="input py-1.5 pl-8 text-xs bg-brand-dark-3 w-full border-brand-dark-5 font-mono"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Vencimento */}
                      <div className="space-y-1 border-t border-brand-dark-5/50 pt-3">
                        <label className="text-gray-500 font-bold uppercase text-[9px] block">Próximo Vencimento</label>
                        <input
                          type="date"
                          value={editDataVencimento}
                          onChange={e => setEditDataVencimento(e.target.value)}
                          className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5 font-mono"
                        />
                      </div>

                      {/* Taxa de Setup */}
                      <div className="space-y-2 border-t border-brand-dark-5/50 pt-3">
                        <label className="text-gray-500 font-bold uppercase text-[9px] block">Taxa de Setup / Implementação</label>
                        <div className="flex items-center gap-3">
                          <div className="relative w-28">
                            <span className="absolute left-2.5 top-1.5 text-gray-500 font-mono">R$</span>
                            <input
                              type="number"
                              step="0.01"
                              value={editValorImplementacao}
                              onChange={e => setEditValorImplementacao(e.target.value)}
                              className="input py-1.5 pl-8 text-xs bg-brand-dark-3 w-full border-brand-dark-5 font-mono"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              id="editTaxaSetupPaga"
                              checked={editTaxaSetupPaga}
                              onChange={e => setEditTaxaSetupPaga(e.target.checked)}
                              className="rounded bg-brand-dark-3 border-brand-dark-5 text-brand-blue focus:ring-0"
                            />
                            <label htmlFor="editTaxaSetupPaga" className="text-white cursor-pointer select-none text-[11px]">
                              Paga
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-gray-500">Valor da Assinatura:</span>
                        <p className="font-bold text-white mt-0.5">{obterPrecoEstilizado()}</p>
                      </div>
                      <div>
                        <span className="text-gray-500">Frequência de Pagamento:</span>
                        <p className="font-bold text-white mt-0.5 capitalize">{obterFrequenciaLabel()}</p>
                      </div>
                      <div>
                        <span className="text-gray-500">Solicitação do Pré-Cadastro (Site):</span>
                        <p className="font-bold text-white mt-0.5">
                          {lead?.criado_em ? new Date(lead.criado_em).toLocaleString('pt-BR') : '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-gray-500">Data de Ativação no Sistema:</span>
                        <p className="font-bold text-white mt-0.5">
                          {e.criado_em ? new Date(e.criado_em).toLocaleString('pt-BR') : '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-gray-500">Último Pagamento Registrado:</span>
                        <p className="font-bold text-white mt-0.5">
                          {ultimoPagamento 
                            ? `${new Date(ultimoPagamento.data_pagamento).toLocaleDateString('pt-BR')} ${new Date(ultimoPagamento.data_pagamento).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                            : 'Nenhum pagamento registrado'}
                        </p>
                      </div>
                      <div>
                        <span className="text-gray-500">Forma de Pagamento (Plano):</span>
                        <p className="font-bold text-white mt-0.5">
                          {ultimoPagamento?.meio_pagamento || 'PIX (Recomendado)'}
                        </p>
                      </div>
                      <div>
                        <span className="text-gray-500">Próximo Vencimento:</span>
                        <p className="font-bold text-brand-green mt-0.5 font-mono">
                          {e.data_vencimento ? formatarData(e.data_vencimento) : 'Sem data de vencimento'}
                        </p>
                      </div>
                      <div>
                        <span className="text-gray-500">Taxa de Setup/Implementação:</span>
                        <p className="font-bold text-white mt-0.5">
                          R$ {parseFloat(e.valor_implementacao || 0).toFixed(2)} • {' '}
                          <span className={e.taxa_implementacao_paga ? 'text-brand-green font-bold' : 'text-yellow-500 font-bold'}>
                            {e.taxa_implementacao_paga ? 'Pago' : 'Pendente'}
                          </span>
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. Histórico Completo de Pagamentos */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-brand-blue-light uppercase tracking-wider border-b border-brand-dark-5 pb-1 flex items-center gap-1.5">
                    <Calendar size={14} />
                    Histórico de Pagamentos Recentes
                  </h4>
                  {todosPagamentos.filter(p => p.empresa_id === e.id).length === 0 ? (
                    <p className="text-xs text-gray-500 italic">Nenhum pagamento registrado para esta conta.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-brand-dark-5">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-brand-dark-4 text-gray-400 border-b border-brand-dark-5">
                            <th className="px-2 py-1.5 font-bold">Data</th>
                            <th className="px-2 py-1.5 font-bold">Valor</th>
                            <th className="px-2 py-1.5 font-bold">Meio</th>
                            <th className="px-2 py-1.5 font-bold">Ref. Vencimento</th>
                            <th className="px-2 py-1.5 font-bold text-center">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-dark-5 text-gray-300">
                          {todosPagamentos.filter(p => p.empresa_id === e.id).map(p => (
                            <tr key={p.id} className="hover:bg-brand-dark-4/50">
                              <td className="px-2 py-1.5">
                                {new Date(p.data_pagamento).toLocaleDateString('pt-BR')} {new Date(p.data_pagamento).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              </td>
                              <td className="px-2 py-1.5">R$ {parseFloat(p.valor_pago).toFixed(2)}</td>
                              <td className="px-2 py-1.5">{p.meio_pagamento || 'PIX'}</td>
                              <td className="px-2 py-1.5">{p.referencia_vencimento ? formatarData(p.referencia_vencimento) : '—'}</td>
                              <td className="px-2 py-1.5 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => abrirEdicaoPagamento(p)}
                                    className="p-1 hover:bg-brand-dark-5 text-gray-400 hover:text-brand-blue rounded transition-colors"
                                    title="Editar Pagamento"
                                  >
                                    <Edit2 size={13} />
                                  </button>
                                  <button
                                    onClick={() => handleExcluirPagamento(p.id, p.empresa_id)}
                                    className="p-1 hover:bg-brand-dark-5 text-gray-400 hover:text-red-500 rounded transition-colors"
                                    title="Excluir Pagamento"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

              </div>

              <div className="bg-brand-dark-2 px-6 py-4 border-t border-brand-dark-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmpresaFaturamentoSelecionada(e);
                    let precoPadrao = '30';
                    if (e.plano === '.357mag') precoPadrao = '50';
                    else if (e.plano === '.308win') precoPadrao = '100';
                    
                    const valorAssinatura = e.valor_assinatura_personalizado != null 
                      ? e.valor_assinatura_personalizado.toString()
                      : precoPadrao;

                    setFormDataPagamento({
                      valor_pago: valorAssinatura,
                      meio_pagamento: 'PIX',
                      observacoes: `Renovação de plano CAC ${e.plano || '.22LR'}`
                    });
                    setSelectedCacDetails(null);
                    setModalPagamentoManualAberto(true);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-green text-white hover:bg-brand-green/80 text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  <BadgeDollarSign size={14} />
                  Lançar Pagamento
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCacDetails(null)}
                  className="btn-ghost py-2 px-4 text-xs font-bold uppercase tracking-wider"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal de Liberação de Acesso / Ativação de Lead */}
      {modalAtivacaoAberto && leadSelecionadoAtivacao && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl animate-scale-in">
            <div className="bg-brand-dark-2 px-6 py-4 border-b border-brand-dark-5 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2 text-base">
                <Shield size={18} className="text-brand-blue" />
                Liberação de Acesso: {leadSelecionadoAtivacao.nome}
              </h3>
              <button
                onClick={() => {
                  setModalAtivacaoAberto(false);
                  setLeadSelecionadoAtivacao(null);
                }}
                className="text-gray-500 hover:text-white"
              >
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmarAtivacaoLead} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto custom-scrollbar">
              
              {/* 1. Resumo do Pré-Cadastro */}
              <div className="bg-brand-dark-4 p-4 rounded-xl border border-brand-dark-5/60 space-y-2 text-xs">
                <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider block border-b border-brand-dark-5 pb-1">Resumo da Solicitação</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-gray-300">
                  <div><span className="text-gray-500">Perfil:</span> <span className="font-bold text-white">{leadSelecionadoAtivacao.tipo_usuario === 'cac_individual' ? 'CAC Individual' : leadSelecionadoAtivacao.tipo_usuario === 'psicologa' ? 'Psicólogo Credenciado PF' : leadSelecionadoAtivacao.tipo_usuario === 'instrutor' ? 'Instrutor de Tiro (IAT)' : 'Despachante'}</span></div>
                  <div><span className="text-gray-500">Data Solicitação:</span> <span className="font-bold text-white">{leadSelecionadoAtivacao.criado_em ? new Date(leadSelecionadoAtivacao.criado_em).toLocaleString('pt-BR') : '—'}</span></div>
                  <div><span className="text-gray-500">Email:</span> <span className="font-bold text-white">{leadSelecionadoAtivacao.email}</span></div>
                  <div><span className="text-gray-500">CPF:</span> <span className="font-bold text-white font-mono">{leadSelecionadoAtivacao.cpf ? formatarCpfExibicao(leadSelecionadoAtivacao.cpf) : '—'}</span></div>
                </div>
              </div>

              {/* 2. Configurações Comerciais */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-brand-blue-light uppercase tracking-wider border-b border-brand-dark-5 pb-1">
                  Configurações Comerciais de Cobrança
                </h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Plano */}
                  <div className="space-y-1">
                    <label className="text-gray-500 font-bold uppercase text-[9px] block">Plano Contratado</label>
                    <select
                      value={ativacaoPlano}
                      onChange={e => setAtivacaoPlano(e.target.value)}
                      className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5"
                    >
                      <option value=".22LR">.22LR — CAC Individual (R$ 29,90/mês)</option>
                      <option value="Psicólogo PF">Psicólogo Credenciado PF (R$ 59,90/mês)</option>
                      <option value="Instrutor IAT">Instrutor de Tiro IAT (R$ 69,90/mês)</option>
                      <option value=".357mag">.357mag — Despachante Essencial (R$ 79,90/mês)</option>
                      <option value=".308win">.308win — Despachante Pro (R$ 129,90/mês)</option>
                    </select>
                  </div>

                  {/* Frequência */}
                  <div className="space-y-1">
                    <label className="text-gray-500 font-bold uppercase text-[9px] block">Frequência</label>
                    <select
                      value={ativacaoFrequencia}
                      onChange={e => setAtivacaoFrequencia(e.target.value)}
                      className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5"
                    >
                      <option value="mensal">Mensal</option>
                      <option value="semestral">Semestral</option>
                      <option value="anual">Anual</option>
                    </select>
                  </div>

                  {/* Isenção */}
                  <div className="col-span-1 sm:col-span-2 pt-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="ativacaoIsento"
                        checked={ativacaoIsento}
                        onChange={e => setAtivacaoIsento(e.target.checked)}
                        className="rounded bg-brand-dark-3 border-brand-dark-5 text-brand-blue focus:ring-0"
                      />
                      <label htmlFor="ativacaoIsento" className="text-white font-bold cursor-pointer select-none text-[11px]">
                        Isento de mensalidade (Conta Grátis / Parceria)
                      </label>
                    </div>
                  </div>

                  {/* Valor Assinatura (se não for isento) */}
                  {!ativacaoIsento && (
                    <div className="space-y-1">
                      <label className="text-gray-500 font-bold uppercase text-[9px] block">Valor da Mensalidade (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={ativacaoValorAssinatura}
                        onChange={e => setAtivacaoValorAssinatura(e.target.value)}
                        className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5 font-mono"
                      />
                    </div>
                  )}

                  {/* Vencimento (se não for isento) */}
                  {!ativacaoIsento && (
                    <div className="space-y-1">
                      <label className="text-gray-500 font-bold uppercase text-[9px] block">Data do Próximo Vencimento</label>
                      <input
                        type="date"
                        value={ativacaoDataVencimento}
                        onChange={e => setAtivacaoDataVencimento(e.target.value)}
                        className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5 font-mono"
                      />
                    </div>
                  )}

                  {/* Taxa de Setup */}
                  <div className="space-y-1">
                    <label className="text-gray-500 font-bold uppercase text-[9px] block">Taxa de Setup/Implementação (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={ativacaoValorSetup}
                      onChange={e => setAtivacaoValorSetup(e.target.value)}
                      className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5 font-mono"
                    />
                  </div>

                  <div className="flex items-end pb-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        id="ativacaoSetupPaga"
                        checked={ativacaoSetupPaga}
                        onChange={e => setAtivacaoSetupPaga(e.target.checked)}
                        className="rounded bg-brand-dark-3 border-brand-dark-5 text-brand-blue focus:ring-0"
                      />
                      <label htmlFor="ativacaoSetupPaga" className="text-white cursor-pointer select-none text-[11px]">
                        Taxa de Setup paga?
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Pagamento de Ativação (se não for isento) */}
              {!ativacaoIsento && (
                <div className="space-y-3 border-t border-brand-dark-5/50 pt-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="ativacaoRegistrarPagamento"
                      checked={ativacaoRegistrarPagamento}
                      onChange={e => setAtivacaoRegistrarPagamento(e.target.checked)}
                      className="rounded bg-brand-dark-3 border-brand-dark-5 text-brand-blue focus:ring-0"
                    />
                    <label htmlFor="ativacaoRegistrarPagamento" className="text-white font-bold cursor-pointer select-none text-[11px] flex items-center gap-1">
                      <BadgeDollarSign size={14} className="text-brand-green" />
                      Registrar Pagamento Inicial Imediato?
                    </label>
                  </div>

                  {ativacaoRegistrarPagamento && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-brand-dark-4 p-4 rounded-xl border border-brand-dark-5 animate-fade-in">
                      <div className="space-y-1">
                        <label className="text-gray-500 font-bold uppercase text-[9px] block">Valor Pago (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={ativacaoValorPagamento}
                          onChange={e => setAtivacaoValorPagamento(e.target.value)}
                          className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-gray-500 font-bold uppercase text-[9px] block">Forma de Pagamento</label>
                        <select
                          value={ativacaoMeioPagamento}
                          onChange={e => setAtivacaoMeioPagamento(e.target.value)}
                          className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5"
                        >
                          <option value="PIX">PIX / Transferência</option>
                          <option value="CARTÃO">Cartão de Crédito</option>
                          <option value="BOLETO">Boleto Bancário</option>
                          <option value="DINHEIRO">Dinheiro</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-gray-500 font-bold uppercase text-[9px] block">Data do Pagamento</label>
                        <input
                          type="date"
                          value={ativacaoDataPagamento}
                          onChange={e => setAtivacaoDataPagamento(e.target.value)}
                          className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-gray-500 font-bold uppercase text-[9px] block">Referência / Observações</label>
                        <input
                          type="text"
                          value={ativacaoObservacoesPagamento}
                          onChange={e => setAtivacaoObservacoesPagamento(e.target.value)}
                          className="input py-1.5 text-xs bg-brand-dark-3 w-full border-brand-dark-5"
                          placeholder="Ex: Assinatura plano inicial"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-brand-dark-2 px-6 py-4 -mx-6 -mb-6 border-t border-brand-dark-5 flex justify-end gap-2 text-right">
                <button
                  type="button"
                  onClick={() => {
                    setModalAtivacaoAberto(false);
                    setLeadSelecionadoAtivacao(null);
                  }}
                  className="btn-ghost py-2 px-4 text-xs font-bold uppercase tracking-wider"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={carregando}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-green text-black hover:bg-brand-green/80 text-xs font-black uppercase tracking-wider transition-colors shadow-md"
                >
                  <CheckCircle size={14} />
                  Confirmar Ativação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Editar Empresa */}
      {empresaEditando && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-scale-in">
            <div className="bg-brand-dark-2 px-6 py-4 border-b border-brand-dark-5 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <Building size={18} className="text-brand-blue" />
                Editar Informações da Empresa
              </h3>
              <button onClick={() => setEmpresaEditando(null)} className="text-gray-500 hover:text-white">
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleSalvarEdicaoEmpresa} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto custom-scrollbar">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Nome da Empresa</label>
                <input
                  type="text"
                  required
                  value={empresaEditando.nome}
                  onChange={e => setEmpresaEditando({ ...empresaEditando, nome: e.target.value })}
                  className="input"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Tipo de Conta</label>
                <select
                  value={empresaEditando.tipo_conta}
                  onChange={e => setEmpresaEditando({ ...empresaEditando, tipo_conta: e.target.value as any })}
                  className="input w-full"
                >
                  <option value="empresa" className="bg-brand-dark-2 text-white">Empresa/Despachante</option>
                  <option value="psicologa" className="bg-brand-dark-2 text-white">Psicóloga Credenciada (PF)</option>
                  <option value="instrutor" className="bg-brand-dark-2 text-white">Instrutor de Tiro (IAT — PF)</option>
                  <option value="cac_individual" className="bg-brand-dark-2 text-white">CAC Individual</option>
                </select>
              </div>

              {(empresaEditando.tipo_conta === 'empresa' || empresaEditando.tipo_conta === 'cac_individual' || empresaEditando.tipo_conta === 'psicologa' || empresaEditando.tipo_conta === 'instrutor') && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Plano</label>
                      <select
                        value={empresaEditando.plano || '.22LR'}
                        onChange={e => {
                          const val = e.target.value;
                          const isCac = empresaEditando.tipo_conta === 'cac_individual';
                          let staff = isCac ? 1 : 1;
                          let cac = isCac ? 1 : 20;
                          let recs = isCac 
                            ? [
                                'dash_atencao_diaria', 'dash_alertas_vencimento', 'dash_lembretes',
                                'modulo_clientes', 'acervo_anexos', 'acervo_gerenciador', 'config_manual'
                              ]
                            : [...(empresaEditando.recursos_liberados || [])];
                          
                          if (!isCac) {
                            const defPlano = PLANOS_COMERCIAIS[val as CodigoPlano];
                            if (defPlano) {
                              staff = defPlano.limiteUsuariosStaff;
                            }
                            if (val === '.22LR') {
                              staff = 1;
                              cac = 15;
                              recs = [
                                'dash_alertas_vencimento', 'dash_ordens_recentes', 'dash_atencao_diaria',
                                'modulo_clientes', 'modulo_ordens', 'acervo_anexos', 
                                'config_alertas_vencimento', 'config_notificacoes_push'
                              ];
                            } else if (val === '.357mag') {
                              staff = 4;
                              cac = 20;
                              recs = RECURSOS_SISTEMA.map(r => r.key);
                            } else if (val === '.308win') {
                              staff = 9999;
                              cac = 9999;
                              recs = RECURSOS_SISTEMA.map(r => r.key);
                            }
                          }
                          setEmpresaEditando({
                            ...empresaEditando,
                            plano: val,
                            limite_usuarios_staff: staff,
                            limite_cac_vinculados: cac,
                            recursos_liberados: recs,
                            valor_assinatura_personalizado: null,
                            valor_implementacao: empresaEditando.taxa_implementacao_paga
                              ? empresaEditando.valor_implementacao
                              : obterValorSetupPlano(val)
                          });
                        }}
                        className="input w-full"
                      >
                        <option value=".22LR" className="bg-brand-dark-2 text-white">.22LR (CAC Individual — R$ 29,90)</option>
                        <option value="Psicólogo PF" className="bg-brand-dark-2 text-white">Psicólogo PF (Clínica — R$ 59,90)</option>
                        <option value="Instrutor IAT" className="bg-brand-dark-2 text-white">Instrutor IAT (Pro — R$ 69,90)</option>
                        <option value=".357mag" className="bg-brand-dark-2 text-white">.357mag (Despachante Essencial — R$ 79,90)</option>
                        <option value=".308win" className="bg-brand-dark-2 text-white">.308win (Despachante Pro — R$ 129,90)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Frequência</label>
                      <select
                        value={empresaEditando.frequencia_pagamento || 'mensal'}
                        onChange={e => setEmpresaEditando({ ...empresaEditando, frequencia_pagamento: e.target.value })}
                        className="input w-full"
                      >
                        <option value="mensal" className="bg-brand-dark-2 text-white">Mensal</option>
                        <option value="semestral" className="bg-brand-dark-2 text-white">Semestral</option>
                        <option value="anual" className="bg-brand-dark-2 text-white">Anual</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Status do Plano</label>
                      <select
                        value={empresaEditando.plano_status || 'ativo'}
                        onChange={e => setEmpresaEditando({ ...empresaEditando, plano_status: e.target.value })}
                        className="input w-full"
                      >
                        <option value="ativo" className="bg-brand-dark-2 text-white">Ativo</option>
                        <option value="suspenso" className="bg-brand-dark-2 text-white">Suspenso</option>
                        <option value="expirado" className="bg-brand-dark-2 text-white">Expirado</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Data de Vencimento</label>
                      <input
                        type="date"
                        value={empresaEditando.data_vencimento || ''}
                        onChange={e => setEmpresaEditando({ ...empresaEditando, data_vencimento: e.target.value || null })}
                        className="input w-full text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Mensalidade Customizada (R$)</label>
                      <input
                        type="number"
                        placeholder="Usar padrão do plano"
                        value={empresaEditando.valor_assinatura_personalizado ?? ''}
                        onChange={e => setEmpresaEditando({ 
                          ...empresaEditando, 
                          valor_assinatura_personalizado: e.target.value !== '' ? parseFloat(e.target.value) : null 
                        })}
                        className="input w-full"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-500 uppercase">Taxa de Instalação / Setup (R$)</label>
                      <input
                        type="number"
                        value={empresaEditando.valor_implementacao ?? obterValorSetupPlano(empresaEditando.plano || '.357mag')}
                        onChange={e => setEmpresaEditando({ ...empresaEditando, valor_implementacao: parseFloat(e.target.value) || 0 })}
                        className="input w-full font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-6 py-2 bg-brand-dark-4/50 px-4 rounded-xl border border-brand-dark-5">
                    <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={!!empresaEditando.taxa_implementacao_paga}
                        onChange={e => setEmpresaEditando({ ...empresaEditando, taxa_implementacao_paga: e.target.checked })}
                        className="w-4 h-4 rounded border-brand-dark-5 bg-brand-dark-3 text-brand-blue focus:ring-0 cursor-pointer"
                      />
                      Implementação Paga
                    </label>

                    <label className="flex items-center gap-2 text-xs font-bold text-brand-green cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={!!empresaEditando.is_gratis}
                        onChange={e => setEmpresaEditando({ ...empresaEditando, is_gratis: e.target.checked })}
                        className="w-4 h-4 rounded border-brand-dark-5 bg-brand-dark-3 text-brand-green focus:ring-0 cursor-pointer"
                      />
                      Isento / Gratuidade
                    </label>
                  </div>

                  {empresaEditando.tipo_conta === 'empresa' && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-gray-500 uppercase">Limite Staff (Equipe)</label>
                        <input
                          type="number"
                          min={1}
                          value={empresaEditando.limite_usuarios_staff ?? 1}
                          onChange={e => setEmpresaEditando({ ...empresaEditando, limite_usuarios_staff: parseInt(e.target.value) || 1 })}
                          className="input w-full"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-gray-500 uppercase">Limite CACs Vinculados</label>
                        <input
                          type="number"
                          min={1}
                          value={empresaEditando.limite_cac_vinculados ?? 20}
                          onChange={e => setEmpresaEditando({ ...empresaEditando, limite_cac_vinculados: parseInt(e.target.value) || 1 })}
                          className="input w-full"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="pt-4 flex gap-3 border-t border-brand-dark-5">
                <button
                  type="button"
                  onClick={() => setEmpresaEditando(null)}
                  className="btn-ghost flex-1 justify-center py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary flex-1 justify-center py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmação de Deletar Empresa */}
      <DialogConfirmacao
        aberto={!!confirmandoDeleteEmpresa}
        titulo="Excluir Empresa"
        mensagem={`Tem certeza que deseja excluir permanentemente a empresa "${confirmandoDeleteEmpresa?.nome}"? Esta ação não poderá ser desfeita e exigirá que não haja usuários associados.`}
        textoBotaoConfirmar="Sim, excluir"
        onConfirmar={handleDeletarEmpresa}
        onCancelar={() => setConfirmandoDeleteEmpresa(null)}
      />

      {/* Confirmação de Deletar Usuário */}
      <DialogConfirmacao
        aberto={!!confirmandoDeleteUsuario}
        titulo="Excluir Usuário"
        mensagem={`Tem certeza que deseja excluir permanentemente o usuário "${confirmandoDeleteUsuario?.nome}"? Se este usuário for um CAC Individual, seu acervo e workspace também serão excluídos. Esta ação não poderá ser desfeita.`}
        textoBotaoConfirmar="Sim, excluir"
        onConfirmar={handleDeletarUsuario}
        onCancelar={() => setConfirmandoDeleteUsuario(null)}
      />

      {/* Modal de Registro de Pagamento Manual */}
      {modalPagamentoManualAberto && empresaFaturamentoSelecionada && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-scale-in">
            <div className="bg-brand-dark-2 px-6 py-4 border-b border-brand-dark-5 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <BadgeDollarSign size={18} className="text-brand-green" />
                Registrar Pagamento PIX/Boleto
              </h3>
              <button onClick={() => setModalPagamentoManualAberto(false)} className="text-gray-500 hover:text-white">
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmarPagamentoManual} className="p-6 space-y-4">
              <p className="text-xs text-gray-400 leading-relaxed">
                Confirmando o pagamento para <strong className="text-white">{empresaFaturamentoSelecionada.nome}</strong>. 
                Isso avançará a data de vencimento da assinatura de acordo com o plano contratado ({empresaFaturamentoSelecionada.plano || '.22LR'}).
              </p>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Valor Pago (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formDataPagamento.valor_pago}
                  onChange={e => setFormDataPagamento({ ...formDataPagamento, valor_pago: e.target.value })}
                  className="input font-bold text-white text-base"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Forma de Pagamento</label>
                <select
                  value={formDataPagamento.meio_pagamento}
                  onChange={e => setFormDataPagamento({ ...formDataPagamento, meio_pagamento: e.target.value })}
                  className="input w-full text-sm"
                >
                  <option value="PIX" className="bg-brand-dark-2 text-white">PIX / Transferência</option>
                  <option value="BOLETO" className="bg-brand-dark-2 text-white">Boleto Bancário</option>
                  <option value="DINHEIRO" className="bg-brand-dark-2 text-white">Dinheiro</option>
                  <option value="CARTAO" className="bg-brand-dark-2 text-white">Cartão de Crédito</option>
                  <option value="OUTRO" className="bg-brand-dark-2 text-white">Outro</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Observações / Referência</label>
                <textarea
                  value={formDataPagamento.observacoes}
                  onChange={e => setFormDataPagamento({ ...formDataPagamento, observacoes: e.target.value })}
                  className="input w-full min-h-[70px] text-xs py-2"
                  placeholder="Ex: Mensalidade ref. Junho/2026 paga via PIX"
                />
              </div>

              <div className="pt-4 flex gap-3 border-t border-brand-dark-5">
                <button
                  type="button"
                  onClick={() => setModalPagamentoManualAberto(false)}
                  className="btn-ghost flex-1 justify-center py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary flex-1 justify-center py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  Confirmar Baixa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Histórico de Faturas Recebidas */}
      {empresaFaturamentoSelecionada && !modalPagamentoManualAberto && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl animate-scale-in">
            <div className="bg-brand-dark-2 px-6 py-4 border-b border-brand-dark-5 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <Calendar size={18} className="text-brand-blue" />
                Histórico de Mensalidades: {empresaFaturamentoSelecionada.nome}
              </h3>
              <button onClick={() => setEmpresaFaturamentoSelecionada(null)} className="text-gray-500 hover:text-white">
                <XCircle size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar">
              {carregandoHistorico ? (
                <div className="text-center py-8">
                  <div className="w-6 h-6 border-2 border-brand-blue border-t-transparent rounded-full animate-spin mx-auto" />
                </div>
              ) : historicoPagamentos.length === 0 ? (
                <div className="text-center py-8 space-y-2 text-gray-500 italic">
                  <CreditCard size={32} className="mx-auto text-gray-700" />
                  <p className="text-sm">Nenhum pagamento registrado ainda para este despachante.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-brand-dark-5">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-brand-dark-4 border-b border-brand-dark-5">
                        <th className="p-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">Data do Recebimento</th>
                        <th className="p-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">Valor</th>
                        <th className="p-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">Plano/Frequência</th>
                        <th className="p-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">Referência / Venc</th>
                        <th className="p-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">Meio</th>
                        <th className="p-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">Observações</th>
                        <th className="p-3 text-[10px] font-black text-gray-400 uppercase tracking-wider text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-dark-5 text-[11px] text-gray-300">
                      {historicoPagamentos.map(h => (
                        <tr key={h.id} className="hover:bg-brand-dark-4/50">
                          <td className="p-3 whitespace-nowrap">{new Date(h.data_pagamento).toLocaleString('pt-BR')}</td>
                          <td className="p-3 font-bold text-white">R$ {parseFloat(h.valor_pago).toFixed(2)}</td>
                          <td className="p-3">{h.plano} ({h.frequencia})</td>
                          <td className="p-3 font-bold text-brand-green">{formatarData(h.referencia_vencimento)}</td>
                          <td className="p-3 text-white font-bold">{h.meio_pagamento}</td>
                          <td className="p-3 text-gray-400 max-w-[150px] truncate" title={h.observacoes}>{h.observacoes || '-'}</td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => abrirEdicaoPagamento(h)}
                                className="p-1 hover:bg-brand-dark-5 text-gray-400 hover:text-brand-blue rounded transition-colors"
                                title="Editar Pagamento"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                onClick={() => handleExcluirPagamento(h.id, h.empresa_id)}
                                className="p-1 hover:bg-brand-dark-5 text-gray-400 hover:text-red-500 rounded transition-colors"
                                title="Excluir Pagamento"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-brand-dark-2 px-6 py-3 border-t border-brand-dark-5 flex justify-end">
              <button
                onClick={() => setEmpresaFaturamentoSelecionada(null)}
                className="btn-ghost py-2 px-5 text-xs font-bold uppercase tracking-wider"
              >
                Fechar Painel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Edição de Pagamento */}
      {pagamentoEditando && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-brand-dark-3 border border-brand-dark-5 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-scale-in">
            <div className="bg-brand-dark-2 px-6 py-4 border-b border-brand-dark-5 flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <Edit2 size={18} className="text-brand-blue" />
                Editar Registro de Pagamento
              </h3>
              <button onClick={() => setPagamentoEditando(null)} className="text-gray-500 hover:text-white">
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleSalvarEdicaoPagamento} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Valor Pago (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formDataEdicaoPagamento.valor_pago}
                  onChange={e => setFormDataEdicaoPagamento({ ...formDataEdicaoPagamento, valor_pago: e.target.value })}
                  className="input font-bold text-white text-base"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Forma de Pagamento</label>
                <select
                  value={formDataEdicaoPagamento.meio_pagamento}
                  onChange={e => setFormDataEdicaoPagamento({ ...formDataEdicaoPagamento, meio_pagamento: e.target.value })}
                  className="input w-full text-sm"
                >
                  <option value="PIX" className="bg-brand-dark-2 text-white">PIX / Transferência</option>
                  <option value="BOLETO" className="bg-brand-dark-2 text-white">Boleto Bancário</option>
                  <option value="DINHEIRO" className="bg-brand-dark-2 text-white">Dinheiro</option>
                  <option value="CARTAO" className="bg-brand-dark-2 text-white">Cartão de Crédito</option>
                  <option value="OUTRO" className="bg-brand-dark-2 text-white">Outro</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Data do Pagamento</label>
                <input
                  type="date"
                  required
                  value={formDataEdicaoPagamento.data_pagamento}
                  onChange={e => setFormDataEdicaoPagamento({ ...formDataEdicaoPagamento, data_pagamento: e.target.value })}
                  className="input w-full text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Referência de Vencimento</label>
                <input
                  type="date"
                  value={formDataEdicaoPagamento.referencia_vencimento}
                  onChange={e => setFormDataEdicaoPagamento({ ...formDataEdicaoPagamento, referencia_vencimento: e.target.value })}
                  className="input w-full text-sm text-white font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase">Observações</label>
                <textarea
                  value={formDataEdicaoPagamento.observacoes}
                  onChange={e => setFormDataEdicaoPagamento({ ...formDataEdicaoPagamento, observacoes: e.target.value })}
                  className="input w-full min-h-[70px] text-xs py-2"
                  placeholder="Observações ou detalhes adicionais sobre o pagamento"
                />
              </div>

              <div className="pt-4 flex gap-3 border-t border-brand-dark-5">
                <button
                  type="button"
                  onClick={() => setPagamentoEditando(null)}
                  className="btn-ghost flex-1 justify-center py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary flex-1 justify-center py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal de Detalhes da Notificação Enviada */}
      {notificacaoDetalhes && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-brand-dark-2 w-full max-w-lg rounded-2xl border border-brand-dark-5 shadow-2xl p-6 relative flex flex-col gap-4 animate-scale-in text-xs text-gray-300">
            <button 
              onClick={() => setNotificacaoDetalhes(null)}
              type="button"
              className="absolute top-4 right-4 text-gray-500 hover:text-white transition-colors"
              title="Fechar"
            >
              <X size={18} />
            </button>

            <div className="border-b border-brand-dark-5 pb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Bell size={16} className="text-brand-blue-light" />
                Detalhes da Notificação
              </h3>
              <p className="text-[10px] text-gray-500 mt-0.5">Enviada pelo sistema</p>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 bg-brand-dark-3/50 p-3 rounded-xl border border-brand-dark-5/50">
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Data / Hora</p>
                  <p className="text-xs font-semibold text-white mt-0.5">
                    {new Date(notificacaoDetalhes.criado_em).toLocaleDateString('pt-BR')} às {new Date(notificacaoDetalhes.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Status</p>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider mt-1 border ${
                    notificacaoDetalhes.lida 
                      ? 'bg-brand-green/20 text-brand-green border-brand-green/30' 
                      : 'bg-orange-500/20 text-orange-400 border-orange-500/30'
                  }`}>
                    <div className={`w-1 h-1 rounded-full ${notificacaoDetalhes.lida ? 'bg-brand-green' : 'bg-orange-400'}`} />
                    {notificacaoDetalhes.lida ? 'Lida / Recebida' : 'Não Lida'}
                  </span>
                </div>
              </div>

              <div>
                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Destinatário</p>
                <p className="text-xs font-bold text-white mt-0.5">
                  {(() => {
                    const emp = Array.isArray(notificacaoDetalhes.empresas) ? notificacaoDetalhes.empresas[0] : notificacaoDetalhes.empresas;
                    return emp 
                      ? `${emp.tipo_conta === 'cac_individual' ? '👤 [CAC] ' : '🏢 [Despachante] '} ${emp.nome}`
                      : 'Desconhecido';
                  })()}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Título da Notificação</p>
                <p className="text-xs font-bold text-white mt-0.5 bg-brand-dark-3 p-2.5 rounded-xl border border-brand-dark-5/50">
                  {notificacaoDetalhes.titulo}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Mensagem / Conteúdo</p>
                <p className="text-xs text-gray-200 mt-0.5 bg-brand-dark-3 p-3 rounded-xl border border-brand-dark-5/50 whitespace-pre-line leading-relaxed">
                  {notificacaoDetalhes.mensagem}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Link de Destino</p>
                <p className="text-xs font-mono text-gray-400 mt-0.5 bg-brand-dark-3 p-2 rounded-lg border border-brand-dark-5/50">
                  {notificacaoDetalhes.link || 'Nenhum link configurado'}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-brand-dark-5 flex justify-end">
              <button 
                onClick={() => setNotificacaoDetalhes(null)}
                type="button"
                className="btn-primary px-4 py-2 text-xs"
              >
                Fechar Detalhes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Emitir Vale / Adiantamento */}
      <ModalEmitirVale
        isOpen={Boolean(valeColaboradorAlvo)}
        onClose={() => setValeColaboradorAlvo(null)}
        colaboradorPreSelecionado={valeColaboradorAlvo || undefined}
        onSucesso={() => mostrar('sucesso', 'Vale emitido e notificação enviada com sucesso!')}
      />

      {/* Modal Gerar Manual de Instruções Personalizado (IA + PDF) */}
      {manualUsuarioAlvo && (
        <ModalGerarManualUsuario
          destinatario={manualUsuarioAlvo}
          onFechar={() => setManualUsuarioAlvo(null)}
        />
      )}
    </div>
  );
}
