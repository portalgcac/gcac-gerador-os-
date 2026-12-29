import React from 'react';
import { Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { listarVales } from '../../services/valesColaboradoresService';
import { verificarPontoEntradaPendenteHoje } from '../../services/pontoColaboradoresService';
import { Sidebar, NavegacaoInferior } from './Sidebar';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { NotificacoesDropdown } from './NotificacoesDropdown';
import { useAuth, EMPRESA_PRINCIPAL_ID } from '../../context/AuthContext';
import { useStatusConexao } from '../../hooks/useStatusConexao';
import { useOrdens } from '../../context/OrdensContext';
import { useNotificacoesSistema } from '../../context/NotificacoesSistemaContext';
import { OnboardingCAC } from '../common/OnboardingCAC';
import { OnboardingEmpresa } from '../common/OnboardingEmpresa';
import { buscarVinculosPendentesCAC, VinculoDespachanteCac } from '../../services/vinculosService';
import { NotificacaoVinculo } from '../vinculos/NotificacaoVinculo';
import { supabase } from '../../db/supabase';
import { InstallPwaPrompt } from '../common/InstallPwaPrompt';
import { Lock, MessageCircle, Check, Menu, Bell, ArrowLeft } from 'lucide-react';
import { getDebugLogs, subscribeToLogs, clearDebugLogs, DebugLog } from '../../utils/debugLogger';

export function AppShell() {
  const { estaAutenticado, usuario, logout, contextoAtivo, ehSocioPortal } = useAuth();
  const { itensFila, sincronizarPendentes } = useOrdens();
  const { naoLidas } = useNotificacoesSistema();
  const online = useStatusConexao();
  const location = useLocation();
  const navigate = useNavigate();
  const [jaSincronizou, setJaSincronizou] = React.useState(false);
  const [vinculoPendente, setVinculoPendente] = React.useState<VinculoDespachanteCac | null>(null);
  const [modalVinculoAberto, setModalVinculoAberto] = React.useState(false);
  const [logs, setLogs] = React.useState<DebugLog[]>([]);
  const [painelDebugAberto, setPainelDebugAberto] = React.useState(false);
  const [drawerAberto, setDrawerAberto] = React.useState(false);
  const [dropdownNotifAberto, setDropdownNotifAberto] = React.useState(false);
  const [valesPendentesColaborador, setValesPendentesColaborador] = React.useState(0);

  // Monitora vales pendentes para o colaborador com atualização contínua e eventos Realtime
  const checarValesPendentes = React.useCallback(async () => {
    if (!usuario?.empresaId || usuario?.tipoConta !== 'empresa') return;
    try {
      const lista = await listarVales(usuario.empresaId, usuario.email, usuario.nome);
      const pendentes = lista.filter(v => v.status === 'pendente').length;
      setValesPendentesColaborador(pendentes);
    } catch {
      // ignore
    }
  }, [usuario]);

  React.useEffect(() => {
    checarValesPendentes();

    const interval = setInterval(checarValesPendentes, 15000);
    const handleAtualizar = () => checarValesPendentes();
    window.addEventListener('gcac-nova-notificacao', handleAtualizar);
    window.addEventListener('gcac-vale-atualizado', handleAtualizar);

    return () => {
      clearInterval(interval);
      window.removeEventListener('gcac-nova-notificacao', handleAtualizar);
      window.removeEventListener('gcac-vale-atualizado', handleAtualizar);
    };
  }, [checarValesPendentes, location.pathname]);

  
  // Redirecionamento automático no primeiro acesso do dia para Registro de Ponto
  React.useEffect(() => {
    if (!estaAutenticado || !usuario || usuario.tipoConta !== 'empresa') return;
    if (location.pathname === '/ponto') return;

    const hoje = new Date();
    const hojeStr = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
    const storageKey = `gcac_ponto_auto_direcionado_${usuario.email || 'user'}_${hojeStr}`;

    // Se já verificamos/redirecionamos nesta sessão hoje, respeita a navegação do usuário (flexibilização)
    if (sessionStorage.getItem(storageKey)) {
      return;
    }

    // Só atua se o usuário estiver acessando as rotas de entrada inicial padrão (/ ou /dashboard)
    if (location.pathname === '/' || location.pathname === '/dashboard') {
      const checarPontoPrimeiroAcesso = async () => {
        sessionStorage.setItem(storageKey, 'true');
        const empresaId = usuario.empresaId || '00000000-0000-0000-0000-000000000001';
        const pendente = await verificarPontoEntradaPendenteHoje(empresaId, usuario.email, usuario.nome);
        if (pendente) {
          navigate('/ponto?origem=primeiro_acesso', { replace: true });
        }
      };

      checarPontoPrimeiroAcesso();
    }
  }, [estaAutenticado, usuario, location.pathname, navigate]);

  const isAdmin = usuario?.role === 'admin';

  React.useEffect(() => {
    setLogs(getDebugLogs());
    return subscribeToLogs(() => {
      setLogs(getDebugLogs());
    });
  }, []);

  // Scroll to top on route change (Default behavior)
  React.useEffect(() => {
    const main = document.getElementById('scroll-main');
    if (main) main.scrollTop = 0;
  }, [location.pathname]);

  // Auto-sync quando volta a ficar online com itens pendentes
  React.useEffect(() => {
    if (online && estaAutenticado && itensFila > 0 && !jaSincronizou) {
      setJaSincronizou(true);
      sincronizarPendentes({ interativo: false }).then((res) => {
        // Só agenda nova tentativa automática se o token não estiver expirado
        if (!res.precisaReconectar) {
          setTimeout(() => setJaSincronizou(false), 30000);
        }
      }).catch(() => {
        setTimeout(() => setJaSincronizou(false), 30000);
      });
    }
    if (!online) setJaSincronizou(false);
  }, [online, estaAutenticado, itensFila, jaSincronizou, sincronizarPendentes]);

  // Busca vínculos pendentes do CAC Individual
  React.useEffect(() => {
    const empresaId = usuario?.empresaId;
    if (!estaAutenticado || usuario?.tipoConta !== 'cac_individual' || !empresaId) {
      setVinculoPendente(null);
      return;
    }

    const checarVinculos = async () => {
      const pendentes = await buscarVinculosPendentesCAC(empresaId);
      if (pendentes.length > 0) {
        setVinculoPendente(pendentes[0]);
      } else {
        setVinculoPendente(null);
      }
    };

    checarVinculos();

    // Habilitar escuta Realtime para novos vínculos pendentes
    const channel = supabase
      .channel('realtime-vinculos-appshell')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vinculos_despachante_cac' },
        () => {
          checarVinculos();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [estaAutenticado, usuario]);

  const handleRespondido = () => {
    setModalVinculoAberto(false);
    setVinculoPendente(null);
  };

  // Lógica de Vencimento e Bloqueio (Pricing & Planos)
  const planoStatus = usuario?.dadosEmpresa?.planoStatus;
  const dataVencimento = usuario?.dadosEmpresa?.dataVencimento;
  const isGratis = usuario?.dadosEmpresa?.isGratis;
  const isMasterAdmin = usuario?.email === 'gui.gomesassis@gmail.com';

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  let estaBloqueado = false;
  let diasAteVencer: number | null = null;

  if (estaAutenticado && !isMasterAdmin && !isGratis) {
    if (planoStatus === 'suspenso') {
      estaBloqueado = true;
    } else if (dataVencimento) {
      const vencDate = new Date(dataVencimento + 'T00:00:00');
      if (hoje > vencDate) {
        estaBloqueado = true;
      } else {
        const diffTime = vencDate.getTime() - hoje.getTime();
        diasAteVencer = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      }
    }
  }

  // Verificação e criação automática de notificação de vencimento próximo (≤ 5 dias)
  React.useEffect(() => {
    const empresaId = usuario?.dadosEmpresa?.id;
    const empresaNome = usuario?.dadosEmpresa?.nome || usuario?.empresaNome || '';
    if (!estaAutenticado || !empresaId || isMasterAdmin || isGratis) return;
    if (diasAteVencer === null || diasAteVencer > 5 || diasAteVencer < 0) return;

    const verificarECriarNotificacao = async () => {
      try {
        const dataVencStr = dataVencimento; // Formato yyyy-MM-dd
        const tituloAlerta = `Assinatura próxima do vencimento (${dataVencStr})`;

        // Verificar se já existe uma notificação recente para este vencimento específico
        const { data, error } = await supabase
          .from('notificacoes_sistema')
          .select('id')
          .eq('empresa_id', empresaId)
          .eq('titulo', tituloAlerta)
          .limit(1);

        if (error) throw error;

        // Se não existir, criar a notificação
        if (!data || data.length === 0) {
          const msg = `Sua licença do Portal GCAC vence em ${diasAteVencer} ${diasAteVencer === 1 ? 'dia' : 'dias'} (${new Date(dataVencStr + 'T00:00:00').toLocaleDateString('pt-BR')}). Por favor, regularize o pagamento para evitar a suspensão de acesso aos recursos.`;
          
          // 1. Notificar o cliente (para o seu próprio workspace)
          await supabase
            .from('notificacoes_sistema')
            .insert([{
              empresa_id: empresaId,
              titulo: tituloAlerta,
              mensagem: msg,
              tipo: 'alerta',
              link: '/portal-admin/configuracoes'
            }]);

          // 2. Notificar o Gestor / Administrador Master (empresa_id da administradora '00000000-0000-0000-0000-000000000001')
          const tituloAlertaGestor = `Vencimento Próximo: ${empresaNome}`;
          const msgGestor = `A empresa "${empresaNome}" (ID: ${empresaId.substring(0, 8)}...) está a ${diasAteVencer} dias do vencimento de sua assinatura (${new Date(dataVencStr + 'T00:00:00').toLocaleDateString('pt-BR')}).`;
          
          await supabase
            .from('notificacoes_sistema')
            .insert([{
              empresa_id: '00000000-0000-0000-0000-000000000001',
              titulo: tituloAlertaGestor,
              mensagem: msgGestor,
              tipo: 'alerta',
              link: '/portal-admin/configuracoes'
            }]);
        }
      } catch (err) {
        console.error('Erro ao registrar alerta automático de vencimento:', err);
      }
    };

    verificarECriarNotificacao();
  }, [estaAutenticado, usuario?.dadosEmpresa?.id, usuario?.dadosEmpresa?.nome, usuario?.empresaNome, diasAteVencer, dataVencimento, isMasterAdmin, isGratis]);

  if (estaBloqueado) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-dark overflow-hidden p-4">
        {/* Efeito de fundo decorativo */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-brand-blue/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute top-12 left-12 w-24 h-24 bg-red-500/5 rounded-full blur-2xl pointer-events-none"></div>

        <div className="relative w-full max-w-md bg-white/[0.03] border border-white/[0.08] backdrop-blur-xl rounded-2xl p-6 sm:p-8 text-center shadow-2xl">
          {/* Logo / Header icon */}
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 mb-6 animate-pulse">
            <Lock size={28} />
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight mb-2">
            Acesso Restrito
          </h2>
          
          <p className="text-gray-400 text-xs sm:text-sm mb-6 leading-relaxed">
            {planoStatus === 'suspenso' ? (
              <>
                A assinatura da empresa <strong className="text-white">{usuario?.dadosEmpresa?.nome || usuario?.empresaNome}</strong> foi suspensa temporariamente.
              </>
            ) : (
              <>
                O período de licença do portal GCAC para a empresa <strong className="text-white">{usuario?.dadosEmpresa?.nome || usuario?.empresaNome}</strong> expirou em <strong className="text-white">{dataVencimento ? new Date(dataVencimento + 'T00:00:00').toLocaleDateString('pt-BR') : ''}</strong>.
              </>
            )}
            <br />
            Por favor, entre em contato com o suporte do Portal GCAC para regularizar seu plano e restabelecer o acesso aos recursos.
          </p>

          <div className="flex flex-col gap-3">
            <a
              href={`https://wa.me/5511999999999?text=${encodeURIComponent(`Olá, gostaria de regularizar a assinatura do Portal GCAC para a empresa ${usuario?.dadosEmpresa?.nome || usuario?.empresaNome || ''}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 bg-brand-blue hover:bg-brand-blue-light text-white text-xs font-black uppercase tracking-wider py-3 px-4 rounded-xl border border-brand-blue-light/20 transition-all shadow-lg shadow-brand-blue/20"
            >
              <MessageCircle size={16} />
              Falar com Suporte (WhatsApp)
            </a>
            
            <button
              onClick={() => logout()}
              className="w-full bg-white/[0.05] hover:bg-white/[0.1] text-gray-300 hover:text-white text-xs font-bold uppercase tracking-wider py-3 px-4 rounded-xl border border-white/[0.05] transition-all"
            >
              Sair da Conta
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-white/[0.05] text-[10px] text-gray-500 font-bold uppercase tracking-wider">
            Portal GCAC — Solução para Atiradores, Colecionadores, Caçadores e Despachantes de Armas
          </div>
        </div>
      </div>
    );
  }

  const segmentosRota = location.pathname.split('/').filter(Boolean);
  const mostrarBotaoVoltarMobile = segmentosRota.length > 1;

  return (
    <div className="flex flex-col sm:flex-row app-shell-height w-full bg-brand-dark overflow-hidden">
      {/* Sidebar — visível apenas em sm+ */}
      <div className="hidden sm:flex flex-shrink-0">
        <Sidebar />
      </div>

      {/* Header Superior Mobile Fixo (sempre visível abaixo da barra de status / Dynamic Island do iPhone) */}
      <header
        className="shrink-0 z-30 sm:hidden bg-brand-dark-2/95 backdrop-blur-md border-b border-brand-dark-5 shadow-md"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="px-3 py-2.5 flex items-center justify-between gap-2 min-h-[52px]">
          {/* Esquerda: Botão Voltar (em subtelas) + Menu Gaveta + Logo + Nome do Ambiente */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {mostrarBotaoVoltarMobile && (
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="p-2 rounded-lg bg-brand-dark-3 text-gray-200 hover:text-white border border-brand-dark-5 transition-colors shrink-0 flex items-center gap-1"
                title="Voltar"
                aria-label="Voltar"
              >
                <ArrowLeft size={18} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerAberto(true)}
              className="p-2 rounded-lg bg-brand-dark-3 text-gray-300 hover:text-white border border-brand-dark-5 transition-colors shrink-0"
              title="Abrir menu lateral"
              aria-label="Abrir menu lateral"
            >
              <Menu size={19} />
            </button>

            <div className="flex items-center gap-2 min-w-0 flex-1">
              <img
                key={contextoAtivo}
                src={
                  contextoAtivo === 'portal_saas'
                    ? "/LOGO PORTAL G CAC 2 SEM FRASE.png"
                    : (usuario?.dadosEmpresa?.logoUrl || (usuario?.empresaId === EMPRESA_PRINCIPAL_ID && usuario?.tipoConta !== 'cac_individual' ? "/Logo oficial.png" : "/LOGO PORTAL G CAC 2 SEM FRASE.png"))
                }
                alt="Logo"
                className="w-7 h-7 object-contain rounded shrink-0"
                onError={e => { 
                  const target = e.target as HTMLImageElement;
                  target.src = (contextoAtivo === 'portal_saas' || usuario?.empresaId !== EMPRESA_PRINCIPAL_ID) ? "/usar no site/LOGO PORTAL SEM FRASE.png" : "/Logo oficial.png";
                }}
              />
              <div className="flex flex-col min-w-0 flex-1 leading-tight">
                <span className="text-[11px] uppercase font-black tracking-wider text-white truncate">
                  {contextoAtivo === 'portal_saas' 
                    ? 'Portal G CAC' 
                    : (usuario?.tipoConta === 'cac_individual'
                        ? (usuario?.nome || usuario?.empresaNome?.replace(/^CAC\s*-\s*/i, '') || 'Atirador CAC')
                        : (usuario?.empresaNome || 'GCAC'))}
                </span>
                <span className={`text-[10px] font-black uppercase tracking-tight truncate ${
                  contextoAtivo === 'portal_saas' 
                    ? 'text-purple-400' 
                    : usuario?.tipoConta === 'cac_individual'
                      ? 'text-brand-blue-light'
                      : usuario?.tipoConta === 'psicologa'
                        ? 'text-purple-400'
                        : usuario?.tipoConta === 'instrutor'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                }`}>
                  {contextoAtivo === 'portal_saas' 
                    ? 'Gestão SaaS' 
                    : usuario?.tipoConta === 'cac_individual'
                      ? 'Atirador CAC'
                      : usuario?.tipoConta === 'psicologa'
                        ? 'Psicóloga PF'
                        : usuario?.tipoConta === 'instrutor'
                          ? 'Instrutor IAT'
                          : 'Escritório'}
                </span>
              </div>
            </div>
          </div>

          {/* Direita: Switcher de Layout + Notificações */}
          <div className="flex items-center gap-1.5 shrink-0">
            {ehSocioPortal && (
              <WorkspaceSwitcher variant="compact" />
            )}

            {/* Sininho para todos */}
            {true && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDropdownNotifAberto(!dropdownNotifAberto)}
                  className={`p-1.5 rounded-xl transition-all h-9 w-9 flex items-center justify-center relative ${
                    dropdownNotifAberto ? 'bg-brand-blue/20 text-brand-blue-light' : 'bg-brand-dark-3 text-gray-300 hover:text-white border border-brand-dark-5'
                  }`}
                  title="Notificações"
                >
                  <Bell size={17} />
                  {naoLidas > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-brand-blue text-white text-[8px] font-bold rounded-full border border-brand-dark-2 flex items-center justify-center animate-pulse">
                      {naoLidas}
                    </span>
                  )}
                </button>
                <NotificacoesDropdown
                  aberto={dropdownNotifAberto}
                  onClose={() => setDropdownNotifAberto(false)}
                />
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main id="scroll-main" className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain">

        {/* Banner Vales Pendentes de Confirmação para o Colaborador */}
        {valesPendentesColaborador > 0 && (
          <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white px-4 py-2.5 flex items-center justify-between shadow-md animate-fade-in border-b border-emerald-500/30">
            <div className="flex items-center gap-2.5 text-xs font-bold">
              <span className="p-1 bg-white/20 rounded-lg">💰</span>
              <span>Você possui {valesPendentesColaborador} adiantamento/vale aguardando sua confirmação de recebimento.</span>
            </div>
            <Link
              to="/ponto?aba=meus_vales"
              className="px-3 py-1 bg-white text-emerald-800 hover:bg-emerald-50 rounded-lg text-xs font-black uppercase transition-all shadow-sm shrink-0"
            >
              Conferir e Confirmar
            </Link>
          </div>
        )}

        {/* Banner offline */}
        {!online && (
          <div className="bg-yellow-500/20 border-b border-yellow-500/30 px-4 py-2 text-center">
            <p className="text-xs text-yellow-300 font-medium">
              ⚠️ Modo offline — suas alterações serão sincronizadas ao reconectar
            </p>
          </div>
        )}

        {/* Banner Vencimento em Breve */}
        {diasAteVencer !== null && diasAteVencer <= 5 && (
          <div className="bg-yellow-500/20 border-b border-yellow-500/30 px-4 py-2.5 flex items-center justify-center gap-3">
            <span className="flex h-2 w-2 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-yellow-400"></span>
            </span>
            <p className="text-xs text-yellow-300 font-bold leading-snug">
              ⚠️ Atenção: Sua assinatura do plano {usuario?.dadosEmpresa?.plano || 'GCAC'} vence em {diasAteVencer} {diasAteVencer === 1 ? 'dia' : 'dias'} ({dataVencimento ? new Date(dataVencimento + 'T00:00:00').toLocaleDateString('pt-BR') : ''}). Regularize para evitar a suspensão.
            </p>
          </div>
        )}

        {/* Banner Vínculo Pendente */}
        {vinculoPendente && (
          <div className="bg-brand-blue/20 border-b border-brand-blue/30 px-4 py-2.5 flex items-center justify-center gap-3 flex-wrap">
            <span className="flex h-2 w-2 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-blue-light opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-blue-light"></span>
            </span>
            <p className="text-xs text-brand-blue-light font-bold leading-snug">
              🔗 {vinculoPendente.despachante_nome} solicitou vínculo ao seu acervo.
            </p>
            <button
              onClick={() => setModalVinculoAberto(true)}
              className="bg-brand-blue/30 hover:bg-brand-blue/50 text-white text-[10px] font-black uppercase px-2.5 py-1 rounded-md border border-brand-blue/20 transition-all shrink-0"
            >
              Analisar
            </button>
          </div>
        )}

        <div className="p-3 sm:p-6 pb-28 sm:pb-8 min-h-full flex flex-col justify-between">
          <div className="flex-grow">
            <Outlet />
          </div>
          <footer className="mt-8 pt-4 border-t border-white/[0.04] flex flex-col sm:flex-row items-center justify-between gap-2 text-[9px] text-gray-500 font-bold uppercase tracking-wider print:hidden">
            <div>
              Portal G CAC — Solução para Atiradores, Colecionadores, Caçadores e Despachantes
            </div>
            <div className="flex items-center gap-1.5 opacity-50 hover:opacity-100 transition-opacity duration-300">
              <span>Desenvolvido por</span>
              <img 
                src="/LOGO PORTAL G CAC 2 SEM FRASE.png" 
                alt="G CAC Logo" 
                className="h-3.5 object-contain"
                onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            </div>
          </footer>
        </div>
      </main>

      {/* Drawer Lateral Mobile com Sidebar */}
      {drawerAberto && (
        <div className="fixed inset-0 z-50 flex sm:hidden animate-fade-in">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
            onClick={() => setDrawerAberto(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl flex flex-col animate-slide-right">
            <Sidebar isMobile onClose={() => setDrawerAberto(false)} />
          </div>
        </div>
      )}

      {/* Navegação inferior — apenas mobile */}
      <NavegacaoInferior onAbrirMenu={() => setDrawerAberto(true)} />

      {/* Prompt de instalação do PWA */}
      <InstallPwaPrompt />

      {/* Tutorial de Boas-vindas para CAC Individual */}
      <OnboardingCAC />

      {/* Tutorial de Boas-vindas para Despachante / Empresa */}
      <OnboardingEmpresa />

      {/* Modal de Detalhes do Vínculo Pendente */}
      {modalVinculoAberto && vinculoPendente && (
        <NotificacaoVinculo
          vinculo={vinculoPendente}
          onClose={() => setModalVinculoAberto(false)}
          onRespondido={handleRespondido}
        />
      )}

      {/* Painel de Diagnóstico para Administrador Mestre */}
      {usuario?.email === 'gui.gomesassis@gmail.com' && (
        <div className="fixed bottom-20 right-4 z-[9999] flex flex-col items-end">
          {painelDebugAberto ? (
            <div className="bg-brand-dark-2 border border-brand-dark-5 rounded-xl shadow-2xl p-4 w-[90vw] max-w-md max-h-[300px] overflow-y-auto mb-2 text-xs font-mono text-gray-200">
              <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2 mb-2 font-sans">
                <span className="font-semibold text-red-400">Log de Diagnóstico (Supabase/RLS)</span>
                <div className="flex gap-1.5">
                  <button 
                    onClick={clearDebugLogs} 
                    className="text-gray-400 hover:text-white px-2 py-0.5 bg-brand-dark-5 rounded text-[10px]"
                    title="Limpar todos os logs"
                  >
                    Limpar
                  </button>
                  <button 
                    onClick={() => setPainelDebugAberto(false)} 
                    className="text-gray-400 hover:text-white px-2 py-0.5 bg-brand-dark-5 rounded text-[10px]"
                  >
                    Fechar
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                {logs.length === 0 ? (
                  <div className="text-gray-500 text-center py-4 font-sans">Nenhum erro ou aviso registrado.</div>
                ) : (
                  logs.map((log, index) => (
                    <div key={index} className={`p-1.5 rounded border ${
                      log.type === 'error' ? 'bg-red-500/10 border-red-500/20 text-red-300' : 'bg-yellow-500/10 border-yellow-500/20 text-yellow-300'
                    }`}>
                      <div className="flex justify-between text-[9px] opacity-60">
                        <span>[{log.type.toUpperCase()}]</span>
                        <span>{log.timestamp}</span>
                      </div>
                      <div className="break-all whitespace-pre-wrap mt-0.5">{log.message}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}
          <button
            onClick={() => setPainelDebugAberto(!painelDebugAberto)}
            className={`relative flex items-center justify-center w-8 h-8 rounded-full shadow-lg transition-all duration-300 ${
              logs.some(l => l.type === 'error')
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-green-600 hover:bg-green-500 text-white'
            }`}
            title={logs.some(l => l.type === 'error') ? 'Erros detectados no diagnóstico!' : 'Nenhum erro detectado'}
          >
            {logs.some(l => l.type === 'error') ? (
              <>
                <span className="absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75 animate-ping"></span>
                <span className="relative font-black text-sm leading-none">!</span>
              </>
            ) : (
              <Check size={14} className="relative font-black" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}

