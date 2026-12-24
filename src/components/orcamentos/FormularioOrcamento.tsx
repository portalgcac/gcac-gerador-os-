import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Save, X, Users, ChevronDown, List, Trash2, Copy, Check, Plus, Eye, EyeOff, Search,
  AlertTriangle, Sparkles
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { Orcamento, StatusOrcamento, ServicoConfig, StatusExecucaoServico } from '../../types';
import { useOrcamentos } from '../../context/OrcamentosContext';
import { useClientes } from '../../context/ClientesContext';
import { useServicos } from '../../context/ServicosContext';
import { useOrdens } from '../../context/OrdensContext';
import { Cliente } from '../../types';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import {
  formatarMoeda,
  removerAcentos,
  gerarItensComboServico,
  ehServicoAquisicaoArma
} from '../../utils/formatters';
import { supabase } from '../../db/supabase';
import { useAuth } from '../../context/AuthContext';
import { isLaudoExame } from '../../utils/categoriaHelper';

interface FormularioOrcamentoProps {
  orcamentoExistente?: Orcamento;
}

// ── Dropdown de serviços (Simplificado) ──────────────────────────────────────────────────
// ── Dropdown de serviços com Multiplicador de Quantidade e Multi-Seleção ──
function SeletorServico({ onSelecionar }: { onSelecionar: (s: ServicoConfig, quantidade?: number) => void }) {
  const navigate = useNavigate();
  const { servicos } = useServicos();
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const [quantidade, setQuantidade] = useState<number>(1);
  const [manterAberto, setManterAberto] = useState<boolean>(true);
  const [ultimoAdicionado, setUltimoAdicionado] = useState<{ id: string; nome: string; qtd: number } | null>(null);
  const [totalAdicionados, setTotalAdicionados] = useState<number>(0);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fechar = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('mousedown', fechar);
    return () => document.removeEventListener('mousedown', fechar);
  }, []);

  useEffect(() => {
    if (aberto) {
      setTimeout(() => inputRef.current?.focus(), 100);
      setBusca('');
      setUltimoAdicionado(null);
      setTotalAdicionados(0);
    }
  }, [aberto]);

  const handleSelecionar = (servico: ServicoConfig, qtdPersonalizada?: number) => {
    const qtdParaAdicionar = qtdPersonalizada ?? quantidade;
    onSelecionar(servico, qtdParaAdicionar);
    setTotalAdicionados(prev => prev + qtdParaAdicionar);
    setUltimoAdicionado({ id: servico.id, nome: servico.nome, qtd: qtdParaAdicionar });

    if (!manterAberto) {
      setAberto(false);
    }
  };

  const servicosFiltrados = servicos.filter(s => 
    removerAcentos(s.nome.toLowerCase()).includes(removerAcentos(busca.toLowerCase()))
  );

  const presetsQtd = [1, 2, 3, 5, 10, 13];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAberto(a => !a)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-brand-dark-5 border border-brand-dark-5 hover:border-brand-blue/40 hover:bg-brand-blue/10 text-gray-300 hover:text-brand-blue-light text-xs sm:text-sm font-medium transition-all"
      >
        <List size={14} />
        Adicionar serviço
        <ChevronDown size={13} className={`transition-transform ${aberto ? 'rotate-180' : ''}`} />
      </button>

      {aberto && (
        <>
          {/* Backdrop mobile */}
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 sm:hidden"
            onClick={() => setAberto(false)}
          />

          {/* Menu Dropdown com auto-ajuste inteligente */}
          <div className="
            fixed inset-x-3 top-20 z-50 max-h-[82vh] flex flex-col bg-brand-dark-2 border border-brand-dark-5 rounded-2xl shadow-2xl overflow-hidden animate-scale-up
            sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-1 sm:w-[440px] sm:rounded-xl sm:max-h-[500px]
          ">
            <div className="p-2.5 sm:p-2 border-b border-brand-dark-5 bg-brand-dark-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input 
                    ref={inputRef}
                    type="text"
                    className="w-full bg-brand-dark-4 border border-brand-dark-5 rounded-lg pl-8 pr-7 py-2 sm:py-1.5 text-sm sm:text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-blue/50 transition-all font-medium"
                    placeholder="Pesquisar serviço..."
                    value={busca}
                    onChange={e => setBusca(e.target.value)}
                  />
                  {busca && (
                    <button
                      type="button"
                      onClick={() => setBusca('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setAberto(false)}
                  className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-brand-dark-4 shrink-0"
                  title="Fechar"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Barra de Quantidade */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-brand-dark-5/50">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                    Qtd:
                  </span>
                  <div className="flex items-center bg-brand-dark-4 rounded-md border border-brand-dark-5">
                    <button
                      type="button"
                      onClick={() => setQuantidade(q => Math.max(1, q - 1))}
                      className="px-2 py-0.5 text-gray-400 hover:text-white hover:bg-brand-dark-5 font-bold text-xs transition-colors rounded-l-md"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={quantidade}
                      onChange={e => setQuantidade(Math.max(1, Math.min(50, parseInt(e.target.value) || 1)))}
                      className="w-10 text-center bg-transparent text-xs font-black text-amber-400 outline-none py-0.5"
                    />
                    <button
                      type="button"
                      onClick={() => setQuantidade(q => Math.min(50, q + 1))}
                      className="px-2 py-0.5 text-gray-400 hover:text-white hover:bg-brand-dark-5 font-bold text-xs transition-colors rounded-r-md"
                    >
                      +
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {presetsQtd.map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setQuantidade(p)}
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded transition-all ${
                          quantidade === p
                            ? 'bg-amber-500 text-black shadow-xs font-black'
                            : 'bg-brand-dark-4 text-gray-400 hover:text-white hover:bg-brand-dark-5'
                        }`}
                      >
                        {p}x
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-1.5 text-[10px] text-gray-400 hover:text-gray-300 cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={manterAberto}
                    onChange={e => setManterAberto(e.target.checked)}
                    className="rounded border-gray-600 text-brand-blue focus:ring-0 w-3 h-3"
                  />
                  <span>Manter aberto</span>
                </label>
              </div>
            </div>

            {ultimoAdicionado && (
              <div className="px-3 py-1.5 bg-emerald-500/15 border-b border-emerald-500/30 flex items-center justify-between animate-fade-in text-emerald-300 text-xs">
                <span className="font-semibold truncate">
                  ✓ Adicionado {ultimoAdicionado.qtd > 1 ? `${ultimoAdicionado.qtd}x` : '1x'}: {ultimoAdicionado.nome}
                </span>
                <span className="text-[10px] bg-emerald-500/20 px-1.5 py-0.5 rounded font-black text-emerald-200 shrink-0 ml-2">
                  Total: {totalAdicionados}
                </span>
              </div>
            )}

            <div className="max-h-[50vh] sm:max-h-72 overflow-y-auto divide-y divide-brand-dark-5/40">
              {servicosFiltrados.length === 0 ? (
                <div className="p-4 text-center">
                  <p className="text-xs text-gray-500 mb-2">
                    {busca ? 'Nenhum serviço encontrado.' : 'Nenhum serviço cadastrado.'}
                  </p>
                  {!busca && (
                    <button
                      type="button"
                      onClick={() => {
                        setAberto(false);
                        navigate('/configuracoes');
                      }}
                      className="text-xs text-brand-blue-light hover:underline"
                    >
                      Cadastrar em Configurações
                    </button>
                  )}
                </div>
              ) : (
                servicosFiltrados.map((servico) => {
                  const valorTotalPreview = servico.valorPadrao * quantidade;
                  return (
                    <div
                      key={servico.id}
                      className="w-full px-3 py-2 text-xs text-gray-200 hover:bg-brand-blue/15 hover:text-white transition-colors flex items-center justify-between gap-2 group"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelecionar(servico)}
                        className="text-left flex-1 min-w-0 pr-1 py-1"
                        title={`Clique para adicionar ${quantidade}x este serviço`}
                      >
                        <div className="font-bold text-gray-100 group-hover:text-cyan-300 transition-colors leading-snug break-words">
                          {servico.nome}
                        </div>
                        <div className="text-[10px] text-gray-400 flex items-center gap-2 mt-0.5">
                          <span className="text-brand-green font-bold">
                            R$ {servico.valorPadrao.toFixed(2).replace('.', ',')} unid.
                          </span>
                          {quantidade > 1 && (
                            <span className="text-amber-400 font-extrabold bg-amber-500/15 px-1 rounded">
                              {quantidade}x = R$ {valorTotalPreview.toFixed(2).replace('.', ',')}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSelecionar(servico)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-dark-5 group-hover:bg-brand-blue text-gray-200 group-hover:text-white font-bold text-xs transition-all active:scale-95"
                        >
                          <Plus size={12} />
                          <span>Adicionar {quantidade > 1 ? `${quantidade}x` : ''}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-2 border-t border-brand-dark-5 bg-brand-dark-3 flex items-center justify-between text-xs">
              <span className="text-gray-400 text-[11px]">
                {totalAdicionados > 0 ? (
                  <strong className="text-emerald-400 font-bold">{totalAdicionados} serviço(s) adicionados</strong>
                ) : (
                  <span>Selecione quantos desejar</span>
                )}
              </span>

              <button
                type="button"
                onClick={() => setAberto(false)}
                className="px-3 py-1 rounded-lg bg-brand-dark-5 hover:bg-brand-dark-4 text-gray-200 hover:text-white font-bold text-xs transition-all"
              >
                Concluir Seleção
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}


export function FormularioOrcamento({ orcamentoExistente }: FormularioOrcamentoProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { criarOrcamento, atualizarOrcamento } = useOrcamentos();
  const { clientes, criarCliente, clubesRegistrados } = useClientes();
  const { servicos } = useServicos();
  const { criarOrdem } = useOrdens();
  const { estado: notif, mostrar, fechar } = useNotificacao();
  const { usuario } = useAuth();
  const [salvando, setSalvando] = useState(false);
  const [focoNome, setFocoNome] = useState(false);
  const [focoClube, setFocoClube] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [usuarios, setUsuarios] = useState<{ id: string; nome: string }[]>([]);
  const clubeParceiroNome = usuario?.dadosEmpresa?.clubeParceiroPadrao || '';
  const temClubeParceiro = !!clubeParceiroNome;

  const [form, setForm] = useState({
    nomeCliente:       orcamentoExistente?.nomeCliente       ?? '',
    contato:           orcamentoExistente?.contato           ?? '',
    cpf:               orcamentoExistente?.cpf               ?? '',
    senhaGov:          orcamentoExistente?.senhaGov          ?? '',
    filiadoProTiro:    orcamentoExistente 
                         ? orcamentoExistente.filiadoProTiro 
                         : (temClubeParceiro ? true : false),
    clubeFiliado:      orcamentoExistente?.clubeFiliado      ?? '',
    clubeFiliadoText:  orcamentoExistente 
                         ? (orcamentoExistente.filiadoProTiro ? (clubeParceiroNome || 'CLUBE DE TIRO E CAÇA PRÓ TIRO') : (orcamentoExistente.clubeFiliado ?? ''))
                         : (temClubeParceiro ? clubeParceiroNome : ''),
    endereco:          orcamentoExistente?.endereco          ?? '',
    servicos:          orcamentoExistente?.servicos          ?? [],
    valorTotal:        orcamentoExistente 
                         ? orcamentoExistente.servicos.filter(s => !s.pagoDireto && !isLaudoExame(s.categoria || '', usuario?.dadosEmpresa?.categoriasServico)).reduce((acc, s) => acc + (s.valor || 0), 0)
                         : 0,
    formaPagamento:    (orcamentoExistente as any)?.formaPagamento ?? 'Pendente',
    status:            (orcamentoExistente?.status           ?? 'Pendente') as StatusOrcamento,
    observacoes:       orcamentoExistente?.observacoes       ?? '',
  });

  const clienteEncontrado = clientes.find(c => 
    (c.cpf && form.cpf && c.cpf.replace(/\D/g, '') === form.cpf.replace(/\D/g, '')) ||
    (c.nome && form.nomeCliente && c.nome.trim().toUpperCase() === form.nomeCliente.trim().toUpperCase())
  );

  useEffect(() => {
    const carregarUsuarios = async () => {
      if (!usuario?.empresaId) return;
      const { data } = await supabase
        .from('usuarios_autorizados')
        .select('id, nome')
        .eq('ativo', true)
        .eq('empresa_id', usuario.empresaId)
        .order('nome');
      if (data) setUsuarios(data);
    };
    carregarUsuarios();
  }, [usuario?.empresaId]);

  // Preenchimento automático vindo do perfil do cliente
  useEffect(() => {
    const state = location.state as { clientePreDefinido?: Cliente };
    if (state?.clientePreDefinido && !orcamentoExistente) {
      const c = state.clientePreDefinido;
      setForm(f => ({
        ...f,
        nomeCliente: c.nome,
        cpf: c.cpf,
        contato: c.contato,
        senhaGov: c.senhaGov,
        filiadoProTiro: c.filiadoProTiro,
        clubeFiliado: c.clubeFiliado || '',
        clubeFiliadoText: c.filiadoProTiro ? (clubeParceiroNome || 'CLUBE DE TIRO E CAÇA PRÓ TIRO') : (c.clubeFiliado || ''),
        endereco: c.endereco || ''
      }));
      window.history.replaceState({}, document.title);
    }
  }, [location, orcamentoExistente, clubeParceiroNome]);

  const [erros, setErros] = useState<Record<string, string>>({});

  const atualizar = (campo: keyof typeof form, valor: any) => {
    setForm(f => ({ ...f, [campo]: valor }));
    setErros(e => { const novo = { ...e }; delete novo[campo]; return novo; });
  };

  const recalcularServicosPorFiliacao = (listaServicos: typeof form.servicos, isFiliado: boolean) => {
    const atualizados = listaServicos.map(item => {
      const cat = servicos.find(
        s => s.nome.trim().toUpperCase() === (item.nome || '').trim().toUpperCase()
      );
      if (!cat) return item;
      const novoValorUnitario = isFiliado ? (cat.valorFiliado || cat.valorPadrao) : cat.valorPadrao;
      return { ...item, valor: novoValorUnitario };
    });
    const novoTotal = atualizados
      .filter(s => !s.pagoDireto)
      .reduce((acc, s) => acc + (Number(s.valor) || 0), 0);
    return {
      servicos: atualizados,
      valorTotal: novoTotal,
    };
  };

  const atualizarClube = (texto: string) => {
    const isParceiro = texto.trim().toUpperCase() === clubeParceiroNome.trim().toUpperCase();
    setForm(f => {
      const mudouFiliacao = Boolean(f.filiadoProTiro) !== isParceiro;
      const recalculo =
        !orcamentoExistente && mudouFiliacao && f.servicos.length > 0
          ? recalcularServicosPorFiliacao(f.servicos, isParceiro)
          : null;
      return {
        ...f,
        clubeFiliadoText: texto,
        filiadoProTiro: isParceiro,
        clubeFiliado: isParceiro ? '' : texto,
        ...(recalculo || {}),
      };
    });
    setErros(e => { const novo = { ...e }; delete novo.clubeFiliado; return novo; });
  };

  const selecionarCliente = (c: Cliente) => {
    setForm(f => {
      const mudouFiliacao = Boolean(f.filiadoProTiro) !== Boolean(c.filiadoProTiro);
      const recalculo =
        !orcamentoExistente && mudouFiliacao && f.servicos.length > 0
          ? recalcularServicosPorFiliacao(f.servicos, Boolean(c.filiadoProTiro))
          : null;
      return {
        ...f,
        nomeCliente: c.nome,
        cpf: c.cpf,
        contato: c.contato,
        senhaGov: c.senhaGov || f.senhaGov,
        filiadoProTiro: c.filiadoProTiro,
        clubeFiliado: c.clubeFiliado || '',
        clubeFiliadoText: c.filiadoProTiro ? (clubeParceiroNome || 'CLUBE DE TIRO E CAÇA PRÓ TIRO') : (c.clubeFiliado || ''),
        endereco: c.endereco || '',
        ...(recalculo || {}),
      };
    });
    setFocoNome(false);
  };

  const clientesSugeridos = clientes.filter(c => 
    removerAcentos(c.nome.toLowerCase()).includes(removerAcentos(form.nomeCliente.toLowerCase())) && 
    form.nomeCliente.length > 0 && 
    removerAcentos(c.nome.toLowerCase()) !== removerAcentos(form.nomeCliente.toLowerCase())
  );

  const handleCPF = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    const f = n.replace(/(\d{3})(\d)/, '$1.$2')
               .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
               .replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
    atualizar('cpf', f);
  };

  const handleTelefone = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 11);
    const f = n.length <= 10
      ? n.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
      : n.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
    atualizar('contato', f);
  };

  const adicionarServico = (serv: ServicoConfig, quantidade: number = 1) => {
    const qtd = Math.max(1, Math.min(50, quantidade || 1));
    const itensBase = gerarItensComboServico(serv, servicos);
    const todosItens: typeof itensBase = [];
    for (let i = 0; i < qtd; i++) {
      todosItens.push(...itensBase);
    }

    const novosBlocos = todosItens.map(item => {
      const valorAplicado = form.filiadoProTiro ? (item.valorFiliado || item.valorPadrao) : item.valorPadrao;
      const isLaudo = isLaudoExame(item.categoria || '', usuario?.dadosEmpresa?.categoriasServico);
      return {
        id: uuidv4(),
        nome: item.nome,
        detalhes: '',
        valor: valorAplicado,
        taxaPF: item.taxaPF,
        exigeGRU: item.exigeGRU,
        categoria: item.categoria || 'Honorário',
        pagoDireto: isLaudo
      };
    });

    setForm(f => {
      const novosServicos = [...f.servicos, ...novosBlocos];
      const novoTotal = novosServicos.filter(s => !s.pagoDireto).reduce((acc, s) => acc + s.valor, 0);
      return { ...f, servicos: novosServicos, valorTotal: novoTotal };
    });
    setErros(e => { const n = { ...e }; delete n['servicos']; return n; });

    if (qtd > 1) {
      mostrar('sucesso', `✨ ${qtd}x "${serv.nome}" adicionados ao orçamento!`);
    } else if (novosBlocos.length > 1) {
      mostrar(
        'sucesso',
        `✨ Combo Inteligente: ${novosBlocos.length} etapas adicionadas ao orçamento (${novosBlocos.map(b => b.nome).join(' + ')})!`
      );
    }
  };

  const duplicarServico = (servicoId: string) => {
    const original = form.servicos.find(s => s.id === servicoId);
    if (!original) return;

    const novoBloco = {
      ...original,
      id: uuidv4(),
      detalhes: ''
    };

    setForm(f => {
      const novosServicos = [...f.servicos, novoBloco];
      const novoTotal = novosServicos.filter(s => !s.pagoDireto).reduce((acc, s) => acc + s.valor, 0);
      return { ...f, servicos: novosServicos, valorTotal: novoTotal };
    });

    mostrar('sucesso', `✨ Item "${original.nome}" duplicado no orçamento!`);
  };

  const atualizarPagoDireto = (id: string, pago: boolean) => {
    setForm(f => {
      const novosServicos = f.servicos.map(s => s.id === id ? { ...s, pagoDireto: pago } : s);
      const novoTotal = novosServicos.filter(s => !s.pagoDireto).reduce((acc, s) => acc + s.valor, 0);
      return { ...f, servicos: novosServicos, valorTotal: novoTotal };
    });
  };

  const atualizarValorServico = (id: string, textoValor: string) => {
    const limpo = textoValor.replace(/[^\d,]/g, '').replace(',', '.');
    const valorNumerico = parseFloat(limpo) || 0;
    
    setForm(f => {
      const novosServicos = f.servicos.map(s => s.id === id ? { ...s, valor: valorNumerico } : s);
      const novoTotal = novosServicos.filter(s => !s.pagoDireto).reduce((acc, s) => acc + s.valor, 0);
      return { ...f, servicos: novosServicos, valorTotal: novoTotal };
    });
  };

  const atualizarDetalhesServico = (id: string, texto: string) => {
    setForm(f => ({
      ...f,
      servicos: f.servicos.map(s => s.id === id ? { ...s, detalhes: texto } : s)
    }));
  };

  const atualizarResponsavelServico = (id: string, responsavelNome: string) => {
    setForm(f => ({
      ...f,
      servicos: f.servicos.map(s => s.id === id ? { ...s, responsavelNome } : s)
    }));
  };

  const atualizarRepasseServico = (id: string, valorRepasse: number) => {
    setForm(f => ({
      ...f,
      servicos: f.servicos.map(s => s.id === id ? { ...s, valorRepasse } : s)
    }));
  };

  const removerServico = (id: string) => {
    setForm(f => {
      const novosServicos = f.servicos.filter(s => s.id !== id);
      const novoTotal = novosServicos.filter(s => !s.pagoDireto).reduce((acc, s) => acc + s.valor, 0);
      return { ...f, servicos: novosServicos, valorTotal: novoTotal };
    });
  };

  const validar = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.nomeCliente.trim()) e.nomeCliente = 'Nome é obrigatório';
    if (!form.contato.trim())     e.contato     = 'Contato é obrigatório';
    if (!form.cpf.trim())         e.cpf         = 'CPF é obrigatório';
    if (form.servicos.length === 0) e.servicos  = 'Adicione pelo menos um serviço';
    
    setErros(e);
    return Object.keys(e).length === 0;
  };

  const realizarConversao = async (orcId: string, dados: any) => {
    try {
      setSalvando(true);
      
      // 1. Garantir que o cliente existe
      const nomeClienteFormatado = dados.nomeCliente.toUpperCase();
      const clienteExistente = clientes.find(c => 
        (dados.cpf && c.cpf === dados.cpf) || 
        c.nome.toUpperCase() === nomeClienteFormatado
      );

      if (!clienteExistente) {
        await criarCliente({
          nome: nomeClienteFormatado.toUpperCase(),
          cpf: dados.cpf,
          contato: dados.contato,
          senhaGov: dados.senhaGov || '',
          filiadoProTiro: dados.filiadoProTiro || false,
          clubeFiliado: (dados.clubeFiliado || 'NÃO RELATADO').toUpperCase(),
          endereco: (dados.endereco || '').toUpperCase(),
          observacoes: ''
        });
      }

      const temAutorizacaoCompra = dados.servicos.some((s: any) => ehServicoAquisicaoArma(s.nome));

      // 2. Criar a O.S. priorizando dados do cadastro se o cliente já existir
      const osId = await criarOrdem({
        nomeCliente: nomeClienteFormatado,
        contato: dados.contato,
        cpf: dados.cpf,
        senhaGov: (clienteExistente?.senhaGov) || dados.senhaGov || '',
        clubeFiliado: (clienteExistente?.clubeFiliado) || dados.clubeFiliado || '',
        endereco: (clienteExistente?.endereco) || dados.endereco || '',
        filiadoProTiro: (clienteExistente?.filiadoProTiro) ?? dados.filiadoProTiro ?? false,
        servicos: dados.servicos.map((s: any) => {
          const n = removerAcentos(s.nome.toLowerCase());
          const ehEtapaSubsequenteAquisicao =
            temAutorizacaoCompra &&
            !ehServicoAquisicaoArma(s.nome) &&
            (n.includes('craf') || n.includes('guia') || n.includes('trafego'));

          return {
            id: s.id,
            nome: s.nome,
            detalhes: s.detalhes,
            valor: s.valor,
            categoria: s.categoria || 'Honorário',
            pagoDireto: s.pagoDireto || isLaudoExame(s.categoria || '', usuario?.dadosEmpresa?.categoriasServico),
            taxaPF: s.taxaPF,
            exigeGRU: s.exigeGRU,
            responsavelNome: s.responsavelNome,
            valorRepasse: s.valorRepasse,
            statusExecucao: (ehEtapaSubsequenteAquisicao
              ? 'Aguardando Etapa / Programado'
              : 'Não Iniciado') as StatusExecucaoServico,
            etapaOrigemNome: ehEtapaSubsequenteAquisicao ? 'SOLICITAÇÃO DE AUTORIZAÇÃO DE COMPRA' : undefined
          };
        }),
        valor: dados.servicos.filter((s: any) => !s.pagoDireto && !isLaudoExame(s.categoria || '', usuario?.dadosEmpresa?.categoriasServico)).reduce((acc: number, s: any) => acc + (s.valor || 0), 0),
        valorPago: 0,
        historicoPagamentos: [],
        formaPagamento: 'PIX',
        status: 'Aguardando Pagamento',
        canalAtendimento: 'WhatsApp',
        observacaoContato: 'Convertido automaticamente no salvamento',
        observacoes: dados.observacoes || '',
        taxaPFTotal: dados.servicos.reduce((acc: number, s: any) => acc + (s.taxaPF || 0), 0)
      });

      // 3. Vincular O.S. ao orçamento
      await atualizarOrcamento(orcId, { 
        status: 'Aprovado',
        convertidoOsId: osId 
      });

      mostrar('sucesso', 'Sucesso! Orçamento convertido em O.S.');
      setTimeout(() => navigate(`/ordens/${osId}/editar`), 1500);
    } catch (err) {
      console.error(err);
      mostrar('erro', 'Orçamento salvo, mas houve erro ao converter em O.S.');
      setTimeout(() => navigate(`/orcamentos/${orcId}`), 1500);
    } finally {
      setSalvando(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validar()) { mostrar('erro', 'Corrija os campos destacados antes de salvar.'); return; }
    setSalvando(true);
    
    try {
      const dados = {
        nomeCliente:       form.nomeCliente.trim().toUpperCase(),
        contato:           form.contato.trim(),
        cpf:               form.cpf.trim(),
        senhaGov:          form.senhaGov.trim(),
        filiadoProTiro:    form.filiadoProTiro,
        clubeFiliado:      form.filiadoProTiro ? '' : form.clubeFiliado.trim().toUpperCase(),
        endereco:          form.endereco.trim().toUpperCase(),
        servicos:          form.servicos.map(s => ({ ...s, detalhes: s.detalhes.trim() })),
        valorTotal:        form.valorTotal,
        taxaPFTotal:       form.servicos.reduce((acc, s) => acc + (s.taxaPF || 0), 0),
        status:            form.status,
        observacoes:       form.observacoes.trim(),
      };

      if (orcamentoExistente) {
        await atualizarOrcamento(orcamentoExistente.id, dados);
        mostrar('sucesso', 'Orçamento atualizado com sucesso!');
        
        if (dados.status === 'Aprovado' && !orcamentoExistente.convertidoOsId) {
          if (window.confirm('Este orçamento está APROVADO. Deseja gerar a Ordem de Serviço agora?')) {
             await realizarConversao(orcamentoExistente.id, dados);
             return; 
          }
        }

        setTimeout(() => navigate(`/orcamentos/${orcamentoExistente.id}`, { replace: true }), 1200);
      } else {
        const id = await criarOrcamento(dados);
        mostrar('sucesso', 'Orçamento criado com sucesso!');
        
        if (dados.status === 'Aprovado') {
          if (window.confirm('Este orçamento está APROVADO. Deseja gerar a Ordem de Serviço agora?')) {
             await realizarConversao(id, dados);
             return;
          }
        }

        setTimeout(() => navigate(`/orcamentos/${id}`, { replace: true }), 1200);
      }
    } catch (err: any) {
      console.error('Erro ao salvar orçamento:', err);
      const msg = err?.message || 'Erro ao salvar o orçamento. Tente novamente.';
      mostrar('erro', msg);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl mx-auto pb-20">

      {clienteEncontrado?.acordoComercial && (
        <div className="card bg-amber-500/10 border-amber-500/30 p-4 rounded-xl flex gap-3 items-start animate-pulse-subtle">
          <div className="p-2 bg-amber-500/20 text-amber-500 rounded-lg shrink-0 mt-0.5">
            <AlertTriangle size={18} />
          </div>
          <div>
            <h4 className="text-xs font-black uppercase text-amber-400 tracking-wider">Combinado Comercial Ativo</h4>
            <p className="text-sm text-amber-100/90 font-bold mt-1 whitespace-pre-wrap leading-relaxed">
              {clienteEncontrado.acordoComercial}
            </p>
          </div>
        </div>
      )}

      {/* ── 1. Dados do Cliente ── */}
      <div className="card">
        <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-brand-blue/30 text-brand-blue-light text-xs flex items-center justify-center font-bold">1</span>
          Dados do Cliente
        </h3>
        <div className="space-y-4">
          <div className="relative">
            <label className="label label-required">Nome Completo</label>
            <input type="text" className={`input uppercase ${erros.nomeCliente ? 'input-error' : ''}`}
              placeholder="Nome completo do cliente" value={form.nomeCliente}
              onChange={e => atualizar('nomeCliente', e.target.value)}
              onFocus={() => setFocoNome(true)}
              onBlur={() => setTimeout(() => setFocoNome(false), 200)}
            />
            {erros.nomeCliente && <p className="text-red-400 text-xs mt-1">{erros.nomeCliente}</p>}
            
            {focoNome && clientesSugeridos.length > 0 && (
              <div className="absolute left-0 top-[70px] z-50 w-full bg-brand-dark-3 border border-brand-dark-5 rounded-xl shadow-2xl overflow-hidden animate-fade-in">
                <div className="p-2 border-b border-brand-dark-5 bg-brand-dark-4">
                  <p className="text-xs text-brand-blue-light px-1 font-semibold flex items-center gap-1.5"><Users size={12}/> Sugestões de clientes cadastrados</p>
                </div>
                <div className="max-h-48 overflow-y-auto">
                  {clientesSugeridos.map(c => (
                    <div
                      key={c.id}
                      onClick={() => selecionarCliente(c)}
                      className="px-3 py-2 border-b border-brand-dark-5 hover:bg-brand-blue/20 cursor-pointer transition-colors"
                    >
                      <p className="text-sm font-bold text-white">{c.nome}</p>
                      <p className="text-xs text-gray-400">CPF: {c.cpf} | Tel: {c.contato}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label label-required">Contato (Telefone / WhatsApp)</label>
              <input type="tel" className={`input ${erros.contato ? 'input-error' : ''}`}
                placeholder="(00) 00000-0000" value={form.contato}
                onChange={e => handleTelefone(e.target.value)} />
              {erros.contato && <p className="text-red-400 text-xs mt-1">{erros.contato}</p>}
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label label-required">CPF</label>
                <input type="text" className={`input ${erros.cpf ? 'input-error' : ''}`}
                  placeholder="000.000.000-00" value={form.cpf}
                  onChange={e => handleCPF(e.target.value)} />
                {erros.cpf && <p className="text-red-400 text-xs mt-1">{erros.cpf}</p>}
              </div>
              
              <div>
                <label className="label">Senha GOV.br</label>
                <div className="relative">
                  <input
                    type={mostrarSenha ? 'text' : 'password'}
                    className="input pr-10"
                    placeholder="Sua senha gov.br"
                    value={form.senhaGov}
                    onChange={e => atualizar('senhaGov', e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(!mostrarSenha)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    {mostrarSenha ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="label">Endereço Completo</label>
            <textarea 
              className="input uppercase h-20 py-2 resize-none" 
              placeholder="Rua, número, bairro, CEP, cidade-UF..." 
              value={form.endereco}
              onChange={e => atualizar('endereco', e.target.value)}
            />
          </div>

          <div>
            <label className="label">Clube de Tiro e Caça Filiado</label>
            <div className="relative">
              <input type="text" className={`input uppercase ${erros.clubeFiliado ? 'input-error' : ''}`}
                value={form.clubeFiliadoText}
                onChange={e => atualizarClube(e.target.value)}
                placeholder={clubeParceiroNome ? `Ex: ${clubeParceiroNome}` : "Digite o clube de tiro (opcional)"}
                onFocus={() => setFocoClube(true)}
                onBlur={() => setTimeout(() => setFocoClube(false), 200)}
              />
              {erros.clubeFiliado && <p className="text-red-400 text-xs mt-1">{erros.clubeFiliado}</p>}

              {focoClube && (
                <div className="absolute left-0 top-[50px] z-50 w-full bg-brand-dark-3 border border-brand-dark-5 rounded-xl shadow-2xl overflow-hidden animate-fade-in">
                  <div className="max-h-40 overflow-y-auto">
                    {[
                      ...(clubeParceiroNome ? [clubeParceiroNome] : []),
                      ...clubesRegistrados.filter(c => !clubeParceiroNome || c.toUpperCase() !== clubeParceiroNome.toUpperCase())
                    ]
                      .filter(c => c.toUpperCase().includes(form.clubeFiliadoText.toUpperCase()) || form.clubeFiliadoText === '')
                      .map(clube => (
                        <div
                          key={clube}
                          onClick={() => atualizarClube(clube)}
                          className="px-4 py-2.5 border-b border-brand-dark-5 hover:bg-brand-blue/20 cursor-pointer transition-colors text-sm text-white font-medium"
                        >
                          {clube}
                        </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. Serviços e Valores ── */}
      <div className="card border-l-4 border-l-brand-green">
        <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-brand-green/30 text-brand-green-light text-xs flex items-center justify-center font-bold">2</span>
            Serviços do Orçamento
          </h3>
          <SeletorServico onSelecionar={adicionarServico} />
        </div>
        <p className="text-xs text-gray-500 mb-3 flex items-center gap-1.5">
          <Sparkles size={12} className="text-indigo-400" />
          Ao selecionar <strong>Autorização de Compra</strong>, o pacote completo (Compra + CRAF + GT) já é incluído no orçamento!
        </p>
        {erros.servicos && <p className="text-red-400 text-xs mt-1 mb-3">{erros.servicos}</p>}

        {form.servicos.length === 0 ? (
          <div className="text-center py-6 border-2 border-dashed border-brand-dark-5 rounded-xl">
            <List size={24} className="text-brand-dark-5 mx-auto mb-2" />
            <p className="text-sm text-gray-400">Adicione os serviços para compor o orçamento.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {form.servicos.map((serv) => (
              <div 
                key={serv.id} 
                className="relative bg-brand-dark-4 border border-brand-dark-5 p-4 rounded-xl animate-scale-up grid grid-cols-1 md:grid-cols-[1fr,150px] gap-4"
              >
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => duplicarServico(serv.id)}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-brand-dark-5 hover:bg-brand-dark-3 text-gray-300 hover:text-cyan-300 border border-brand-dark-5 text-[11px] font-bold transition-all"
                    title="Duplicar este serviço"
                  >
                    <Copy size={13} />
                    <span className="hidden sm:inline">Duplicar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removerServico(serv.id)}
                    className="text-gray-500 hover:text-red-400 p-1"
                    title="Remover Serviço"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                
                <div className="pr-6">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <h4 className="text-sm font-bold text-brand-blue-light break-words leading-snug">
                      {serv.nome}
                    </h4>
                    {isLaudoExame(serv.categoria || '', usuario?.dadosEmpresa?.categoriasServico) && (
                      <button
                        type="button"
                        onClick={() => atualizarPagoDireto(serv.id, !serv.pagoDireto)}
                        className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase transition-all shrink-0 ${
                          serv.pagoDireto 
                            ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' 
                            : 'bg-brand-dark-5 text-gray-500 border border-transparent'
                        }`}
                        title={serv.pagoDireto ? "Pago diretamente ao instrutor/psicóloga" : "Alterar para pagamento direto"}
                      >
                        {serv.pagoDireto ? 'Pago Direto' : 'Pago p/ GCAC'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-1.5 mb-1.5">
                        <Users size={11} className="text-gray-400" />
                        Colaborador Responsável
                      </label>
                      <select
                        className="w-full bg-brand-dark-3 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-3 py-2 text-sm text-gray-200 outline-none transition-colors"
                        value={(serv as any).responsavelNome || ''}
                        onChange={e => atualizarResponsavelServico(serv.id, e.target.value)}
                      >
                        <option value="">Selecione o responsável</option>
                        {usuarios.map(u => (
                          <option key={u.id} value={u.nome}>{u.nome}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-1.5 mb-1.5">
                        Comissão (R$)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm font-medium">R$</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="w-full pl-9 bg-brand-dark-3 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-3 py-2 text-sm text-gray-200 outline-none transition-colors"
                          placeholder="0,00"
                          value={(serv as any).valorRepasse ?? ''}
                          onChange={e => atualizarRepasseServico(serv.id, parseFloat(e.target.value) || 0)}
                        />
                      </div>
                    </div>
                  </div>
                  <textarea
                    className="input text-sm resize-none bg-brand-dark-3 border-transparent focus:border-brand-blue/30 h-10 py-2.5"
                    placeholder="Detalhes adicionais do serviço..."
                    value={serv.detalhes}
                    onChange={e => atualizarDetalhesServico(serv.id, e.target.value)}
                  />
                </div>
                
                <div className="flex flex-col justify-end">
                  <label className="text-xs font-semibold text-gray-400 mb-1">Valor Unitário</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-green/70 text-sm font-medium">R$</span>
                    <input type="text" inputMode="decimal"
                      className="input pl-9 border-brand-green/20 focus:border-brand-green focus:ring-1 focus:ring-brand-green/30 font-bold"
                      placeholder="0,00" 
                      value={serv.valor === 0 ? '' : String(serv.valor).replace('.', ',')}
                      onChange={e => atualizarValorServico(serv.id, e.target.value)} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── 3. Resumo e Status ── */}
      <div className="card bg-gradient-to-br from-brand-dark-3 to-brand-dark-4 border-t-4 border-t-yellow-500">
        <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-yellow-500/30 text-yellow-400 text-xs flex items-center justify-center font-bold">3</span>
          Resumo e Status
        </h3>
        
        <div className="flex flex-col md:flex-row gap-6 justify-between items-start md:items-center p-4 bg-brand-dark-2 rounded-xl border border-brand-dark-5 mb-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6 w-full md:w-auto">
            <div className="space-y-1 text-left sm:text-right">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Honorários (Caixa): <span className="text-white ml-1">{formatarMoeda(form.servicos.filter(s => !s.pagoDireto).reduce((acc, s) => acc + (s.valor || 0), 0))}</span></p>
              <p className="text-[10px] font-bold text-amber-500 uppercase">Laudos (Terceiros): <span className="text-white ml-1">{formatarMoeda(form.servicos.filter(s => s.pagoDireto).reduce((acc, s) => acc + (s.valor || 0), 0))}</span></p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-400">Total faturado no Caixa</p>
              <p className="text-2xl sm:text-3xl font-black text-brand-green">{formatarMoeda(form.valorTotal)}</p>
              <p className="text-[10px] font-bold text-gray-500 uppercase mt-1">
                Total Geral (Investimento Cliente): {formatarMoeda(form.servicos.reduce((acc, s) => acc + (s.valor || 0), 0))}
              </p>
            </div>
          </div>
          
          <div className="w-full md:w-auto">
            <label className="text-sm font-medium text-gray-400 block mb-2 text-left md:text-right">Status Atual</label>
            <div className="grid grid-cols-3 gap-2 w-full sm:flex sm:w-auto">
              {['Pendente', 'Aprovado', 'Recusado'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => atualizar('status', s)}
                  className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors border text-center ${
                    form.status === s 
                    ? s === 'Aprovado' ? 'bg-brand-green/20 text-brand-green border-brand-green/50'
                      : s === 'Recusado' ? 'bg-red-500/20 text-red-400 border-red-500/50'
                      : 'bg-yellow-500/20 text-yellow-500 border-yellow-500/50'
                    : 'bg-brand-dark-5 text-gray-400 border-transparent hover:bg-brand-dark-4'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="label">Observações extras (Inclusas no orçamento final)</label>
          <textarea className="input resize-none h-24" placeholder="Ex: Prazo de validade 15 dias. Pagamento em até 3x no cartão..."
            value={form.observacoes}
            onChange={e => atualizar('observacoes', e.target.value)} />
        </div>
      </div>

      {/* ── Botões Abaixo (Fluxo natural, visível e acessível em qualquer tela) ── */}
      <div className="mt-6 flex gap-3 pb-8 sm:pb-4 max-w-2xl mx-auto w-full">
        <button type="button" onClick={() => navigate(-1)} className="btn-ghost flex-1 py-3 text-sm sm:text-base">
          <X size={18} />Cancelar
        </button>
        <button type="submit" disabled={salvando} className="btn-primary flex-1 py-3 text-sm sm:text-base bg-brand-green border-brand-green/60 hover:bg-brand-green/90 text-white shadow-[0_0_15px_rgba(109,190,69,0.3)]">
          <Save size={18} />
          {salvando ? 'Salvando...' : orcamentoExistente ? 'Atualizar Orçamento' : 'Salvar Orçamento'}
        </button>
      </div>

      <Notificacao {...notif} onFechar={fechar} />
    </form>
  );
}
