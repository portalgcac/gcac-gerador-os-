import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, FileText, Plus, Settings, LogOut, Cloud, CloudOff, Loader, X, Users, Receipt, Calendar, BarChart3, ListTodo, Bell, Shield, FileSpreadsheet, Building2, UserPlus, MessageSquare, BadgeDollarSign, Target, Scale, ArrowRightLeft, Menu, Clock, Crosshair, Calculator, Bot, Sparkles, GraduationCap
} from 'lucide-react';
import { useAuth, EMPRESA_PRINCIPAL_ID } from '../../context/AuthContext';
import { supabase } from '../../db/supabase';
import { useOrdens } from '../../context/OrdensContext';
import { useStatusConexao } from '../../hooks/useStatusConexao';
import { useLembretes } from '../../context/LembretesContext';
import { useNotificacoesSistema } from '../../context/NotificacoesSistemaContext';
import { NotificacoesDropdown } from './NotificacoesDropdown';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { isServicoPendenteProtocolar } from '../../utils/formatters';

export const LINKS_MENU_BASE = [
  { to: '/dashboard',     label: 'Painel',                icon: LayoutDashboard, slug: 'painel' },
  { to: '/chat-whatsapp', label: 'Chat WhatsApp',         icon: MessageSquare,   slug: 'chat-whatsapp' },
  { to: '/rotina',        label: 'Rotina Diária',         icon: ListTodo,        slug: 'rotina' },
  { to: '/ordens',        label: 'Ordens de Serviço',     icon: FileText,        slug: 'ordens' },
  { to: '/orcamentos',    label: 'Orçamentos',            icon: Receipt,         slug: 'orcamentos' },
  { to: '/armas-venda',   label: 'Armas à Venda',         icon: Crosshair,       slug: 'armas-venda' },
  { to: '/clientes',      label: 'Meus Clientes',         icon: Users,           slug: 'clientes' },
  { to: '/agenda',        label: 'Agenda / Lembretes',    icon: ListTodo,        slug: 'agenda' },
  { to: '/agendamentos',  label: 'Agendamentos de Laudos', icon: Calendar,        slug: 'agendamentos' },
  { to: '/cursos',        label: 'Cursos & Treinamentos',  icon: GraduationCap,   slug: 'cursos' },
  { to: '/declaracoes',   label: 'Declarações',           icon: FileText,        slug: 'declaracoes' },
  { to: '/ia-copiloto',   label: 'Configuração IA & URA', icon: Bot,             slug: 'ia-copiloto' },
  { to: '/recibos',       label: 'Recibos',               icon: Receipt,         slug: 'recibos' },
  { to: '/ponto',         label: 'Registro de Ponto',     icon: Clock,           slug: 'ponto' },
  { to: '/financeiro',    label: 'Financeiro',            icon: BarChart3,       slug: 'financeiro' },
  { to: '/contabilidade', label: 'Contabilidade',         icon: Calculator,      slug: 'contabilidade' },
  { to: '/relatorios',    label: 'Relatórios',            icon: FileSpreadsheet, slug: 'relatorios' },
  { to: '/equipe',        label: 'Equipe do Escritório',  icon: Shield,          slug: 'equipe' },
  { to: '/configuracoes', label: 'Configurações',         icon: Settings,        slug: 'config' },
];

export const ORDEM_MENU_OPERACIONAL_PADRAO = LINKS_MENU_BASE.map(l => l.slug);

export const ORDEM_MENU_ALFABETICA = [...LINKS_MENU_BASE]
  .sort((a, b) => a.label.localeCompare(b.label))
  .map(l => l.slug);

const getChaveOrdemMenu = (empresaId?: string) =>
  `gcac_ordem_menu_${empresaId || 'default'}`;

export function obterOrdemMenuSalva(empresaId?: string): string[] {
  try {
    const raw =
      (empresaId ? localStorage.getItem(getChaveOrdemMenu(empresaId)) : null) ||
      localStorage.getItem(getChaveOrdemMenu('default'));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        let existentes = parsed.filter(slug => LINKS_MENU_BASE.some(l => l.slug === slug));
        if (!existentes.includes('chat-whatsapp')) {
          const idxPainel = existentes.indexOf('painel');
          if (idxPainel !== -1) {
            existentes.splice(idxPainel + 1, 0, 'chat-whatsapp');
          } else {
            existentes.unshift('chat-whatsapp');
          }
        }
        const faltantes = ORDEM_MENU_OPERACIONAL_PADRAO.filter(slug => !existentes.includes(slug));
        return [...existentes, ...faltantes];
      }
    }
  } catch {
    // fallback silencioso
  }
  return ORDEM_MENU_OPERACIONAL_PADRAO;
}

export function salvarOrdemMenu(slugs: string[], empresaId?: string) {
  try {
    const validos = slugs.filter(slug => LINKS_MENU_BASE.some(l => l.slug === slug));
    const faltantes = ORDEM_MENU_OPERACIONAL_PADRAO.filter(slug => !validos.includes(slug));
    const listaFinal = [...validos, ...faltantes];
    if (empresaId) {
      localStorage.setItem(getChaveOrdemMenu(empresaId), JSON.stringify(listaFinal));
    }
    localStorage.setItem(getChaveOrdemMenu('default'), JSON.stringify(listaFinal));
    window.dispatchEvent(new CustomEvent('gcac-menu-order-changed'));
  } catch (e) {
    console.error('Erro ao salvar ordem do menu:', e);
  }
}

export function ordenarLinksMenu<T extends { slug: string }>(listaLinks: T[], empresaId?: string): T[] {
  const ordem = obterOrdemMenuSalva(empresaId);
  return [...listaLinks].sort((a, b) => {
    const idxA = ordem.indexOf(a.slug);
    const idxB = ordem.indexOf(b.slug);
    const posA = idxA === -1 ? 999 : idxA;
    const posB = idxB === -1 ? 999 : idxB;
    return posA - posB;
  });
}

const linksPortalSaaS = [
  { to: '/portal-admin?tab=empresas', label: 'Profissionais & Escritórios (B2B)', icon: Building2, tab: 'empresas' },
  { to: '/portal-admin?tab=cacs', label: 'Atiradores & CACs (B2C)', icon: Target, tab: 'cacs' },
  { to: '/portal-admin?tab=faturamento', label: 'Faturamento de Licenças', icon: BadgeDollarSign, tab: 'faturamento' },
  { to: '/portal-admin?tab=relatorios', label: 'Relatórios & Métricas', icon: BarChart3, tab: 'relatorios' },
  { to: '/portal-admin?tab=regulatorio', label: 'Alertas Regulatórios', icon: Scale, tab: 'regulatorio' },
  { to: '/portal-admin?tab=leads', label: 'Pré-Cadastros (Leads)', icon: UserPlus, tab: 'leads' },
  { to: '/portal-admin?tab=broadcast', label: 'Central de Notificações', icon: Bell, tab: 'broadcast' },
  { to: '/portal-admin?tab=chamados', label: 'Chamados do Site', icon: MessageSquare, tab: 'chamados' },
  { to: '/portal-admin?tab=site', label: 'Site Institucional', icon: Settings, tab: 'site' },
  { to: '/portal-admin?tab=socios', label: 'Sócios do Portal', icon: Shield, tab: 'socios' },
];

export const temAcessoLink = (link: typeof LINKS_MENU_BASE[0], usuario: any, temAcessoRecurso: (r: string) => boolean) => {
  if (usuario?.tipoConta === 'cac_individual') {
    return (link.slug === 'clientes' && link.to === '/clientes') || link.slug === 'agenda' || link.slug === 'config';
  }

  if (usuario?.tipoConta === 'psicologa') {
    const permitidoNoPerfil =
      link.slug === 'agendamentos' ||
      (link.slug === 'clientes' && link.to === '/clientes') ||
      link.slug === 'financeiro' ||
      link.slug === 'config';
    if (!permitidoNoPerfil) return false;
    if (usuario?.role === 'admin') return true;
    const perms: string[] = usuario?.permissoes || [];
    if (link.slug === 'agendamentos') return perms.includes('agendamentos') || perms.includes('modulo_agendamentos');
    if (link.slug === 'clientes') return perms.includes('clientes') || perms.includes('modulo_clientes');
    if (link.slug === 'financeiro') return perms.includes('financeiro') || perms.some(p => p.startsWith('fin_'));
    if (link.slug === 'config') return perms.includes('config') || perms.some(p => p.startsWith('config_'));
    return false;
  }

  if (usuario?.tipoConta === 'instrutor') {
    const permitidoNoPerfil =
      link.slug === 'agendamentos' ||
      link.slug === 'cursos' ||
      (link.slug === 'clientes' && link.to === '/clientes') ||
      link.slug === 'financeiro' ||
      link.slug === 'config';
    if (!permitidoNoPerfil) return false;
    if (usuario?.role === 'admin') return true;
    const perms: string[] = usuario?.permissoes || [];
    if (link.slug === 'agendamentos') return perms.includes('agendamentos') || perms.includes('modulo_agendamentos');
    if (link.slug === 'cursos') return perms.includes('cursos') || perms.includes('modulo_cursos');
    if (link.slug === 'clientes') return perms.includes('clientes') || perms.includes('modulo_clientes');
    if (link.slug === 'financeiro') return perms.includes('financeiro') || perms.some(p => p.startsWith('fin_'));
    if (link.slug === 'config') return perms.includes('config') || perms.some(p => p.startsWith('config_'));
    return false;
  }

  if (link.slug === 'cursos') {
    return false;
  }

  if (link.slug === 'equipe') {
    return usuario?.role === 'admin' && usuario?.tipoConta !== 'cac_individual';
  }

  if (link.slug === 'ponto') {
    return usuario?.tipoConta !== 'cac_individual';
  }

  if (link.slug === 'armas-venda') {
    return usuario?.tipoConta !== 'cac_individual';
  }

  if (link.slug === 'ia-copiloto' || link.slug === 'chat-whatsapp') {
    if (usuario?.tipoConta === 'cac_individual') return false;
    return temAcessoRecurso('modulo_ia_whatsapp');
  }

  // Verificar permissão no nível de usuário (suporta slugs de módulo e chaves granulares)
  const perms: string[] = usuario?.permissoes || [];
  const temPermissaoGranularSlug =
    (link.slug === 'painel' && perms.some(p => p.startsWith('dash_'))) ||
    (link.slug === 'rotina' && perms.includes('dash_atencao_diaria')) ||
    (link.slug === 'agenda' && perms.includes('dash_lembretes')) ||
    (link.slug === 'ordens' && perms.includes('modulo_ordens')) ||
    (link.slug === 'orcamentos' && perms.includes('modulo_orcamentos')) ||
    (link.slug === 'recibos' && perms.includes('modulo_recibos')) ||
    (link.slug === 'agendamentos' && perms.includes('modulo_agendamentos')) ||
    (link.slug === 'clientes' && (perms.includes('modulo_clientes') || perms.includes('modulo_clientes_cac'))) ||
    (link.slug === 'declaracoes' && (perms.includes('clientes') || perms.includes('modulo_clientes') || perms.includes('modulo_declaracoes'))) ||
    (link.slug === 'financeiro' && perms.some(p => p.startsWith('fin_'))) ||
    (link.slug === 'contabilidade' && perms.includes('modulo_contabilidade')) ||
    (link.slug === 'config' && perms.some(p => p.startsWith('config_')));

  const temPermissaoUser =
    perms.includes(link.slug) ||
    temPermissaoGranularSlug ||
    usuario?.role === 'admin';
  if (!temPermissaoUser) return false;

  // Verificar permissão no nível de empresa (tenant)
  if (link.slug === 'contabilidade') {
    return true;
  }

  // Verificar permissão no nível de empresa (tenant)
  if (link.slug === 'relatorios') {
    return temAcessoRecurso('modulo_ordens') || temAcessoRecurso('modulo_clientes') || temAcessoRecurso('fin_fluxo_caixa');
  }
  if (link.slug === 'financeiro') {
    return temAcessoRecurso('fin_fluxo_caixa') || temAcessoRecurso('fin_relatorio_equipe') || temAcessoRecurso('fin_exportacao') || temAcessoRecurso('fin_gestao_colaboradores');
  }
  if (link.slug === 'painel') {
    return temAcessoRecurso('dash_atencao_diaria') || temAcessoRecurso('dash_alertas_vencimento') || 
           temAcessoRecurso('dash_lembretes') || temAcessoRecurso('dash_resumo_os') || 
           temAcessoRecurso('dash_margem_operacional') || temAcessoRecurso('dash_resumo_operacional') || 
           temAcessoRecurso('dash_resumo_orcamentos') || temAcessoRecurso('dash_ordens_recentes');
  }
  if (link.slug === 'rotina') {
    return temAcessoRecurso('dash_atencao_diaria');
  }
  if (link.slug === 'agenda') {
    return temAcessoRecurso('dash_lembretes');
  }
  if (link.slug === 'orcamentos') {
    return temAcessoRecurso('modulo_orcamentos');
  }
  if (link.slug === 'ordens') {
    return temAcessoRecurso('modulo_ordens');
  }
  if (link.slug === 'recibos') {
    return temAcessoRecurso('modulo_recibos');
  }
  if (link.slug === 'agendamentos') {
    return temAcessoRecurso('modulo_agendamentos');
  }
  if (link.slug === 'clientes') {
    if (link.to === '/clientes-cac') {
      return temAcessoRecurso('modulo_clientes_cac');
    }
    return temAcessoRecurso('modulo_clientes');
  }
  if (link.slug === 'declaracoes') {
    return temAcessoRecurso('modulo_clientes') || temAcessoRecurso('modulo_declaracoes');
  }

  return true;
};

export function obterRotaInicialUsuario(
  usuario: any,
  temAcessoRecurso: (r: string) => boolean
): string {
  if (!usuario) return '/login';
  if (usuario.tipoConta === 'cac_individual') return '/agenda';
  if (usuario.tipoConta === 'psicologa' || usuario.tipoConta === 'instrutor') {
    if (usuario.role === 'admin') return '/agendamentos';
    const rotasEnxutas = usuario.tipoConta === 'instrutor'
      ? ['/agendamentos', '/cursos', '/clientes', '/financeiro', '/configuracoes']
      : ['/agendamentos', '/clientes', '/financeiro', '/configuracoes'];
    for (const rota of rotasEnxutas) {
      const link = LINKS_MENU_BASE.find(l => l.to === rota);
      if (link && temAcessoLink(link, usuario, temAcessoRecurso)) {
        return rota;
      }
    }
    return '/agendamentos';
  }

  const rotasPrioritarias = [
    '/dashboard',
    '/rotina',
    '/ordens',
    '/clientes',
    '/agendamentos',
    '/agenda',
    '/orcamentos',
    '/recibos',
    '/chat-whatsapp',
    '/financeiro',
    '/contabilidade',
    '/ponto',
    '/configuracoes'
  ];

  for (const rota of rotasPrioritarias) {
    const link = LINKS_MENU_BASE.find(l => l.to === rota);
    if (link && temAcessoLink(link, usuario, temAcessoRecurso)) {
      return rota;
    }
  }

  // Fallback seguro: Registro de Ponto é acessível para todos os colaboradores do escritório
  return '/ponto';
}

const filtrarLinks = (usuario: any, temAcessoRecurso: (r: string) => boolean) => {
  const acessiveis = LINKS_MENU_BASE.filter(link => temAcessoLink(link, usuario, temAcessoRecurso));
  if (usuario?.tipoConta === 'psicologa') {
    const ordemPsico = ['agendamentos', 'clientes', 'financeiro', 'config'];
    return [...acessiveis].sort((a, b) => ordemPsico.indexOf(a.slug) - ordemPsico.indexOf(b.slug));
  }
  if (usuario?.tipoConta === 'instrutor') {
    const ordemIat = ['agendamentos', 'cursos', 'clientes', 'financeiro', 'config'];
    return [...acessiveis].sort((a, b) => ordemIat.indexOf(a.slug) - ordemIat.indexOf(b.slug));
  }
  return ordenarLinksMenu(acessiveis, usuario?.empresaId);
};

const getLinkLabel = (link: typeof LINKS_MENU_BASE[0], usuario: any) => {
  if (usuario?.tipoConta === 'cac_individual') {
    if (link.slug === 'clientes') return 'Meu Acervo & CR';
    if (link.slug === 'agenda') return 'Meus Lembretes';
  }
  if (usuario?.tipoConta === 'psicologa') {
    if (link.slug === 'agendamentos') return 'Agendamentos';
    if (link.slug === 'clientes') return 'Clientes / Candidatos';
    if (link.slug === 'financeiro') return 'Financeiro';
    if (link.slug === 'config') return 'Configurações';
  }
  if (usuario?.tipoConta === 'instrutor') {
    if (link.slug === 'agendamentos') return 'Agenda / Laudos';
    if (link.slug === 'cursos') return 'Cursos & Aulas';
    if (link.slug === 'clientes') return 'Alunos / Candidatos';
    if (link.slug === 'financeiro') return 'Financeiro';
    if (link.slug === 'config') return 'Configurações';
  }
  return link.label;
};

interface SidebarProps {
  onClose?: () => void;
  isMobile?: boolean;
}

export function Sidebar({ onClose, isMobile }: SidebarProps = {}) {
  const { usuario, logout, temAcessoRecurso, contextoAtivo, ehGestorPrincipal } = useAuth();
  const { ordens, itensFila, sincronizarPendentes } = useOrdens();
  const { lembretes } = useLembretes();
  const { naoLidas } = useNotificacoesSistema();
  const online = useStatusConexao();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const currentTab = searchParams.get('tab') || 'empresas';

  const [, setVersaoOrdemMenu] = useState(0);
  const [despachanteVinculado, setDespachanteVinculado] = useState<string | null>(null);

  useEffect(() => {
    const handleMenuChanged = () => setVersaoOrdemMenu(v => v + 1);
    window.addEventListener('gcac-menu-order-changed', handleMenuChanged);
    window.addEventListener('storage', handleMenuChanged);
    return () => {
      window.removeEventListener('gcac-menu-order-changed', handleMenuChanged);
      window.removeEventListener('storage', handleMenuChanged);
    };
  }, []);

  useEffect(() => {
    if (usuario?.tipoConta === 'cac_individual' && usuario?.empresaId) {
      const fetchVinculo = async () => {
        try {
          const { data } = await supabase
            .from('vinculos_despachante_cac')
            .select('despachante_nome')
            .eq('cac_empresa_id', usuario.empresaId)
            .eq('status', 'ativo')
            .limit(1)
            .maybeSingle();
          if (data?.despachante_nome) {
            setDespachanteVinculado(data.despachante_nome);
          }
        } catch (err) {
          console.error('Erro ao buscar vinculo despachante:', err);
        }
      };
      fetchVinculo();
    }
  }, [usuario]);

  // Cálculo de pendências para a Rotina Diária (Fila para Protocolar + Conferir na PF)
  const totalRotina = ordens.reduce((acc, o) => {
    const temPendenteOuProtocolado = o.servicos?.some(
      s => isServicoPendenteProtocolar(s) || s.statusExecucao === 'Protocolado — Ag. PF'
    );
    if (temPendenteOuProtocolado) return acc + 1;
    return acc;
  }, 0);

  const agora = new Date();
  const hojeStr = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
  const tarefasPendentesHoje = lembretes.filter(l => l.data === hojeStr && !l.concluido).length;
  const [sincronizando, setSincronizando] = useState(false);
  const [msgSync, setMsgSync] = useState<{ tipo: 'sucesso' | 'aviso' | 'erro'; texto: string } | null>(null);
  const [dropdownAberto, setDropdownAberto] = useState(false);

  const handleSyncManual = async () => {
    if (!online || sincronizando || itensFila === 0) return;
    setSincronizando(true);
    setMsgSync(null);
    try {
      const res = await sincronizarPendentes({ interativo: true });
      if (res.ok > 0 && res.erro === 0) {
        setMsgSync({ tipo: 'sucesso', texto: `${res.ok} OS sincronizada${res.ok > 1 ? 's' : ''} no Drive!` });
      } else if (res.precisaReconectar) {
        setMsgSync({
          tipo: 'aviso',
          texto: res.motivo || 'Autorize o Google Drive no popup ou refaça login com Google.',
        });
      } else if (res.erro > 0) {
        setMsgSync({
          tipo: 'erro',
          texto: `${res.ok} OK, ${res.erro} com falha no Drive.`,
        });
      }
      setTimeout(() => setMsgSync(null), 7000);
    } finally {
      setSincronizando(false);
    }
  };

  const linksFiltrados = filtrarLinks(usuario, temAcessoRecurso);
  const isAdmin = usuario?.role === 'admin';

  const ehEmpresaPrincipal = usuario?.empresaId === EMPRESA_PRINCIPAL_ID;
  const logoFallbackTenant = ehEmpresaPrincipal ? "/Logo oficial.png" : "/LOGO PORTAL G CAC 2 SEM FRASE.png";

  const logoSrc = contextoAtivo === 'portal_saas'
    ? "/LOGO PORTAL G CAC 2 SEM FRASE.png"
    : (usuario?.dadosEmpresa?.logoUrl || (usuario?.tipoConta === 'cac_individual' ? "/LOGO PORTAL G CAC 2 SEM FRASE.png" : logoFallbackTenant));

  const logoAlt = contextoAtivo === 'portal_saas'
    ? "Portal G CAC"
    : (usuario?.empresaNome || "Portal G CAC");

  return (
    <aside
      className={`w-64 bg-brand-dark-2 border-r border-brand-dark-5 flex flex-col h-full relative ${isMobile ? 'shadow-2xl' : ''}`}
      style={
        isMobile
          ? {
              paddingTop: 'env(safe-area-inset-top, 0px)',
              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
            }
          : undefined
      }
    >
      {/* Botão de Fechar no topo se for Mobile Drawer */}
      {isMobile && (
        <button
          type="button"
          onClick={onClose}
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
          className="absolute right-3 z-30 p-2 rounded-xl text-gray-300 hover:text-white bg-brand-dark-3/90 hover:bg-brand-dark-4 border border-brand-dark-5 transition-colors"
          title="Fechar menu"
        >
          <X size={18} />
        </button>
      )}

      {/* Logo */}
      <div className="p-5 border-b border-brand-dark-5 flex flex-col items-center text-center gap-3 relative">
        <div className="flex flex-col items-center w-full">
          <img 
            key={contextoAtivo}
            src={logoSrc} 
            alt={logoAlt} 
            className="w-28 h-28 object-contain mb-2 transition-all duration-300"
            onError={e => { 
              const target = e.target as HTMLImageElement;
              if (contextoAtivo === 'portal_saas' || !ehEmpresaPrincipal) {
                target.src = "/usar no site/LOGO PORTAL SEM FRASE.png";
              } else {
                target.src = "/Logo oficial.png";
              }
            }} 
          />
          <div className="w-full">
            {contextoAtivo === 'portal_saas' ? (
              <>
                <p className="text-purple-400 text-xs font-bold tracking-wider uppercase mb-1">
                  Portal G CAC
                </p>
                <p className="font-black text-white text-base leading-tight break-words px-2">
                  Gestão SaaS & App
                </p>
              </>
            ) : usuario?.tipoConta === 'cac_individual' ? (
              <>
                <p className="text-brand-blue-light text-xs font-bold tracking-wider uppercase mb-1">
                  Portal G CAC
                </p>
                <p className="font-bold text-white text-base leading-tight break-words px-2" title={usuario?.nome}>
                  {usuario?.nome}
                </p>
              </>
            ) : usuario?.tipoConta === 'psicologa' ? (
              <>
                <p className="text-purple-400 text-xs font-bold tracking-wider uppercase mb-1">
                  Psicóloga Credenciada PF
                </p>
                <p className="font-black text-white text-base leading-tight break-words px-2" title={usuario?.empresaNome || usuario?.nome}>
                  {usuario?.empresaNome || usuario?.nome}
                </p>
              </>
            ) : usuario?.tipoConta === 'instrutor' ? (
              <>
                <p className="text-amber-400 text-xs font-bold tracking-wider uppercase mb-1">
                  Instrutor Credenciado PF (IAT)
                </p>
                <p className="font-black text-white text-base leading-tight break-words px-2" title={usuario?.empresaNome || usuario?.nome}>
                  {usuario?.empresaNome || usuario?.nome}
                </p>
              </>
            ) : (
              <>
                <p className="text-brand-green text-xs font-bold tracking-wider uppercase mb-1">
                  Portal G CAC
                </p>
                <p className="font-black text-white text-base leading-tight break-words px-2" title={usuario?.empresaNome || 'GCAC'}>
                  {usuario?.empresaNome || 'GCAC'}
                </p>
              </>
            )}
          </div>
        </div>
        
        {/* Central de Notificações para Administradores e Colaboradores */}
        {!isMobile && (
          <div className="absolute top-4 right-4">
            <button 
              type="button"
              onClick={() => setDropdownAberto(!dropdownAberto)}
              className={`p-2 rounded-xl transition-all h-10 w-10 flex items-center justify-center relative ${
                dropdownAberto ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-3 text-gray-500 hover:text-white'
              }`}
              title="Notificações do Sistema"
            >
              <Bell size={20} />
              {naoLidas > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-brand-blue text-white text-[9px] font-bold rounded-full border-2 border-brand-dark-2 flex items-center justify-center animate-pulse">
                  {naoLidas}
                </span>
              )}
            </button>
            <NotificacoesDropdown 
              aberto={dropdownAberto} 
              onClose={() => setDropdownAberto(false)} 
            />
          </div>
        )}
      </div>

      {/* Alternador de Espaço de Trabalho (Escritório vs Portal SaaS) */}
      <WorkspaceSwitcher onTrocar={onClose} />

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {contextoAtivo === 'portal_saas' ? (
          <>
            <div className="px-3 py-1.5 mb-1 flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-purple-400">
                Menu Portal SaaS
              </span>
              <span className="text-[9px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1.5 py-0.2 rounded font-bold uppercase">
                Admin
              </span>
            </div>
            {linksPortalSaaS.map((link) => {
              const Icon = link.icon;
              const isAbaAtiva = location.pathname === '/portal-admin' && (
                currentTab === link.tab ||
                (link.tab === 'cacs' && (currentTab === 'vinculos' || currentTab === 'monitor_cacs'))
              );
              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={onClose}
                  className={
                    isAbaAtiva
                      ? 'flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold bg-purple-500/20 text-purple-200 border border-purple-500/30 shadow-md shadow-purple-950/20 transition-all'
                      : 'flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-gray-400 hover:text-white hover:bg-brand-dark-3 transition-all'
                  }
                >
                  <Icon size={17} className={isAbaAtiva ? 'text-purple-300' : 'text-gray-400'} />
                  <span className="flex-1 truncate">{link.label}</span>
                  {link.tab === 'socios' && (
                    <span className="text-[9px] bg-purple-500/30 text-purple-200 px-1.5 py-0.5 rounded font-bold uppercase">
                      Sócios
                    </span>
                  )}
                </NavLink>
              );
            })}
          </>
        ) : (
          <>
            {linksFiltrados.map((link) => {
              const Icon = link.icon;
              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={onClose}
                  className={({ isActive }) => isActive ? 'nav-link-active' : 'nav-link'}
                >
                  <Icon size={18} />
                  <span className="flex-1">{getLinkLabel(link, usuario)}</span>
                  {link.to === '/rotina' && totalRotina > 0 && (
                    <span className="bg-orange-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-md animate-pulse">
                      {totalRotina}
                    </span>
                  )}
                  {link.to === '/agenda' && tarefasPendentesHoje > 0 && (
                    <span className="bg-brand-blue text-white text-[10px] font-black px-1.5 py-0.5 rounded-md animate-pulse">
                      {tarefasPendentesHoje}
                    </span>
                  )}
                </NavLink>
              );
            })}

            {isAdmin && usuario?.tipoConta === 'empresa' && (
              <div className="pt-2 space-y-1">
                {/* Botão: Nova OS */}
                <button
                  onClick={() => {
                    navigate('/ordens/nova');
                    onClose?.();
                  }}
                  className="nav-link w-full text-brand-green-light hover:bg-brand-green/10 hover:text-brand-green border border-brand-green/20"
                >
                  <Plus size={18} />
                  Nova OS
                </button>
              </div>
            )}
          </>
        )}
      </nav>

      {/* Status Sync - Apenas para Admin */}
      {isAdmin && (
        <div className="p-3 border-t border-brand-dark-5">
          <div
            onClick={handleSyncManual}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-all ${
              itensFila > 0 && online
                ? 'bg-brand-blue/20 text-brand-blue-light border border-brand-blue/30 hover:bg-brand-blue/30'
                : 'bg-brand-dark-4 text-gray-500'
            }`}
            title={itensFila > 0 ? 'Clique para sincronizar' : 'Tudo sincronizado'}
          >
            {sincronizando ? (
              <Loader size={12} className="animate-spin text-brand-blue-light" />
            ) : online ? (
              <Cloud size={12} className={itensFila > 0 ? 'text-brand-blue-light' : 'text-brand-green'} />
            ) : (
              <CloudOff size={12} className="text-red-400" />
            )}
            <span>
              {sincronizando ? 'Sincronizando...'
                : !online ? 'Sem conexão'
                : itensFila > 0 ? `${itensFila} pendente${itensFila > 1 ? 's' : ''} — clique para sync`
                : 'Tudo sincronizado'}
            </span>
          </div>
          {msgSync && (
            <p
              className={`mt-1.5 px-1 text-[10px] leading-snug ${
                msgSync.tipo === 'sucesso'
                  ? 'text-brand-green'
                  : msgSync.tipo === 'aviso'
                  ? 'text-yellow-400'
                  : 'text-red-400'
              }`}
            >
              {msgSync.texto}
            </p>
          )}
        </div>
      )}

      {/* Usuário */}
      <div className="p-3 border-t border-brand-dark-5">
        {usuario ? (
          <div className="flex flex-col gap-2">
            {usuario?.tipoConta === 'cac_individual' && despachanteVinculado && (
              <div className="mb-1 p-2 bg-brand-dark-3/40 border border-brand-dark-5/50 rounded-xl flex flex-col gap-0.5 text-left">
                <span className="text-[8px] text-gray-500 font-black uppercase tracking-widest">Assessoria Bélica</span>
                <span className="text-xs font-bold text-brand-blue-light truncate" title={despachanteVinculado}>
                  {despachanteVinculado}
                </span>
              </div>
            )}
            {usuario?.dadosEmpresa?.logoUrl && contextoAtivo !== 'portal_saas' && (
              <div className="mb-1 p-2 bg-brand-dark-3/30 border border-brand-dark-5/50 rounded-xl flex items-center justify-center gap-2">
                <span className="text-[8px] text-gray-500 font-black uppercase tracking-widest">Plataforma</span>
                <img 
                  src="/LOGO PORTAL G CAC 2 SEM FRASE.png" 
                  alt="G CAC Logo" 
                  className="h-3.5 object-contain opacity-75"
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              <img
                src={usuario.fotoPerfil}
                alt={usuario.nome}
                className="w-8 h-8 rounded-full border border-brand-dark-5 flex-shrink-0"
                onError={e => { (e.target as HTMLImageElement).src = ''; }}
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white truncate">{usuario.nome}</p>
                {usuario.tipoConta === 'cac_individual' ? (
                  <p className="text-[10px] text-brand-blue-light uppercase font-bold tracking-tighter opacity-80">
                    Atirador CAC
                  </p>
                ) : usuario.tipoConta === 'psicologa' ? (
                  <p className="text-[10px] text-purple-400 uppercase font-bold tracking-tighter">
                    Psicóloga Credenciada PF
                  </p>
                ) : usuario.tipoConta === 'instrutor' ? (
                  <p className="text-[10px] text-amber-400 uppercase font-bold tracking-tighter">
                    Instrutor Credenciado PF (IAT)
                  </p>
                ) : contextoAtivo === 'portal_saas' ? (
                  <p className="text-[10px] text-purple-400 uppercase font-bold tracking-tighter">
                    {ehGestorPrincipal ? '👑 Gestor Principal' : '🛡️ Sócio do Portal'}
                  </p>
                ) : (
                  <p className="text-[10px] text-brand-green uppercase font-bold tracking-tighter opacity-70">
                    {usuario.role === 'admin' ? 'Administrador' : 'Colaborador'}
                  </p>
                )}
                <p className="text-[10px] text-gray-500 truncate">{usuario.email}</p>
              </div>
              <button 
                onClick={() => {
                  logout();
                  onClose?.();
                }} 
                title="Sair" 
                className="text-gray-500 hover:text-red-400 transition-colors p-1"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        ) : (
          <button 
            onClick={() => {
              navigate('/login');
              onClose?.();
            }} 
            className="btn-ghost btn-sm w-full justify-center"
          >
            Fazer login
          </button>
        )}
      </div>
    </aside>
  );
}

interface NavegacaoInferiorProps {
  onAbrirMenu?: () => void;
}

export function NavegacaoInferior({ onAbrirMenu }: NavegacaoInferiorProps = {}) {
  const { itensFila } = useOrdens();
  const { usuario, temAcessoRecurso, contextoAtivo, ehSocioPortal, setContextoAtivo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const currentTab = searchParams.get('tab') || 'empresas';
  const [, setVersaoOrdemMenu] = useState(0);

  useEffect(() => {
    const handleMenuChanged = () => setVersaoOrdemMenu(v => v + 1);
    window.addEventListener('gcac-menu-order-changed', handleMenuChanged);
    window.addEventListener('storage', handleMenuChanged);
    return () => {
      window.removeEventListener('gcac-menu-order-changed', handleMenuChanged);
      window.removeEventListener('storage', handleMenuChanged);
    };
  }, []);

  const linksFiltrados = filtrarLinks(usuario, temAcessoRecurso);

  const getShortLabel = (label: string) => {
    if (label === 'Rotina Diária') return 'Rotina';
    if (label === 'Agenda / Lembretes') return 'Lembretes';
    if (label === 'Ordens de Serviço') return 'Ordens';
    if (label === 'Meus Clientes' || label === 'Clientes / Candidatos') return 'Clientes';
    if (label === 'Configurações' || label === 'Minha Clínica') return 'Config';
    if (label === 'Agendamentos' || label === 'Agendamentos de Laudos') return 'Agenda';
    if (label === 'Equipe do Escritório') return 'Equipe';
    return label;
  };

  const handleTrocarAmbiente = () => {
    const novoCtx = contextoAtivo === 'escritorio' ? 'portal_saas' : 'portal_saas' === contextoAtivo ? 'escritorio' : 'portal_saas';
    setContextoAtivo(novoCtx);
    if (novoCtx === 'portal_saas') {
      navigate('/portal-admin');
    } else {
      navigate(obterRotaInicialUsuario(usuario, temAcessoRecurso));
    }
  };

  const distribuicaoCompacta = contextoAtivo !== 'portal_saas' && !ehSocioPortal && linksFiltrados.length <= 4;

  return (
    <nav
      className={`fixed bottom-0 left-0 right-0 z-40 bg-brand-dark-2/95 backdrop-blur-md border-t border-brand-dark-5 flex sm:hidden overflow-x-auto no-scrollbar scroll-smooth px-2 items-center ${distribuicaoCompacta ? 'justify-around' : ''}`}
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      {onAbrirMenu && (
        <button
          type="button"
          onClick={onAbrirMenu}
          className={`${distribuicaoCompacta ? 'flex-1' : 'flex-shrink-0 min-w-[65px]'} flex flex-col items-center gap-1 py-2.5 text-[10px] font-bold text-gray-400 hover:text-white transition-colors border-r border-brand-dark-5/50 pr-1 mr-1`}
          title="Abrir menu lateral completo"
        >
          <div className="relative">
            <Menu size={20} />
          </div>
          <span className="leading-none whitespace-nowrap">Menu</span>
        </button>
      )}

      {ehSocioPortal && (
        <button
          type="button"
          onClick={handleTrocarAmbiente}
          className={`flex-shrink-0 min-w-[76px] flex flex-col items-center gap-1 py-3 text-[10px] font-black transition-all border-r border-brand-dark-5/50 pr-1.5 mr-1 ${
            contextoAtivo === 'escritorio' 
              ? 'text-purple-300 hover:text-purple-200' 
              : 'text-emerald-400 hover:text-emerald-300'
          }`}
          title={contextoAtivo === 'escritorio' ? 'Toque para ir ao Portal SaaS' : 'Toque para ir ao Escritório'}
        >
          <div className="relative">
            <ArrowRightLeft size={18} className="animate-pulse" />
          </div>
          <span className="leading-none whitespace-nowrap">
            {contextoAtivo === 'escritorio' ? 'Ir p/ Portal' : 'Ir p/ Escritório'}
          </span>
        </button>
      )}

      {contextoAtivo === 'portal_saas' ? (
        linksPortalSaaS.map((link) => {
          const Icon = link.icon;
          const isAbaAtiva = location.pathname === '/portal-admin' && (
            currentTab === link.tab ||
            (link.tab === 'cacs' && (currentTab === 'vinculos' || currentTab === 'monitor_cacs'))
          );
          return (
            <NavLink
              key={link.to}
              to={link.to}
              className={`flex-shrink-0 min-w-[75px] flex flex-col items-center gap-1 py-3 text-[10px] font-medium transition-colors ${
                isAbaAtiva ? 'text-purple-300' : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              <div className="relative">
                <Icon size={20} className={isAbaAtiva ? 'scale-110 transition-transform text-purple-300' : ''} />
              </div>
              <span className="leading-none whitespace-nowrap">{link.label.split(' ')[0]}</span>
              {isAbaAtiva && (
                <div className="absolute bottom-1 w-1 h-1 rounded-full bg-purple-400" />
              )}
            </NavLink>
          );
        })
      ) : (
        <>
          {linksFiltrados.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `relative ${distribuicaoCompacta ? 'flex-1' : 'flex-shrink-0 min-w-[75px]'} flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors ${
                    isActive ? 'text-brand-blue-light' : 'text-gray-500 hover:text-gray-300'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div className="relative">
                      <Icon size={20} className={isActive ? 'scale-110 transition-transform' : ''} />
                      {link.to === '/ordens' && itensFila > 0 && (
                        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-brand-blue" />
                      )}
                    </div>
                    <span className="leading-none whitespace-nowrap">{getShortLabel(getLinkLabel(link, usuario))}</span>
                    {isActive && (
                      <div className="absolute bottom-1 w-1 h-1 rounded-full bg-brand-blue-light" />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </>
      )}
    </nav>
  );
}
