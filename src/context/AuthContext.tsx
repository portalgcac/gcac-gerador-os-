import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { UsuarioGoogle, ContextoAtivo, TipoConta } from '../types';
import { supabase } from '../db/supabase';
import { registrarAcesso } from '../services/adminCacService';
import { resetarCacheDrive } from '../services/driveSync';

export const EMPRESA_PRINCIPAL_ID = '00000000-0000-0000-0000-000000000001';
const AUTH_ERROR_STORAGE_KEY = 'gcac_auth_error';

const INTERVALO_REVALIDACAO_MS = 5 * 60 * 1000; // 5 minutos

function estaEmCallbackOAuth(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  return (
    hash.includes('access_token=') ||
    hash.includes('refresh_token=') ||
    hash.includes('error=') ||
    search.includes('code=') ||
    search.includes('error=')
  );
}

function lerUsuarioCacheMesmoEmail(emailLower: string): UsuarioGoogle | null {
  try {
    const raw = localStorage.getItem('gcac_usuario');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UsuarioGoogle;
    if (parsed?.email?.trim().toLowerCase() === emailLower) {
      return parsed;
    }
  } catch {
    // ignore corrupted cache
  }
  return null;
}

function usuarioMudou(anterior: UsuarioGoogle | null, novo: UsuarioGoogle): boolean {
  if (!anterior) return true;
  return (
    anterior.email !== novo.email ||
    anterior.nome !== novo.nome ||
    anterior.role !== novo.role ||
    anterior.empresaId !== novo.empresaId ||
    anterior.empresaNome !== novo.empresaNome ||
    anterior.tipoConta !== novo.tipoConta ||
    anterior.fotoPerfil !== novo.fotoPerfil ||
    anterior.cpf !== novo.cpf ||
    anterior.contato !== novo.contato ||
    anterior.ehGestorPrincipal !== novo.ehGestorPrincipal ||
    anterior.ehSocioPortal !== novo.ehSocioPortal ||
    anterior.contextoAtivo !== novo.contextoAtivo ||
    JSON.stringify(anterior.permissoes) !== JSON.stringify(novo.permissoes) ||
    JSON.stringify(anterior.modulosAtivos) !== JSON.stringify(novo.modulosAtivos) ||
    JSON.stringify(anterior.dadosEmpresa) !== JSON.stringify(novo.dadosEmpresa)
  );
}

async function buscarUsuarioAutorizadoPorEmail(emailLower: string) {
  // 1. Tenta busca exata primeiro (mais rápida e usa índice quando existir)
  const { data: exactData, error: exactError } = await supabase
    .from('usuarios_autorizados')
    .select('*')
    .eq('email', emailLower)
    .order('ativo', { ascending: false })
    .limit(5);

  if (exactError) {
    return { registro: null as any, erro: exactError, encontrouInativo: false };
  }

  let candidatos = exactData || [];

  // 2. Fallback case-insensitive (sem wildcard inicial para evitar full scan desnecessário)
  if (candidatos.length === 0) {
    const { data: ilikeData, error: ilikeError } = await supabase
      .from('usuarios_autorizados')
      .select('*')
      .ilike('email', emailLower)
      .order('ativo', { ascending: false })
      .limit(5);

    if (ilikeError) {
      return { registro: null as any, erro: ilikeError, encontrouInativo: false };
    }
    candidatos = ilikeData || [];
  }

  const exatos = candidatos.filter(
    (row: any) => typeof row.email === 'string' && row.email.trim().toLowerCase() === emailLower
  );

  if (exatos.length === 0) {
    return { registro: null as any, erro: null, encontrouInativo: false };
  }

  const ativos = exatos.filter((row: any) => row.ativo === true);
  if (ativos.length > 0) {
    // Se o mesmo e-mail tiver mais de um registro ativo, prioriza o vínculo com o escritório principal
    const principal = ativos.find((row: any) => row.empresa_id === EMPRESA_PRINCIPAL_ID);
    const comEmpresa = ativos.find((row: any) => Boolean(row.empresa_id));
    return { registro: principal || comEmpresa || ativos[0], erro: null, encontrouInativo: false };
  }

  return { registro: exatos[0], erro: null, encontrouInativo: true };
}

interface AuthContextType {
  usuario: UsuarioGoogle | null;
  estaAutenticado: boolean;
  estaCarregando: boolean;
  erroAutenticacao: string | null;
  limparErroAutenticacao: () => void;
  login: (tokenResponse: { access_token: string }) => Promise<void>;
  logout: () => void;
  refreshUsuario: () => Promise<void>;
  temAcessoRecurso: (recurso: string) => boolean;
  contextoAtivo: ContextoAtivo;
  setContextoAtivo: (ctx: ContextoAtivo) => void;
  ehGestorPrincipal: boolean;
  ehSocioPortal: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioGoogle | null>(null);
  const [estaCarregando, setEstaCarregando] = useState(true);
  const [erroAutenticacao, setErroAutenticacaoState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(AUTH_ERROR_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [contextoAtivo, setContextoAtivoState] = useState<ContextoAtivo>(() => {
    const salvo = localStorage.getItem('gcac_contexto_ativo') as ContextoAtivo | null;
    return salvo === 'portal_saas' ? 'portal_saas' : 'escritorio';
  });
  const processandoTokenRef = useRef<string | null>(null);
  const usuarioRef = useRef<UsuarioGoogle | null>(null);
  const ultimaValidacaoRef = useRef<{ email: string; timestamp: number } | null>(null);

  useEffect(() => {
    usuarioRef.current = usuario;
  }, [usuario]);

  const setErroAutenticacao = useCallback((msg: string | null) => {
    setErroAutenticacaoState(msg);
    try {
      if (msg) {
        sessionStorage.setItem(AUTH_ERROR_STORAGE_KEY, msg);
      } else {
        sessionStorage.removeItem(AUTH_ERROR_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const limparErroAutenticacao = useCallback(() => {
    setErroAutenticacao(null);
  }, [setErroAutenticacao]);

  const setContextoAtivo = useCallback((ctx: ContextoAtivo) => {
    setContextoAtivoState(ctx);
    localStorage.setItem('gcac_contexto_ativo', ctx);
    setUsuario(prev => prev ? { ...prev, contextoAtivo: ctx } : null);
  }, []);

  const logout = useCallback(() => {
    usuarioRef.current = null;
    ultimaValidacaoRef.current = null;
    setUsuario(null);
    localStorage.removeItem('gcac_usuario');
    sessionStorage.removeItem('gcac_token');
    resetarCacheDrive();
    supabase.auth.signOut().catch(() => {});
  }, []);

  const refreshUsuario = useCallback(async () => {
    // Não interfere enquanto um retorno OAuth do Google ainda está sendo processado
    if (estaEmCallbackOAuth()) return;

    const dados = localStorage.getItem('gcac_usuario');
    if (!dados) return;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        if ((typeof navigator === 'undefined' || navigator.onLine) && !estaEmCallbackOAuth()) {
          console.warn('[DEBUG Auth] Sessão Supabase ausente/expirada. Encerrando sessão local obsoleta.');
          logout();
        }
        return;
      }

      const u = JSON.parse(dados) as UsuarioGoogle;
      const emailLower = u.email.trim().toLowerCase();
      const sessionEmailLower = sessionData.session.user.email?.trim().toLowerCase();
      if (sessionEmailLower && sessionEmailLower !== emailLower) {
        console.warn('[DEBUG Auth] Sessão Supabase pertence a outro e-mail; ignorando cache local antigo.');
        return;
      }
      const ehMasterAdmin = emailLower === 'gui.gomesassis@gmail.com';

      if (
        ultimaValidacaoRef.current?.email === emailLower &&
        Date.now() - ultimaValidacaoRef.current.timestamp < INTERVALO_REVALIDACAO_MS
      ) {
        return;
      }

      console.log('[DEBUG Auth] refreshUsuario starting for:', emailLower);
      const { registro: data, erro: error, encontrouInativo } = await buscarUsuarioAutorizadoPorEmail(emailLower);

      if (error) {
        console.error('[DEBUG Auth] refreshUsuario error fetching user auth:', error);
        // Não desloga o usuário em caso de erros transitórios de rede ou banco de dados
        return;
      } else {
        console.log('[DEBUG Auth] refreshUsuario user auth success:', data);
      }

      if (!data || !data.ativo) {
        if (!ehMasterAdmin) {
          setErroAutenticacao(
            encontrouInativo
              ? `O acesso do e-mail ${emailLower} está desativado. Solicite ao administrador para reativar seu cadastro em Equipe.`
              : `O e-mail ${emailLower} não está autorizado no sistema. Verifique com o administrador.`
          );
          logout();
          return;
        }
      }

      const rawRole = data?.role;
      const rawEmpresaId = data?.empresa_id || (ehMasterAdmin ? '00000000-0000-0000-0000-000000000001' : null);
      const role = ((ehMasterAdmin || rawRole === 'admin') ? 'admin' : 'colaborador') as 'admin' | 'colaborador';
      const permissoes = (ehMasterAdmin 
        ? ["painel", "rotina", "agenda", "financeiro", "orcamentos", "ordens", "recibos", "agendamentos", "clientes", "relatorios", "config"]
        : (data?.permissoes || ["ordens"])) as string[];

      let rawEmpresaNome = u.empresaNome || 'GCAC Principal';
      let tipoConta: TipoConta = u.tipoConta || 'empresa';
      let modulosAtivos: string[] = u.modulosAtivos || [];
      let fotoPerfil = u.fotoPerfil;
      let dadosEmpresa: any = u.dadosEmpresa || null;
      if (rawEmpresaId) {
        console.log('[DEBUG Auth] refreshUsuario fetching company for ID:', rawEmpresaId);
        const { data: empData, error: empError } = await supabase
          .from('empresas')
          .select('*')
          .eq('id', rawEmpresaId)
          .single();
        if (empError) {
          console.error('[DEBUG Auth] refreshUsuario error fetching company:', empError);
        } else {
          console.log('[DEBUG Auth] refreshUsuario company success:', empData);
        }
        if (empData) {
          rawEmpresaNome = empData.nome;
          tipoConta = (empData.tipo_conta || 'empresa') as TipoConta;
          modulosAtivos = empData.modulos_ativos || [];

          const dbAlertaCr = empData.alerta_cr !== null && empData.alerta_cr !== undefined ? Number(empData.alerta_cr) : 60;
          const dbAlertaCraf = empData.alerta_craf !== null && empData.alerta_craf !== undefined ? Number(empData.alerta_craf) : 60;
          const dbAlertaGt = empData.alerta_gt !== null && empData.alerta_gt !== undefined ? Number(empData.alerta_gt) : 20;
          const dbAlertaManejo = empData.alerta_manejo !== null && empData.alerta_manejo !== undefined ? Number(empData.alerta_manejo) : 7;
          const dbAlertaCrIbama = empData.alerta_ibama_cr !== null && empData.alerta_ibama_cr !== undefined ? Number(empData.alerta_ibama_cr) : 30;
          const dbOcultarIbama = empData.ocultar_ibama !== null && empData.ocultar_ibama !== undefined ? Boolean(empData.ocultar_ibama) : false;

          // Autocorreção de migração: Se no dispositivo atual o usuário já tinha valores diferentes configurados localmente
          // e no banco de dados os valores ainda forem os padrões de fábrica (ou seja, primeira migração deste tenant),
          // fazemos o upload automático das configurações locais do dispositivo para o banco para sincronizar.
          let needsDbUpdate = false;
          const updates: any = {};

          const localCr = localStorage.getItem('config_alerta_cr');
          if (localCr && Number(localCr) !== dbAlertaCr && dbAlertaCr === 60) {
            updates.alerta_cr = Number(localCr);
            needsDbUpdate = true;
          }
          const localCraf = localStorage.getItem('config_alerta_craf');
          if (localCraf && Number(localCraf) !== dbAlertaCraf && dbAlertaCraf === 60) {
            updates.alerta_craf = Number(localCraf);
            needsDbUpdate = true;
          }
          const localGt = localStorage.getItem('config_alerta_gt');
          if (localGt && Number(localGt) !== dbAlertaGt && dbAlertaGt === 20) {
            updates.alerta_gt = Number(localGt);
            needsDbUpdate = true;
          }
          const localManejo = localStorage.getItem('config_alerta_manejo');
          if (localManejo && Number(localManejo) !== dbAlertaManejo && dbAlertaManejo === 7) {
            updates.alerta_manejo = Number(localManejo);
            needsDbUpdate = true;
          }
          const localCrIbama = localStorage.getItem('config_alerta_ibama_cr');
          if (localCrIbama && Number(localCrIbama) !== dbAlertaCrIbama && dbAlertaCrIbama === 30) {
            updates.alerta_ibama_cr = Number(localCrIbama);
            needsDbUpdate = true;
          }
          const localOcultar = localStorage.getItem('config_ocultar_ibama');
          if (localOcultar && (localOcultar === 'true') !== dbOcultarIbama && dbOcultarIbama === false) {
            updates.ocultar_ibama = localOcultar === 'true';
            needsDbUpdate = true;
          }

          if (needsDbUpdate && rawEmpresaId) {
            console.log('[DEBUG Auth] Sincronizando valores customizados do localStorage com o banco de dados:', updates);
            supabase
              .from('empresas')
              .update(updates)
              .eq('id', rawEmpresaId)
              .then(({ error }) => {
                if (error) console.error('[DEBUG Auth] Erro ao sincronizar configurações locais com o banco:', error);
              });

            dadosEmpresa = {
              id: rawEmpresaId,
              nome: empData.nome,
              tipoConta,
              clubeParceiroPadrao: empData.clube_parceiro_padrao,
              categoriasServico: empData.categorias_servico || undefined,
              razaoSocialFantasia: empData.razao_social_fantasia,
              responsavelNome: empData.responsavel_nome,
              contatoTelefone: empData.contato_telefone,
              endereco: empData.endereco,
              cnpj: empData.cnpj,
              crp: empData.crp || '',
              numeroIat: empData.numero_iat || '',
              validadeCredenciamento: empData.validade_credenciamento || '',
              valorLaudoPadrao: empData.valor_laudo_padrao != null ? Number(empData.valor_laudo_padrao) : 300,
              valorRetestePadrao: empData.valor_reteste_padrao != null ? Number(empData.valor_reteste_padrao) : 150,
              valorAulaPadrao: empData.valor_aula_padrao != null ? Number(empData.valor_aula_padrao) : 250,
              chavePix: empData.chave_pix || '',
              despachantesParceiros: Array.isArray(empData.despachantes_parceiros) ? empData.despachantes_parceiros : [],
              clubesParceiros: Array.isArray(empData.clubes_parceiros) ? empData.clubes_parceiros : [],
              recursosLiberados: empData.recursos_liberados || [],
              logoUrl: empData.logo_url || undefined,
              mensagemAlertaCraf: empData.mensagem_alerta_craf,
              plano: empData.plano,
              planoStatus: empData.plano_status,
              frequenciaPagamento: empData.frequencia_pagamento,
              dataVencimento: empData.data_vencimento,
              taxaImplementacaoPaga: empData.taxa_implementacao_paga,
              valorImplementacao: empData.valor_implementacao ? Number(empData.valor_implementacao) : undefined,
              valorAssinaturaPersonalizado: empData.valor_assinatura_personalizado ? Number(empData.valor_assinatura_personalizado) : undefined,
              isGratis: empData.is_gratis,
              limiteUsuariosStaff: empData.limite_usuarios_staff,
              pushDiarioAtivo: empData.push_diario_ativo !== false,
              pushDiarioHorario: empData.push_diario_horario || undefined,
              alertaCr: updates.alerta_cr !== undefined ? updates.alerta_cr : dbAlertaCr,
              alertaCraf: updates.alerta_craf !== undefined ? updates.alerta_craf : dbAlertaCraf,
              alertaGt: updates.alerta_gt !== undefined ? updates.alerta_gt : dbAlertaGt,
              alertaManejo: updates.alerta_manejo !== undefined ? updates.alerta_manejo : dbAlertaManejo,
              alertaCrIbama: updates.alerta_ibama_cr !== undefined ? updates.alerta_ibama_cr : dbAlertaCrIbama,
              ocultarIbama: updates.ocultar_ibama !== undefined ? updates.ocultar_ibama : dbOcultarIbama
            };
          } else {
            dadosEmpresa = {
              id: rawEmpresaId,
              nome: empData.nome,
              tipoConta,
              clubeParceiroPadrao: empData.clube_parceiro_padrao,
              categoriasServico: empData.categorias_servico || undefined,
              razaoSocialFantasia: empData.razao_social_fantasia,
              responsavelNome: empData.responsavel_nome,
              contatoTelefone: empData.contato_telefone,
              endereco: empData.endereco,
              cnpj: empData.cnpj,
              crp: empData.crp || '',
              numeroIat: empData.numero_iat || '',
              validadeCredenciamento: empData.validade_credenciamento || '',
              valorLaudoPadrao: empData.valor_laudo_padrao != null ? Number(empData.valor_laudo_padrao) : 300,
              valorRetestePadrao: empData.valor_reteste_padrao != null ? Number(empData.valor_reteste_padrao) : 150,
              valorAulaPadrao: empData.valor_aula_padrao != null ? Number(empData.valor_aula_padrao) : 250,
              chavePix: empData.chave_pix || '',
              despachantesParceiros: Array.isArray(empData.despachantes_parceiros) ? empData.despachantes_parceiros : [],
              clubesParceiros: Array.isArray(empData.clubes_parceiros) ? empData.clubes_parceiros : [],
              recursosLiberados: empData.recursos_liberados || [],
              logoUrl: empData.logo_url || undefined,
              mensagemAlertaCraf: empData.mensagem_alerta_craf,
              plano: empData.plano,
              planoStatus: empData.plano_status,
              frequenciaPagamento: empData.frequencia_pagamento,
              dataVencimento: empData.data_vencimento,
              taxaImplementacaoPaga: empData.taxa_implementacao_paga,
              valorImplementacao: empData.valor_implementacao ? Number(empData.valor_implementacao) : undefined,
              valorAssinaturaPersonalizado: empData.valor_assinatura_personalizado ? Number(empData.valor_assinatura_personalizado) : undefined,
              isGratis: empData.is_gratis,
              limiteUsuariosStaff: empData.limite_usuarios_staff,
              pushDiarioAtivo: empData.push_diario_ativo !== false,
              pushDiarioHorario: empData.push_diario_horario || undefined,
              alertaCr: dbAlertaCr,
              alertaCraf: dbAlertaCraf,
              alertaGt: dbAlertaGt,
              alertaManejo: dbAlertaManejo,
              alertaCrIbama: dbAlertaCrIbama,
              ocultarIbama: dbOcultarIbama
            };
          }

          // Sincroniza com o localStorage para que utilitários de vencimentos consumam instantaneamente
          localStorage.setItem('config_alerta_cr', String(dadosEmpresa.alertaCr));
          localStorage.setItem('config_alerta_craf', String(dadosEmpresa.alertaCraf));
          localStorage.setItem('config_alerta_gt', String(dadosEmpresa.alertaGt));
          localStorage.setItem('config_alerta_manejo', String(dadosEmpresa.alertaManejo));
          localStorage.setItem('config_alerta_ibama_cr', String(dadosEmpresa.alertaCrIbama));
          localStorage.setItem('config_ocultar_ibama', String(dadosEmpresa.ocultarIbama));
        }

        if (tipoConta === 'cac_individual') {
          const { data: clientData } = await supabase
            .from('clientes')
            .select('foto_url')
            .eq('empresa_id', rawEmpresaId)
            .limit(1)
            .maybeSingle();
          if (clientData?.foto_url) {
            fotoPerfil = clientData.foto_url;
          }
        }
      }

      const ehSocio = ehMasterAdmin || 
        (data?.permissoes?.includes('socio_portal') ?? false) || 
        data?.role === 'socio_portal' || 
        emailLower === 'hectoruk80@gmail.com';

      const nomeOficial = data?.nome?.trim() || u.nome;

      const usuarioAtualizado: UsuarioGoogle = { 
        ...u, 
        nome: nomeOficial,
        role, 
        permissoes, 
        empresaId: rawEmpresaId || undefined,
        empresaNome: rawEmpresaNome,
        tipoConta,
        modulosAtivos,
        fotoPerfil,
        cpf: data?.cpf || undefined,
        contato: data?.contato || undefined,
        dadosEmpresa,
        ehGestorPrincipal: ehMasterAdmin,
        ehSocioPortal: ehSocio,
        contextoAtivo: ehSocio ? contextoAtivo : 'escritorio'
      };
      
      // Só atualiza se houver mudança real para evitar loops/re-renders desnecessários
      if (
        u.nome !== nomeOficial ||
        JSON.stringify(u.permissoes) !== JSON.stringify(permissoes) || 
        u.role !== role ||
        u.empresaId !== (rawEmpresaId || undefined) ||
        u.empresaNome !== rawEmpresaNome ||
        u.tipoConta !== tipoConta ||
        JSON.stringify(u.modulosAtivos) !== JSON.stringify(modulosAtivos) ||
        u.fotoPerfil !== fotoPerfil ||
        JSON.stringify(u.dadosEmpresa) !== JSON.stringify(dadosEmpresa) ||
        u.ehGestorPrincipal !== ehMasterAdmin ||
        u.ehSocioPortal !== ehSocio ||
        u.contextoAtivo !== (ehSocio ? contextoAtivo : 'escritorio')
      ) {
        setUsuario(usuarioAtualizado);
        try {
          localStorage.setItem('gcac_usuario', JSON.stringify(usuarioAtualizado));
        } catch (storageErr) {
          console.warn('[DEBUG Auth] Aviso ao persistir gcac_usuario no localStorage:', storageErr);
        }
      }
      // Marca validação recente bem-sucedida para evitar tempestade de consultas no foco da aba
      ultimaValidacaoRef.current = { email: emailLower, timestamp: Date.now() };

      // Registra o último acesso (não-bloqueante)
      registrarAcesso(u.email).catch(() => {});
    } catch (err) {
      console.error('Erro ao atualizar permissões em background:', err);
    }
  }, [logout, setErroAutenticacao]);

  const loginComSessaoSupabase = useCallback(async (session: any) => {
    const emailLower = session?.user?.email?.trim().toLowerCase();
    if (!emailLower) return;

    const tokenKey = `${session?.user?.id || ''}:${session?.access_token || ''}`;
    if (processandoTokenRef.current === tokenKey) {
      return;
    }
    processandoTokenRef.current = tokenKey;

    try {
      const meta = session.user.user_metadata || {};
      const cachedSameUser = lerUsuarioCacheMesmoEmail(emailLower);

      // Limpa eventual cache local de OUTRO usuário antes de validar a nova conta
      if (!cachedSameUser) {
        try {
          const cachedRaw = localStorage.getItem('gcac_usuario');
          if (cachedRaw) {
            localStorage.removeItem('gcac_usuario');
            sessionStorage.removeItem('gcac_token');
          }
        } catch {
          localStorage.removeItem('gcac_usuario');
        }
      }

      // 1. Busca na Whitelist do Banco de Dados (com 1 retentativa silenciosa em caso de timeout 57014)
      console.log('[DEBUG Auth] loginComSessaoSupabase starting for:', emailLower);
      let busca = await buscarUsuarioAutorizadoPorEmail(emailLower);
      if (busca.erro && !cachedSameUser) {
        console.warn('[DEBUG Auth] Primeira tentativa falhou, retentando busca de usuário em 1.2s...', busca.erro);
        await new Promise(resolve => setTimeout(resolve, 1200));
        busca = await buscarUsuarioAutorizadoPorEmail(emailLower);
      }

      const { registro: whitelistData, erro: whitelistError, encontrouInativo } = busca;

      if (whitelistError) {
        console.error('[DEBUG Auth] loginComSessaoSupabase whitelistError:', whitelistError);
      } else {
        console.log('[DEBUG Auth] loginComSessaoSupabase whitelist success:', whitelistData);
      }

      // 2. Cadeado de segurança para Administrador Mestre (Fallback)
      const ehMasterAdmin = emailLower === 'gui.gomesassis@gmail.com';

      // CRÍTICO: Nunca deslogar um usuário já autenticado em caso de erro transitório/timeout (ex.: 57014) do banco!
      if (!ehMasterAdmin && whitelistError) {
        if (cachedSameUser) {
          console.warn('[DEBUG Auth] Mantendo sessão ativa em cache após erro temporário/timeout do Supabase.');
          if (!usuarioRef.current) {
            setUsuario(cachedSameUser);
          }
          return;
        }
        setErroAutenticacao('O servidor demorou para responder ao validar seu acesso. Clique em "Entrar com Google" novamente.');
        await supabase.auth.signOut().catch(() => {});
        throw new Error('ERRO_VALIDACAO_ACESSO');
      }

      if (!ehMasterAdmin && (!whitelistData || !whitelistData.ativo)) {
        setErroAutenticacao(
          encontrouInativo
            ? `O acesso do e-mail ${emailLower} está desativado. Peça ao administrador para reativar seu usuário em Equipe do Escritório.`
            : `O e-mail ${emailLower} não está cadastrado na lista de usuários autorizados. Verifique se escolheu o Gmail correto ou peça ao administrador para liberar seu acesso.`
        );
        await supabase.auth.signOut().catch(() => {});
        throw new Error('ACESSO_REJEITADO');
      }

      // Login autorizado: limpa mensagens de erro anteriores
      setErroAutenticacao(null);

      const rawRole = whitelistData?.role || cachedSameUser?.role;
      const rawEmpresaId = whitelistData?.empresa_id || cachedSameUser?.empresaId || (ehMasterAdmin ? '00000000-0000-0000-0000-000000000001' : null);
      const role = ((ehMasterAdmin || rawRole === 'admin') ? 'admin' : 'colaborador') as 'admin' | 'colaborador';
      const permissoes = (ehMasterAdmin 
        ? ["painel", "rotina", "agenda", "financeiro", "orcamentos", "ordens", "recibos", "agendamentos", "clientes", "relatorios", "config"]
        : (whitelistData?.permissoes || cachedSameUser?.permissoes || ["ordens"])) as string[];

      // Preserva dados da empresa já cacheados caso a consulta à tabela empresas sofra timeout (57014)
      let rawEmpresaNome = cachedSameUser?.empresaNome || 'GCAC Principal';
      let tipoConta: TipoConta = cachedSameUser?.tipoConta || 'empresa';
      let modulosAtivos: string[] = cachedSameUser?.modulosAtivos || [];
      let fotoPerfil = cachedSameUser?.fotoPerfil || meta.avatar_url || meta.picture || '';
      let dadosEmpresa: any = cachedSameUser?.dadosEmpresa || null;

      if (rawEmpresaId) {
        console.log('[DEBUG Auth] loginComSessaoSupabase fetching company for ID:', rawEmpresaId);
        let { data: empData, error: empError } = await supabase
          .from('empresas')
          .select('*')
          .eq('id', rawEmpresaId)
          .maybeSingle();

        // Se deu timeout (57014) sem cache de empresa, tenta mais uma vez antes de seguir
        if (empError && !dadosEmpresa) {
          console.warn('[DEBUG Auth] Primeira tentativa em empresas falhou, retentando em 1.2s...', empError);
          await new Promise(resolve => setTimeout(resolve, 1200));
          const retryEmp = await supabase
            .from('empresas')
            .select('*')
            .eq('id', rawEmpresaId)
            .maybeSingle();
          empData = retryEmp.data;
          empError = retryEmp.error;
        }

        if (empError) {
          if (dadosEmpresa) {
            console.warn('[DEBUG Auth] loginComSessaoSupabase empError (mantendo cache):', empError);
          } else {
            console.error('[DEBUG Auth] loginComSessaoSupabase empError:', empError);
          }
        } else {
          console.log('[DEBUG Auth] loginComSessaoSupabase company success:', empData);
        }
        if (empData) {
          rawEmpresaNome = empData.nome;
          tipoConta = (empData.tipo_conta || 'empresa') as TipoConta;
          modulosAtivos = empData.modulos_ativos || [];
          dadosEmpresa = {
            id: rawEmpresaId,
            nome: empData.nome,
            tipoConta,
            clubeParceiroPadrao: empData.clube_parceiro_padrao,
            categoriasServico: empData.categorias_servico || undefined,
            razaoSocialFantasia: empData.razao_social_fantasia,
            responsavelNome: empData.responsavel_nome,
            contatoTelefone: empData.contato_telefone,
            endereco: empData.endereco,
            cnpj: empData.cnpj,
            crp: empData.crp || '',
            numeroIat: empData.numero_iat || '',
            validadeCredenciamento: empData.validade_credenciamento || '',
            valorLaudoPadrao: empData.valor_laudo_padrao != null ? Number(empData.valor_laudo_padrao) : 300,
            valorRetestePadrao: empData.valor_reteste_padrao != null ? Number(empData.valor_reteste_padrao) : 150,
            valorAulaPadrao: empData.valor_aula_padrao != null ? Number(empData.valor_aula_padrao) : 250,
            chavePix: empData.chave_pix || '',
            despachantesParceiros: Array.isArray(empData.despachantes_parceiros) ? empData.despachantes_parceiros : [],
            clubesParceiros: Array.isArray(empData.clubes_parceiros) ? empData.clubes_parceiros : [],
            recursosLiberados: empData.recursos_liberados || [],
            logoUrl: empData.logo_url || undefined,
            mensagemAlertaCraf: empData.mensagem_alerta_craf,
            plano: empData.plano,
            planoStatus: empData.plano_status,
            frequenciaPagamento: empData.frequencia_pagamento,
            dataVencimento: empData.data_vencimento,
            taxaImplementacaoPaga: empData.taxa_implementacao_paga,
            valorImplementacao: empData.valor_implementacao ? Number(empData.valor_implementacao) : undefined,
            valorAssinaturaPersonalizado: empData.valor_assinatura_personalizado ? Number(empData.valor_assinatura_personalizado) : undefined,
            isGratis: empData.is_gratis,
            limiteUsuariosStaff: empData.limite_usuarios_staff,
            pushDiarioAtivo: empData.push_diario_ativo !== false,
            pushDiarioHorario: empData.push_diario_horario || undefined
          };
        }

        if (tipoConta === 'cac_individual') {
          const { data: clientData } = await supabase
            .from('clientes')
            .select('foto_url')
            .eq('empresa_id', rawEmpresaId)
            .limit(1)
            .maybeSingle();
          if (clientData?.foto_url) {
            fotoPerfil = clientData.foto_url;
          }
        }
      }

      // Google OAuth access token is in session.provider_token
      const googleAccessToken = session.provider_token || sessionStorage.getItem('gcac_token') || '';

      const ehSocio = ehMasterAdmin || 
        (whitelistData?.permissoes?.includes('socio_portal') ?? false) || 
        whitelistData?.role === 'socio_portal' || 
        emailLower === 'hectoruk80@gmail.com';

      const contextoSalvo = localStorage.getItem('gcac_contexto_ativo') as ContextoAtivo | null;
      const contextoUsuario: ContextoAtivo = ehSocio && contextoSalvo === 'portal_saas' ? 'portal_saas' : 'escritorio';

      const novoUsuario: UsuarioGoogle = {
        id: meta.sub || session.user.id,
        nome: whitelistData?.nome?.trim() || cachedSameUser?.nome || meta.name || meta.full_name || '',
        email: emailLower,
        fotoPerfil,
        accessToken: googleAccessToken,
        role,
        permissoes,
        empresaId: rawEmpresaId || undefined,
        empresaNome: rawEmpresaNome,
        tipoConta,
        modulosAtivos,
        cpf: whitelistData?.cpf || cachedSameUser?.cpf || undefined,
        contato: whitelistData?.contato || cachedSameUser?.contato || undefined,
        dadosEmpresa,
        ehGestorPrincipal: ehMasterAdmin,
        ehSocioPortal: ehSocio,
        contextoAtivo: contextoUsuario
      };

      ultimaValidacaoRef.current = { email: emailLower, timestamp: Date.now() };

      if (googleAccessToken) {
        sessionStorage.setItem('gcac_token', googleAccessToken);
      }

      // Só chama setUsuario se ainda não estiver carregado em memória ou se houve mudança real,
      // evitando re-fetches simultâneos em todos os contextos do app a cada foco de aba / refresh de token.
      const usuarioAtualEmMemoria = usuarioRef.current;
      if (!usuarioAtualEmMemoria || usuarioMudou(usuarioAtualEmMemoria, novoUsuario)) {
        setUsuario(novoUsuario);
        try {
          localStorage.setItem('gcac_usuario', JSON.stringify(novoUsuario));
        } catch (storageErr) {
          console.warn('[DEBUG Auth] Aviso ao persistir novoUsuario no localStorage:', storageErr);
        }
      }

      // Registra o acesso no banco (não-bloqueante)
      registrarAcesso(novoUsuario.email).catch(() => {});
    } catch (err) {
      console.error('Erro no loginComSessaoSupabase:', err);
      throw err;
    } finally {
      if (processandoTokenRef.current === tokenKey) {
        processandoTokenRef.current = null;
      }
    }
  }, [setErroAutenticacao]);

  useEffect(() => {
    const emCallbackOAuth = estaEmCallbackOAuth();
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    // 1. Carrega dados do usuário do localStorage se existirem (exceto durante retorno OAuth)
    if (!emCallbackOAuth) {
      const dados = localStorage.getItem('gcac_usuario');
      if (dados) {
        try {
          const u = JSON.parse(dados) as UsuarioGoogle;
          usuarioRef.current = u;
          setUsuario(u);

          // Recupera o token para o sessionStorage
          if (u.accessToken) {
            sessionStorage.setItem('gcac_token', u.accessToken);
          }
          // Não chamamos refreshUsuario() aqui pois o onAuthStateChange (INITIAL_SESSION)
          // já dispara automaticamente no boot — evita duplicar consultas simultâneas ao Supabase.
        } catch {
          localStorage.removeItem('gcac_usuario');
        }
      }
      setEstaCarregando(false);
    } else {
      // Se voltou do Google com erro explícito na URL, exibe ao usuário
      const paramsHash = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
      const paramsSearch = new URLSearchParams(window.location.search || '');
      const oauthError = paramsHash.get('error_description') || paramsSearch.get('error_description') || paramsHash.get('error') || paramsSearch.get('error');
      if (oauthError) {
        setErroAutenticacao(`Falha na autenticação Google: ${oauthError}`);
        setEstaCarregando(false);
      } else {
        // Segurança para nunca travar na tela de carregamento caso o callback OAuth não entregue sessão
        fallbackTimer = setTimeout(() => {
          setEstaCarregando(false);
        }, 10000);
      }
    }

    // 2. Escuta mudanças de autenticação do Supabase
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('[DEBUG Auth] onAuthStateChange event:', event, 'session:', session);
      if (session) {
        const emailLower = session.user.email?.trim().toLowerCase();
        if (!emailLower) {
          setEstaCarregando(false);
          return;
        }

        // Atualiza token do Google silenciosamente se veio renovado
        if (session.provider_token) {
          sessionStorage.setItem('gcac_token', session.provider_token);
        }

        const jaLogadoMesmoEmail =
          usuarioRef.current?.email?.trim().toLowerCase() === emailLower ||
          Boolean(lerUsuarioCacheMesmoEmail(emailLower));

        // Se o usuário JÁ está logado e foi validado recentemente, ignora eventos repetitivos
        // de foco de aba (SIGNED_IN / TOKEN_REFRESHED / INITIAL_SESSION) para não recarregar a tela nem sobrecarregar o banco.
        if (
          jaLogadoMesmoEmail &&
          ultimaValidacaoRef.current?.email === emailLower &&
          Date.now() - ultimaValidacaoRef.current.timestamp < INTERVALO_REVALIDACAO_MS
        ) {
          setEstaCarregando(false);
          return;
        }

        // Processa login/revalidação
        if (
          event === 'SIGNED_IN' || 
          event === 'TOKEN_REFRESHED' || 
          event === 'INITIAL_SESSION' || 
          !jaLogadoMesmoEmail
        ) {
          // CRÍTICO: Só ativa tela de carregamento se o usuário AINDA NÃO está logado.
          // Nunca desmontar o AppShell durante revalidações em segundo plano!
          if (!jaLogadoMesmoEmail) {
            setEstaCarregando(true);
          }
          setTimeout(() => {
            loginComSessaoSupabase(session)
              .catch((err: any) => {
                console.error('[DEBUG Auth] Erro no processamento de sessão do Supabase:', err);
              })
              .finally(() => {
                if (fallbackTimer) {
                  clearTimeout(fallbackTimer);
                  fallbackTimer = null;
                }
                setEstaCarregando(false);
              });
          }, 0);
          return;
        }
        setEstaCarregando(false);
      } else {
        // Durante o retorno OAuth (#access_token= ou ?code=), um INITIAL_SESSION nulo pode disparar
        // antes do Supabase finalizar a troca do token — não desloga prematuramente.
        if (event === 'INITIAL_SESSION' && estaEmCallbackOAuth()) {
          return;
        }

        if (event === 'SIGNED_OUT' || (event === 'INITIAL_SESSION' && (typeof navigator === 'undefined' || navigator.onLine))) {
          usuarioRef.current = null;
          ultimaValidacaoRef.current = null;
          setUsuario(null);
          localStorage.removeItem('gcac_usuario');
          sessionStorage.removeItem('gcac_token');
          resetarCacheDrive();
        }
        setEstaCarregando(false);
      }
    });

    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      subscription.unsubscribe();
    };
  }, [refreshUsuario, loginComSessaoSupabase, setErroAutenticacao]);

  const login = useCallback(async (session: any) => {
    await loginComSessaoSupabase(session);
  }, [loginComSessaoSupabase]);

  // We can delete the duplicate logout declaration at the end since we moved it to the top.

  const temAcessoRecurso = useCallback((recurso: string): boolean => {
    if (!usuario) return false;
    // Administrador mestre tem acesso total a tudo
    if (usuario.email === 'gui.gomesassis@gmail.com') return true;

    // CAC Individual tem acesso total aos recursos do acervo
    if (usuario.tipoConta === 'cac_individual') return true;

    // Psicóloga Credenciada PF tem acesso apenas aos módulos de Agendamentos, Clientes, Financeiro e Config da Clínica
    if (usuario.tipoConta === 'psicologa') {
      return [
        'modulo_agendamentos',
        'modulo_clientes',
        'fin_fluxo_caixa',
        'config_notificacoes_push'
      ].includes(recurso);
    }

    // Instrutor de Tiro (IAT) tem acesso aos módulos de Agendamentos, Cursos/Treinamentos, Alunos, Financeiro e Config
    if (usuario.tipoConta === 'instrutor') {
      return [
        'modulo_agendamentos',
        'modulo_cursos',
        'modulo_clientes',
        'fin_fluxo_caixa',
        'config_notificacoes_push'
      ].includes(recurso);
    }

    // Contas de empresa dependem das permissões do tenant (recursosLiberados)
    const recursosTenant = usuario.dadosEmpresa?.recursosLiberados || [];
    const userPerms = usuario.permissoes || [];

    // Regra exclusiva para Gestão de Ponto e Pagamento de Colaboradores (NF):
    // Somente o Gestor (admin) tem acesso por padrão, ou colaboradores com a chave 'fin_gestao_colaboradores' liberada.
    if (recurso === 'fin_gestao_colaboradores') {
      return usuario.role === 'admin' || userPerms.includes('fin_gestao_colaboradores');
    }

    // Regra para Contabilidade (acesso restrito para admin ou quem tem a chave modulo_contabilidade)
    if (recurso === 'modulo_contabilidade') {
      return usuario.role === 'admin' || userPerms.includes('modulo_contabilidade');
    }

    // Regra para Módulo IA & WhatsApp (liberado no escritório principal ou quando contratado pelo tenant)
    if (recurso === 'modulo_ia_whatsapp') {
      const ehEscritorioPrincipal = usuario.empresaId === EMPRESA_PRINCIPAL_ID;
      if (ehEscritorioPrincipal) {
        return true;
      }
      return recursosTenant.includes('modulo_ia_whatsapp') && (usuario.role === 'admin' || userPerms.includes('modulo_ia_whatsapp') || userPerms.includes('painel'));
    }

    // Escritório principal (GCAC Despachante Bélico): se recursosLiberados ainda não estiver populado
    // no registro da empresa, não bloqueia os colaboradores da casa (respeitando as permissões individuais).
    const ehEscritorioPrincipalSemListaTenant =
      usuario.empresaId === EMPRESA_PRINCIPAL_ID && recursosTenant.length === 0;

    if (!ehEscritorioPrincipalSemListaTenant && !recursosTenant.includes(recurso)) return false;

    // Customização granular por domínio/grupo:
    // Marcar uma permissão especial (ex.: fin_gestao_colaboradores ou modulo_contabilidade) ou personalizar
    // apenas um grupo (ex.: config_*) NÃO pode bloquear os demais módulos liberados para o colaborador.
    const gruposGranulares: Record<string, string[]> = {
      dash: [
        'dash_atencao_diaria', 'dash_alertas_vencimento', 'dash_lembretes', 'dash_resumo_os',
        'dash_margem_operacional', 'dash_resumo_operacional', 'dash_resumo_orcamentos', 'dash_ordens_recentes'
      ],
      fin: ['fin_fluxo_caixa', 'fin_relatorio_equipe', 'fin_exportacao'],
      modulo: [
        'modulo_ordens', 'modulo_orcamentos', 'modulo_recibos', 'modulo_agendamentos',
        'modulo_clientes', 'modulo_clientes_cac'
      ],
      acervo: ['acervo_anexos', 'acervo_gerenciador'],
      config: ['config_alertas_vencimento', 'config_notificacoes_push', 'config_servicos', 'config_manual']
    };

    const chavesDoGrupo = Object.values(gruposGranulares).find(lista => lista.includes(recurso));
    if (chavesDoGrupo) {
      const temGranularNoGrupo = userPerms.some(p => chavesDoGrupo.includes(p));
      if (temGranularNoGrupo) {
        return userPerms.includes(recurso);
      }
    }

    // Caso contrário, usamos a regra de retrocompatibilidade baseada no papel ou nos módulos padrão
    if (usuario.role === 'admin') return true;

    // Mapeamento de retrocompatibilidade para colaboradores legados
    if (recurso.startsWith('fin_') && userPerms.includes('financeiro')) return true;
    if (recurso.startsWith('dash_') && userPerms.includes('painel')) return true;
    if (recurso === 'dash_atencao_diaria' && userPerms.includes('rotina')) return true;
    if (recurso === 'dash_lembretes' && userPerms.includes('agenda')) return true;
    if (recurso === 'modulo_ordens' && userPerms.includes('ordens')) return true;
    if (recurso === 'modulo_orcamentos' && userPerms.includes('orcamentos')) return true;
    if (recurso === 'modulo_recibos' && userPerms.includes('recibos')) return true;
    if (recurso === 'modulo_agendamentos' && userPerms.includes('agendamentos')) return true;
    if (recurso === 'modulo_clientes' && userPerms.includes('clientes')) return true;
    if (recurso === 'modulo_clientes_cac' && userPerms.includes('clientes')) return true;
    if (recurso.startsWith('acervo_') && userPerms.includes('clientes')) return true;
    // Retrocompatibilidade: colaboradores com módulo 'config' legado veem todas as seções
    if (recurso.startsWith('config_') && userPerms.includes('config')) return true;

    return false;
  }, [usuario]);

  return (
    <AuthContext.Provider value={{
      usuario,
      estaAutenticado: !!usuario,
      estaCarregando,
      erroAutenticacao,
      limparErroAutenticacao,
      login,
      logout,
      refreshUsuario,
      temAcessoRecurso,
      contextoAtivo: usuario?.ehSocioPortal ? contextoAtivo : 'escritorio',
      setContextoAtivo,
      ehGestorPrincipal: !!usuario?.ehGestorPrincipal,
      ehSocioPortal: !!usuario?.ehSocioPortal
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}

export function getAccessToken(): string | null {
  return sessionStorage.getItem('gcac_token');
}

export function setAccessToken(token: string): void {
  if (!token) return;
  try {
    sessionStorage.setItem('gcac_token', token);
    const raw = localStorage.getItem('gcac_usuario');
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.accessToken = token;
      localStorage.setItem('gcac_usuario', JSON.stringify(parsed));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAccessToken(): void {
  try {
    sessionStorage.removeItem('gcac_token');
    const raw = localStorage.getItem('gcac_usuario');
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.accessToken = '';
      localStorage.setItem('gcac_usuario', JSON.stringify(parsed));
    }
  } catch {
    // ignore storage errors
  }
}
