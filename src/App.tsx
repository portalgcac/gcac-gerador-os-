// v1.0.1 - Adição do campo de endereço em Clientes
import React from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { obterRotaInicialUsuario } from './components/layout/Sidebar';
import { OrdensProvider } from './context/OrdensContext';
import { OrcamentosProvider } from './context/OrcamentosContext';
import { AppShell } from './components/layout/AppShell';
import { PaginaLogin } from './components/auth/PaginaLogin';
import { Dashboard } from './components/dashboard/Dashboard';
import { ListaOrdens } from './components/ordens/ListaOrdens';
import { FormularioOrdem } from './components/ordens/FormularioOrdem';
import { DetalheOrdem } from './components/ordens/DetalheOrdem';
import { Configuracoes } from './components/config/Configuracoes';
import { GestaoUsuarios } from './components/config/GestaoUsuarios';
import { Shield } from 'lucide-react';
import { ClientesProvider, useClientes } from './context/ClientesContext';
import { ServicosProvider } from './context/ServicosContext';
import { ListaClientes } from './components/clientes/ListaClientes';
import { DetalheCliente } from './components/clientes/DetalheCliente';
import { useOrdens } from './context/OrdensContext';
import { useOrcamentos } from './context/OrcamentosContext';

// Importações dos Orçamentos
import { ListaOrcamentos } from './components/orcamentos/ListaOrcamentos';
import { FormularioOrcamento } from './components/orcamentos/FormularioOrcamento';
import { DetalheOrcamento } from './components/orcamentos/DetalheOrcamento';

// Importações dos Recibos
import { RecibosProvider, useRecibos } from './context/RecibosContext';
import { ListaRecibos } from './components/recibos/ListaRecibos';
import { FormularioRecibo } from './components/recibos/FormularioRecibo';
import { DetalheRecibo } from './components/recibos/DetalheRecibo';

// Importações dos Agendamentos
import { AgendamentosProvider } from './context/AgendamentosContext';
import { ListaAgendamentos } from './components/agendamentos/ListaAgendamentos';
import { NotificacoesSistemaProvider } from './context/NotificacoesSistemaContext';
import { FinanceiroProvider } from './context/FinanceiroContext';
import { Financeiro } from './components/financeiro/Financeiro';
import { Contabilidade } from './components/contabilidade/Contabilidade';
import { PaginaPontoColaboradores } from './components/financeiro/PaginaPontoColaboradores';
import { Relatorios } from './components/relatorios/Relatorios';
import { RotinaDiaria } from './components/operacional/RotinaDiaria';
import { LembretesProvider } from './context/LembretesContext';
import { ListaLembretes } from './components/lembretes/ListaLembretes';
import { PainelAtiradores } from './components/admin/PainelAtiradores';
import { ConviteAceitarPage } from './pages/ConviteAceitarPage';
import { PreCadastroPage } from './pages/PreCadastroPage';
import PortalAdminPage from './pages/PortalAdminPage';
import { TermosUso, PoliticaPrivacidade } from './components/public/TermosPrivacidade';
import { GerenciadorDeclaracoes } from './components/declaracoes/GerenciadorDeclaracoes';
import { CentralInteligenciaArtificial } from './components/ia/CentralInteligenciaArtificial';
import { IAProvider } from './context/IAContext';
import { HomePagePublica } from './pages/HomePagePublica';
import { SolicitarServicoPage } from './pages/SolicitarServicoPage';
import { UploadCelularPage } from './pages/UploadCelularPage';
import { ArmasVendaProvider } from './context/ArmasVendaContext';
import { ArmasVendaPage } from './pages/ArmasVendaPage';
import { CursosProvider } from './context/CursosContext';
import { GestaoCursosInstrutor } from './components/cursos/GestaoCursosInstrutor';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

// ── Páginas de Ordens ────────────────────────────────────────────────────

function PaginaDetalheOrdem() {
  const { id } = useParams<{ id: string }>();
  const { ordens } = useOrdens();
  const ordem = ordens.find(o => o.id === id);
  const navigate = useNavigate();
  const [aguardando, setAguardando] = React.useState(true);

  React.useEffect(() => {
    if (ordem) { setAguardando(false); return; }
    const t = setTimeout(() => setAguardando(false), 1800);
    return () => clearTimeout(t);
  }, [ordem, id]);

  if (!ordem && aguardando) return <div className="text-center py-20 text-gray-400">Carregando...</div>;
  if (!ordem) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-400 mb-4">OS não encontrada</p>
        <button onClick={() => navigate('/ordens')} className="btn-primary">← Voltar para lista</button>
      </div>
    );
  }
  return <DetalheOrdem ordem={ordem} />;
}

function PaginaEditarOrdem() {
  const { id } = useParams<{ id: string }>();
  const { ordens } = useOrdens();
  const ordem = ordens.find(o => o.id === id);

  if (!ordem) return <Navigate to="/ordens" replace />;
  return (
    <div>
      <h1 className="text-2xl font-bold text-white mb-6">Editar OS-{String(ordem.numero).padStart(4, '0')}</h1>
      <FormularioOrdem ordemExistente={ordem} />
    </div>
  );
}

// ── Páginas de Orçamentos ────────────────────────────────────────────────

function PaginaDetalheOrcamento() {
  const { id } = useParams<{ id: string }>();
  const { orcamentos } = useOrcamentos();
  const orcamento = orcamentos.find(o => o.id === id);
  const navigate = useNavigate();
  const [aguardando, setAguardando] = React.useState(true);

  React.useEffect(() => {
    if (orcamento) { setAguardando(false); return; }
    const t = setTimeout(() => setAguardando(false), 1800);
    return () => clearTimeout(t);
  }, [orcamento, id]);

  if (!orcamento && aguardando) return <div className="text-center py-20 text-gray-400">Carregando...</div>;
  if (!orcamento) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-400 mb-4">Orçamento não encontrado</p>
        <button onClick={() => navigate('/orcamentos')} className="btn-primary">← Voltar para lista</button>
      </div>
    );
  }
  return <DetalheOrcamento orcamento={orcamento} />;
}

function PaginaEditarOrcamento() {
  const { id } = useParams<{ id: string }>();
  const { orcamentos } = useOrcamentos();
  const orcamento = orcamentos.find(o => o.id === id);

  if (!orcamento) return <Navigate to="/orcamentos" replace />;
  return (
    <div>
      <h1 className="text-2xl font-bold text-white mb-6">Editar Orçamento #{String(orcamento.numero).padStart(4, '0')}</h1>
      <FormularioOrcamento orcamentoExistente={orcamento} />
    </div>
  );
}

// ── Páginas de Recibos ───────────────────────────────────────────────────

function PaginaDetalheRecibo() {
  const { id } = useParams<{ id: string }>();
  const { recibos } = useRecibos();
  const recibo = recibos.find(r => r.id === id);
  const navigate = useNavigate();
  const [aguardando, setAguardando] = React.useState(true);

  React.useEffect(() => {
    if (recibo) { setAguardando(false); return; }
    const t = setTimeout(() => setAguardando(false), 1800);
    return () => clearTimeout(t);
  }, [recibo, id]);

  if (!recibo && aguardando) return <div className="text-center py-20 text-gray-400">Carregando...</div>;
  if (!recibo) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-400 mb-4">Recibo não encontrado</p>
        <button onClick={() => navigate('/recibos')} className="btn-primary">← Voltar para lista</button>
      </div>
    );
  }
  return <DetalheRecibo recibo={recibo} />;
}

// ── Páginas de Clientes ───────────────────────────────────────────────────

function PaginaDetalheCliente() {
  const { id } = useParams<{ id: string }>();
  const { clientes, carregado } = useClientes();
  const navigate = useNavigate();
  
  const cliente = clientes.find(c => c.id === id);

  if (!cliente && !carregado) return <div className="text-center py-20 text-gray-400">Carregando...</div>;
  if (!cliente) {
    return (
      <div className="text-center py-20">
        <p className="text-gray-400 mb-4">Cliente não encontrado</p>
        <button onClick={() => navigate('/clientes')} className="btn-primary">← Voltar para lista</button>
      </div>
    );
  }
  return <DetalheCliente cliente={cliente} />;
}

// ── Guard de Autenticação ────────────────────────────────────────────────

function colaboradorTemPermissaoModulo(usuario: any, modulo: string): boolean {
  const perms: string[] = usuario?.permissoes || [];
  if (perms.includes(modulo)) return true;

  if (modulo === 'painel') return perms.some(p => p.startsWith('dash_'));
  if (modulo === 'rotina') return perms.includes('dash_atencao_diaria');
  if (modulo === 'agenda') return perms.includes('dash_lembretes');
  if (modulo === 'ordens') return perms.includes('modulo_ordens');
  if (modulo === 'orcamentos') return perms.includes('modulo_orcamentos');
  if (modulo === 'recibos') return perms.includes('modulo_recibos');
  if (modulo === 'agendamentos') return perms.includes('modulo_agendamentos');
  if (modulo === 'clientes') return perms.includes('modulo_clientes') || perms.includes('modulo_clientes_cac');
  if (modulo === 'declaracoes') return perms.includes('clientes') || perms.includes('modulo_clientes') || perms.includes('modulo_declaracoes');
  if (modulo === 'financeiro') return perms.some(p => p.startsWith('fin_'));
  if (modulo === 'contabilidade') return perms.includes('modulo_contabilidade');
  if (modulo === 'config') return perms.some(p => p.startsWith('config_'));
  return false;
}

function RotaProtegida({ children, modulo }: { children: React.ReactNode, modulo?: string }) {
  const { usuario, estaAutenticado, estaCarregando, temAcessoRecurso } = useAuth();
  const location = useLocation();

  if (estaCarregando) {
    return (
      <div className="min-h-screen bg-brand-dark flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-2 border-brand-blue border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-400 text-sm">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!estaAutenticado || !usuario) return <Navigate to="/login" replace />;

  const redirecionarParaRotaPermitida = () => {
    const destino = obterRotaInicialUsuario(usuario, temAcessoRecurso);
    if (destino && destino !== location.pathname) {
      return <Navigate to={destino} replace />;
    }
    if (location.pathname !== '/ponto' && usuario.tipoConta === 'empresa') {
      return <Navigate to="/ponto" replace />;
    }
    return <>{children}</>;
  };

  // Restrição estrita para CAC Individual
  if (usuario.tipoConta === 'cac_individual') {
    const modulosPermitidos = ['clientes', 'agenda', 'config'];
    if (modulo && !modulosPermitidos.includes(modulo)) {
      return <Navigate to="/agenda" replace />;
    }
    return <>{children}</>;
  }

  // Restrição estrita para Psicóloga Credenciada PF (respeitando permissões individuais de colaboradores)
  if (usuario.tipoConta === 'psicologa') {
    const modulosPermitidos = ['agendamentos', 'clientes', 'financeiro', 'config'];
    if (modulo && !modulosPermitidos.includes(modulo)) {
      return redirecionarParaRotaPermitida();
    }
    if (modulo && usuario.role !== 'admin') {
      const perms = usuario.permissoes || [];
      const permitidoColaborador =
        (modulo === 'agendamentos' && (perms.includes('agendamentos') || perms.includes('modulo_agendamentos'))) ||
        (modulo === 'clientes' && (perms.includes('clientes') || perms.includes('modulo_clientes'))) ||
        (modulo === 'financeiro' && (perms.includes('financeiro') || perms.some(p => p.startsWith('fin_')))) ||
        (modulo === 'config' && (perms.includes('config') || perms.some(p => p.startsWith('config_'))));
      if (!permitidoColaborador) {
        return redirecionarParaRotaPermitida();
      }
    }
    return <>{children}</>;
  }

  // Restrição estrita para Instrutor de Tiro (IAT) (respeitando permissões individuais de colaboradores)
  if (usuario.tipoConta === 'instrutor') {
    const modulosPermitidos = ['agendamentos', 'cursos', 'clientes', 'financeiro', 'config'];
    if (modulo && !modulosPermitidos.includes(modulo)) {
      return redirecionarParaRotaPermitida();
    }
    if (modulo && usuario.role !== 'admin') {
      const perms = usuario.permissoes || [];
      const permitidoColaborador =
        (modulo === 'agendamentos' && (perms.includes('agendamentos') || perms.includes('modulo_agendamentos'))) ||
        (modulo === 'cursos' && (perms.includes('cursos') || perms.includes('modulo_cursos'))) ||
        (modulo === 'clientes' && (perms.includes('clientes') || perms.includes('modulo_clientes'))) ||
        (modulo === 'financeiro' && (perms.includes('financeiro') || perms.some(p => p.startsWith('fin_')))) ||
        (modulo === 'config' && (perms.includes('config') || perms.some(p => p.startsWith('config_'))));
      if (!permitidoColaborador) {
        return redirecionarParaRotaPermitida();
      }
    }
    return <>{children}</>;
  }

  // Admin Mestre sempre tem acesso
  if (usuario.email === 'gui.gomesassis@gmail.com') return <>{children}</>;

  // Verificar permissão no nível de empresa (tenant) para outros usuários e admins
  if (modulo) {
    let temAcessoTenant = true;
    if (modulo === 'ordens') {
      temAcessoTenant = temAcessoRecurso('modulo_ordens');
    } else if (modulo === 'clientes') {
      const path = window.location.pathname;
      if (path.includes('clientes-cac')) {
        temAcessoTenant = temAcessoRecurso('modulo_clientes_cac');
      } else {
        temAcessoTenant = temAcessoRecurso('modulo_clientes');
      }
    } else if (modulo === 'orcamentos') {
      temAcessoTenant = temAcessoRecurso('modulo_orcamentos');
    } else if (modulo === 'recibos') {
      temAcessoTenant = temAcessoRecurso('modulo_recibos');
    } else if (modulo === 'agendamentos') {
      temAcessoTenant = temAcessoRecurso('modulo_agendamentos');
    } else if (modulo === 'ponto') {
      temAcessoTenant = true;
    } else if (modulo === 'contabilidade') {
      temAcessoTenant = true;
    } else if (modulo === 'financeiro') {
      temAcessoTenant = temAcessoRecurso('fin_fluxo_caixa') || temAcessoRecurso('fin_relatorio_equipe') || temAcessoRecurso('fin_exportacao') || temAcessoRecurso('fin_gestao_colaboradores');
    } else if (modulo === 'painel') {
      temAcessoTenant = temAcessoRecurso('dash_atencao_diaria') || temAcessoRecurso('dash_alertas_vencimento') || 
                        temAcessoRecurso('dash_lembretes') || temAcessoRecurso('dash_resumo_os') || 
                        temAcessoRecurso('dash_margem_operacional') || temAcessoRecurso('dash_resumo_operacional') || 
                        temAcessoRecurso('dash_resumo_orcamentos') || temAcessoRecurso('dash_ordens_recentes');
    } else if (modulo === 'rotina') {
      temAcessoTenant = temAcessoRecurso('dash_atencao_diaria');
    } else if (modulo === 'agenda') {
      temAcessoTenant = temAcessoRecurso('dash_lembretes');
    } else if (modulo === 'declaracoes') {
      temAcessoTenant = temAcessoRecurso('modulo_clientes') || temAcessoRecurso('modulo_declaracoes');
    } else if (modulo === 'cursos') {
      temAcessoTenant = false; // Exclusivo para contas Instrutor IAT (tratadas acima) ou Master Admin
    } else if (modulo === 'relatorios') {
      temAcessoTenant = temAcessoRecurso('fin_fluxo_caixa') || temAcessoRecurso('fin_exportacao') || temAcessoRecurso('modulo_ordens');
    } else if (modulo === 'ia_whatsapp') {
      temAcessoTenant = temAcessoRecurso('modulo_ia_whatsapp');
    }

    if (!temAcessoTenant) {
      return redirecionarParaRotaPermitida();
    }
  }

  // Se for admin da empresa, tem acesso a tudo liberado para o tenant
  if (usuario.role === 'admin') return <>{children}</>;

  // O módulo de ponto é acessível a todos os colaboradores do escritório para baterem o próprio ponto e enviarem NF
  if (modulo === 'ponto') return <>{children}</>;

  // Módulo IA & WhatsApp já foi validado em temAcessoRecurso('modulo_ia_whatsapp') acima
  if (modulo === 'ia_whatsapp') return <>{children}</>;

  // Colaborador com permissão específica de gestão de colaboradores pode acessar financeiro
  if (modulo === 'financeiro' && usuario.permissoes?.includes('fin_gestao_colaboradores')) {
    return <>{children}</>;
  }

  // Colaborador ou contador com permissão específica de contabilidade
  if (modulo === 'contabilidade' && (usuario.permissoes?.includes('modulo_contabilidade') || usuario.permissoes?.includes('contabilidade'))) {
    return <>{children}</>;
  }

  // Se houver um módulo específico, verifica permissão do colaborador (slug legado ou chave granular)
  if (modulo && !colaboradorTemPermissaoModulo(usuario, modulo)) {
    return redirecionarParaRotaPermitida();
  }

  return <>{children}</>;
}

function RotaMasterAdmin({ children }: { children: React.ReactNode }) {
  const { usuario, estaAutenticado, estaCarregando, ehSocioPortal, temAcessoRecurso } = useAuth();
  if (estaCarregando) {
    return (
      <div className="min-h-screen bg-brand-dark flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-2 border-brand-blue border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400 text-sm">Carregando...</p>
        </div>
      </div>
    );
  }
  if (!estaAutenticado || !usuario) return <Navigate to="/login" replace />;
  if (usuario.email !== 'gui.gomesassis@gmail.com' && !ehSocioPortal) {
    return <Navigate to={obterRotaInicialUsuario(usuario, temAcessoRecurso)} replace />;
  }
  return <>{children}</>;
}

function WildcardRedirect() {
  const { usuario, estaAutenticado, estaCarregando, temAcessoRecurso } = useAuth();
  if (estaCarregando) return null;
  if (!estaAutenticado || !usuario) return <Navigate to="/login" replace />;
  return <Navigate to={obterRotaInicialUsuario(usuario, temAcessoRecurso)} replace />;
}

// ── App Principal ────────────────────────────────────────────────────────

export default function App() {
  return (
    <GoogleOAuthProvider clientId={CLIENT_ID}>
      <AuthProvider>
        <NotificacoesSistemaProvider>
          <OrdensProvider>
            <OrcamentosProvider>
              <ClientesProvider>
                <ArmasVendaProvider>
                  <ServicosProvider>
                    <RecibosProvider>
                      <AgendamentosProvider>
                        <CursosProvider>
                        <FinanceiroProvider>
                          <LembretesProvider>
                          <IAProvider>
                          <BrowserRouter>
                          <Routes>
                            {/* Rotas Públicas */}
                            <Route path="/" element={<HomePagePublica />} />
                            <Route path="/solicitar-servico" element={<SolicitarServicoPage />} />
                            <Route path="/login" element={<PaginaLoginGuard />} />
                            <Route path="/cadastro" element={<PreCadastroPage />} />
                            <Route path="/termos" element={<TermosUso />} />
                            <Route path="/privacidade" element={<PoliticaPrivacidade />} />

                            {/* App protegido (Layout Sem Caminho) */}
                            <Route element={
                              <RotaProtegida>
                                <AppShell />
                              </RotaProtegida>
                            }>
                              <Route path="dashboard" element={<RotaProtegida modulo="painel"><Dashboard /></RotaProtegida>} />
                              <Route path="ordens" element={<RotaProtegida modulo="ordens"><ListaOrdens /></RotaProtegida>} />
                              <Route path="ordens/nova" element={
                                <RotaProtegida modulo="ordens">
                                  <div>
                                    <h1 className="text-2xl font-bold text-white mb-6">Nova Ordem de Serviço</h1>
                                    <FormularioOrdem />
                                  </div>
                                </RotaProtegida>
                              } />
                              <Route path="ordens/:id" element={<RotaProtegida modulo="ordens"><PaginaDetalheOrdem /></RotaProtegida>} />
                              <Route path="ordens/:id/editar" element={<RotaProtegida modulo="ordens"><PaginaEditarOrdem /></RotaProtegida>} />
                              <Route path="clientes" element={<RotaProtegida modulo="clientes"><ListaClientes /></RotaProtegida>} />
                              <Route path="clientes-cac" element={<Navigate to="/portal-admin?tab=vinculos" replace />} />
                              <Route path="clientes/:id" element={<RotaProtegida modulo="clientes"><PaginaDetalheCliente /></RotaProtegida>} />
                              <Route path="agendamentos" element={<RotaProtegida modulo="agendamentos"><ListaAgendamentos /></RotaProtegida>} />
                              <Route path="cursos" element={<RotaProtegida modulo="cursos"><GestaoCursosInstrutor /></RotaProtegida>} />
                              <Route path="ponto" element={<RotaProtegida modulo="ponto"><PaginaPontoColaboradores /></RotaProtegida>} />
                              <Route path="financeiro" element={<RotaProtegida modulo="financeiro"><Financeiro /></RotaProtegida>} />
                              <Route path="contabilidade" element={<RotaProtegida modulo="contabilidade"><Contabilidade /></RotaProtegida>} />
                              <Route path="relatorios" element={<RotaProtegida modulo="relatorios"><Relatorios /></RotaProtegida>} />
                              <Route path="rotina" element={<RotaProtegida modulo="rotina"><RotinaDiaria /></RotaProtegida>} />
                              <Route path="agenda" element={<RotaProtegida modulo="agenda"><ListaLembretes /></RotaProtegida>} />
                              <Route path="equipe" element={
                                <RotaProtegida modulo="config">
                                  <div className="max-w-6xl mx-auto space-y-6 animate-fade-in p-1">
                                    <div className="flex items-center gap-3">
                                      <div className="p-2.5 bg-brand-blue/10 border border-brand-blue/20 text-brand-blue-light rounded-xl">
                                        <Shield size={22} />
                                      </div>
                                      <div>
                                        <h1 className="text-2xl font-black text-white uppercase tracking-tight">Equipe & Colaboradores</h1>
                                        <p className="text-xs text-gray-500 mt-0.5 uppercase font-bold tracking-wider">
                                          Gestão de colaboradores autorizados, cargos e permissões de acesso do escritório
                                        </p>
                                      </div>
                                    </div>
                                    <GestaoUsuarios modo="escritorio" />
                                  </div>
                                </RotaProtegida>
                              } />
                              <Route path="configuracoes" element={<RotaProtegida modulo="config"><Configuracoes /></RotaProtegida>} />
                              <Route path="declaracoes" element={<RotaProtegida modulo="declaracoes"><GerenciadorDeclaracoes /></RotaProtegida>} />
                              <Route path="ia-copiloto" element={<RotaProtegida modulo="ia_whatsapp"><CentralInteligenciaArtificial abaInicial="menu_ura" /></RotaProtegida>} />
                              <Route path="chat-whatsapp" element={<RotaProtegida modulo="ia_whatsapp"><CentralInteligenciaArtificial abaInicial="whatsapp_live" /></RotaProtegida>} />
                              
                              {/* Orçamentos */}
                              <Route path="orcamentos" element={<RotaProtegida modulo="orcamentos"><ListaOrcamentos /></RotaProtegida>} />
                              <Route path="orcamentos/novo" element={
                                <RotaProtegida modulo="orcamentos">
                                  <div>
                                    <h1 className="text-2xl font-bold text-white mb-6">Novo Orçamento</h1>
                                    <FormularioOrcamento />
                                  </div>
                                </RotaProtegida>
                              } />
                              <Route path="orcamentos/:id" element={<RotaProtegida modulo="orcamentos"><PaginaDetalheOrcamento /></RotaProtegida>} />
                              <Route path="orcamentos/:id/editar" element={<RotaProtegida modulo="orcamentos"><PaginaEditarOrcamento /></RotaProtegida>} />

                              {/* Recibos */}
                              <Route path="recibos" element={<RotaProtegida modulo="recibos"><ListaRecibos /></RotaProtegida>} />
                              <Route path="recibos/novo" element={
                                <RotaProtegida modulo="recibos">
                                  <div>
                                    <h1 className="text-2xl font-bold text-white mb-6">Novo Recibo</h1>
                                    <FormularioRecibo />
                                  </div>
                                </RotaProtegida>
                              } />
                              <Route path="recibos/:id" element={<RotaProtegida modulo="recibos"><PaginaDetalheRecibo /></RotaProtegida>} />

                              {/* Armas à Venda (Consignados) */}
                              <Route path="armas-venda" element={<RotaProtegida modulo="ordens"><ArmasVendaPage /></RotaProtegida>} />

                              {/* Admin: Gestão de Atiradores CAC Individual */}
                              <Route path="admin/atiradores" element={
                                <RotaMasterAdmin>
                                  <PainelAtiradores />
                                </RotaMasterAdmin>
                              } />

                              {/* Super Admin: Painel de Controle Portal GCAC */}
                              <Route path="portal-admin" element={
                                <RotaMasterAdmin>
                                  <PortalAdminPage />
                                </RotaMasterAdmin>
                              } />
                            </Route>

                            {/* Rota pública: landing page de aceite de convite CAC */}
                            <Route path="/convite/:token" element={<ConviteAceitarPage />} />

                            {/* Rota pública: upload de fotos via celular */}
                            <Route path="/upload-celular/:sessionId" element={<UploadCelularPage />} />

                            <Route path="*" element={<WildcardRedirect />} />
                          </Routes>
                        </BrowserRouter>
                        </IAProvider>
                      </LembretesProvider>
                    </FinanceiroProvider>
                    </CursosProvider>
                  </AgendamentosProvider>
                </RecibosProvider>
              </ServicosProvider>
            </ArmasVendaProvider>
          </ClientesProvider>
        </OrcamentosProvider>
      </OrdensProvider>
    </NotificacoesSistemaProvider>
    </AuthProvider>
  </GoogleOAuthProvider>
);
}

function PaginaLoginGuard() {
  const { estaAutenticado, estaCarregando, usuario, temAcessoRecurso } = useAuth();
  if (estaCarregando) {
    return (
      <div className="min-h-screen bg-brand-dark flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-2 border-brand-blue border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-400 text-sm">Validando acesso...</p>
        </div>
      </div>
    );
  }
  if (estaAutenticado && usuario) {
    return <Navigate to={obterRotaInicialUsuario(usuario, temAcessoRecurso)} replace />;
  }
  return <PaginaLogin />;
}
