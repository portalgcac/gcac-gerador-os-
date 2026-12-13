import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Shield, ChevronRight, Calendar, User, Target, MapPin, ExternalLink, Info, X, Link2, FileClock, RotateCcw, Users, ChevronDown, ChevronUp, ClipboardList, Search } from 'lucide-react';
import { buscarAlertasGlobais, buscarAlertasCacsVinculados, atualizarStatusRenovacao } from '../../services/vencimentosService';
import { AlertaDocumento, obterClasseAlerta } from '../../utils/vencimentos';
import { formatarData } from '../../utils/formatters';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../db/supabase';

export function WidgetVencimentos() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [alertasDiretos, setAlertasDiretos] = useState<AlertaDocumento[]>([]);
  const [alertasVinculados, setAlertasVinculados] = useState<AlertaDocumento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [exibirBanner, setExibirBanner] = useState(() => {
    return localStorage.getItem('visualizou_alerta_inerte_v2') !== 'true';
  });
  const [usuarios, setUsuarios] = useState<{ id: string; nome: string; cpf?: string; empresa_id?: string }[]>([]);
  const [responsavelFiltro, setResponsavelFiltro] = useState<string>('todos');
  const [coberturaRadar, setCoberturaRadar] = useState<{
    totalClientes: number;
    comCr: number;
    comArmas: number;
    armasSemGt: number;
    pendentes: Array<{
      id: string;
      nome: string;
      responsavelId?: string;
      faltaCr: boolean;
      faltaArmas: boolean;
      armasSemGt: number;
    }>;
  } | null>(null);
  const [filaAlimentacaoAberta, setFilaAlimentacaoAberta] = useState(false);
  const [filtroPendenciaRadar, setFiltroPendenciaRadar] = useState<'todos' | 'sem_cr' | 'sem_armas' | 'sem_gt'>('todos');
  const [buscaPendenciaRadar, setBuscaPendenciaRadar] = useState('');

  const fecharBanner = () => {
    localStorage.setItem('visualizou_alerta_inerte_v2', 'true');
    setExibirBanner(false);
  };

  useEffect(() => {
    async function carregar() {
      if (!usuario?.empresaId) return;
      try {
        const [diretos, vinculados] = await Promise.all([
          buscarAlertasGlobais(usuario.empresaId),
          buscarAlertasCacsVinculados(usuario.empresaId)
        ]);
        setAlertasDiretos(diretos);
        setAlertasVinculados(vinculados);
      } catch (err) {
        console.error('Erro ao carregar alertas de vencimento:', err);
      } finally {
        setCarregando(false);
      }
    }

    async function carregarUsuarios() {
      if (!usuario?.empresaId || usuario?.tipoConta !== 'empresa') return;
      try {
        const { data } = await supabase
          .from('usuarios_autorizados')
          .select('id, nome, cpf, empresa_id')
          .eq('ativo', true)
          .eq('empresa_id', usuario.empresaId)
          .order('nome');
        if (data) {
          setUsuarios(data);
        }
      } catch (err) {
        console.error('Erro ao carregar colaboradores:', err);
      }
    }

    async function carregarCoberturaRadar() {
      if (!usuario?.empresaId || usuario?.tipoConta !== 'empresa') return;
      try {
        const [{ data: cliData }, { data: armasData }, { data: gtsData }] = await Promise.all([
          supabase
            .from('clientes')
            .select('id, nome, vencimento_cr, responsavel_id')
            .eq('empresa_id', usuario.empresaId)
            .order('nome'),
          supabase
            .from('armas')
            .select('id, cliente_id')
            .eq('empresa_id', usuario.empresaId),
          supabase
            .from('guias_trafego')
            .select('arma_id')
            .eq('empresa_id', usuario.empresaId),
        ]);

        if (!cliData) return;
        const armasPorCliente = new Map<string, string[]>();
        (armasData || []).forEach((a: any) => {
          const list = armasPorCliente.get(a.cliente_id) || [];
          list.push(a.id);
          armasPorCliente.set(a.cliente_id, list);
        });
        const armasComGtSet = new Set((gtsData || []).map((g: any) => g.arma_id));

        let comCr = 0;
        let comArmas = 0;
        let totalArmasSemGt = 0;
        const pendentes: Array<{
          id: string;
          nome: string;
          responsavelId?: string;
          faltaCr: boolean;
          faltaArmas: boolean;
          armasSemGt: number;
        }> = [];

        cliData.forEach((c: any) => {
          const temCr = Boolean(c.vencimento_cr);
          const armasCli = armasPorCliente.get(c.id) || [];
          const temArmas = armasCli.length > 0;
          const semGtCli = armasCli.filter((aid) => !armasComGtSet.has(aid)).length;

          if (temCr) comCr++;
          if (temArmas) comArmas++;
          totalArmasSemGt += semGtCli;

          if (!temCr || !temArmas || semGtCli > 0) {
            pendentes.push({
              id: c.id,
              nome: c.nome,
              responsavelId: c.responsavel_id || undefined,
              faltaCr: !temCr,
              faltaArmas: !temArmas,
              armasSemGt: semGtCli,
            });
          }
        });

        setCoberturaRadar({
          totalClientes: cliData.length,
          comCr,
          comArmas,
          armasSemGt: totalArmasSemGt,
          pendentes,
        });
      } catch (err) {
        console.error('Erro ao calcular cobertura do radar:', err);
      }
    }

    carregar();
    carregarUsuarios();
    carregarCoberturaRadar();
  }, [usuario?.empresaId, usuario?.tipoConta]);

  const obterNomeExibicaoResponsavel = (id?: string, nomePadrao?: string) => {
    if (!id || !nomePadrao) return '';
    return nomePadrao;
  };

  if (carregando) return null;

  const alertasDiretosFiltrados = alertasDiretos.filter(a => {
    if (responsavelFiltro === 'todos') return true;
    if (responsavelFiltro === 'sem_responsavel') return !a.responsavelId;
    return a.responsavelId === responsavelFiltro;
  });

  const alertasVinculadosFiltrados = alertasVinculados.filter(a => {
    if (responsavelFiltro === 'todos') return true;
    if (responsavelFiltro === 'sem_responsavel') return !a.responsavelId;
    return a.responsavelId === responsavelFiltro;
  });

  const totalAlertas = alertasDiretosFiltrados.length + alertasVinculadosFiltrados.length;
  const temCobertura = Boolean(coberturaRadar && coberturaRadar.totalClientes > 0);
  if (alertasDiretos.length + alertasVinculados.length === 0 && !temCobertura) return null;

  const renderCardAlerta = (alerta: AlertaDocumento) => {
    const isIbamaCrVencido = alerta.tipo === 'IBAMA_CR' && alerta.diasRestantes < 0;
    const isIbamaCrHoje = alerta.tipo === 'IBAMA_CR' && alerta.diasRestantes === 0;

    const classeAlerta = alerta.emRenovacao
      ? 'text-brand-blue-light bg-brand-blue/10 border-brand-blue/20'
      : isIbamaCrVencido
      ? 'text-orange-500 bg-orange-500/10 border-orange-500/20'
      : obterClasseAlerta(alerta.nivel);

    const textoBadge = alerta.emRenovacao
      ? 'AG. LIBERAÇÃO'
      : isIbamaCrVencido
      ? 'RENOVÁVEL'
      : alerta.nivel === 'VENCIDO' ? 'VENCIDO' : alerta.nivel === 'CRITICO' ? 'URGENTE' : 'AVISO';

    const textoDescricaoVenc = alerta.emRenovacao
      ? 'Processo protocolado. Aguardando liberação da PF/Exército.'
      : isIbamaCrVencido
      ? `Liberado para Renovação (venceu há ${Math.abs(alerta.diasRestantes)} dia(s))`
      : isIbamaCrHoje
      ? `Vence hoje (Renovável a partir de amanhã)`
      : alerta.diasRestantes < 0
      ? `${Math.abs(alerta.diasRestantes)} dia(s) atrasado`
      : `Faltam ${alerta.diasRestantes} dia(s)`;

    return (
      <div 
        key={alerta.id}
        className={`flex items-center justify-between p-3 rounded-xl border transition-all hover:brightness-110 ${classeAlerta}`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-1 flex-shrink-0">
            {alerta.tipo === 'CRAF' ? <Target size={14} /> : 
             alerta.tipo === 'GT' ? <MapPin size={14} /> :
             alerta.tipo === 'MANEJO' ? <Calendar size={14} /> :
             alerta.tipo === 'CR' || alerta.tipo === 'IBAMA_CR' ? <Shield size={14} /> :
             <User size={14} />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
               <p className="text-xs font-bold truncate">{alerta.label}</p>
               <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-black/20 font-black uppercase tracking-tighter">
                 {textoBadge}
               </span>
            </div>
            <p className="text-[10px] opacity-70 font-bold uppercase truncate flex items-center gap-1 mt-0.5 flex-wrap">
              {alerta.isVinculado && <Link2 size={10} className="text-green-400 shrink-0" />}
              <span>{alerta.clienteNome}</span>
              {alerta.responsavelNome && (
                <span className="text-[8px] bg-brand-blue/20 text-brand-blue-light font-bold px-1 py-0.5 rounded border border-brand-blue/30 ml-1.5">
                  Resp: {obterNomeExibicaoResponsavel(alerta.responsavelId, alerta.responsavelNome)}
                </span>
              )}
              {alerta.ignorarMensagensAlertas && (
                <span className="text-[8px] bg-orange-500/20 text-orange-400 font-bold px-1 py-0.5 rounded border border-orange-500/30 ml-1.5 flex items-center gap-0.5" title="Envios de alertas (WhatsApp) silenciados">
                  Silenciado 🔇
                </span>
              )}
            </p>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
               <div className="flex items-center gap-1">
                 <Calendar size={10} className="opacity-50" />
                 <p className="text-[10px] font-medium">Vencimento: {formatarData(alerta.dataVencimento)}</p>
               </div>
               <span className="text-[10px] font-black opacity-30">•</span>
               <p className="text-[10px] font-black italic">
                 {textoDescricaoVenc}
               </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button 
            onClick={async (e) => {
                e.stopPropagation();
                try {
                  const dbId = alerta.documentoId;
                  if (!dbId) return;
                  const novoStatus = !alerta.emRenovacao;
                  await atualizarStatusRenovacao(alerta.tipo, dbId, novoStatus);
                  
                  const updateList = (prev: AlertaDocumento[]) => 
                    prev.map(a => a.id === alerta.id ? { ...a, emRenovacao: novoStatus } : a).sort((a, b) => {
                      if (a.emRenovacao !== b.emRenovacao) return a.emRenovacao ? 1 : -1;
                      const ordem: Record<string, number> = { 'VENCIDO': 0, 'CRITICO': 1, 'AVISO': 2, 'OK': 3 };
                      if (ordem[a.nivel] !== ordem[b.nivel]) return ordem[a.nivel] - ordem[b.nivel];
                      return new Date(a.dataVencimento).getTime() - new Date(b.dataVencimento).getTime();
                    });

                  setAlertasDiretos(updateList);
                  setAlertasVinculados(updateList);
                } catch (err) {
                  console.error('Erro ao atualizar status do alerta:', err);
                  alert('Erro ao atualizar status do alerta.');
                }
              }}
              className={`p-1.5 hover:bg-black/10 rounded-lg transition-colors flex-shrink-0 ${
                alerta.emRenovacao 
                  ? 'text-brand-blue-light hover:text-red-400' 
                  : 'text-gray-500 hover:text-brand-blue-light'
              }`}
              title={alerta.emRenovacao ? "Marcar como Novo (Pendente)" : "Marcar como Protocolado (Aguardando PF/Exército)"}
            >
              {alerta.emRenovacao ? <RotateCcw size={14} /> : <FileClock size={14} />}
            </button>

          <button 
            onClick={() => {
              if (alerta.isVinculado) {
                navigate('/portal-admin?tab=vinculos', { 
                  state: { 
                    autoOpenCacEmpresaId: alerta.cacEmpresaId 
                  } 
                });
              } else if (alerta.clienteId) {
                navigate(`/clientes/${alerta.clienteId}`, { 
                  state: { 
                    aba: 'documentos',
                    armaId: alerta.armaId 
                  } 
                });
              } else {
                // Fallback
                const clienteId = alerta.id.split('-')[0];
                navigate(`/clientes/${clienteId}`, { state: { aba: 'documentos' } });
              }
            }}
            className="p-1.5 hover:bg-black/10 rounded-lg transition-colors flex-shrink-0"
            title={alerta.isVinculado ? "Ver Acervo Vinculado (Somente Leitura)" : "Ver Cliente"}
          >
            <ExternalLink size={14} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="card border-brand-dark-5 bg-brand-dark-3/30 overflow-hidden">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert size={18} className="text-orange-500" />
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">Alertas de Documentação e Vencimentos</h2>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {usuario?.tipoConta === 'empresa' && (
            <div className="flex items-center gap-1.5 bg-brand-dark-4 border border-brand-dark-5 rounded-lg px-2.5 py-1 text-xs">
              <Users size={12} className="text-gray-400" />
              <select
                className="bg-transparent border-none text-gray-300 outline-none text-xs font-semibold cursor-pointer"
                value={responsavelFiltro}
                onChange={e => setResponsavelFiltro(e.target.value)}
              >
                <option value="todos" className="bg-brand-dark-2">Todos os Responsáveis</option>
                <option value="sem_responsavel" className="bg-brand-dark-2">Sem Responsável</option>
                {usuarios.map(u => (
                  <option key={u.id} value={u.id} className="bg-brand-dark-2">
                    {u.nome}
                  </option>
                ))}
              </select>
            </div>
          )}
          <span className="badge badge-erro">{totalAlertas} pendência{totalAlertas > 1 ? 's' : ''}</span>
        </div>
      </div>

      {exibirBanner && (
        <div className="mb-4 p-3 rounded-xl bg-brand-blue/10 border border-brand-blue/20 flex gap-3 text-xs text-gray-300 relative animate-fade-in">
          <div className="mt-0.5 text-brand-blue flex-shrink-0">
            <Info size={16} />
          </div>
          <div className="flex-1 pr-6">
            <p className="font-bold text-white mb-0.5">Nova função: Autorizações Inertes</p>
            <p className="text-[11px] opacity-80 leading-relaxed">
              Agora, se o cliente não quiser renovar uma autorização de manejo (por não estar caçando), você pode editá-la e alterar o status para <strong>"Inerte"</strong>. O registro permanecerá salvo no histórico dele, mas deixará de aparecer aqui neste painel de alertas.
            </p>
          </div>
          <button 
            onClick={fecharBanner} 
            className="absolute top-2.5 right-2.5 text-gray-500 hover:text-white transition-colors"
            title="Fechar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Grid de 2 Colunas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Coluna 1: Carteira do Despachante */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-brand-blue" />
              Clientes da Carteira
            </h3>
            <span className="text-[10px] font-bold text-gray-500 bg-brand-dark-4 px-2 py-0.5 rounded-md border border-brand-dark-5">
              {alertasDiretosFiltrados.length}
            </span>
          </div>
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-brand-dark-5 scrollbar-track-transparent">
            {alertasDiretosFiltrados.length === 0 ? (
              <div className="text-xs text-gray-500 italic py-8 text-center bg-brand-dark-2/20 rounded-2xl border border-dashed border-brand-dark-5">
                Nenhum vencimento pendente na carteira.
              </div>
            ) : (
              alertasDiretosFiltrados.map((alerta) => renderCardAlerta(alerta))
            )}
          </div>
        </div>

        {/* Coluna 2: Clientes CAC Vinculados */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400" />
              Clientes CAC Vinculados
            </h3>
            <span className="text-[10px] font-bold text-gray-500 bg-brand-dark-4 px-2 py-0.5 rounded-md border border-brand-dark-5">
              {alertasVinculadosFiltrados.length}
            </span>
          </div>
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-brand-dark-5 scrollbar-track-transparent">
            {alertasVinculadosFiltrados.length === 0 ? (
              <div className="text-xs text-gray-500 italic py-8 text-center bg-brand-dark-2/20 rounded-2xl border border-dashed border-brand-dark-5">
                Nenhum vencimento pendente em CACs vinculados.
              </div>
            ) : (
              alertasVinculadosFiltrados.map((alerta) => renderCardAlerta(alerta))
            )}
          </div>
        </div>
      </div>
      
      <div className="mt-4 pt-3 border-t border-brand-dark-5 flex justify-end">
        <p className="text-[9px] text-gray-500 font-bold uppercase italic">* Baseado nas regras de alerta da PF e IBAMA</p>
      </div>

      {/* Cobertura & Fila de Alimentação do Radar (para a equipe completar cadastros) */}
      {usuario?.tipoConta === 'empresa' && coberturaRadar && coberturaRadar.totalClientes > 0 && (() => {
        const pctCr = Math.round((coberturaRadar.comCr / coberturaRadar.totalClientes) * 100);
        const pctArmas = Math.round((coberturaRadar.comArmas / coberturaRadar.totalClientes) * 100);
        const pendentesFiltrados = coberturaRadar.pendentes.filter((p) => {
          if (responsavelFiltro === 'sem_responsavel' && p.responsavelId) return false;
          if (responsavelFiltro !== 'todos' && responsavelFiltro !== 'sem_responsavel' && p.responsavelId !== responsavelFiltro) return false;
          if (filtroPendenciaRadar === 'sem_cr' && !p.faltaCr) return false;
          if (filtroPendenciaRadar === 'sem_armas' && !p.faltaArmas) return false;
          if (filtroPendenciaRadar === 'sem_gt' && p.armasSemGt === 0) return false;
          if (buscaPendenciaRadar.trim() && !p.nome.toLowerCase().includes(buscaPendenciaRadar.toLowerCase().trim())) return false;
          return true;
        });

        return (
          <div className="mt-4 pt-4 border-t border-brand-dark-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList size={15} className="text-brand-blue-light" />
                <div>
                  <h3 className="text-xs font-black text-white uppercase tracking-wider">
                    Saúde & Alimentação do Radar ({coberturaRadar.totalClientes} clientes)
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    CR monitorado: <strong className="text-white">{coberturaRadar.comCr}/{coberturaRadar.totalClientes} ({pctCr}%)</strong> •
                    Com armas: <strong className="text-white">{coberturaRadar.comArmas}/{coberturaRadar.totalClientes} ({pctArmas}%)</strong> •
                    Armas sem GT: <strong className="text-amber-300">{coberturaRadar.armasSemGt}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFilaAlimentacaoAberta((prev) => !prev)}
                className="btn-ghost py-1.5 px-3 text-xs border border-brand-blue/30 text-brand-blue-light hover:bg-brand-blue/10 flex items-center gap-1.5 w-fit"
              >
                <span>
                  {filaAlimentacaoAberta
                    ? 'Fechar Fila de Alimentação'
                    : `Fila p/ Equipe Alimentar (${pendentesFiltrados.length})`}
                </span>
                {filaAlimentacaoAberta ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>

            {/* Barra de cobertura visual */}
            <div className="w-full h-2 bg-brand-dark-4 rounded-full overflow-hidden border border-brand-dark-5">
              <div
                className="h-full bg-gradient-to-r from-brand-blue to-emerald-400 transition-all"
                style={{ width: `${Math.max(4, Math.round((pctCr + pctArmas) / 2))}%` }}
              />
            </div>

            {filaAlimentacaoAberta && (
              <div className="p-3 rounded-xl bg-brand-dark-4/70 border border-brand-dark-5 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'todos', label: 'Todos Pendentes' },
                        { id: 'sem_cr', label: 'Sem Venc. CR' },
                        { id: 'sem_armas', label: 'Sem Armas/CRAF' },
                        { id: 'sem_gt', label: 'Armas sem GT' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFiltroPendenciaRadar(f.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                          filtroPendenciaRadar === f.id
                            ? 'bg-brand-blue text-white'
                            : 'bg-brand-dark-3 text-gray-400 hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative sm:w-56">
                    <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type="text"
                      value={buscaPendenciaRadar}
                      onChange={(e) => setBuscaPendenciaRadar(e.target.value)}
                      placeholder="Buscar cliente..."
                      className="input pl-7 py-1 text-xs w-full"
                    />
                  </div>
                </div>

                {pendentesFiltrados.length === 0 ? (
                  <p className="text-xs text-emerald-400 text-center py-4 font-bold">
                    ✓ Todos os clientes deste filtro estão com o Radar alimentado!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                    {pendentesFiltrados.slice(0, 40).map((cli) => (
                      <button
                        key={cli.id}
                        type="button"
                        onClick={() => navigate(`/clientes/${cli.id}`, { state: { aba: 'documentos' } })}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-brand-dark-3 border border-brand-dark-5 hover:border-brand-blue/40 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{cli.nome}</p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {cli.faltaCr && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30 font-bold">
                                Falta CR
                              </span>
                            )}
                            {cli.faltaArmas && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                                Sem Armas
                              </span>
                            )}
                            {cli.armasSemGt > 0 && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 font-bold">
                                {cli.armasSemGt} arma(s) s/ GT
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-brand-blue-light shrink-0 flex items-center gap-0.5">
                          Alimentar <ChevronRight size={12} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
