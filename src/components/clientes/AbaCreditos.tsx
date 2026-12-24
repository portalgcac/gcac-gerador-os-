import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  TrendingUp,
  TrendingDown,
  Wallet,
  FileText,
  ArrowUpRight,
  CheckCircle2,
  History,
  Scale,
  Edit2,
  Copy,
  Check,
  FileDown,
  MessageCircle,
  AlertCircle,
  Loader2,
  X,
  Save,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Cliente, CreditoCliente, EventoHistorico, FormaPagamento, OrdemDeServico, PagamentoItem, StatusOS } from '../../types';
import { useClientes } from '../../context/ClientesContext';
import { useOrdens } from '../../context/OrdensContext';
import { useAuth } from '../../context/AuthContext';
import { formatarMoeda, formatarDataHora, formatarData, formatarNumeroOS, removerAcentos } from '../../utils/formatters';
import {
  OrigemCreditoTag,
  baixarPdfExtratoHaver,
  calcularSaldoDevedorOS,
  extrairOrigemCredito,
  gerarTextoWhatsAppExtratoHaver,
  montarDescricaoComOrigem,
} from '../../services/geradorPdfExtratoHaver';

const FORMAS_PAGAMENTO_DIFERENCA: FormaPagamento[] = [
  'PIX',
  'Dinheiro',
  'Cartão de Crédito (Stone)',
  'Cartão de Débito (Stone)',
  'Cartão de Crédito (Infinity)',
  'Cartão de Débito (Infinity)',
  'Transferência',
];

function parseValorCentavos(str: string): number {
  const limpo = (str || '').replace(/\D/g, '');
  if (!limpo) return 0;
  return Number((Number(limpo) / 100).toFixed(2));
}

function formatarInputMoeda(valor: number): string {
  return (Number(valor) || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function mascararInputMoeda(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '0,00';
  return (Number(digits) / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function AbaCreditos({ cliente, onSaldoChange }: { cliente: Cliente; onSaldoChange?: (saldo: number) => void }) {
  const navigate = useNavigate();
  const { buscarCreditos, adicionarCredito, atualizarCredito, deletarCredito } = useClientes();
  const { ordens, atualizarOrdem } = useOrdens();
  const { usuario } = useAuth();

  const [creditos, setCreditos] = useState<CreditoCliente[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'entrada' | 'saida'>('todos');
  const carregandoRef = useRef(false);

  // Feedback de ações (Extrato / Cópia / PDF)
  const [copiadoExtrato, setCopiadoExtrato] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);

  // Form Lançamento Manual
  const [showForm, setShowForm] = useState(false);
  const [tipo, setTipo] = useState<'entrada' | 'saida'>('entrada');
  const [origemEntrada, setOrigemEntrada] = useState<OrigemCreditoTag>('permuta');
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvandoManual, setSalvandoManual] = useState(false);

  // Edição inline de movimentação
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editTipo, setEditTipo] = useState<'entrada' | 'saida'>('entrada');
  const [editOrigem, setEditOrigem] = useState<OrigemCreditoTag>('geral');
  const [editValor, setEditValor] = useState('');
  const [editDescricao, setEditDescricao] = useState('');
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  // Painel Encontro de Contas (Acerto em Lote / Múltiplas O.S.)
  const [showAcerto, setShowAcerto] = useState(false);
  const [osSelecionadasIds, setOsSelecionadasIds] = useState<string[]>([]);
  const [mostrarPagasParaConverter, setMostrarPagasParaConverter] = useState(false);
  const [modoDistribuicao, setModoDistribuicao] = useState<'automatico' | 'manual'>('automatico');
  const [rateioManualInput, setRateioManualInput] = useState<Record<string, string>>({});
  const [receberDiferencaAgora, setReceberDiferencaAgora] = useState(false);
  const [metodoDiferenca, setMetodoDiferenca] = useState<FormaPagamento>('PIX');
  const [valorDiferencaInput, setValorDiferencaInput] = useState('');
  const [valorDiferencaEditadoManualmente, setValorDiferencaEditadoManualmente] = useState(false);
  const [salvandoAcerto, setSalvandoAcerto] = useState(false);

  const ordensDoCliente = useMemo(() => {
    const cliCpf = (cliente.cpf || '').replace(/\D/g, '');
    const cliNome = removerAcentos((cliente.nome || '').trim().toUpperCase().replace(/\s+/g, ' '));
    return ordens.filter(o => {
      const oCpf = (o.cpf || '').replace(/\D/g, '');
      const oNome = removerAcentos((o.nomeCliente || '').trim().toUpperCase().replace(/\s+/g, ' '));
      return (cliCpf.length >= 11 && oCpf === cliCpf) || (cliNome.length > 0 && oNome === cliNome);
    });
  }, [ordens, cliente.cpf, cliente.nome]);

  const carregar = async () => {
    if (carregandoRef.current) return;
    carregandoRef.current = true;
    setCarregando(true);
    try {
      let data = await buscarCreditos(cliente.id);

      // Reconciliação automática: verifica se alguma O.S. do cliente foi paga com "Crédito de Cliente"
      // mas ainda não gerou o lançamento de saída no extrato de Haver
      let houveReconciliacao = false;
      for (const os of ordensDoCliente) {
        const pagsCredito = (os.historicoPagamentos || []).filter(p => p.metodo === 'Crédito de Cliente');
        let totalPagoComCreditoNaOS = pagsCredito.reduce((acc, p) => acc + (Number(p.valor) || 0), 0);

        if (totalPagoComCreditoNaOS === 0 && os.formaPagamento === 'Crédito de Cliente' && os.status === 'Pago') {
          totalPagoComCreditoNaOS = os.valorPago || Math.max(0, os.valor - (os.desconto || 0));
        }

        if (totalPagoComCreditoNaOS > 0) {
          const numFormatado = formatarNumeroOS(os.numero);
          const movsDaOS = data.filter(
            c => c.origemId === os.id || (c.descricao && c.descricao.includes(numFormatado))
          );
          const totalSaidasRegistradas = movsDaOS
            .filter(c => c.tipo === 'saida')
            .reduce((acc, c) => acc + c.valor, 0);
          const totalEstornosRegistrados = movsDaOS
            .filter(c => c.tipo === 'entrada' && c.descricao.toLowerCase().includes('estorno'))
            .reduce((acc, c) => acc + c.valor, 0);

          const liquidoJaAbatido = Math.max(0, totalSaidasRegistradas - totalEstornosRegistrados);
          const diferencaPendente = Number((totalPagoComCreditoNaOS - liquidoJaAbatido).toFixed(2));

          if (diferencaPendente > 0) {
            const nomesServicos = (os.servicos || []).map(s => s.nome).join(', ');
            await adicionarCredito({
              clienteId: cliente.id,
              tipo: 'saida',
              valor: diferencaPendente,
              descricao: `Baixa referente à ${numFormatado}${nomesServicos ? ` — ${nomesServicos}` : ''}`,
              origemId: os.id,
              criadoPorNome: os.concluidoPorNome || os.criadoPorNome || usuario?.nome,
            });
            houveReconciliacao = true;
          }
        }
      }

      if (houveReconciliacao) {
        data = await buscarCreditos(cliente.id);
      }

      setCreditos(data);
      const novoSaldo = Number(
        data.reduce((acc, c) => acc + (c.tipo === 'entrada' ? c.valor : -c.valor), 0).toFixed(2)
      );
      onSaldoChange?.(novoSaldo);
    } catch (e) {
      console.error(e);
    } finally {
      setCarregando(false);
      carregandoRef.current = false;
    }
  };

  useEffect(() => {
    carregar();
  }, [cliente.id, ordensDoCliente.length]);

  const totalEntradas = useMemo(
    () => Number(creditos.filter(c => c.tipo === 'entrada').reduce((acc, c) => acc + c.valor, 0).toFixed(2)),
    [creditos]
  );
  const totalSaidas = useMemo(
    () => Number(creditos.filter(c => c.tipo === 'saida').reduce((acc, c) => acc + c.valor, 0).toFixed(2)),
    [creditos]
  );
  const qtdBaixas = useMemo(() => creditos.filter(c => c.tipo === 'saida').length, [creditos]);
  const saldo = Number((totalEntradas - totalSaidas).toFixed(2));

  // O.S. em aberto (com saldo devedor > 0)
  const ordensEmAberto = useMemo(() => {
    return ordensDoCliente
      .filter(os => calcularSaldoDevedorOS(os) > 0)
      .sort((a, b) => a.numero - b.numero);
  }, [ordensDoCliente]);

  // O.S. já marcadas como Pagas com outra forma (para eventual conversão retroativa para Saldo Haver)
  const ordensPagasConversiveis = useMemo(() => {
    return ordensDoCliente
      .filter(os => {
        if (os.status !== 'Pago') return false;
        const valorLiq = Math.max(0, os.valor - (os.desconto || 0));
        if (valorLiq <= 0) return false;
        const numFormatado = formatarNumeroOS(os.numero);
        const jaTemBaixa = creditos.some(
          c => c.tipo === 'saida' && (c.origemId === os.id || (c.descricao && c.descricao.includes(numFormatado)))
        );
        return !jaTemBaixa;
      })
      .sort((a, b) => b.numero - a.numero);
  }, [ordensDoCliente, creditos]);

  const totalEmAberto = useMemo(
    () => Number(ordensEmAberto.reduce((acc, os) => acc + calcularSaldoDevedorOS(os), 0).toFixed(2)),
    [ordensEmAberto]
  );

  // Posição líquida da Conta Corrente: Haver - O.S. em aberto
  // < 0 => cliente deve à GCAC | > 0 => cliente tem saldo livre a favor | === 0 => contas zeradas
  const posicaoLiquida = Number((saldo - totalEmAberto).toFixed(2));

  // Saldo acumulado após cada movimentação
  const creditosComSaldoProgressivo = useMemo(() => {
    const ordenadosCronologicamente = [...creditos].sort(
      (a, b) => new Date(a.criadoEm).getTime() - new Date(b.criadoEm).getTime()
    );
    let acumulado = 0;
    const mapaSaldoApos = new Map<string, number>();
    for (const c of ordenadosCronologicamente) {
      acumulado = Number((acumulado + (c.tipo === 'entrada' ? c.valor : -c.valor)).toFixed(2));
      mapaSaldoApos.set(c.id, acumulado);
    }
    return creditos
      .filter(c => filtroTipo === 'todos' || c.tipo === filtroTipo)
      .map(c => ({
        ...c,
        saldoApos: mapaSaldoApos.get(c.id) ?? 0,
      }));
  }, [creditos, filtroTipo]);

  // Lista de O.S. disponíveis no modal de Acerto
  const ordensDisponiveisNoAcerto = useMemo(() => {
    if (!mostrarPagasParaConverter) return ordensEmAberto;
    return [...ordensEmAberto, ...ordensPagasConversiveis];
  }, [ordensEmAberto, ordensPagasConversiveis, mostrarPagasParaConverter]);

  const abrirAcerto = () => {
    setShowForm(false);
    setEditandoId(null);
    const idsIniciais =
      ordensEmAberto.length > 0
        ? ordensEmAberto.map(o => o.id)
        : ordensPagasConversiveis.length > 0
        ? [ordensPagasConversiveis[0].id]
        : [];
    setMostrarPagasParaConverter(ordensEmAberto.length === 0 && ordensPagasConversiveis.length > 0);
    setOsSelecionadasIds(idsIniciais);
    setModoDistribuicao('automatico');
    setRateioManualInput({});
    setReceberDiferencaAgora(false);
    setMetodoDiferenca('PIX');
    setValorDiferencaEditadoManualmente(false);
    setShowAcerto(true);
  };

  const alternarSelecaoOS = (osId: string) => {
    setOsSelecionadasIds(prev =>
      prev.includes(osId) ? prev.filter(id => id !== osId) : [...prev, osId]
    );
    setValorDiferencaEditadoManualmente(false);
  };

  // Cálculo em tempo real do plano de Encontro de Contas
  const planoAcerto = useMemo(() => {
    const selecionadas = ordensDisponiveisNoAcerto.filter(os => osSelecionadasIds.includes(os.id));
    const haverDisponivel = Math.max(0, saldo);

    // Valor-alvo de cada O.S.: se aberta, saldo devedor; se já paga (conversão retroativa), valor líquido
    const alvoPorOs = (os: OrdemDeServico) => {
      const devedor = calcularSaldoDevedorOS(os);
      if (devedor > 0) return devedor;
      return Math.max(0, Number(((Number(os.valor) || 0) - (Number(os.desconto) || 0)).toFixed(2)));
    };

    const abateHaverPorOs = new Map<string, number>();

    if (modoDistribuicao === 'automatico') {
      // Quita primeiro as O.S. de menor valor pendente para evitar "restinho" espalhado
      const ordenadasMenorPrimeiro = [...selecionadas].sort((a, b) => {
        const diff = alvoPorOs(a) - alvoPorOs(b);
        return diff !== 0 ? diff : a.numero - b.numero;
      });
      let restanteHaver = haverDisponivel;
      for (const os of ordenadasMenorPrimeiro) {
        const alvo = alvoPorOs(os);
        const usar = Number(Math.min(alvo, restanteHaver).toFixed(2));
        abateHaverPorOs.set(os.id, usar);
        restanteHaver = Number(Math.max(0, restanteHaver - usar).toFixed(2));
      }
    } else {
      for (const os of selecionadas) {
        const alvo = alvoPorOs(os);
        const digitado = parseValorCentavos(rateioManualInput[os.id] || '0');
        abateHaverPorOs.set(os.id, Number(Math.min(alvo, Math.max(0, digitado)).toFixed(2)));
      }
    }

    const totalHaverUsado = Number(
      Array.from(abateHaverPorOs.values())
        .reduce((acc, v) => acc + v, 0)
        .toFixed(2)
    );
    const excedeuHaver = totalHaverUsado > haverDisponivel + 0.005;

    // Total que ainda fica pendente nas O.S. ABERTAS após aplicar o Haver
    const totalAbertoSelecionadas = Number(
      selecionadas
        .filter(os => calcularSaldoDevedorOS(os) > 0)
        .reduce((acc, os) => acc + calcularSaldoDevedorOS(os), 0)
        .toFixed(2)
    );
    const haverNasAbertas = Number(
      selecionadas
        .filter(os => calcularSaldoDevedorOS(os) > 0)
        .reduce((acc, os) => acc + (abateHaverPorOs.get(os.id) || 0), 0)
        .toFixed(2)
    );
    const diferencaPendenteAposHaver = Number(
      Math.max(0, totalAbertoSelecionadas - haverNasAbertas).toFixed(2)
    );

    // Distribuição do pagamento extra em dinheiro/PIX (caso marcado "Receber diferença agora")
    const valorExtraDesejado = receberDiferencaAgora
      ? valorDiferencaEditadoManualmente
        ? Math.min(diferencaPendenteAposHaver, parseValorCentavos(valorDiferencaInput))
        : diferencaPendenteAposHaver
      : 0;

    const pagamentoExtraPorOs = new Map<string, number>();
    let restanteExtra = valorExtraDesejado;
    const abertasOrdenadas = selecionadas
      .filter(os => calcularSaldoDevedorOS(os) > 0)
      .sort((a, b) => {
        const remA = calcularSaldoDevedorOS(a) - (abateHaverPorOs.get(a.id) || 0);
        const remB = calcularSaldoDevedorOS(b) - (abateHaverPorOs.get(b.id) || 0);
        return remA - remB;
      });
    for (const os of abertasOrdenadas) {
      const remanescente = Number(
        Math.max(0, calcularSaldoDevedorOS(os) - (abateHaverPorOs.get(os.id) || 0)).toFixed(2)
      );
      const pagar = Number(Math.min(remanescente, restanteExtra).toFixed(2));
      pagamentoExtraPorOs.set(os.id, pagar);
      restanteExtra = Number(Math.max(0, restanteExtra - pagar).toFixed(2));
    }

    const itens = selecionadas.map(os => {
      const devedorAtual = calcularSaldoDevedorOS(os);
      const ehConversaoPaga = devedorAtual === 0;
      const valorAlvo = alvoPorOs(os);
      const abateHaver = abateHaverPorOs.get(os.id) || 0;
      const pagExtra = pagamentoExtraPorOs.get(os.id) || 0;
      const saldoFinal = ehConversaoPaga
        ? 0
        : Number(Math.max(0, devedorAtual - abateHaver - pagExtra).toFixed(2));
      const statusResultante: StatusOS = ehConversaoPaga
        ? 'Pago'
        : saldoFinal <= 0.005
        ? 'Pago'
        : (os.valorPago || 0) + abateHaver + pagExtra > 0
        ? 'Parcialmente Pago'
        : 'Aguardando Pagamento';

      return {
        os,
        ehConversaoPaga,
        valorAlvo,
        devedorAtual,
        abateHaver,
        pagExtra,
        saldoFinal,
        statusResultante,
      };
    });

    const totalExtraAplicado = Number(
      itens.reduce((acc, it) => acc + it.pagExtra, 0).toFixed(2)
    );
    const totalPendenteFinal = Number(
      itens.reduce((acc, it) => acc + it.saldoFinal, 0).toFixed(2)
    );
    const haverFinal = Number((saldo - totalHaverUsado).toFixed(2));

    return {
      itens,
      totalHaverUsado,
      excedeuHaver,
      diferencaPendenteAposHaver,
      totalExtraAplicado,
      totalPendenteFinal,
      haverFinal,
    };
  }, [
    ordensDisponiveisNoAcerto,
    osSelecionadasIds,
    saldo,
    modoDistribuicao,
    rateioManualInput,
    receberDiferencaAgora,
    valorDiferencaInput,
    valorDiferencaEditadoManualmente,
  ]);

  // Sincroniza valor padrão do campo de diferença quando o plano muda (se usuário não editou manualmente)
  useEffect(() => {
    if (!valorDiferencaEditadoManualmente) {
      setValorDiferencaInput(formatarInputMoeda(planoAcerto.diferencaPendenteAposHaver));
    }
  }, [planoAcerto.diferencaPendenteAposHaver, valorDiferencaEditadoManualmente]);

  const trocarModoDistribuicao = (novoModo: 'automatico' | 'manual') => {
    if (novoModo === 'manual' && modoDistribuicao !== 'manual') {
      // Pré-preenche com os valores do modo automático como ponto de partida
      const inicial: Record<string, string> = {};
      for (const it of planoAcerto.itens) {
        inicial[it.os.id] = formatarInputMoeda(it.abateHaver);
      }
      setRateioManualInput(inicial);
    }
    setModoDistribuicao(novoModo);
    setValorDiferencaEditadoManualmente(false);
  };

  const handleConfirmarAcerto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (planoAcerto.itens.length === 0) {
      alert('Selecione ao menos uma Ordem de Serviço para fazer o acerto.');
      return;
    }
    if (planoAcerto.excedeuHaver) {
      alert(`O total distribuído de Haver (${formatarMoeda(planoAcerto.totalHaverUsado)}) ultrapassa o saldo disponível (${formatarMoeda(saldo)}).`);
      return;
    }
    if (planoAcerto.totalHaverUsado <= 0 && planoAcerto.totalExtraAplicado <= 0) {
      alert('Nenhum valor de Haver ou pagamento foi definido para abater.');
      return;
    }

    setSalvandoAcerto(true);
    try {
      const agoraIso = new Date().toISOString();
      const nomeUsuario = usuario?.nome || 'Sistema';

      for (const item of planoAcerto.itens) {
        if (item.abateHaver <= 0 && item.pagExtra <= 0) continue;

        const { os } = item;
        const numFormatado = formatarNumeroOS(os.numero);
        const nomesServicos = (os.servicos || []).map(s => s.nome).join(', ');
        const valorLiquidoOS = Math.max(0, Number(((Number(os.valor) || 0) - (Number(os.desconto) || 0)).toFixed(2)));

        // 1) Registra primeiro a saída no extrato de Haver (para evitar corrida com a reconciliação automática)
        if (item.abateHaver > 0) {
          const ehParcial = !item.ehConversaoPaga && item.saldoFinal > 0.005;
          const prefixoDesc = ehParcial ? 'Acerto parcial referente à' : 'Baixa referente à';
          await adicionarCredito({
            clienteId: cliente.id,
            tipo: 'saida',
            valor: item.abateHaver,
            descricao: `${prefixoDesc} ${numFormatado}${nomesServicos ? ` — ${nomesServicos}` : ''}`,
            origemId: os.id,
            criadoPorNome: nomeUsuario,
          });
        }

        // 2) Atualiza a O.S. de forma ATÔMICA (uma única chamada atualizarOrdem por O.S.)
        if (item.ehConversaoPaga) {
          const novoHistorico: PagamentoItem[] =
            os.historicoPagamentos && os.historicoPagamentos.length > 0
              ? os.historicoPagamentos.map((p, idx) =>
                  idx === 0 ? { ...p, metodo: 'Crédito de Cliente' as FormaPagamento } : p
                )
              : [
                  {
                    id: crypto.randomUUID(),
                    valor: item.abateHaver,
                    metodo: 'Crédito de Cliente',
                    data: agoraIso,
                  },
                ];

          await atualizarOrdem(os.id, {
            formaPagamento: 'Crédito de Cliente',
            historicoPagamentos: novoHistorico,
            valorPago: valorLiquidoOS,
            status: 'Pago',
          });
        } else {
          const novosPagamentos: PagamentoItem[] = [...(os.historicoPagamentos || [])];
          const novosEventos: EventoHistorico[] = [...(os.historicoStatus || [])];

          if (item.abateHaver > 0) {
            novosPagamentos.push({
              id: crypto.randomUUID(),
              valor: item.abateHaver,
              metodo: 'Crédito de Cliente',
              data: agoraIso,
            });
            novosEventos.push({
              id: crypto.randomUUID(),
              data: agoraIso,
              usuario: nomeUsuario,
              tipo: 'pagamento',
              descricao: `Abatimento de ${formatarMoeda(item.abateHaver)} via Crédito de Cliente (Encontro de Contas)`,
            });
          }

          if (item.pagExtra > 0) {
            novosPagamentos.push({
              id: crypto.randomUUID(),
              valor: item.pagExtra,
              metodo: metodoDiferenca,
              data: agoraIso,
            });
            novosEventos.push({
              id: crypto.randomUUID(),
              data: agoraIso,
              usuario: nomeUsuario,
              tipo: 'pagamento',
              descricao: `Pagamento de ${formatarMoeda(item.pagExtra)} registrado via ${metodoDiferenca} (Encontro de Contas)`,
            });
          }

          const novoValorPago = Number(
            novosPagamentos.reduce((acc, p) => acc + (Number(p.valor) || 0), 0).toFixed(2)
          );
          const novoStatus: StatusOS =
            novoValorPago >= valorLiquidoOS - 0.005
              ? 'Pago'
              : novoValorPago > 0
              ? 'Parcialmente Pago'
              : 'Aguardando Pagamento';

          await atualizarOrdem(os.id, {
            valorPago: novoValorPago,
            historicoPagamentos: novosPagamentos,
            status: novoStatus,
            formaPagamento: item.pagExtra > 0 ? metodoDiferenca : 'Crédito de Cliente',
            concluidoPorNome: novoStatus === 'Pago' ? nomeUsuario : os.concluidoPorNome,
            historicoStatus: novosEventos,
          });
        }
      }

      setShowAcerto(false);
      await carregar();
    } catch (error: any) {
      console.error('Erro ao registrar encontro de contas:', error);
      alert(`Erro ao registrar acerto: ${error?.message || 'Erro desconhecido'}`);
    } finally {
      setSalvandoAcerto(false);
    }
  };

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseValorCentavos(valor);
    if (val <= 0 || !descricao.trim()) return;

    setSalvandoManual(true);
    try {
      const descricaoFinal =
        tipo === 'entrada' ? montarDescricaoComOrigem(origemEntrada, descricao) : descricao.trim();

      await adicionarCredito({
        clienteId: cliente.id,
        tipo,
        valor: val,
        descricao: descricaoFinal,
        criadoPorNome: usuario?.nome,
      });
      setValor('');
      setDescricao('');
      setOrigemEntrada('permuta');
      setShowForm(false);
      await carregar();
    } catch (error: any) {
      console.error('Erro ao salvar crédito:', error);
      alert(`Erro ao salvar crédito: ${error?.message || JSON.stringify(error) || 'Erro desconhecido'}`);
    } finally {
      setSalvandoManual(false);
    }
  };

  const iniciarEdicao = (c: CreditoCliente) => {
    const parsed = extrairOrigemCredito(c.descricao, c.tipo);
    setEditandoId(c.id);
    setEditTipo(c.tipo);
    setEditOrigem(c.tipo === 'entrada' ? parsed.tag : 'geral');
    setEditValor(formatarInputMoeda(c.valor));
    setEditDescricao(parsed.textoLimpo);
  };

  const handleSalvarEdicao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editandoId) return;
    const val = parseValorCentavos(editValor);
    if (val <= 0 || !editDescricao.trim()) return;

    setSalvandoEdicao(true);
    try {
      const descricaoFinal =
        editTipo === 'entrada'
          ? montarDescricaoComOrigem(editOrigem, editDescricao)
          : editDescricao.trim();

      await atualizarCredito(editandoId, {
        tipo: editTipo,
        valor: val,
        descricao: descricaoFinal,
      });
      setEditandoId(null);
      await carregar();
    } catch (error: any) {
      console.error('Erro ao atualizar movimentação:', error);
      alert(`Erro ao atualizar movimentação: ${error?.message || 'Erro desconhecido'}`);
    } finally {
      setSalvandoEdicao(false);
    }
  };

  const handleExcluir = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir esta movimentação? Isso afetará o saldo atual.')) {
      try {
        await deletarCredito(id);
        await carregar();
      } catch (error: any) {
        console.error('Erro ao excluir crédito:', error);
        alert(`Erro ao excluir: ${error?.message || JSON.stringify(error) || 'Erro desconhecido'}`);
      }
    }
  };

  const handleCopiarExtratoWhatsApp = async () => {
    const texto = gerarTextoWhatsAppExtratoHaver({
      cliente,
      creditos,
      ordensEmAberto,
      dadosEmpresa: usuario?.dadosEmpresa,
    });
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoExtrato(true);
      setTimeout(() => setCopiadoExtrato(false), 2500);
    } catch {
      alert('Não foi possível copiar automaticamente. Tente baixar o PDF.');
    }
  };

  const handleAbrirWhatsAppExtrato = () => {
    const texto = gerarTextoWhatsAppExtratoHaver({
      cliente,
      creditos,
      ordensEmAberto,
      dadosEmpresa: usuario?.dadosEmpresa,
    });
    const tel = (cliente.contato || '').replace(/\D/g, '');
    const numero = tel.length >= 10 ? (tel.startsWith('55') ? tel : `55${tel}`) : '';
    const url = numero
      ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`;
    window.open(url, '_blank');
  };

  const handleBaixarPdfExtrato = async () => {
    setGerandoPdf(true);
    try {
      await baixarPdfExtratoHaver({
        cliente,
        creditos,
        ordensEmAberto,
        dadosEmpresa: usuario?.dadosEmpresa,
        empresaId: usuario?.empresaId,
        usuarioEmail: usuario?.email,
        tipoConta: usuario?.tipoConta,
      });
    } catch (error) {
      console.error('Erro ao gerar PDF do extrato:', error);
      alert('Falha ao gerar o PDF do extrato de acerto.');
    } finally {
      setGerandoPdf(false);
    }
  };

  const badgeOrigemStyle = (tag: OrigemCreditoTag) => {
    switch (tag) {
      case 'permuta':
        return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
      case 'adiantamento':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      case 'estorno':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'baixa':
        return 'bg-red-500/10 text-red-400 border-red-500/20';
      default:
        return 'bg-brand-green/10 text-brand-green border-brand-green/20';
    }
  };

  const podeAbrirAcerto = ordensEmAberto.length > 0 || (saldo > 0 && ordensPagasConversiveis.length > 0);

  return (
    <div className="space-y-5">
      {/* Painel de Conta Corrente / Posição Líquida */}
      <div className="bg-brand-dark-3 p-4 rounded-xl border border-brand-dark-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                posicaoLiquida < 0
                  ? 'bg-red-500/15 text-red-400'
                  : posicaoLiquida > 0
                  ? 'bg-brand-green/15 text-brand-green'
                  : 'bg-brand-blue/15 text-brand-blue-light'
              }`}
            >
              <Scale size={22} />
            </div>
            <div>
              <p className="text-[11px] text-gray-400 font-bold uppercase tracking-wider">
                {posicaoLiquida < 0
                  ? 'Posição Líquida — Cliente Deve (Após Abater Haver)'
                  : posicaoLiquida > 0
                  ? 'Posição Líquida — Crédito Livre a Favor do Cliente'
                  : 'Posição Líquida — Conta Corrente Equilibrada'}
              </p>
              <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
                <p
                  className={`text-2xl font-black ${
                    posicaoLiquida < 0
                      ? 'text-red-400'
                      : posicaoLiquida > 0
                      ? 'text-brand-green'
                      : 'text-gray-200'
                  }`}
                >
                  {posicaoLiquida < 0
                    ? `Pendente ${formatarMoeda(Math.abs(posicaoLiquida))}`
                    : formatarMoeda(posicaoLiquida)}
                </p>
                {totalEmAberto > 0 && saldo > 0 && (
                  <span className="text-[11px] text-gray-400 font-medium">
                    (Haver {formatarMoeda(saldo)} − O.S. em aberto {formatarMoeda(totalEmAberto)})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {podeAbrirAcerto && !showAcerto && (
              <button
                type="button"
                onClick={abrirAcerto}
                className="px-3.5 py-2 text-xs font-bold rounded-lg bg-brand-green/15 text-brand-green-light border border-brand-green/35 hover:bg-brand-green/25 transition-all flex items-center gap-1.5"
              >
                <CheckCircle2 size={15} />
                {ordensEmAberto.length > 1 ? 'Fazer Acerto (Encontro de Contas)' : 'Abater / Acertar O.S.'}
              </button>
            )}
            {!showForm && (
              <button
                type="button"
                onClick={() => {
                  setShowAcerto(false);
                  setEditandoId(null);
                  setShowForm(true);
                }}
                className="btn-primary px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
              >
                <Plus size={15} /> Lançamento Manual
              </button>
            )}
          </div>
        </div>

        {/* Barra de Extrato / Compartilhamento */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-brand-dark-5">
          <span className="text-[11px] text-gray-400">
            Envie o demonstrativo completo (créditos, permutas, O.S. em aberto e saldo final) para o cliente:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopiarExtratoWhatsApp}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-brand-dark-2 hover:bg-brand-dark-4 text-gray-200 border border-brand-dark-5 flex items-center gap-1.5 transition-colors"
            >
              {copiadoExtrato ? <Check size={13} className="text-brand-green" /> : <Copy size={13} />}
              {copiadoExtrato ? 'Extrato Copiado!' : 'Copiar p/ WhatsApp'}
            </button>
            <button
              type="button"
              onClick={handleAbrirWhatsAppExtrato}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle size={13} /> Enviar WhatsApp
            </button>
            <button
              type="button"
              onClick={handleBaixarPdfExtrato}
              disabled={gerandoPdf}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-brand-blue/15 hover:bg-brand-blue/25 text-brand-blue-light border border-brand-blue/30 flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {gerandoPdf ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />}
              Extrato PDF
            </button>
          </div>
        </div>

        {/* 4 Cards de Resumo: Haver Disponível | O.S. em Aberto | Total Creditado | Total Consumido */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bg-brand-dark-2/70 rounded-lg p-3 border border-brand-dark-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Saldo em Haver</p>
              <p className={`text-base font-black mt-0.5 ${saldo > 0 ? 'text-brand-green' : saldo < 0 ? 'text-red-400' : 'text-gray-300'}`}>
                {formatarMoeda(saldo)}
              </p>
            </div>
            <div className="w-8 h-8 rounded-full bg-brand-blue/10 text-brand-blue-light flex items-center justify-center shrink-0">
              <Wallet size={15} />
            </div>
          </div>

          <div className="bg-brand-dark-2/70 rounded-lg p-3 border border-brand-dark-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                O.S. em Aberto ({ordensEmAberto.length})
              </p>
              <p className={`text-base font-black mt-0.5 ${totalEmAberto > 0 ? 'text-amber-400' : 'text-gray-400'}`}>
                {formatarMoeda(totalEmAberto)}
              </p>
            </div>
            <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
              <AlertCircle size={15} />
            </div>
          </div>

          <div className="bg-brand-dark-2/70 rounded-lg p-3 border border-brand-dark-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Total Creditado</p>
              <p className="text-base font-black text-brand-green mt-0.5">+{formatarMoeda(totalEntradas)}</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
              <TrendingUp size={15} />
            </div>
          </div>

          <div className="bg-brand-dark-2/70 rounded-lg p-3 border border-brand-dark-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Consumido ({qtdBaixas} {qtdBaixas === 1 ? 'baixa' : 'baixas'})
              </p>
              <p className="text-base font-black text-red-400 mt-0.5">-{formatarMoeda(totalSaidas)}</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center shrink-0">
              <TrendingDown size={15} />
            </div>
          </div>
        </div>
      </div>

      {/* Painel de Encontro de Contas (Acerto em Lote / Múltiplas O.S.) */}
      {showAcerto && (
        <form onSubmit={handleConfirmarAcerto} className="card bg-brand-dark-3 border-brand-green/40 space-y-4 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-brand-dark-5">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Scale size={16} className="text-brand-green" />
                Encontro de Contas — Abater Haver & Acertar O.S.
              </h4>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Selecione uma ou mais O.S., distribua o saldo em Haver e escolha se a diferença fica pendente ou já será paga agora.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-brand-green bg-brand-green/10 px-2.5 py-1 rounded-full border border-brand-green/25">
                Haver Disponível: {formatarMoeda(saldo)}
              </span>
              <button
                type="button"
                onClick={() => setShowAcerto(false)}
                className="p-1 text-gray-400 hover:text-white rounded"
                title="Fechar"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* 1. Seleção de O.S. */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                1. Selecione as O.S. que entram no acerto
              </label>
              {ordensPagasConversiveis.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMostrarPagasParaConverter(v => !v)}
                  className="text-[11px] font-semibold text-brand-blue-light hover:underline flex items-center gap-1"
                >
                  {mostrarPagasParaConverter ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  {mostrarPagasParaConverter
                    ? 'Ocultar O.S. já pagas com outra forma'
                    : `Incluir O.S. já pagas com outra forma (${ordensPagasConversiveis.length})`}
                </button>
              )}
            </div>

            {ordensDisponiveisNoAcerto.length === 0 ? (
              <p className="text-xs text-gray-400 bg-brand-dark-2 p-3 rounded-lg border border-brand-dark-5">
                Nenhuma Ordem de Serviço elegível encontrada.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {ordensDisponiveisNoAcerto.map(os => {
                  const selecionada = osSelecionadasIds.includes(os.id);
                  const devedor = calcularSaldoDevedorOS(os);
                  const valorLiq = Math.max(0, os.valor - (os.desconto || 0));
                  const servs = (os.servicos || []).map(s => s.nome).join(', ');
                  const itemPlano = planoAcerto.itens.find(it => it.os.id === os.id);

                  return (
                    <div
                      key={os.id}
                      className={`p-3 rounded-lg border transition-all ${
                        selecionada
                          ? 'bg-brand-dark-2 border-brand-green/40'
                          : 'bg-brand-dark-2/40 border-brand-dark-5 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={selecionada}
                            onChange={() => alternarSelecaoOS(os.id)}
                            className="checkbox checkbox-sm checkbox-primary mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-black text-white">{formatarNumeroOS(os.numero)}</span>
                              <span className="text-[10px] text-gray-400">{formatarData(os.criadoEm)}</span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  devedor > 0
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-brand-blue/15 text-brand-blue-light'
                                }`}
                              >
                                {devedor > 0 ? os.status : `Paga (${os.formaPagamento}) — Converter`}
                              </span>
                            </div>
                            {servs && <p className="text-[11px] text-gray-300 truncate mt-0.5">{servs}</p>}
                            <p className="text-[11px] text-gray-400 mt-0.5">
                              {devedor > 0 ? (
                                <>
                                  Valor O.S.: <strong className="text-gray-200">{formatarMoeda(valorLiq)}</strong>
                                  {(os.valorPago || 0) > 0 && (
                                    <> • Já pago: <strong className="text-brand-green">{formatarMoeda(os.valorPago)}</strong></>
                                  )}
                                  {' '}• Pendente: <strong className="text-amber-300">{formatarMoeda(devedor)}</strong>
                                </>
                              ) : (
                                <>Valor líquido a converter para Haver: <strong className="text-gray-200">{formatarMoeda(valorLiq)}</strong></>
                              )}
                            </p>
                          </div>
                        </label>

                        {selecionada && (
                          <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                            {modoDistribuicao === 'manual' ? (
                              <div className="w-36">
                                <label className="block text-[10px] font-bold text-gray-400 mb-0.5">
                                  Abater do Haver (R$)
                                </label>
                                <input
                                  type="text"
                                  value={rateioManualInput[os.id] ?? formatarInputMoeda(itemPlano?.abateHaver || 0)}
                                  onChange={e => {
                                    setRateioManualInput(prev => ({
                                      ...prev,
                                      [os.id]: mascararInputMoeda(e.target.value),
                                    }));
                                    setValorDiferencaEditadoManualmente(false);
                                  }}
                                  className="input py-1 px-2 text-xs text-right font-bold"
                                  placeholder="0,00"
                                />
                              </div>
                            ) : (
                              <div className="text-right">
                                <p className="text-[10px] text-gray-400">Abate Haver</p>
                                <p className="text-xs font-black text-brand-green">
                                  -{formatarMoeda(itemPlano?.abateHaver || 0)}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Modo de Distribuição do Haver */}
          {saldo > 0 && planoAcerto.itens.length > 0 && (
            <div className="space-y-2 pt-1">
              <label className="text-xs font-bold text-gray-300 uppercase tracking-wider block">
                2. Como distribuir os {formatarMoeda(saldo)} do Haver?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => trocarModoDistribuicao('automatico')}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    modoDistribuicao === 'automatico'
                      ? 'bg-brand-green/15 border-brand-green/50 text-white'
                      : 'bg-brand-dark-2 border-brand-dark-5 text-gray-400 hover:text-white'
                  }`}
                >
                  <p className="text-xs font-bold">Automático (quitar menores primeiro)</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Quita integralmente as O.S. menores e concentra o restante pendente em uma única O.S.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => trocarModoDistribuicao('manual')}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    modoDistribuicao === 'manual'
                      ? 'bg-brand-blue/15 border-brand-blue/50 text-white'
                      : 'bg-brand-dark-2 border-brand-dark-5 text-gray-400 hover:text-white'
                  }`}
                >
                  <p className="text-xs font-bold">Manual (escolher valor por O.S.)</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Você digita exatamente quanto do saldo Haver quer abater em cada O.S.
                  </p>
                </button>
              </div>
              {planoAcerto.excedeuHaver && (
                <p className="text-xs text-red-400 font-semibold">
                  Atenção: o total distribuído ({formatarMoeda(planoAcerto.totalHaverUsado)}) ultrapassa o saldo em Haver ({formatarMoeda(saldo)}).
                </p>
              )}
            </div>
          )}

          {/* 3. Tratamento da Diferença Restante */}
          {planoAcerto.diferencaPendenteAposHaver > 0 && (
            <div className="space-y-2.5 pt-1">
              <label className="text-xs font-bold text-gray-300 uppercase tracking-wider block">
                3. Diferença restante após abater o Haver: <span className="text-amber-300">{formatarMoeda(planoAcerto.diferencaPendenteAposHaver)}</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReceberDiferencaAgora(false)}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    !receberDiferencaAgora
                      ? 'bg-amber-500/15 border-amber-500/50 text-white'
                      : 'bg-brand-dark-2 border-brand-dark-5 text-gray-400 hover:text-white'
                  }`}
                >
                  <p className="text-xs font-bold">Deixar pendente na(s) O.S.</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Abate apenas o Haver agora; a diferença fica em aberto como <strong>Parcialmente Pago</strong>.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setReceberDiferencaAgora(true)}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    receberDiferencaAgora
                      ? 'bg-brand-green/15 border-brand-green/50 text-white'
                      : 'bg-brand-dark-2 border-brand-dark-5 text-gray-400 hover:text-white'
                  }`}
                >
                  <p className="text-xs font-bold">Registrar pagamento agora</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    O cliente já está pagando a diferença (total ou parcial) via PIX, Dinheiro ou Cartão.
                  </p>
                </button>
              </div>

              {receberDiferencaAgora && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-brand-dark-2 p-3 rounded-lg border border-brand-dark-5">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-1">Forma de Pagamento</label>
                    <select
                      value={metodoDiferenca}
                      onChange={e => setMetodoDiferenca(e.target.value as FormaPagamento)}
                      className="select w-full text-xs"
                    >
                      {FORMAS_PAGAMENTO_DIFERENCA.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-1">
                      Valor recebido agora (máx. {formatarMoeda(planoAcerto.diferencaPendenteAposHaver)})
                    </label>
                    <input
                      type="text"
                      value={valorDiferencaInput}
                      onChange={e => {
                        setValorDiferencaEditadoManualmente(true);
                        setValorDiferencaInput(mascararInputMoeda(e.target.value));
                      }}
                      className="input w-full text-xs font-bold"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. Prévia do Resultado do Acerto */}
          {planoAcerto.itens.length > 0 && (
            <div className="bg-brand-dark-2 rounded-lg p-3.5 border border-brand-dark-5 space-y-2.5">
              <p className="text-[11px] font-black text-gray-300 uppercase tracking-wider">
                Prévia do Resultado após Confirmar
              </p>
              <div className="divide-y divide-brand-dark-5">
                {planoAcerto.itens.map(it => (
                  <div key={it.os.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-white">{formatarNumeroOS(it.os.numero)}</span>
                      {it.abateHaver > 0 && (
                        <span className="text-[11px] text-brand-green font-semibold">
                          Haver -{formatarMoeda(it.abateHaver)}
                        </span>
                      )}
                      {it.pagExtra > 0 && (
                        <span className="text-[11px] text-brand-blue-light font-semibold">
                          + {metodoDiferenca} {formatarMoeda(it.pagExtra)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          it.statusResultante === 'Pago'
                            ? 'bg-brand-green/15 text-brand-green'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {it.statusResultante}
                      </span>
                      <span className="font-bold text-gray-200">
                        {it.saldoFinal > 0 ? `Resta ${formatarMoeda(it.saldoFinal)}` : 'Quitada'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-brand-dark-5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-gray-400">
                  Haver após acerto:{' '}
                  <strong className="text-white">{formatarMoeda(planoAcerto.haverFinal)}</strong>
                </span>
                <span className="text-gray-400">
                  Total pendente nas O.S. selecionadas:{' '}
                  <strong className={planoAcerto.totalPendenteFinal > 0 ? 'text-amber-300' : 'text-brand-green'}>
                    {formatarMoeda(planoAcerto.totalPendenteFinal)}
                  </strong>
                </span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setShowAcerto(false)} className="btn-secondary">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                salvandoAcerto ||
                planoAcerto.excedeuHaver ||
                planoAcerto.itens.length === 0 ||
                (planoAcerto.totalHaverUsado <= 0 && planoAcerto.totalExtraAplicado <= 0)
              }
              className="btn-primary disabled:opacity-50"
            >
              {salvandoAcerto ? 'Processando Acerto...' : 'Confirmar Encontro de Contas'}
            </button>
          </div>
        </form>
      )}

      {/* Formulário Lançamento Manual */}
      {showForm && (
        <form onSubmit={handleSalvar} className="card bg-brand-dark-3 border-brand-dark-5 space-y-4 animate-fade-in">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-white">Novo Lançamento Manual</h4>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-gray-400 hover:text-white rounded"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-400 mb-1">Tipo</label>
              <select
                value={tipo}
                onChange={e => setTipo(e.target.value as 'entrada' | 'saida')}
                className="select w-full"
              >
                <option value="entrada">Entrada (Adicionar Saldo)</option>
                <option value="saida">Saída / Baixa (Consumir Saldo)</option>
              </select>
            </div>
            {tipo === 'entrada' && (
              <div>
                <label className="block text-xs font-bold text-gray-400 mb-1">Origem do Crédito</label>
                <select
                  value={origemEntrada}
                  onChange={e => setOrigemEntrada(e.target.value as OrigemCreditoTag)}
                  className="select w-full"
                >
                  <option value="permuta">Permuta / Troca de Serviço</option>
                  <option value="adiantamento">Adiantamento / Pagamento a Maior</option>
                  <option value="estorno">Estorno / Ajuste</option>
                  <option value="geral">Outro / Livre</option>
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-gray-400 mb-1">Valor (R$)</label>
              <input
                type="text"
                value={valor}
                onChange={e => setValor(mascararInputMoeda(e.target.value))}
                className="input w-full"
                placeholder="0,00"
                required
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-bold text-gray-400 mb-1">Descrição / Acordo</label>
              <textarea
                rows={2}
                value={descricao}
                onChange={e => setDescricao(e.target.value)}
                className="input w-full"
                placeholder={
                  tipo === 'entrada' && origemEntrada === 'permuta'
                    ? 'Ex: Serviço realizado no carro — combinado abater em processos de despachante'
                    : 'Ex: Crédito referente a adiantamento, estorno ou ajuste combinado...'
                }
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={salvandoManual} className="btn-primary">
              {salvandoManual ? 'Salvando...' : 'Salvar Lançamento'}
            </button>
          </div>
        </form>
      )}

      {/* Lista Rápida de O.S. em Aberto (para transparência da Conta Corrente) */}
      {ordensEmAberto.length > 0 && (
        <div className="card p-0 border-amber-500/25 overflow-hidden">
          <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle size={14} className="text-amber-400" />
              <h4 className="text-xs font-black text-amber-300 uppercase tracking-widest">
                Ordens de Serviço em Aberto ({ordensEmAberto.length}) — Total {formatarMoeda(totalEmAberto)}
              </h4>
            </div>
            {!showAcerto && (
              <button
                type="button"
                onClick={abrirAcerto}
                className="text-[11px] font-bold text-amber-200 hover:text-white underline"
              >
                Acertar estas O.S. com o Haver →
              </button>
            )}
          </div>
          <div className="divide-y divide-brand-dark-5">
            {ordensEmAberto.map(os => {
              const saldoOS = calcularSaldoDevedorOS(os);
              const valorLiq = Math.max(0, os.valor - (os.desconto || 0));
              const servs = (os.servicos || []).map(s => s.nome).join(', ');
              return (
                <div
                  key={os.id}
                  className="px-4 py-3 hover:bg-brand-dark-3/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/ordens/${os.id}`)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-brand-blue/15 text-brand-blue-light border border-brand-blue/30 hover:bg-brand-blue/25 transition-colors"
                      >
                        <FileText size={11} />
                        {formatarNumeroOS(os.numero)}
                        <ArrowUpRight size={11} />
                      </button>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                        {os.status}
                      </span>
                      <span className="text-[11px] text-gray-500">{formatarData(os.criadoEm)}</span>
                    </div>
                    {servs && <p className="text-xs text-gray-300 font-medium mt-1 truncate">{servs}</p>}
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-sm font-black text-amber-400">Pendente: {formatarMoeda(saldoOS)}</p>
                    {(os.valorPago || 0) > 0 && (
                      <p className="text-[10px] text-gray-400">
                        Valor {formatarMoeda(valorLiq)} • Pago {formatarMoeda(os.valorPago)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Histórico de Movimentações e Baixas */}
      <div className="card p-0 border-brand-dark-5 overflow-hidden">
        <div className="px-4 py-3 bg-brand-dark-3 border-b border-brand-dark-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History size={14} className="text-brand-blue-light" />
            <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">
              Histórico de Movimentações e Baixas ({creditosComSaldoProgressivo.length})
            </h4>
          </div>
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'entrada', label: 'Entradas' },
                { id: 'saida', label: 'Baixas' },
              ] as const
            ).map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltroTipo(f.id)}
                className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase transition-colors ${
                  filtroTipo === f.id
                    ? 'bg-brand-blue text-white'
                    : 'bg-brand-dark-2 text-gray-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {carregando ? (
          <div className="p-8 text-center text-gray-500 text-sm">Carregando...</div>
        ) : creditosComSaldoProgressivo.length === 0 ? (
          <div className="p-8 text-center text-gray-500 text-sm">
            Nenhuma movimentação encontrada para este filtro.
          </div>
        ) : (
          <div className="divide-y divide-brand-dark-5">
            {creditosComSaldoProgressivo.map(c => {
              const osVinculada = c.origemId
                ? ordensDoCliente.find(o => o.id === c.origemId)
                : ordensDoCliente.find(o => c.descricao?.includes(formatarNumeroOS(o.numero)));
              const origem = extrairOrigemCredito(c.descricao, c.tipo);
              const estaEditando = editandoId === c.id;

              if (estaEditando) {
                return (
                  <form key={c.id} onSubmit={handleSalvarEdicao} className="p-4 bg-brand-dark-3/70 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-brand-blue-light uppercase tracking-wider">
                        Editando Movimentação
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditandoId(null)}
                        className="text-gray-400 hover:text-white"
                      >
                        <X size={15} />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1">Tipo</label>
                        <select
                          value={editTipo}
                          onChange={e => setEditTipo(e.target.value as 'entrada' | 'saida')}
                          className="select w-full text-xs"
                        >
                          <option value="entrada">Entrada</option>
                          <option value="saida">Saída / Baixa</option>
                        </select>
                      </div>
                      {editTipo === 'entrada' && (
                        <div>
                          <label className="block text-[10px] font-bold text-gray-400 mb-1">Origem</label>
                          <select
                            value={editOrigem}
                            onChange={e => setEditOrigem(e.target.value as OrigemCreditoTag)}
                            className="select w-full text-xs"
                          >
                            <option value="permuta">Permuta / Troca</option>
                            <option value="adiantamento">Adiantamento</option>
                            <option value="estorno">Estorno / Ajuste</option>
                            <option value="geral">Geral / Outro</option>
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1">Valor (R$)</label>
                        <input
                          type="text"
                          value={editValor}
                          onChange={e => setEditValor(mascararInputMoeda(e.target.value))}
                          className="input w-full text-xs font-bold"
                          required
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-bold text-gray-400 mb-1">Descrição</label>
                        <textarea
                          rows={2}
                          value={editDescricao}
                          onChange={e => setEditDescricao(e.target.value)}
                          className="input w-full text-xs"
                          required
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditandoId(null)}
                        className="btn-secondary btn-sm"
                      >
                        Cancelar
                      </button>
                      <button type="submit" disabled={salvandoEdicao} className="btn-primary btn-sm">
                        <Save size={13} />
                        {salvandoEdicao ? 'Salvando...' : 'Salvar Alteração'}
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={c.id}
                  className="p-4 hover:bg-brand-dark-3/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        c.tipo === 'entrada' ? 'bg-brand-green/10 text-brand-green' : 'bg-red-500/10 text-red-400'
                      }`}
                    >
                      {c.tipo === 'entrada' ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border ${badgeOrigemStyle(
                            origem.tag
                          )}`}
                        >
                          {origem.rotulo}
                        </span>
                        {osVinculada && (
                          <button
                            type="button"
                            onClick={() => navigate(`/ordens/${osVinculada.id}`)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-brand-blue/15 text-brand-blue-light border border-brand-blue/30 hover:bg-brand-blue/25 transition-colors"
                            title="Abrir Ordem de Serviço vinculada"
                          >
                            <FileText size={11} />
                            {formatarNumeroOS(osVinculada.numero)}
                            <ArrowUpRight size={11} />
                          </button>
                        )}
                      </div>
                      <p className="text-sm font-bold text-white break-words">{origem.textoLimpo || c.descricao}</p>
                      {osVinculada && osVinculada.servicos && osVinculada.servicos.length > 0 && (
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          Serviço(s):{' '}
                          <span className="text-gray-300 font-semibold">
                            {osVinculada.servicos.map(s => s.nome).join(', ')}
                          </span>
                        </p>
                      )}
                      <p className="text-[10px] text-gray-500 mt-1">
                        {formatarDataHora(c.criadoEm)} {c.criadoPorNome ? `• Lançado por ${c.criadoPorNome}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-13 sm:pl-0">
                    <div className="text-left sm:text-right">
                      <p className={`text-sm font-black ${c.tipo === 'entrada' ? 'text-brand-green' : 'text-red-400'}`}>
                        {c.tipo === 'entrada' ? '+' : '-'}
                        {formatarMoeda(c.valor)}
                      </p>
                      <p className="text-[10px] text-gray-400 font-semibold mt-0.5">
                        Saldo após: <span className="text-white font-bold">{formatarMoeda(c.saldoApos)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all">
                      <button
                        type="button"
                        onClick={() => iniciarEdicao(c)}
                        className="p-1.5 text-gray-500 hover:text-brand-blue-light hover:bg-brand-blue/10 rounded transition-colors"
                        title="Editar Lançamento"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExcluir(c.id)}
                        className="p-1.5 text-gray-500 hover:text-red-500 hover:bg-red-500/10 rounded transition-colors"
                        title="Excluir Lançamento"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
