import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield,
  Sparkles,
  Smartphone,
  Award,
  ArrowRight,
  UserCheck,
  Brain,
  Crosshair,
  Briefcase,
  Check,
  FileText,
  ScanLine,
  Lock,
  Bell,
  Users,
  Calendar,
  BarChart3,
  GraduationCap,
  MapPin,
  Gift,
  Compass,
  BookOpen,
  MessageCircle,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { obterRotaInicialUsuario } from '../components/layout/Sidebar';
import {
  PLANOS_COMERCIAIS,
  FrequenciaPlano,
  TipoPerfilLead,
  CodigoPlano,
  formatarMoedaBR,
  obterValorMensalEquivalente,
  obterValorTotalPlano,
} from '../constants/planosComerciais';

type AbaDestaque = 'psicologa' | 'instrutor' | 'despachante' | 'cac_individual';

interface ResultadoTrilha {
  perfil: TipoPerfilLead;
  plano: CodigoPlano;
  titulo: string;
  motivo: string;
  corBadge: string;
  corBotao: string;
}

const DESTAQUES_POR_PERFIL: Record<
  AbaDestaque,
  {
    badge: string;
    titulo: string;
    subtitulo: string;
    corAcento: string;
    corBorda: string;
    corBg: string;
    corBotao: string;
    ctaLabel: string;
    planoRecomendado: CodigoPlano;
    recursos: { icone: React.ElementType; titulo: string; descricao: string }[];
    provaValor: string;
  }
> = {
  psicologa: {
    badge: 'NOVO • PERFIL DEDICADO POLÍCIA FEDERAL',
    titulo: 'Feito sob medida para Psicólogos Credenciados pela Polícia Federal',
    subtitulo:
      'Esqueça planilhas soltas e sistemas genéricos de clínica que não entendem a rotina de laudos PF. Organize agenda, despachantes parceiros, faltas, financeiro e recepção em um único lugar.',
    corAcento: 'text-purple-400',
    corBorda: 'border-purple-500/30',
    corBg: 'bg-purple-500/10',
    corBotao: 'bg-purple-600 hover:bg-purple-500 text-white',
    ctaLabel: 'Começar no Plano Psicólogo PF',
    planoRecomendado: 'Psicólogo PF',
    provaValor:
      'Com o valor de apenas 1 único laudo psicológico você paga meses de assinatura — e ainda ganha horas toda semana com leitura de CNH/RG por IA e Pauta em PDF pronta.',
    recursos: [
      {
        icone: Calendar,
        titulo: 'Calendário Inteligente de Laudos PF',
        descricao:
          'Visualize sua pauta mensal e diária, agende novos candidatos com 1 clique (+ Agendar neste dia) e acompanhe status de comparecimento.',
      },
      {
        icone: ScanLine,
        titulo: 'Leitor de CNH, RG e Nova CIN por IA',
        descricao:
          'Envie a foto ou PDF da CNH/RG do candidato: a IA extrai Nome, CPF e dados em segundos e guarda o documento em cofre privado (LGPD).',
      },
      {
        icone: FileText,
        titulo: 'Pauta do Dia em PDF A4 & Fechamento em Lote',
        descricao:
          'Imprima a lista ordenada por horário com CPF, despachante e checklist. No fim do dia, dê baixa em pagos, faltas e reagendamentos de uma vez.',
      },
      {
        icone: BarChart3,
        titulo: 'Financeiro da Clínica & Ranking de Despachantes',
        descricao:
          'Acompanhe caixa, valores a receber, perdas por falta, despesas e quais despachantes parceiros mais encaminham candidatos — com exportação Excel.',
      },
      {
        icone: Users,
        titulo: 'Recepção & Colaboradoras com Acesso Isolado',
        descricao:
          'Inclua até 2 colaboradoras/recepcionistas liberando apenas agenda e cadastro, sem expor seu financeiro, com Manual em PDF criado por IA.',
      },
      {
        icone: Bell,
        titulo: 'App no Celular + Push no Seu Horário',
        descricao:
          'Instale no iPhone ou Android e escolha o horário do lembrete diário da agenda do dia seguinte (ou desative quando quiser).',
      },
    ],
  },
  instrutor: {
    badge: 'NOVO • LAUDOS DE TIRO + CURSOS & TURMAS',
    titulo: 'Controle total para Instrutores de Armamento e Tiro (IAT)',
    subtitulo:
      'Unifique sua agenda de laudos de capacidade técnica da Polícia Federal, gestão de clubes/taxas de pista e todas as suas turmas de cursos de tiro em um painel moderno e rápido.',
    corAcento: 'text-amber-400',
    corBorda: 'border-amber-500/30',
    corBg: 'bg-amber-500/10',
    corBotao: 'bg-amber-500 hover:bg-amber-400 text-brand-dark',
    ctaLabel: 'Começar no Plano Instrutor IAT',
    planoRecomendado: 'Instrutor IAT',
    provaValor:
      'Ideal para quem realiza laudos em múltiplos clubes e ministra cursos: centralize alunos, taxas de pista, financeiro e documentos sem papelada perdida.',
    recursos: [
      {
        icone: Crosshair,
        titulo: 'Agenda de Laudos de Capacidade Técnica',
        descricao:
          'Agende candidatos por data, horário, despachante parceiro e clube/estande, com impressão da Pauta do Dia em PDF A4 para o estande.',
      },
      {
        icone: GraduationCap,
        titulo: 'Módulo Completo de Cursos & Treinamentos',
        descricao:
          'Crie turmas, controle inscrições de alunos, valores recebidos, pendências e histórico completo de cada treinamento ministrado.',
      },
      {
        icone: MapPin,
        titulo: 'Clubes Parceiros & Controle de Taxa de Pista',
        descricao:
          'Cadastre os clubes/estandes onde você aplica testes e acompanhe facilmente taxas de pista e custos operacionais por atendimento.',
      },
      {
        icone: ScanLine,
        titulo: 'Cadastro de Alunos com Leitor de CNH/RG (IA)',
        descricao:
          'Tire foto ou suba o PDF do documento do aluno: a IA preenche a ficha na hora e salva o anexo em cofre privado com acesso protegido.',
      },
      {
        icone: BarChart3,
        titulo: 'Financeiro Unificado (Laudos + Cursos)',
        descricao:
          'Veja o faturamento separado por laudos e cursos, ranking de despachantes parceiros, despesas, lucro líquido e planilhas Excel.',
      },
      {
        icone: Users,
        titulo: 'Equipe Auxiliar + Manual PDF Personalizado',
        descricao:
          'Adicione até 2 auxiliares/secretárias com permissões sob medida, App PWA no celular e lembrete Push no horário que preferir.',
      },
    ],
  },
  despachante: {
    badge: 'PLATAFORMA COMPLETA B2B PARA ESCRITÓRIOS',
    titulo: 'Escale seu Escritório de Despachante Bélico sem perder prazos',
    subtitulo:
      'Do primeiro orçamento até o protocolo na Polícia Federal e IBAMA: centralize clientes, Ordens de Serviço, Radar de Vencimentos, financeiro PJ, equipe e WhatsApp com IA.',
    corAcento: 'text-brand-blue-light',
    corBorda: 'border-brand-blue/30',
    corBg: 'bg-brand-blue/10',
    corBotao: 'bg-brand-blue hover:bg-brand-blue-light text-white',
    ctaLabel: 'Ver Planos para Despachantes',
    planoRecomendado: '.357mag',
    provaValor:
      'Tenha previsibilidade de renovações no Radar de Vencimentos e elimine retrabalho da equipe com leitor de CNH/RG por IA e PDFs profissionais.',
    recursos: [
      {
        icone: Briefcase,
        titulo: 'Ordens de Serviço, Orçamentos & Recibos PDF',
        descricao:
          'Emita documentos com sua marca, tabela de preços com desconto filiado/taxa PF e acompanhamento em tempo real de etapas.',
      },
      {
        icone: Shield,
        titulo: 'Radar de Vencimentos & Importador de PDFs',
        descricao:
          'Importe CR, CRAF, GT e Manejo IBAMA em lote e seja avisado antes do vencimento para gerar receita recorrente de renovações.',
      },
      {
        icone: ScanLine,
        titulo: 'Leitura de CNH/RG por IA & Conta Corrente (Haver)',
        descricao:
          'Cadastre clientes em segundos lendo o documento com IA e gerencie créditos/haver e encontros de contas em múltiplas O.S.',
      },
      {
        icone: MessageCircle,
        titulo: 'Central IA & WhatsApp (Plano Pro .308win)',
        descricao:
          'Conecte seu atendimento ao WhatsApp, acompanhe conversas de clientes/parceiros e agilize respostas sobre processos e valores.',
      },
      {
        icone: BarChart3,
        titulo: 'Financeiro PJ, Comissões & Contabilidade',
        descricao:
          'Controle fluxo de caixa, despesas PJ, comissões, vales, ponto de colaboradores e relatórios gerenciais completos.',
      },
      {
        icone: Users,
        titulo: 'Gestão de Equipe com Permissões Granulares',
        descricao:
          'Defina exatamente o que cada colaborador acessa e gere um Manual de Instruções em PDF personalizado com IA em 1 clique.',
      },
    ],
  },
  cac_individual: {
    badge: 'GESTÃO PESSOAL OFFLINE-FIRST',
    titulo: 'Seu acervo CAC organizado e protegido na palma da mão',
    subtitulo:
      'Ideal para Atiradores Desportivos, Caçadores e Colecionadores que querem controlar CR, CRAF, Guias de Tráfego e IBAMA sem depender de planilhas ou perder datas.',
    corAcento: 'text-brand-green',
    corBorda: 'border-brand-green/30',
    corBg: 'bg-brand-green/10',
    corBotao: 'bg-brand-green hover:bg-green-400 text-brand-dark',
    ctaLabel: 'Assinar App CAC (.22LR)',
    planoRecomendado: '.22LR',
    provaValor:
      'Menos de R$ 1,00 por dia para manter todo seu acervo, guias e alertas de vencimento sempre atualizados no iPhone ou Android.',
    recursos: [
      {
        icone: Smartphone,
        titulo: 'App no Celular (PWA) Offline-First',
        descricao:
          'Acesse seus dados e documentos mesmo no estande de tiro ou propriedade rural com sinal fraco de internet.',
      },
      {
        icone: Bell,
        titulo: 'Alertas Inteligentes de Vencimento',
        descricao:
          'Receba notificações Push no horário escolhido avisando sobre CR, CRAF, GTs e autorizações próximas do vencimento.',
      },
      {
        icone: Shield,
        titulo: 'Acervo Completo + Documentos IBAMA',
        descricao:
          'Cadastre armas sem limites, guias de tráfego, manejo de fauna e acessos rurais em uma linha do tempo limpa.',
      },
      {
        icone: Award,
        titulo: 'Vínculo Opcional com Despachante',
        descricao:
          'Se quiser, compartilhe alertas de vencimento com seu despachante de confiança e exporte fichas em PDF ou Excel.',
      },
    ],
  },
};

export function HomePagePublica() {
  const navigate = useNavigate();
  const { estaAutenticado, usuario, temAcessoRecurso } = useAuth();

  const [abaDestaque, setAbaDestaque] = useState<AbaDestaque>('psicologa');
  const [frequencia, setFrequencia] = useState<FrequenciaPlano>('anual');

  // Trilha rápida de descoberta de perfil no site
  const [passoTrilha, setPassoTrilha] = useState<1 | 2 | 3>(1);
  const [respostaAtividade, setRespostaAtividade] = useState<TipoPerfilLead | null>(null);
  const [respostaEquipeDespachante, setRespostaEquipeDespachante] = useState<'ate4' | 'ilimitado' | null>(null);

  const rolarPara = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const irParaCadastro = (perfil: TipoPerfilLead, plano?: CodigoPlano) => {
    const params = new URLSearchParams();
    params.set('perfil', perfil);
    params.set('freq', frequencia);
    if (plano) params.set('plano', plano);
    navigate(`/cadastro?${params.toString()}`);
  };

  const obterResultadoTrilha = (): ResultadoTrilha | null => {
    if (!respostaAtividade) return null;
    if (respostaAtividade === 'psicologa') {
      return {
        perfil: 'psicologa',
        plano: 'Psicólogo PF',
        titulo: 'Plano Psicólogo Credenciado PF',
        motivo:
          'Você terá agenda exclusiva de laudos PF, leitor de CNH/RG com IA, Pauta do Dia em PDF, financeiro da clínica, ranking por despachante e até 2 acessos de recepção inclusos.',
        corBadge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
        corBotao: 'bg-purple-600 hover:bg-purple-500 text-white',
      };
    }
    if (respostaAtividade === 'instrutor') {
      return {
        perfil: 'instrutor',
        plano: 'Instrutor IAT',
        titulo: 'Plano Instrutor de Tiro (IAT Pro)',
        motivo:
          'Ideal para sua operação: agenda de laudos de tiro com clubes e taxa de pista, módulo completo de Cursos & Turmas, leitor de CNH/RG por IA, financeiro unificado e até 2 auxiliares.',
        corBadge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
        corBotao: 'bg-amber-500 hover:bg-amber-400 text-brand-dark',
      };
    }
    if (respostaAtividade === 'cac_individual') {
      return {
        perfil: 'cac_individual',
        plano: '.22LR',
        titulo: 'Plano Atirador / CAC (.22LR)',
        motivo:
          'Perfeito para uso pessoal: gerencie seu acervo, GTs, CR, CRAF e documentos IBAMA no celular com alertas automáticos de vencimento.',
        corBadge: 'bg-brand-green/20 text-brand-green border-brand-green/40',
        corBotao: 'bg-brand-green hover:bg-green-400 text-brand-dark',
      };
    }
    if (respostaEquipeDespachante === 'ilimitado') {
      return {
        perfil: 'despachante',
        plano: '.308win',
        titulo: 'Plano Despachante Pro (.308win)',
        motivo:
          'Recomendado para escritórios em expansão: usuários ilimitados, CRM completo, Radar de Vencimentos, financeiro PJ, Central WhatsApp IA e suporte prioritário.',
        corBadge: 'bg-brand-blue/20 text-brand-blue-light border-brand-blue/40',
        corBotao: 'bg-brand-blue hover:bg-brand-blue-light text-white',
      };
    }
    return {
      perfil: 'despachante',
      plano: '.357mag',
      titulo: 'Plano Despachante Essencial (.357mag)',
      motivo:
        'A escolha ideal para escritórios com até 4 usuários: O.S., Orçamentos, Recibos, Radar de Vencimentos, leitor de CNH/RG por IA e controle financeiro completo.',
      corBadge: 'bg-brand-blue/20 text-brand-blue-light border-brand-blue/40',
      corBotao: 'bg-brand-blue hover:bg-brand-blue-light text-white',
    };
  };

  const resultadoTrilha = obterResultadoTrilha();
  const destaqueAtual = DESTAQUES_POR_PERFIL[abaDestaque];

  const cardsHero: {
    perfil: TipoPerfilLead;
    plano: CodigoPlano;
    titulo: string;
    badge?: string;
    icone: React.ElementType;
    corIcone: string;
    corIconeBg: string;
    corBorda: string;
    corBadge: string;
    corBotao: string;
    bullets: string[];
    cta: string;
    prefixoPreco?: string;
  }[] = [
    {
      perfil: 'psicologa',
      plano: 'Psicólogo PF',
      titulo: 'Psicólogo Credenciado PF',
      badge: 'NOVO',
      icone: Brain,
      corIcone: 'text-purple-400',
      corIconeBg: 'bg-purple-500/15 border-purple-500/30',
      corBorda: 'border-purple-500/35 hover:border-purple-400/70',
      corBadge: 'bg-purple-500/20 text-purple-300 border border-purple-500/40',
      corBotao: 'bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-900/30',
      bullets: ['Agenda de Laudos PF', 'Leitor CNH/RG com IA', 'Pauta PDF, Equipe & Financeiro'],
      cta: 'Ver Plano Psicólogo',
    },
    {
      perfil: 'instrutor',
      plano: 'Instrutor IAT',
      titulo: 'Instrutor de Tiro (IAT)',
      badge: 'NOVO',
      icone: Crosshair,
      corIcone: 'text-amber-400',
      corIconeBg: 'bg-amber-500/15 border-amber-500/30',
      corBorda: 'border-amber-500/35 hover:border-amber-400/70',
      corBadge: 'bg-amber-500/20 text-amber-300 border border-amber-500/40',
      corBotao: 'bg-amber-500 hover:bg-amber-400 text-brand-dark shadow-lg shadow-amber-900/30',
      bullets: ['Laudos & Taxa de Pista', 'Cursos, Turmas & Alunos', 'Leitor CNH/RG com IA'],
      cta: 'Ver Plano IAT',
    },
    {
      perfil: 'despachante',
      plano: '.357mag',
      titulo: 'Despachante Bélico',
      badge: 'MAIS COMPLETO',
      icone: Briefcase,
      corIcone: 'text-brand-blue-light',
      corIconeBg: 'bg-brand-blue/15 border-brand-blue/30',
      corBorda: 'border-brand-blue/35 hover:border-brand-blue-light/70',
      corBadge: 'bg-brand-blue/20 text-brand-blue-light border border-brand-blue/40',
      corBotao: 'bg-brand-blue hover:bg-brand-blue-light text-white shadow-lg shadow-brand-blue/20',
      bullets: ['CRM, O.S. & WhatsApp IA', 'Radar de Vencimentos', 'Financeiro PJ & Equipe'],
      cta: 'Ver Planos B2B',
      prefixoPreco: 'A partir de ',
    },
    {
      perfil: 'cac_individual',
      plano: '.22LR',
      titulo: 'Atirador / CAC',
      icone: Smartphone,
      corIcone: 'text-brand-green',
      corIconeBg: 'bg-brand-green/15 border-brand-green/30',
      corBorda: 'border-brand-green/35 hover:border-brand-green/70',
      corBadge: 'bg-brand-green/20 text-brand-green border border-brand-green/40',
      corBotao: 'bg-brand-green hover:bg-green-400 text-brand-dark shadow-lg shadow-brand-green/20',
      bullets: ['Acervo Offline-First', 'Alertas CR, CRAF, GT & IBAMA', 'App no Celular (PWA)'],
      cta: 'Assinar App CAC',
    },
  ];

  const planosTabela: CodigoPlano[] = ['Psicólogo PF', 'Instrutor IAT', '.357mag', '.308win', '.22LR'];

  return (
    <div className="min-h-screen bg-brand-dark text-white flex flex-col relative overflow-x-hidden">
      {/* Luzes de Fundo (Neon Glows) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-40 -left-40 w-[460px] h-[460px] rounded-full bg-brand-blue/10 blur-[120px]" />
        <div className="absolute top-20 right-0 w-[420px] h-[420px] rounded-full bg-purple-600/10 blur-[130px]" />
        <div className="absolute top-[45%] left-1/3 w-[380px] h-[380px] rounded-full bg-amber-500/5 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 w-[480px] h-[480px] rounded-full bg-brand-green/5 blur-[140px]" />
      </div>

      {/* Top Navbar */}
      <header className="sticky top-0 border-b border-brand-dark-5/60 bg-brand-dark/80 backdrop-blur-xl z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-3 text-left"
          >
            <img
              src="/usar no site/LOGO PORTAL SEM FRASE.png"
              alt="Portal G-CAC Logo"
              className="h-11 w-11 object-contain"
            />
            <div>
              <span className="text-lg font-black tracking-wider text-white block leading-none">PORTAL G-CAC</span>
              <span className="block text-[9px] text-brand-green font-bold tracking-widest uppercase mt-1">
                Ecossistema SaaS
              </span>
            </div>
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-xs font-bold uppercase tracking-wider text-gray-300">
            <button
              type="button"
              onClick={() => {
                setAbaDestaque('psicologa');
                rolarPara('solucoes');
              }}
              className="hover:text-purple-400 transition-colors"
            >
              Psicólogos PF
            </button>
            <button
              type="button"
              onClick={() => {
                setAbaDestaque('instrutor');
                rolarPara('solucoes');
              }}
              className="hover:text-amber-400 transition-colors"
            >
              Instrutores IAT
            </button>
            <button
              type="button"
              onClick={() => {
                setAbaDestaque('despachante');
                rolarPara('solucoes');
              }}
              className="hover:text-brand-blue-light transition-colors"
            >
              Despachantes
            </button>
            <button type="button" onClick={() => rolarPara('trilha')} className="hover:text-white transition-colors">
              Qual meu Plano?
            </button>
            <button type="button" onClick={() => rolarPara('planos')} className="hover:text-brand-green transition-colors">
              Planos
            </button>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {estaAutenticado ? (
              <button
                type="button"
                onClick={() => navigate(obterRotaInicialUsuario(usuario, temAcessoRecurso))}
                className="bg-brand-blue/15 hover:bg-brand-blue/25 text-brand-blue-light border border-brand-blue/40 px-4 sm:px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold transition-all shadow-md"
              >
                Acessar Painel
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="bg-brand-dark-3/80 hover:bg-brand-dark-4 border border-brand-dark-5 text-gray-200 hover:text-white px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold transition-all"
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/cadastro')}
                  className="bg-brand-blue hover:bg-brand-blue-light text-white px-4 sm:px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider font-black transition-all shadow-lg shadow-brand-blue/25 active:scale-95"
                >
                  Começar Agora
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-grow relative z-10">
        {/* ── SEÇÃO 1: HERO + 4 PERFIS ──────────────────────────────────────── */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-14 md:pt-16 md:pb-20">
          <div className="text-center max-w-4xl mx-auto mb-10 md:mb-14">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-blue/10 border border-brand-blue/25 text-brand-blue-light text-[11px] font-black uppercase tracking-widest mb-5">
              <Sparkles size={13} className="text-purple-400" />
              Plataforma Integrada • Polícia Federal &amp; CAC
            </div>
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white uppercase leading-[1.05] mb-5">
              O Sistema Completo do{' '}
              <span className="bg-gradient-to-r from-brand-blue-light via-purple-400 to-brand-green bg-clip-text text-transparent">
                Ecossistema Bélico
              </span>
            </h1>
            <p className="text-gray-400 text-base sm:text-lg md:text-xl leading-relaxed max-w-3xl mx-auto">
              Gestão inteligente com IA, agenda de laudos, controle financeiro, leitura automática de CNH/RG e alertas
              no celular — <strong className="text-gray-200">feito sob medida para cada profissional.</strong>
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
              <button
                type="button"
                onClick={() => rolarPara('trilha')}
                className="inline-flex items-center gap-2 bg-white hover:bg-gray-100 text-brand-dark font-black px-6 py-3 rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg active:scale-95"
              >
                <Compass size={15} />
                Descobrir meu Plano em 15s
              </button>
              <button
                type="button"
                onClick={() => rolarPara('planos')}
                className="inline-flex items-center gap-2 bg-brand-dark-2/80 hover:bg-brand-dark-3 border border-brand-dark-5 text-gray-200 font-bold px-6 py-3 rounded-xl text-xs uppercase tracking-wider transition-all"
              >
                Comparar Planos e Valores
                <ArrowRight size={14} />
              </button>
            </div>
          </div>

          {/* Título Escolha seu Perfil */}
          <div className="flex items-center justify-center gap-2 mb-6">
            <span className="h-px w-10 bg-brand-dark-5" />
            <span className="text-xs font-black uppercase tracking-widest text-gray-400">Escolha o seu perfil</span>
            <span className="h-px w-10 bg-brand-dark-5" />
          </div>

          {/* Grade dos 4 Perfis */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {cardsHero.map((card) => {
              const Icone = card.icone;
              const precoMensal = PLANOS_COMERCIAIS[card.plano].precoMensal;
              return (
                <div
                  key={card.perfil}
                  className={`flex flex-col justify-between bg-brand-dark-2/60 border ${card.corBorda} rounded-2xl p-6 backdrop-blur-md shadow-2xl transition-all duration-300 hover:-translate-y-1 relative overflow-hidden`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-4">
                      <div className={`w-12 h-12 rounded-xl border ${card.corIconeBg} flex items-center justify-center`}>
                        <Icone size={22} className={card.corIcone} />
                      </div>
                      {card.badge && (
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${card.corBadge}`}>
                          {card.badge}
                        </span>
                      )}
                    </div>

                    <h2 className="text-base font-black text-white uppercase tracking-tight mb-3">{card.titulo}</h2>

                    <ul className="space-y-2 mb-5">
                      {card.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2 text-xs text-gray-300 leading-snug">
                          <Check size={14} className={`${card.corIcone} flex-shrink-0 mt-0.5`} />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-brand-dark-5/60 mt-auto">
                    <div className="mb-3.5">
                      {card.prefixoPreco && (
                        <span className="text-[11px] text-gray-400 font-semibold block">{card.prefixoPreco}</span>
                      )}
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-black text-white">{formatarMoedaBR(precoMensal)}</span>
                        <span className="text-xs text-gray-400 font-semibold">/mês</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAbaDestaque(card.perfil);
                        rolarPara('solucoes');
                      }}
                      className={`w-full py-3 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${card.corBotao}`}
                    >
                      {card.cta}
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selos de Diferenciais Exclusivos */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { icone: ScanLine, label: 'Leitura de CNH / RG / CIN por IA', cor: 'text-purple-400' },
              { icone: Lock, label: 'Cofre Privado de Documentos (LGPD)', cor: 'text-amber-400' },
              { icone: Smartphone, label: 'App iPhone & Android + Push Diário', cor: 'text-brand-blue-light' },
              { icone: BookOpen, label: 'Manual Personalizado em PDF com IA', cor: 'text-brand-green' },
            ].map((item) => {
              const Icone = item.icone;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 bg-brand-dark-2/40 border border-brand-dark-5/50 rounded-xl px-4 py-3 text-xs font-semibold text-gray-300"
                >
                  <Icone size={16} className={`${item.cor} flex-shrink-0`} />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── SEÇÃO 2: DESTAQUE APRESENTATIVO (PSICÓLOGOS PF, IAT, DESPACHANTE, CAC) ── */}
        <section id="solucoes" className="border-t border-brand-dark-5/50 bg-brand-dark-2/25 py-16 md:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-10">
              <span className="text-xs font-black uppercase tracking-widest text-purple-400 block mb-2">
                Apresentação por Perfil Profissional
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-white uppercase tracking-tight">
                Veja o que o Portal G-CAC faz na sua rotina
              </h2>
              <p className="text-gray-400 text-sm sm:text-base mt-2">
                Selecione o seu perfil abaixo para explorar os módulos exclusivos — com destaque especial para{' '}
                <strong className="text-purple-300">Psicólogos Credenciados PF</strong> e{' '}
                <strong className="text-amber-300">Instrutores de Tiro (IAT)</strong>.
              </p>
            </div>

            {/* Abas de Seleção de Perfil */}
            <div className="flex flex-wrap justify-center gap-2.5 mb-8">
              {[
                { id: 'psicologa' as AbaDestaque, label: 'Psicólogo Credenciado PF', icone: Brain, ativo: 'bg-purple-600 text-white border-purple-400 shadow-lg shadow-purple-900/40' },
                { id: 'instrutor' as AbaDestaque, label: 'Instrutor de Tiro (IAT)', icone: Crosshair, ativo: 'bg-amber-500 text-brand-dark border-amber-300 shadow-lg shadow-amber-900/40' },
                { id: 'despachante' as AbaDestaque, label: 'Despachante Bélico', icone: Briefcase, ativo: 'bg-brand-blue text-white border-brand-blue-light shadow-lg shadow-brand-blue/30' },
                { id: 'cac_individual' as AbaDestaque, label: 'Atirador / CAC', icone: Smartphone, ativo: 'bg-brand-green text-brand-dark border-green-300 shadow-lg shadow-brand-green/30' },
              ].map((tab) => {
                const Icone = tab.icone;
                const selecionado = abaDestaque === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAbaDestaque(tab.id)}
                    className={`flex items-center gap-2 px-4 sm:px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider border transition-all ${
                      selecionado
                        ? tab.ativo
                        : 'bg-brand-dark-3/70 text-gray-300 border-brand-dark-5 hover:border-gray-500 hover:text-white'
                    }`}
                  >
                    <Icone size={15} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Painel Apresentativo do Perfil Selecionado */}
            <div
              className={`bg-brand-dark-2/70 border ${destaqueAtual.corBorda} rounded-3xl p-6 sm:p-10 backdrop-blur-md shadow-2xl`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 pb-8 border-b border-brand-dark-5/60">
                <div className="max-w-3xl">
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${destaqueAtual.corBg} ${destaqueAtual.corAcento} border ${destaqueAtual.corBorda} mb-3`}
                  >
                    {destaqueAtual.badge}
                  </span>
                  <h3 className="text-xl sm:text-3xl font-black text-white tracking-tight">
                    {destaqueAtual.titulo}
                  </h3>
                  <p className="text-gray-300 text-sm sm:text-base mt-2.5 leading-relaxed">
                    {destaqueAtual.subtitulo}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => irParaCadastro(abaDestaque, destaqueAtual.planoRecomendado)}
                    className={`px-6 py-3.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg ${destaqueAtual.corBotao}`}
                  >
                    {destaqueAtual.ctaLabel}
                    <ArrowRight size={15} />
                  </button>
                  <span className="text-[11px] text-gray-400 text-center font-semibold">
                    A partir de{' '}
                    <strong className="text-white">
                      {formatarMoedaBR(obterValorMensalEquivalente(destaqueAtual.planoRecomendado, 'anual'))}/mês
                    </strong>{' '}
                    no plano anual
                  </span>
                </div>
              </div>

              {/* Grade de Funcionalidades do Perfil */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-8">
                {destaqueAtual.recursos.map((rec) => {
                  const Icone = rec.icone;
                  return (
                    <div
                      key={rec.titulo}
                      className="bg-brand-dark-3/60 border border-brand-dark-5/60 rounded-2xl p-5 hover:border-gray-600 transition-colors"
                    >
                      <div
                        className={`w-10 h-10 rounded-xl ${destaqueAtual.corBg} border ${destaqueAtual.corBorda} flex items-center justify-center mb-3.5`}
                      >
                        <Icone size={18} className={destaqueAtual.corAcento} />
                      </div>
                      <h4 className="text-sm font-black text-white mb-1.5">{rec.titulo}</h4>
                      <p className="text-xs text-gray-400 leading-relaxed">{rec.descricao}</p>
                    </div>
                  );
                })}
              </div>

              {/* Faixa de Retorno (ROI) */}
              <div className="mt-7 bg-brand-dark-3/90 border border-brand-dark-5 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 size={20} className={`${destaqueAtual.corAcento} flex-shrink-0 mt-0.5`} />
                  <p className="text-xs sm:text-sm text-gray-200 leading-relaxed">{destaqueAtual.provaValor}</p>
                </div>
                <button
                  type="button"
                  onClick={() => rolarPara('planos')}
                  className="text-xs font-black uppercase tracking-wider text-white hover:underline shrink-0 flex items-center gap-1"
                >
                  Ver valores completos <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ── SEÇÃO 3: TRILHA RÁPIDA DE PERGUNTAS ("QUAL MEU PERFIL?") ─────── */}
        <section id="trilha" className="py-16 md:py-20">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-gradient-to-br from-brand-dark-2 via-brand-dark-3/90 to-brand-dark-2 border border-brand-blue/30 rounded-3xl p-6 sm:p-10 shadow-2xl relative overflow-hidden">
              <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-purple-500/10 blur-3xl pointer-events-none" />

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-brand-blue-light bg-brand-blue/10 border border-brand-blue/25 px-3 py-1 rounded-full mb-2">
                    <Compass size={12} /> Trilha Interativa de Perfil
                  </span>
                  <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight">
                    Não sabe qual plano escolher? Descubra em 2 cliques
                  </h2>
                </div>
                {passoTrilha > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPassoTrilha(1);
                      setRespostaAtividade(null);
                      setRespostaEquipeDespachante(null);
                    }}
                    className="text-xs text-gray-400 hover:text-white underline font-semibold self-start sm:self-center"
                  >
                    Recomeçar trilha
                  </button>
                )}
              </div>

              {/* Passo 1: Qual sua atuação principal? */}
              {passoTrilha === 1 && (
                <div className="space-y-4">
                  <p className="text-sm text-gray-300 font-semibold">
                    1. Qual é a sua principal atuação hoje no mercado bélico?
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {[
                      {
                        tipo: 'psicologa' as TipoPerfilLead,
                        titulo: 'Sou Psicólogo(a) Credenciado(a) pela PF',
                        desc: 'Aplico avaliações psicológicas para manuseio de arma de fogo e recebo candidatos de despachantes.',
                        icone: Brain,
                        cor: 'hover:border-purple-400/70 text-purple-400',
                      },
                      {
                        tipo: 'instrutor' as TipoPerfilLead,
                        titulo: 'Sou Instrutor de Tiro (IAT) Credenciado',
                        desc: 'Aplico laudos de capacidade técnica em clubes/estandes e/ou ministro cursos de tiro.',
                        icone: Crosshair,
                        cor: 'hover:border-amber-400/70 text-amber-400',
                      },
                      {
                        tipo: 'despachante' as TipoPerfilLead,
                        titulo: 'Tenho Escritório de Despachante Bélico',
                        desc: 'Faço processos de CR, CRAF, GT, transferências e IBAMA para clientes.',
                        icone: Briefcase,
                        cor: 'hover:border-brand-blue-light/70 text-brand-blue-light',
                      },
                      {
                        tipo: 'cac_individual' as TipoPerfilLead,
                        titulo: 'Sou Atirador, Caçador ou Colecionador (CAC)',
                        desc: 'Quero organizar meu próprio acervo pessoal e receber alertas de vencimento.',
                        icone: UserCheck,
                        cor: 'hover:border-brand-green/70 text-brand-green',
                      },
                    ].map((op) => {
                      const Icone = op.icone;
                      return (
                        <button
                          key={op.tipo}
                          type="button"
                          onClick={() => {
                            setRespostaAtividade(op.tipo);
                            if (op.tipo === 'despachante') {
                              setPassoTrilha(2);
                            } else {
                              setPassoTrilha(3);
                            }
                          }}
                          className={`text-left bg-brand-dark-4/80 border border-brand-dark-5 ${op.cor} rounded-2xl p-4 sm:p-5 transition-all hover:bg-brand-dark-4 group`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="p-2.5 rounded-xl bg-brand-dark-3 border border-brand-dark-5 shrink-0">
                              <Icone size={20} />
                            </div>
                            <div>
                              <h3 className="text-sm font-black text-white group-hover:text-white">{op.titulo}</h3>
                              <p className="text-xs text-gray-400 mt-1 leading-relaxed">{op.desc}</p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Passo 2 (somente Despachante): Tamanho da equipe */}
              {passoTrilha === 2 && (
                <div className="space-y-4">
                  <p className="text-sm text-gray-300 font-semibold">
                    2. Qual o porte atual do seu escritório de despachante?
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setRespostaEquipeDespachante('ate4');
                        setPassoTrilha(3);
                      }}
                      className="text-left bg-brand-dark-4/80 border border-brand-dark-5 hover:border-brand-blue-light rounded-2xl p-5 transition-all"
                    >
                      <span className="text-xs font-black uppercase text-brand-blue-light">Até 4 pessoas</span>
                      <h3 className="text-base font-black text-white mt-1">Atuo sozinho ou equipe enxuta</h3>
                      <p className="text-xs text-gray-400 mt-1.5">
                        Preciso de CRM, O.S., Orçamentos, Recibos, Radar de Vencimentos e Financeiro PJ.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRespostaEquipeDespachante('ilimitado');
                        setPassoTrilha(3);
                      }}
                      className="text-left bg-brand-dark-4/80 border border-brand-dark-5 hover:border-brand-blue-light rounded-2xl p-5 transition-all"
                    >
                      <span className="text-xs font-black uppercase text-brand-green">Operação Completa / Pro</span>
                      <h3 className="text-base font-black text-white mt-1">Equipe maior + WhatsApp IA</h3>
                      <p className="text-xs text-gray-400 mt-1.5">
                        Quero acessos ilimitados, atendimento WhatsApp com IA, ponto, contabilidade e suporte prioritário.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Passo 3: Resultado recomendado */}
              {passoTrilha === 3 && resultadoTrilha && (
                <div className="bg-brand-dark-4/90 border border-brand-dark-5 rounded-2xl p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <span
                        className={`inline-block text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full border ${resultadoTrilha.corBadge} mb-2`}
                      >
                        Recomendação Ideal para Você
                      </span>
                      <h3 className="text-xl sm:text-2xl font-black text-white">{resultadoTrilha.titulo}</h3>
                      <p className="text-xs sm:text-sm text-gray-300 mt-1.5 leading-relaxed max-w-2xl">
                        {resultadoTrilha.motivo}
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0 bg-brand-dark-3 border border-brand-dark-5 rounded-xl px-5 py-3.5">
                      <span className="text-[10px] text-gray-400 font-bold uppercase block">A partir de (Anual)</span>
                      <span className="text-2xl font-black text-white">
                        {formatarMoedaBR(obterValorMensalEquivalente(resultadoTrilha.plano, 'anual'))}
                      </span>
                      <span className="text-xs text-gray-400">/mês</span>
                      <span className="block text-[10px] text-brand-green font-bold mt-0.5">
                        ou {formatarMoedaBR(PLANOS_COMERCIAIS[resultadoTrilha.plano].precoMensal)}/mês no mensal
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => irParaCadastro(resultadoTrilha.perfil, resultadoTrilha.plano)}
                      className={`flex-1 py-3.5 px-5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg ${resultadoTrilha.corBotao}`}
                    >
                      Iniciar Pré-Cadastro neste Plano
                      <ArrowRight size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAbaDestaque(resultadoTrilha.perfil);
                        rolarPara('solucoes');
                      }}
                      className="px-5 py-3.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-brand-dark-3 hover:bg-brand-dark-2 border border-brand-dark-5 text-gray-200 transition-all"
                    >
                      Ver Recursos do Perfil
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ── SEÇÃO 4: PLANOS E PREÇOS (CENÁRIO A) ──────────────────────────── */}
        <section id="planos" className="border-t border-brand-dark-5/50 bg-brand-dark-2/25 py-16 md:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-10">
              <span className="text-xs font-black uppercase tracking-widest text-brand-green block mb-2">
                Planos Transparentes • Sem Surpresas
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-white uppercase tracking-tight">
                Invista no plano exato do seu perfil
              </h2>
              <p className="text-gray-400 text-sm sm:text-base mt-2">
                Economize <strong className="text-white">10% no Semestral</strong> ou{' '}
                <strong className="text-brand-green">12% no Anual</strong>.
              </p>

              {/* Toggle Mensal / Semestral / Anual */}
              <div className="inline-flex flex-wrap justify-center bg-brand-dark-3 border border-brand-dark-5 p-1.5 rounded-2xl gap-1 mt-6">
                {(['mensal', 'semestral', 'anual'] as FrequenciaPlano[]).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setFrequencia(freq)}
                    className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                      frequencia === freq
                        ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/30'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {freq === 'mensal' && 'Mensal'}
                    {freq === 'semestral' && 'Semestral (-10%)'}
                    {freq === 'anual' && 'Anual (-12%)'}
                  </button>
                ))}
              </div>
            </div>

            {/* Cards dos 5 Planos (Cenário A) */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-5 items-stretch">
              {planosTabela.map((codigo) => {
                const p = PLANOS_COMERCIAIS[codigo];
                const valorMes = obterValorMensalEquivalente(codigo, frequencia);
                const valorTotal = obterValorTotalPlano(codigo, frequencia);

                const estilos =
                  p.corTema === 'purple'
                    ? {
                        borda: 'border-purple-500/45 hover:border-purple-400',
                        badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
                        check: 'text-purple-400',
                        botao: 'bg-purple-600 hover:bg-purple-500 text-white',
                      }
                    : p.corTema === 'amber'
                    ? {
                        borda: 'border-amber-500/45 hover:border-amber-400',
                        badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
                        check: 'text-amber-400',
                        botao: 'bg-amber-500 hover:bg-amber-400 text-brand-dark',
                      }
                    : p.corTema === 'blue'
                    ? {
                        borda: 'border-brand-blue/45 hover:border-brand-blue-light',
                        badge: 'bg-brand-blue/20 text-brand-blue-light border-brand-blue/40',
                        check: 'text-brand-blue-light',
                        botao: 'bg-brand-blue hover:bg-brand-blue-light text-white',
                      }
                    : {
                        borda: 'border-brand-green/40 hover:border-brand-green',
                        badge: 'bg-brand-green/20 text-brand-green border-brand-green/40',
                        check: 'text-brand-green',
                        botao: 'bg-brand-green hover:bg-green-400 text-brand-dark',
                      };

                return (
                  <div
                    key={codigo}
                    className={`flex flex-col justify-between bg-brand-dark-2/75 border ${estilos.borda} rounded-2xl p-5 backdrop-blur-md shadow-xl transition-all`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3 min-h-[24px]">
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${estilos.badge}`}>
                          {p.badge || p.codigo}
                        </span>
                        {p.valorSetup > 0 ? (
                          <span className="text-[10px] font-bold text-gray-300">
                            Instalação {formatarMoedaBR(p.valorSetup)}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-brand-green">Sem Instalação</span>
                        )}
                      </div>

                      <h3 className="text-base font-black text-white leading-tight">{p.nomeExibicao}</h3>
                      <p className="text-[11px] text-gray-400 font-semibold mt-0.5">{p.subtitulo}</p>

                      <div className="my-4 pb-4 border-b border-brand-dark-5/60">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-black text-white">{formatarMoedaBR(valorMes)}</span>
                          <span className="text-xs text-gray-400">/mês</span>
                        </div>
                        {frequencia !== 'mensal' ? (
                          <p className="text-[11px] text-brand-green font-bold mt-1">
                            Total {formatarMoedaBR(valorTotal)}/{frequencia === 'semestral' ? 'semestre' : 'ano'}
                          </p>
                        ) : (
                          <p className="text-[11px] text-gray-500 font-semibold mt-1">Cobrança mensal sem fidelidade</p>
                        )}
                        {p.valorSetup > 0 && (
                          <p className="text-[10px] text-gray-400 mt-1.5 leading-snug">
                            + <strong className="text-gray-200">{formatarMoedaBR(p.valorSetup)}</strong> ({p.descricaoSetup.toLowerCase()})
                          </p>
                        )}
                      </div>

                      <ul className="space-y-2 mb-6">
                        {p.destaques.map((d) => (
                          <li key={d} className="flex items-start gap-2 text-[11px] text-gray-300 leading-snug">
                            <Check size={13} className={`${estilos.check} flex-shrink-0 mt-0.5`} />
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => irParaCadastro(p.perfil, p.codigo)}
                      className={`w-full py-3 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 mt-auto ${estilos.botao}`}
                    >
                      Escolher Plano
                      <ArrowRight size={14} />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Faixa Indicação Cruzada + Dúvida Comercial */}
            <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-purple-500/10 border border-purple-500/30 rounded-2xl p-5 flex items-start gap-3.5">
                <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-300 shrink-0">
                  <Gift size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white">Programa Indicação Cruzada de Parceiros</h4>
                  <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                    Indique um Psicólogo PF, Instrutor IAT ou Despachante parceiro e, após a ativação dele,{' '}
                    <strong className="text-purple-300">ganhe 1 mês grátis na sua assinatura</strong>.
                  </p>
                </div>
              </div>

              <div className="bg-brand-dark-3/80 border border-brand-dark-5 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-black text-white">Quer uma demonstração rápida ao vivo?</h4>
                  <p className="text-xs text-gray-400 mt-1">
                    Fale com nosso time comercial no WhatsApp e veja o sistema rodando no seu perfil.
                  </p>
                </div>
                <a
                  href={`https://wa.me/5564999959865?text=${encodeURIComponent(
                    'Olá! Conheci o Portal G-CAC e gostaria de tirar dúvidas sobre os planos para meu perfil.'
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-black font-black px-5 py-3 rounded-xl text-xs uppercase tracking-wider shrink-0 transition-all"
                >
                  <MessageCircle size={15} />
                  Falar no WhatsApp
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ── SEÇÃO 5: FAIXA SECUNDÁRIA DISCRETA — ESCRITÓRIO GCAC DESPACHANTE BÉLICO ── */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="bg-brand-dark-2/50 border border-brand-dark-5/70 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 p-1.5 rounded-xl bg-brand-green/10 border border-brand-green/25 flex items-center justify-center shrink-0">
                <img
                  src="/usar no site/DESPACHANTE BÉLICO.png"
                  alt="GCAC Despachante Bélico"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-brand-green block">
                  Escritório Parceiro de Assessoria Documental
                </span>
                <p className="text-sm text-gray-200 font-semibold mt-0.5">
                  Precisa de assessoria para emitir ou renovar CR, CRAF, GT na{' '}
                  <strong className="text-white">Polícia Federal</strong> ou documentos do <strong className="text-white">IBAMA</strong>?
                  Conheça o escritório <strong className="text-white">GCAC Despachante Bélico</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/solicitar-servico')}
              className="inline-flex items-center justify-center gap-2 bg-brand-green/10 hover:bg-brand-green/20 text-brand-green border border-brand-green/35 font-black px-5 py-3 rounded-xl text-xs uppercase tracking-wider transition-all shrink-0 w-full md:w-auto"
            >
              Solicitar Assessoria
              <ArrowRight size={14} />
            </button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="py-6 border-t border-brand-dark-5/50 text-center text-xs text-gray-500 relative z-10 bg-brand-dark-2/20">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>Portal G-CAC © {new Date().getFullYear()} — Plataforma SaaS do Ecossistema Bélico</p>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate('/termos')} className="hover:text-white transition-colors">
              Termos de Uso
            </button>
            <span>•</span>
            <button type="button" onClick={() => navigate('/privacidade')} className="hover:text-white transition-colors">
              Política de Privacidade
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
