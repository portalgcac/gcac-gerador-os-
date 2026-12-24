import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Save, X, Receipt, CheckCircle2, ChevronDown, List,
  Trash2, User, FileText, Search, CreditCard, AlertTriangle,
  CheckSquare, Square, Calendar, Layers
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { useRecibos } from '../../context/RecibosContext';
import { useOrdens } from '../../context/OrdensContext';
import { useClientes } from '../../context/ClientesContext';
import { useServicos } from '../../context/ServicosContext';
import {
  OrdemDeServico,
  Recibo,
  ReciboOrdemVinculada,
  ReciboServicoItem,
  Cliente,
  ServicoConfig,
  FORMAS_PAGAMENTO,
  FormaPagamento
} from '../../types';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { formatarMoeda, formatarData, removerAcentos } from '../../utils/formatters';
import {
  calcularValorLiquidoOS,
  formatarListaNumerosOS,
  formatarNumeroOS,
  reciboContemOrdem
} from '../../utils/reciboUtils';

// Configurações do Emitente
const EMITENTE = {
  nome: 'GCAC DESPACHANTE BÉLICO', // Substitua pelo nome fantasia se necessário
  cnpj: '63.820.168/0001-63'
};

function limparDoc(v?: string): string {
  return (v || '').replace(/\D/g, '');
}

function mesmoClienteOS(a: { cpf?: string; nome?: string }, b: { cpf?: string; nome?: string }): boolean {
  const cpfA = limparDoc(a.cpf);
  const cpfB = limparDoc(b.cpf);
  if (cpfA && cpfB) return cpfA === cpfB;
  return (a.nome || '').trim().toUpperCase() === (b.nome || '').trim().toUpperCase();
}

function construirServicosDaOS(os: OrdemDeServico): ReciboServicoItem[] {
  const itensOrigem = Array.isArray(os.servicos) ? os.servicos : [];
  const somaBruta = itensOrigem.reduce((acc, s) => acc + (Number(s.valor) || 0), 0);
  const usarFallbackValorOS = somaBruta === 0 && (Number(os.valor) || 0) > 0 && itensOrigem.length > 0;

  const itens: ReciboServicoItem[] = itensOrigem.map((s, idx) => {
    let valorItem = Number(s.valor) || 0;
    if (usarFallbackValorOS) {
      if (itensOrigem.length === 1) {
        valorItem = Number(os.valor) || 0;
      } else if (idx === itensOrigem.length - 1) {
        const parcial = Number((os.valor / itensOrigem.length).toFixed(2)) * (itensOrigem.length - 1);
        valorItem = Number((os.valor - parcial).toFixed(2));
      } else {
        valorItem = Number((os.valor / itensOrigem.length).toFixed(2));
      }
    }

    return {
      id: uuidv4(),
      nome: s.nome,
      valor: valorItem,
      detalhes: s.detalhes,
      armaModelo: s.armaModelo,
      protocolo: s.protocolo,
      ordemId: os.id,
      ordemNumero: os.numero,
      ordemData: os.criadoEm,
      servicoOrigemId: s.id,
    };
  });

  if (os.desconto && Number(os.desconto) > 0) {
    itens.push({
      id: uuidv4(),
      nome: 'DESCONTO APLICADO',
      valor: -Math.abs(Number(os.desconto)),
      ordemId: os.id,
      ordemNumero: os.numero,
      ordemData: os.criadoEm,
      ehDesconto: true,
    });
  }

  return itens;
}

export function FormularioRecibo() {
  const navigate = useNavigate();
  const location = useLocation();
  const { recibos, criarRecibo } = useRecibos();
  const { ordens, atualizarOrdem } = useOrdens();
  const { clientes } = useClientes();
  const { servicos: servicosCadastrados } = useServicos();
  const { estado: notif, mostrar, fechar } = useNotificacao();

  const [cenario, setCenario] = useState<'os' | 'manual'>('os');
  const [salvando, setSalvando] = useState(false);
  const [clientePreDefinido, setClientePreDefinido] = useState<Cliente | null>(null);
  const [ordensSelecionadasIds, setOrdensSelecionadasIds] = useState<string[]>([]);
  const [buscaOS, setBuscaOS] = useState('');

  const [form, setForm] = useState({
    clienteNome: '',
    clienteCPF: '',
    clienteContato: '',
    servicos: [] as ReciboServicoItem[],
    valorTotal: 0,
    ordemId: '',
    ordensVinculadas: [] as ReciboOrdemVinculada[],
    formaPagamento: 'PIX' as FormaPagamento,
    observacoes: ''
  });

  const [erros, setErros] = useState<Record<string, string>>({});

  const clienteEncontrado = clientes.find(c =>
    (c.cpf && form.clienteCPF && limparDoc(c.cpf) === limparDoc(form.clienteCPF)) ||
    (c.nome && form.clienteNome && c.nome.trim().toUpperCase() === form.clienteNome.trim().toUpperCase())
  );

  // Mapa de recibos já emitidos por O.S. (alerta anti-duplicidade)
  const recibosPorOrdem = useMemo(() => {
    const mapa = new Map<string, Recibo[]>();
    ordens.forEach(o => {
      const vinculados = recibos.filter(r => reciboContemOrdem(r, o.id));
      if (vinculados.length > 0) {
        mapa.set(o.id, vinculados);
      }
    });
    return mapa;
  }, [ordens, recibos]);

  // Preenchimento automático vindo do perfil do cliente
  useEffect(() => {
    const state = location.state as { clientePreDefinido?: Cliente };
    if (state?.clientePreDefinido) {
      const c = state.clientePreDefinido;
      setClientePreDefinido(c);

      const temOs = ordens.some(o => {
        const statusValido =
          o.status === 'Aguardando Pagamento' ||
          o.status === 'Parcialmente Pago' ||
          o.status === 'Pago';
        return statusValido && mesmoClienteOS({ cpf: o.cpf, nome: o.nomeCliente }, { cpf: c.cpf, nome: c.nome });
      });

      setCenario(temOs ? 'os' : 'manual');

      setForm(f => ({
        ...f,
        clienteNome: c.nome,
        clienteCPF: c.cpf,
        clienteContato: c.contato || '',
      }));
      window.history.replaceState({}, document.title);
    }
  }, [location, ordens]);

  const atualizar = (campo: string, valor: any) => {
    setForm(f => ({ ...f, [campo]: valor }));
    setErros(e => { const novo = { ...e }; delete novo[campo]; return novo; });
  };

  // --- Cenário 1: Seleção de uma ou múltiplas O.S. ---
  const primeiraOSSelecionada = useMemo(
    () => ordens.find(o => o.id === ordensSelecionadasIds[0]),
    [ordens, ordensSelecionadasIds]
  );

  // Cliente ativo para travar a seleção ao mesmo CPF/cliente
  const clienteFiltroAtivo = useMemo(() => {
    if (clientePreDefinido) {
      return { cpf: clientePreDefinido.cpf, nome: clientePreDefinido.nome };
    }
    if (primeiraOSSelecionada) {
      return { cpf: primeiraOSSelecionada.cpf, nome: primeiraOSSelecionada.nomeCliente };
    }
    return null;
  }, [clientePreDefinido, primeiraOSSelecionada]);

  const ordensDisponiveis = useMemo(() => {
    const termo = removerAcentos(buscaOS.trim().toLowerCase());
    const termoDigitos = buscaOS.replace(/\D/g, '');

    return ordens
      .filter(o => {
        const statusValido =
          o.status === 'Aguardando Pagamento' ||
          o.status === 'Parcialmente Pago' ||
          o.status === 'Pago';
        if (!statusValido) return false;

        if (clienteFiltroAtivo) {
          if (!mesmoClienteOS({ cpf: o.cpf, nome: o.nomeCliente }, clienteFiltroAtivo)) {
            return false;
          }
        }

        if (termo) {
          const numStr = String(o.numero);
          const numPad = numStr.padStart(4, '0');
          const nomeMatch = removerAcentos((o.nomeCliente || '').toLowerCase()).includes(termo);
          const numMatch = numStr.includes(termo.replace('#', '')) || numPad.includes(termo.replace('#', ''));
          const cpfMatch = termoDigitos.length >= 3 && limparDoc(o.cpf).includes(termoDigitos);
          const servicoMatch = (o.servicos || []).some(s =>
            removerAcentos((s.nome || '').toLowerCase()).includes(termo)
          );
          if (!nomeMatch && !numMatch && !cpfMatch && !servicoMatch) return false;
        }

        return true;
      })
      .sort((a, b) => b.numero - a.numero);
  }, [ordens, clienteFiltroAtivo, buscaOS]);

  const ordensSelecionadas = useMemo(() => {
    return ordensSelecionadasIds
      .map(id => ordens.find(o => o.id === id))
      .filter((o): o is OrdemDeServico => Boolean(o))
      .sort((a, b) => a.numero - b.numero);
  }, [ordens, ordensSelecionadasIds]);

  const sincronizarVinculosNoForm = (novosIds: string[], novosServicos: ReciboServicoItem[], osReferencia?: OrdemDeServico) => {
    const selecionadas = novosIds
      .map(id => ordens.find(o => o.id === id))
      .filter((o): o is OrdemDeServico => Boolean(o))
      .sort((a, b) => a.numero - b.numero);

    const ordensVinculadas: ReciboOrdemVinculada[] = selecionadas.map(o => ({
      id: o.id,
      numero: o.numero,
      criadoEm: o.criadoEm,
      desconto: o.desconto || 0,
    }));

    const novoTotal = Number(
      novosServicos.reduce((acc, s) => acc + (Number(s.valor) || 0), 0).toFixed(2)
    );

    const primeira = selecionadas[0] || osReferencia;

    setForm(prev => {
      if (selecionadas.length === 0) {
        return {
          ...prev,
          clienteNome: clientePreDefinido?.nome || '',
          clienteCPF: clientePreDefinido?.cpf || '',
          clienteContato: clientePreDefinido?.contato || '',
          servicos: [],
          valorTotal: 0,
          ordemId: '',
          ordensVinculadas: [],
          observacoes: '',
        };
      }

      const formaAtual =
        prev.ordensVinculadas.length === 0 &&
        primeira?.formaPagamento &&
        primeira.formaPagamento !== 'Pendente'
          ? (primeira.formaPagamento as FormaPagamento)
          : prev.formaPagamento;

      const obsAtual =
        prev.ordensVinculadas.length === 0 && !prev.observacoes && primeira?.observacoes
          ? primeira.observacoes
          : prev.observacoes;

      return {
        ...prev,
        clienteNome: primeira.nomeCliente,
        clienteCPF: primeira.cpf,
        clienteContato: primeira.contato || prev.clienteContato || '',
        servicos: novosServicos,
        valorTotal: novoTotal,
        ordemId: ordensVinculadas[0]?.id || '',
        ordensVinculadas,
        formaPagamento: formaAtual,
        observacoes: obsAtual,
      };
    });

    setErros(e => {
      const novo = { ...e };
      delete novo.ordemId;
      delete novo.servicos;
      delete novo.valorTotal;
      return novo;
    });
  };

  const toggleOS = (os: OrdemDeServico) => {
    const jaSelecionada = ordensSelecionadasIds.includes(os.id);

    if (jaSelecionada) {
      const novosIds = ordensSelecionadasIds.filter(id => id !== os.id);
      const novosServicos = form.servicos.filter(s => s.ordemId !== os.id);
      setOrdensSelecionadasIds(novosIds);
      sincronizarVinculosNoForm(novosIds, novosServicos);
    } else {
      const novosIds = [...ordensSelecionadasIds, os.id];
      const itensDaOS = construirServicosDaOS(os);
      const novosServicos = [...form.servicos, ...itensDaOS];
      setOrdensSelecionadasIds(novosIds);
      sincronizarVinculosNoForm(novosIds, novosServicos, os);
    }
  };

  const selecionarTodasDoCliente = () => {
    if (!clienteFiltroAtivo) return;
    const faltantes = ordensDisponiveis.filter(o => !ordensSelecionadasIds.includes(o.id));
    if (faltantes.length === 0) return;

    const novosIds = [...ordensSelecionadasIds, ...faltantes.map(o => o.id)];
    const novosItens = faltantes.flatMap(o => construirServicosDaOS(o));
    const novosServicos = [...form.servicos, ...novosItens];
    setOrdensSelecionadasIds(novosIds);
    sincronizarVinculosNoForm(novosIds, novosServicos, faltantes[0]);
  };

  const limparSelecaoOS = () => {
    setOrdensSelecionadasIds([]);
    sincronizarVinculosNoForm([], []);
  };

  // --- Cenário 2: Manual ---
  const handleCPF = (v: string) => {
    const n = v.replace(/\D/g, '').slice(0, 14);
    if (n.length <= 11) {
      const f = n.replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
        .replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
      atualizar('clienteCPF', f);
    } else {
      const f = n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
      atualizar('clienteCPF', f);
    }
  };

  const adicionarServico = (serv: ServicoConfig) => {
    const novosServicos: ReciboServicoItem[] = [
      ...form.servicos,
      { id: uuidv4(), nome: serv.nome, valor: serv.valorPadrao, detalhes: '' }
    ];
    const novoTotal = Number(
      novosServicos.reduce((acc, s) => acc + (Number(s.valor) || 0), 0).toFixed(2)
    );
    setForm(f => ({ ...f, servicos: novosServicos, valorTotal: novoTotal }));
  };

  const removerServico = (id: string) => {
    const novosServicos = form.servicos.filter(s => s.id !== id);
    const novoTotal = Number(
      novosServicos.reduce((acc, s) => acc + (Number(s.valor) || 0), 0).toFixed(2)
    );
    setForm(f => ({ ...f, servicos: novosServicos, valorTotal: novoTotal }));
  };

  const atualizarServico = (id: string, campo: string, valor: any) => {
    const novosServicos = form.servicos.map(s =>
      s.id === id ? { ...s, [campo]: valor } : s
    );
    const novoTotal = Number(
      novosServicos.reduce((acc, s) => acc + (Number(s.valor) || 0), 0).toFixed(2)
    );
    setForm(f => ({ ...f, servicos: novosServicos, valorTotal: novoTotal }));
  };

  const validar = (): boolean => {
    const e: Record<string, string> = {};
    if (cenario === 'os' && ordensSelecionadasIds.length === 0) {
      e.ordemId = 'Selecione pelo menos uma Ordem de Serviço';
    }
    if (!form.clienteNome.trim()) e.clienteNome = 'Nome é obrigatório';
    if (!form.clienteCPF.trim()) e.clienteCPF = 'CPF/CNPJ é obrigatório';
    if (form.servicos.length === 0) e.servicos = 'Adicione pelo menos um serviço';
    if (form.valorTotal <= 0) e.valorTotal = 'O valor total deve ser maior que zero';
    setErros(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validar()) return;
    setSalvando(true);

    try {
      const ordensVinculadasFinais: ReciboOrdemVinculada[] =
        cenario === 'os'
          ? ordensSelecionadas.map(o => ({
              id: o.id,
              numero: o.numero,
              criadoEm: o.criadoEm,
              desconto: o.desconto || 0,
            }))
          : [];

      const id = await criarRecibo({
        ...form,
        ordemId: ordensVinculadasFinais[0]?.id || undefined,
        ordensVinculadas: ordensVinculadasFinais.length > 0 ? ordensVinculadasFinais : undefined,
        clienteNome: form.clienteNome.trim().toUpperCase(),
        servicos: form.servicos.map((s) => ({ ...s, nome: s.nome.trim().toUpperCase() })),
        emitenteNome: EMITENTE.nome,
        emitenteCNPJ: EMITENTE.cnpj
      });

      // Se houver O.S. vinculadas ainda não pagas, perguntar se deseja quitar todas em lote
      if (ordensSelecionadas.length > 0) {
        const pendentes = ordensSelecionadas.filter(o => o.status !== 'Pago');
        if (pendentes.length > 0) {
          const msgConfirm =
            pendentes.length === 1
              ? `Deseja marcar a Ordem de Serviço ${formatarNumeroOS(pendentes[0].numero)} como "PAGO" automaticamente?`
              : `Deseja marcar as ${pendentes.length} Ordens de Serviço vinculadas (${formatarListaNumerosOS(pendentes)}) como "PAGO" automaticamente?`;

          if (confirm(msgConfirm)) {
            await Promise.all(pendentes.map(o => atualizarOrdem(o.id, { status: 'Pago' })));
          }
        }
      }

      mostrar('sucesso', 'Recibo emitido com sucesso!');
      setTimeout(() => navigate(`/recibos/${id}`), 1200);
    } catch {
      mostrar('erro', 'Erro ao salvar o recibo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Seletor de Cenário */}
      <div className="flex p-1 bg-brand-dark-4 rounded-xl border border-brand-dark-5">
        <button
          type="button"
          onClick={() => { setCenario('os'); }}
          className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-lg transition-all ${
            cenario === 'os' ? 'bg-brand-blue/30 text-brand-blue-light border border-brand-blue/30' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <FileText size={16} /> Emitir de O.S. (1 ou mais)
        </button>
        <button
          type="button"
          onClick={() => {
            setCenario('manual');
            setOrdensSelecionadasIds([]);
            setForm(f => ({ ...f, ordemId: '', ordensVinculadas: [] }));
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-lg transition-all ${
            cenario === 'manual' ? 'bg-brand-green/30 text-brand-green-light border border-brand-green/30' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <Receipt size={16} /> Emissão Livre
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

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

        {/* Dados do Cliente / Seleção de O.S. */}
        <div className="card">
          <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
            <User size={18} className="text-brand-blue-light" />
            {cenario === 'os' ? 'Ordens de Serviço do Cliente' : 'Dados do Cliente'}
          </h3>

          <div className="space-y-4">
            {cenario === 'os' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <label className="label label-required m-0">
                    Selecione uma ou mais Ordens de Serviço
                  </label>
                  <div className="flex items-center gap-2">
                    {clienteFiltroAtivo && ordensDisponiveis.length > 1 && ordensSelecionadasIds.length < ordensDisponiveis.length && (
                      <button
                        type="button"
                        onClick={selecionarTodasDoCliente}
                        className="text-[11px] font-bold text-brand-green-light hover:underline"
                      >
                        Selecionar todas ({ordensDisponiveis.length})
                      </button>
                    )}
                    {ordensSelecionadasIds.length > 0 && (
                      <button
                        type="button"
                        onClick={limparSelecaoOS}
                        className="text-[11px] font-bold text-gray-400 hover:text-red-400 transition-colors"
                      >
                        Limpar seleção
                      </button>
                    )}
                  </div>
                </div>

                {/* Banner de cliente travado / filtrado */}
                {clienteFiltroAtivo && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-brand-blue/10 border border-brand-blue/30">
                    <div className="flex items-center gap-2 min-w-0">
                      <Layers size={14} className="text-brand-blue-light shrink-0" />
                      <span className="text-xs font-bold text-brand-blue-light truncate">
                        Cliente: {clienteFiltroAtivo.nome}
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-300 font-semibold">
                      {ordensSelecionadasIds.length > 0
                        ? `${ordensSelecionadasIds.length} O.S. selecionada${ordensSelecionadasIds.length > 1 ? 's' : ''}`
                        : 'Marque 1 ou mais O.S. abaixo'}
                    </span>
                  </div>
                )}

                {/* Campo de busca de O.S. */}
                {(!clienteFiltroAtivo || ordensDisponiveis.length > 4) && (
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                    <input
                      type="text"
                      className="input pl-9 text-sm"
                      placeholder={
                        clienteFiltroAtivo
                          ? 'Filtrar por número da O.S. ou serviço...'
                          : 'Buscar por cliente, CPF, número da O.S. ou serviço...'
                      }
                      value={buscaOS}
                      onChange={e => setBuscaOS(e.target.value)}
                    />
                  </div>
                )}

                {/* Lista de O.S. com seleção múltipla */}
                {ordensDisponiveis.length === 0 ? (
                  <p className="text-xs text-yellow-500 mt-2 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-xl">
                    {clientePreDefinido
                      ? `Nenhuma OS com status "Aguardando Pagamento", "Parcialmente Pago" ou "Pago" encontrada para ${clientePreDefinido.nome}.`
                      : 'Nenhuma OS encontrada com os filtros atuais.'}
                  </p>
                ) : (
                  <div className={`space-y-2 max-h-80 overflow-y-auto pr-1 ${erros.ordemId ? 'ring-1 ring-red-500 rounded-xl p-1' : ''}`}>
                    {ordensDisponiveis.map(o => {
                      const selecionada = ordensSelecionadasIds.includes(o.id);
                      const valorLiquido = calcularValorLiquidoOS(o);
                      const recibosAnteriores = recibosPorOrdem.get(o.id) || [];

                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => toggleOS(o)}
                          className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 ${
                            selecionada
                              ? 'bg-brand-blue/15 border-brand-blue/60 shadow-sm shadow-brand-blue/10'
                              : 'bg-brand-dark-4/70 border-brand-dark-5 hover:border-brand-blue/30 hover:bg-brand-dark-4'
                          }`}
                        >
                          <div className={`mt-0.5 shrink-0 ${selecionada ? 'text-brand-blue-light' : 'text-gray-500'}`}>
                            {selecionada ? <CheckSquare size={18} /> : <Square size={18} />}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-black text-white">
                                  OS {formatarNumeroOS(o.numero)}
                                </span>
                                {!clienteFiltroAtivo && (
                                  <span className="text-xs font-bold text-gray-300 truncate uppercase">
                                    — {o.nomeCliente}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-sm font-black text-brand-green-light">
                                  {formatarMoeda(valorLiquido)}
                                </span>
                                <span
                                  className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                    o.status === 'Pago'
                                      ? 'bg-brand-green/20 text-brand-green-light'
                                      : o.status === 'Parcialmente Pago'
                                        ? 'bg-orange-500/20 text-orange-300'
                                        : 'bg-yellow-500/20 text-yellow-300'
                                  }`}
                                >
                                  {o.status}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-gray-400">
                              <span className="flex items-center gap-1">
                                <Calendar size={11} />
                                {formatarData(o.criadoEm)}
                              </span>
                              <span>
                                {(o.servicos || []).length} serviço{(o.servicos || []).length !== 1 ? 's' : ''}
                              </span>
                              {o.desconto && o.desconto > 0 ? (
                                <span className="text-amber-400 font-semibold">
                                  Desc. {formatarMoeda(o.desconto)}
                                </span>
                              ) : null}
                              {recibosAnteriores.length > 0 && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  Já possui Recibo {recibosAnteriores.map(r => formatarNumeroOS(r.numero)).join(', ')}
                                </span>
                              )}
                            </div>

                            {(o.servicos || []).length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-2">
                                {o.servicos.slice(0, 4).map((s, idx) => (
                                  <span
                                    key={s.id || idx}
                                    className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-brand-dark-3 text-gray-300 border border-brand-dark-5"
                                  >
                                    {s.nome}
                                  </span>
                                ))}
                                {o.servicos.length > 4 && (
                                  <span className="text-[10px] font-bold text-gray-400 px-1 py-0.5">
                                    +{o.servicos.length - 4} mais
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {erros.ordemId && <p className="text-red-400 text-xs mt-1">{erros.ordemId}</p>}

                {/* Resumo das O.S. selecionadas */}
                {ordensSelecionadas.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-brand-dark-5">
                    <span className="text-[11px] font-bold text-gray-400 uppercase flex items-center gap-1">
                      <CheckCircle2 size={13} className="text-brand-green-light" />
                      Vinculadas:
                    </span>
                    {ordensSelecionadas.map(o => (
                      <span
                        key={o.id}
                        className="inline-flex items-center gap-1.5 text-xs font-black bg-brand-blue/20 text-brand-blue-light border border-brand-blue/40 px-2.5 py-1 rounded-lg"
                      >
                        OS {formatarNumeroOS(o.numero)}
                        <button
                          type="button"
                          onClick={() => toggleOS(o)}
                          className="hover:text-red-400 transition-colors"
                          title={`Remover OS ${formatarNumeroOS(o.numero)}`}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div>
                  <label className="label label-required">Nome do Cliente</label>
                  <input
                    type="text"
                    className={`input uppercase ${erros.clienteNome ? 'input-error' : ''}`}
                    placeholder="Nome completo ou Razão Social"
                    value={form.clienteNome}
                    onChange={e => atualizar('clienteNome', e.target.value)}
                  />
                  {erros.clienteNome && <p className="text-red-400 text-xs mt-1">{erros.clienteNome}</p>}
                </div>
                <div>
                  <label className="label label-required">CPF ou CNPJ</label>
                  <input
                    type="text"
                    className={`input ${erros.clienteCPF ? 'input-error' : ''}`}
                    placeholder="000.000.000-00 ou 00.000.000/0000-00"
                    value={form.clienteCPF}
                    onChange={e => handleCPF(e.target.value)}
                  />
                  {erros.clienteCPF && <p className="text-red-400 text-xs mt-1">{erros.clienteCPF}</p>}
                </div>
                <div>
                  <label className="label">Telefone de Contato</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="(00) 0.0000-0000"
                    value={form.clienteContato}
                    onChange={e => atualizar('clienteContato', e.target.value)}
                  />
                </div>
              </>
            )}

            {/* Forma de Pagamento */}
            <div className="pt-2 border-t border-brand-dark-5 mt-4">
              <label className="label label-required flex items-center gap-2">
                <CreditCard size={14} className="text-brand-blue" />
                Forma de Pagamento
              </label>
              <select
                className="select"
                value={form.formaPagamento}
                onChange={e => atualizar('formaPagamento', e.target.value as FormaPagamento)}
              >
                {FORMAS_PAGAMENTO.filter(f => f !== 'Pendente').map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Serviços */}
        <div className="card">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <List size={18} className="text-brand-green-light" />
              Descrição dos Serviços
            </h3>
            {ordensSelecionadas.length > 1 && (
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-brand-blue/15 text-brand-blue-light border border-brand-blue/30">
                Consolidado ({ordensSelecionadas.length} O.S.)
              </span>
            )}
          </div>

          {cenario === 'manual' && (
            <div className="mb-4">
              <SeletorServicoRapido onSelecionar={adicionarServico} servicos={servicosCadastrados} />
            </div>
          )}

          <div className="space-y-3">
            {form.servicos.length === 0 ? (
              <div className="text-center py-6 border-2 border-dashed border-brand-dark-5 rounded-xl text-gray-500 text-sm">
                {cenario === 'os'
                  ? 'Marque uma ou mais Ordens de Serviço acima para carregar os serviços.'
                  : 'Nenhum serviço adicionado.'}
              </div>
            ) : (
              form.servicos.map((s) => (
                <div
                  key={s.id}
                  className={`p-3 border rounded-lg flex items-center justify-between gap-4 animate-scale-up ${
                    s.ehDesconto
                      ? 'bg-amber-500/10 border-amber-500/30'
                      : 'bg-brand-dark-4 border-brand-dark-5'
                  }`}
                >
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-5 gap-2 sm:gap-3 items-center min-w-0">
                    <div className="sm:col-span-3 space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {s.ordemNumero && ordensSelecionadas.length > 1 && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-brand-blue/20 text-brand-blue-light border border-brand-blue/30 shrink-0">
                            OS {formatarNumeroOS(s.ordemNumero)}
                          </span>
                        )}
                        <input
                          type="text"
                          className={`bg-transparent border-none text-sm font-bold w-full focus:ring-0 uppercase p-0 flex-1 min-w-0 ${
                            s.ehDesconto ? 'text-amber-300' : 'text-white'
                          }`}
                          value={s.nome}
                          onChange={(e) => atualizarServico(s.id, 'nome', e.target.value)}
                        />
                      </div>
                      {(s.armaModelo || s.protocolo) && (
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-bold uppercase">
                          {s.armaModelo && <span className="text-amber-400">Arma: {s.armaModelo}</span>}
                          {s.protocolo && <span className="text-brand-blue-light">Prot: {s.protocolo}</span>}
                        </div>
                      )}
                    </div>
                    <div className="sm:col-span-2 text-left sm:text-right flex items-center justify-start sm:justify-end gap-1">
                      <span className={`text-[10px] font-bold ${s.ehDesconto ? 'text-amber-400' : 'text-brand-green-light'}`}>
                        R$
                      </span>
                      <input
                        type="number"
                        className={`bg-transparent border-none text-sm font-black w-24 text-right focus:ring-0 p-0 ${
                          s.ehDesconto ? 'text-amber-300' : 'text-brand-green-light'
                        }`}
                        value={s.valor}
                        step="0.01"
                        onChange={(e) => atualizarServico(s.id, 'valor', parseFloat(e.target.value) || 0)}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removerServico(s.id)}
                    className="p-1.5 text-gray-500 hover:text-red-400 transition-colors"
                    title="Remover item"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            )}
          </div>

          {erros.servicos && <p className="text-red-400 text-xs mt-2">{erros.servicos}</p>}
          {erros.valorTotal && <p className="text-red-400 text-xs mt-2">{erros.valorTotal}</p>}

          <div className="mt-6 pt-4 border-t border-brand-dark-5 flex justify-between items-center">
            <span className="text-sm text-gray-400">Total do Recibo:</span>
            <span className="text-xl font-black text-brand-green-light">{formatarMoeda(form.valorTotal)}</span>
          </div>
        </div>

        {/* Observações */}
        <div className="card">
          <label className="label">Observações (opcional)</label>
          <textarea
            className="input resize-none"
            placeholder="Ex: Referente a quitação conjunta das O.S., parcela 1/2, desconto aplicado, etc..."
            rows={3}
            value={form.observacoes}
            onChange={e => atualizar('observacoes', e.target.value)}
          />
        </div>

        {/* Botões */}
        <div className="flex gap-3 pb-8">
          <button type="button" onClick={() => navigate(-1)} className="btn-ghost flex-1">
            <X size={16} /> Cancelar
          </button>
          <button type="submit" disabled={salvando} className="btn-primary flex-1">
            <Save size={16} />
            {salvando ? 'Emitindo...' : 'Emitir Recibo'}
          </button>
        </div>
      </form>

      <Notificacao {...notif} onFechar={fechar} />
    </div>
  );
}

function SeletorServicoRapido({ onSelecionar, servicos }: { onSelecionar: (s: ServicoConfig) => void, servicos: ServicoConfig[] }) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');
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
    }
  }, [aberto]);

  const servicosFiltrados = servicos.filter(s =>
    removerAcentos(s.nome.toLowerCase()).includes(removerAcentos(busca.toLowerCase()))
  );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-brand-dark-5 border border-brand-dark-5 hover:border-brand-blue/40 text-gray-300 text-xs font-bold transition-all"
      >
        <List size={14} /> Selecionar Serviço do Catálogo
        <ChevronDown size={14} className={`transition-transform ${aberto ? 'rotate-180' : ''}`} />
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
            fixed inset-x-3 top-20 z-50 max-h-[75vh] flex flex-col bg-brand-dark-2 border border-brand-dark-5 rounded-2xl shadow-2xl overflow-hidden animate-scale-up
            sm:absolute sm:inset-auto sm:left-0 sm:top-full sm:mt-1 sm:w-80 sm:rounded-xl sm:max-h-72
          ">
            <div className="p-2.5 sm:p-2 border-b border-brand-dark-5 bg-brand-dark-3 flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  ref={inputRef}
                  type="text"
                  className="w-full bg-brand-dark-4 border border-brand-dark-5 rounded-lg pl-8 pr-2 py-2 sm:py-1.5 text-sm sm:text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-blue/50 transition-all font-medium"
                  placeholder="Pesquisar serviço..."
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={() => setAberto(false)}
                className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-brand-dark-4 sm:hidden shrink-0"
                title="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            <div className="max-h-[60vh] sm:max-h-64 overflow-y-auto">
              {servicosFiltrados.length === 0 ? (
                <div className="p-4 text-center">
                  <p className="text-xs text-gray-500">
                    {busca ? 'Nenhum serviço encontrado.' : 'Nenhum serviço cadastrado.'}
                  </p>
                </div>
              ) : (
                servicosFiltrados.map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelecionar(s);
                      setAberto(false);
                    }}
                    className="w-full text-left px-3.5 py-3 sm:py-2.5 text-xs sm:text-sm text-gray-200 hover:bg-brand-blue/20 hover:text-white transition-colors border-b border-brand-dark-5/50 last:border-0"
                  >
                    <div className="flex justify-between items-center gap-3">
                      <span className="leading-snug break-words flex-1 font-medium">{s.nome}</span>
                      <span className="text-[11px] sm:text-[10px] bg-brand-dark-4 px-2 py-0.5 rounded text-brand-green font-bold shrink-0">
                        {formatarMoeda(s.valorPadrao)}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
