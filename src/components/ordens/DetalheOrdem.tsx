import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Edit, Trash2, FileDown, Printer, Cloud, CloudOff, CheckCircle,
  MessageCircle, Users, Phone, Mail, HelpCircle, ChevronDown, List, ShieldCheck,
  History, Clock, CreditCard, RefreshCw, CalendarClock, Zap
} from 'lucide-react';
import { 
  OrdemDeServico, CanalAtendimento, STATUS_EXECUCAO_SERVICO, 
  StatusExecucaoServico, StatusOS, FormaPagamento, STATUS_OS, FORMAS_PAGAMENTO, Arma 
} from '../../types';
import { useOrdens } from '../../context/OrdensContext';
import { useAuth } from '../../context/AuthContext';
import { isLaudoExame } from '../../utils/categoriaHelper';
import { baixarPdf, imprimirPdf } from '../../services/geradorPdf';
import { DialogConfirmacao } from '../common/DialogConfirmacao';
import { Notificacao, useNotificacao } from '../common/Notificacao';
import { useClientes } from '../../context/ClientesContext';
import { ModalArma } from '../clientes/AbaDocumentacao';
import {
  formatarMoeda, formatarArmaComTipo,
  formatarData,
  formatarDataHora,
  formatarNumeroOS,
  classeStatus,
  classeStatusExecucao,
  iconeStatusExecucao,
  calcularProgressoServicos,
  removerAcentos,
  obterStatusOperacionalOS,
  ehServicoTransferenciaAcervo,
  isServicoProgramadoLiberado,
  extrairDataYMD,
  formatarParaISO,
  normalizarFabricante,
  normalizarModelo,
  normalizarCalibre
} from '../../utils/formatters';
import { normalizarTipoArma } from '../../data/catalogoArmas';
import { ModalEscolhaWhatsApp } from '../common/ModalEscolhaWhatsApp';
import { Modal } from '../common/Modal';
import { visualizarDocumentoBase64, fileToBase64, uploadBase64File } from '../../utils/fileUtils';
import { parseGtPdf, parseCrafPdf } from '../../services/gtParserService';

interface DetalheOrdemProps {
  ordem: OrdemDeServico;
}

export function DetalheOrdem({ ordem }: DetalheOrdemProps) {
  const navigate = useNavigate();
  const { 
    ordens, deletarOrdem, atualizarStatusServico, atualizarDadosServico, atualizarOrdem, 
    atualizarGruServico, registrarPagamento, removerPagamento,
    sincronizarComPerfil, sincronizarOrdem
  } = useOrdens();
  const { 
    clientes, buscarCreditos, adicionarCredito, salvarGt, buscarArmas, salvarArma,
    obterTiposDeArma, obterFabricantesPorTipo, obterModelosPorTipoEFabricante,
    obterCalibresCompativeis, obterCalibreSugerido, obterDadosPorModelo
  } = useClientes();
  const { estaAutenticado, usuario } = useAuth();
  const podeExcluir = usuario?.role === 'admin' || usuario?.permissoes?.includes('excluir_registros');
  const { estado: notif, mostrar, fechar } = useNotificacao();
  const [confirmandoDelete, setConfirmandoDelete] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [imprimindo, setImprimindo] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [sincronizandoPerfil, setSincronizandoPerfil] = useState(false);
  const [statusAberto, setStatusAberto] = useState<string | null>(null);
  const [dropdownPagoAberto, setDropdownPagoAberto] = useState(false);
  const [dropdownFormaAberto, setDropdownFormaAberto] = useState(false);
  const [modalWhatsAppAberto, setModalWhatsAppAberto] = useState(false);
  const [mensagemWhatsApp, setMensagemWhatsApp] = useState('');
  const [motivosEsperaEdit, setMotivosEsperaEdit] = useState<Record<string, string>>({});
  const [salvandoMotivoId, setSalvandoMotivoId] = useState<string | null>(null);

  // Outras O.S. ativas do mesmo cliente (para atalho 1-clique no motivo da etapa em espera)
  const outrasOrdensAtivasCliente = useMemo(() => {
    const cpfLimpo = (ordem.cpf || '').replace(/\D/g, '');
    const nomeNorm = removerAcentos((ordem.nomeCliente || '').trim().toUpperCase().replace(/\s+/g, ' '));
    return ordens
      .filter(o => {
        if (o.id === ordem.id) return false;
        const oCpf = (o.cpf || '').replace(/\D/g, '');
        const oNome = removerAcentos((o.nomeCliente || '').trim().toUpperCase().replace(/\s+/g, ' '));
        const mesmoCliente = (cpfLimpo.length >= 11 && oCpf === cpfLimpo) || (nomeNorm.length > 0 && oNome === nomeNorm);
        if (!mesmoCliente) return false;
        const temAtivo = (o.servicos || []).some(
          s => s.statusExecucao !== 'Concluído' && s.statusExecucao !== 'Cancelado / Não Executado'
        );
        return temAtivo;
      })
      .sort((a, b) => b.numero - a.numero)
      .slice(0, 4);
  }, [ordens, ordem.id, ordem.cpf, ordem.nomeCliente]);
  const [editandoDesconto, setEditandoDesconto] = useState(false);
  const [valorDescontoInput, setValorDescontoInput] = useState(String(ordem.desconto || 0));
  const [modalProtocoloAberto, setModalProtocoloAberto] = useState(false);
  const [servicoParaProtocolo, setServicoParaProtocolo] = useState<{ id: string; nome: string; protocoloExistente: string } | null>(null);
  const [novoProtocolo, setNovoProtocolo] = useState('');

  const [modalConclusaoAberto, setModalConclusaoAberto] = useState(false);
  const [servicoConclusao, setServicoConclusao] = useState<{ id: string; nome: string; exigeGt: boolean; exigeCraf: boolean; isTransfAcervo: boolean } | null>(null);
  const [conclusaoArquivo, setConclusaoArquivo] = useState<string | null>(null);
  const [salvarNoPerfilCac, setSalvarNoPerfilCac] = useState(false);
  const [vencimentoGt, setVencimentoGt] = useState('');
  const [vencimentoCraf, setVencimentoCraf] = useState('');
  const [destinoGt, setDestinoGt] = useState('');
  const [tipoGt, setTipoGt] = useState<'Treino' | 'Caça' | 'Manutenção' | 'Transferência' | 'Outro'>('Treino');
  const [salvandoConclusao, setSalvandoConclusao] = useState(false);
  const [armasCliente, setArmasCliente] = useState<Arma[]>([]);
  const [armaSelecionadaId, setArmaSelecionadaId] = useState<string>('');
  const [modalArmaAberto, setModalArmaAberto] = useState(false);

  // Estados específicos para Armamento no CRAF (Nova Arma vs Existente)
  const [modoArmaCraf, setModoArmaCraf] = useState<'nova' | 'existente'>('nova');
  const [novaArmaTipo, setNovaArmaTipo] = useState('PISTOLA');
  const [novaArmaFabricante, setNovaArmaFabricante] = useState('');
  const [novaArmaModelo, setNovaArmaModelo] = useState('');
  const [novaArmaCalibre, setNovaArmaCalibre] = useState('');
  const [novaArmaSerie, setNovaArmaSerie] = useState('');
  const [novaArmaSigma, setNovaArmaSigma] = useState('');
  const [novaArmaAcervo, setNovaArmaAcervo] = useState<'Tiro Desportivo' | 'Caça' | 'Coleção'>('Tiro Desportivo');

  // Listas de opções inteligentes para a nova arma
  const tiposArmaLista = obterTiposDeArma ? obterTiposDeArma() : ['PISTOLA', 'REVOLVER', 'CARABINA / FUZIL', 'ESPINGARDA', 'RIFLE'];
  const fabricantesArmaLista = obterFabricantesPorTipo ? obterFabricantesPorTipo(novaArmaTipo) : [];
  const modelosArmaLista = obterModelosPorTipoEFabricante ? obterModelosPorTipoEFabricante(novaArmaTipo, novaArmaFabricante) : [];
  const calibresArmaLista = obterCalibresCompativeis ? obterCalibresCompativeis(novaArmaTipo, novaArmaModelo) : [];

  const handleNovaArmaTipoChange = (tipo: string) => {
    const tipoNorm = normalizarTipoArma(tipo);
    setNovaArmaTipo(tipoNorm);
    const novosModelos = obterModelosPorTipoEFabricante ? obterModelosPorTipoEFabricante(tipoNorm, novaArmaFabricante) : [];
    if (!novosModelos.includes(novaArmaModelo)) {
      setNovaArmaModelo('');
      setNovaArmaCalibre('');
    }
  };

  const handleNovaArmaFabricanteChange = (fab: string) => {
    const fabNorm = normalizarFabricante(fab);
    setNovaArmaFabricante(fabNorm);
    const novosModelos = obterModelosPorTipoEFabricante ? obterModelosPorTipoEFabricante(novaArmaTipo, fabNorm) : [];
    if (!novosModelos.includes(novaArmaModelo)) {
      setNovaArmaModelo('');
      setNovaArmaCalibre('');
    }
  };

  const handleNovaArmaModeloChange = (mod: string) => {
    const modNorm = normalizarModelo(mod);
    setNovaArmaModelo(modNorm);
    const dados = obterDadosPorModelo ? obterDadosPorModelo(modNorm) : null;
    if (dados) {
      if (dados.tipo && !novaArmaTipo) setNovaArmaTipo(dados.tipo);
      if (dados.fabricante && !novaArmaFabricante) setNovaArmaFabricante(dados.fabricante);
      if (dados.calibrePadrao) setNovaArmaCalibre(dados.calibrePadrao);
    } else if (obterCalibreSugerido) {
      const calSug = obterCalibreSugerido(novaArmaTipo, novaArmaFabricante, modNorm);
      if (calSug) setNovaArmaCalibre(calSug);
    }
  };

  React.useEffect(() => {
    setValorDescontoInput(String(ordem.desconto || 0));
  }, [ordem.desconto]);

  const handleSalvarDesconto = async () => {
    try {
      const valor = parseFloat(valorDescontoInput.replace(',', '.'));
      if (isNaN(valor) || valor < 0) {
        mostrar('erro', 'Por favor, informe um valor de desconto válido.');
        return;
      }
      if (valor > ordem.valor) {
        mostrar('erro', 'O desconto não pode ser maior que o valor total da O.S.');
        return;
      }
      await atualizarOrdem(ordem.id, { desconto: valor });
      setEditandoDesconto(false);
      mostrar('sucesso', 'Desconto atualizado com sucesso!');
    } catch {
      mostrar('erro', 'Erro ao atualizar o desconto.');
    }
  };
  
  const clienteDaOS = React.useMemo(() => {
    const ordemCpfLimpo = (ordem.cpf || '').replace(/\D/g, '');
    const ordemNomeNorm = removerAcentos((ordem.nomeCliente || '').trim().toUpperCase().replace(/\s+/g, ' '));
    return clientes.find(c => {
      const cCpf = (c.cpf || '').replace(/\D/g, '');
      const cNome = removerAcentos((c.nome || '').trim().toUpperCase().replace(/\s+/g, ' '));
      return (ordemCpfLimpo.length >= 11 && cCpf === ordemCpfLimpo) || (ordemNomeNorm.length > 0 && cNome === ordemNomeNorm);
    });
  }, [clientes, ordem.cpf, ordem.nomeCliente]);
  const [saldoCredito, setSaldoCredito] = useState(0);

  const recarregarSaldoEReconciliar = React.useCallback(async () => {
    if (!clienteDaOS) return;
    try {
      let creds = await buscarCreditos(clienteDaOS.id);

      const pagsCredito = (ordem.historicoPagamentos || []).filter(p => p.metodo === 'Crédito de Cliente');
      let totalPagoComCreditoNaOS = pagsCredito.reduce((acc, p) => acc + (Number(p.valor) || 0), 0);
      if (totalPagoComCreditoNaOS === 0 && ordem.formaPagamento === 'Crédito de Cliente' && ordem.status === 'Pago') {
        totalPagoComCreditoNaOS = ordem.valorPago || Math.max(0, ordem.valor - (ordem.desconto || 0));
      }

      if (totalPagoComCreditoNaOS > 0) {
        const numFormatado = formatarNumeroOS(ordem.numero);
        const movsDaOS = creds.filter(
          c => c.origemId === ordem.id || (c.descricao && c.descricao.includes(numFormatado))
        );
        const totalSaidas = movsDaOS.filter(c => c.tipo === 'saida').reduce((acc, c) => acc + c.valor, 0);
        const totalEstornos = movsDaOS
          .filter(c => c.tipo === 'entrada' && c.descricao.toLowerCase().includes('estorno'))
          .reduce((acc, c) => acc + c.valor, 0);
        const jaAbatido = Math.max(0, totalSaidas - totalEstornos);
        const diferenca = Number((totalPagoComCreditoNaOS - jaAbatido).toFixed(2));

        if (diferenca > 0) {
          const nomesServicos = (ordem.servicos || []).map(s => s.nome).join(', ');
          await adicionarCredito({
            clienteId: clienteDaOS.id,
            tipo: 'saida',
            valor: diferenca,
            descricao: `Baixa referente à ${numFormatado}${nomesServicos ? ` — ${nomesServicos}` : ''}`,
            origemId: ordem.id,
            criadoPorNome: ordem.concluidoPorNome || ordem.criadoPorNome || usuario?.nome
          });
          creds = await buscarCreditos(clienteDaOS.id);
        }
      }

      setSaldoCredito(creds.reduce((acc, c) => acc + (c.tipo === 'entrada' ? c.valor : -c.valor), 0));
    } catch (err) {
      console.error('[DetalheOrdem] Erro ao carregar/reconciliar saldo em haver:', err);
    }
  }, [clienteDaOS, buscarCreditos, adicionarCredito, ordem.id, ordem.numero, ordem.historicoPagamentos, ordem.formaPagamento, ordem.status, ordem.valorPago, ordem.valor, ordem.desconto, ordem.servicos, ordem.concluidoPorNome, ordem.criadoPorNome, usuario?.nome]);

  React.useEffect(() => {
    recarregarSaldoEReconciliar();
  }, [recarregarSaldoEReconciliar]);

  const ultimaAssinaturaSyncRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!clienteDaOS) return;

    const normUpper = (v?: string | null) => (v || '').trim().toUpperCase();
    const normTrim = (v?: string | null) => (v || '').trim();

    const precisaSincronizar =
      normTrim(clienteDaOS.senhaGov) !== normTrim(ordem.senhaGov) ||
      normUpper(clienteDaOS.nome) !== normUpper(ordem.nomeCliente) ||
      normTrim(clienteDaOS.contato) !== normTrim(ordem.contato) ||
      normUpper(clienteDaOS.endereco) !== normUpper(ordem.endereco) ||
      Boolean(clienteDaOS.filiadoProTiro) !== Boolean(ordem.filiadoProTiro) ||
      normUpper(clienteDaOS.clubeFiliado) !== normUpper(ordem.clubeFiliado);

    if (!precisaSincronizar) return;

    const assinatura = [
      ordem.id,
      normTrim(clienteDaOS.senhaGov),
      normUpper(clienteDaOS.nome),
      normTrim(clienteDaOS.contato),
      normUpper(clienteDaOS.endereco),
      String(Boolean(clienteDaOS.filiadoProTiro)),
      normUpper(clienteDaOS.clubeFiliado),
    ].join('|');

    if (ultimaAssinaturaSyncRef.current === assinatura) return;
    ultimaAssinaturaSyncRef.current = assinatura;

    sincronizarComPerfil(ordem.id).catch(console.error);
  }, [clienteDaOS, ordem.id, ordem.senhaGov, ordem.nomeCliente, ordem.contato, ordem.endereco, ordem.filiadoProTiro, ordem.clubeFiliado, sincronizarComPerfil]);

  React.useEffect(() => {
    if (clienteDaOS) {
      buscarArmas(clienteDaOS.id, clienteDaOS.empresaId)
        .then(setArmasCliente)
        .catch(err => console.error('[DetalheOrdem] Erro ao buscar armas:', err));
    }
  }, [clienteDaOS, buscarArmas]);

  React.useEffect(() => {
    if (modalConclusaoAberto && servicoConclusao) {
      const serv = ordem.servicos.find(s => s.id === servicoConclusao.id);
      if (!servicoConclusao.exigeCraf || modoArmaCraf === 'existente') {
        if (serv?.armaId) {
          setArmaSelecionadaId(serv.armaId);
        }
      }
    }
  }, [modalConclusaoAberto, servicoConclusao, ordem.servicos, modoArmaCraf]);

  const servicos = ordem.servicos || [];
  const totalServicos = servicos.length;
  const servicosConcluidos = servicos.filter(s => s.statusExecucao === 'Concluído').length;
  const progresso = calcularProgressoServicos(servicos);
  const statusOperacionalOS = obterStatusOperacionalOS(ordem);

  const handleBaixarPdf = async () => {
    setGerandoPdf(true);
    try {
      await baixarPdf(ordem);
      mostrar('sucesso', 'PDF gerado e baixado com sucesso!');
    } catch {
      mostrar('erro', 'Erro ao gerar o PDF.');
    } finally {
      setGerandoPdf(false);
    }
  };

  const handleImprimir = async () => {
    setImprimindo(true);
    try {
      await imprimirPdf(ordem);
    } catch {
      mostrar('erro', 'Erro ao abrir a impressão.');
    } finally {
      setImprimindo(false);
    }
  };

  const handleSincronizar = async () => {
    if (!estaAutenticado) {
      mostrar('aviso', 'Faça login com o Google para sincronizar com o Drive.');
      return;
    }
    setSincronizando(true);
    try {
      const ok = await sincronizarOrdem(ordem, { interativo: true });
      if (ok) {
        mostrar('sucesso', 'OS sincronizada com o Google Drive com sucesso!');
      } else {
        mostrar('erro', 'Falha na sincronização. Libere o popup de autorização do Google Drive ou entre novamente com Google.');
      }
    } finally {
      setSincronizando(false);
    }
  };
 
  const handleSincronizarPerfil = async () => {
    setSincronizandoPerfil(true);
    try {
      const ok = await sincronizarComPerfil(ordem.id);
      if (ok) {
        mostrar('sucesso', 'Dados do cliente atualizados com base no perfil do cadastro!');
      } else {
        mostrar('erro', 'Não foi possível encontrar o perfil do cliente ou houve um erro.');
      }
    } finally {
      setSincronizandoPerfil(false);
    }
  };

  const handleDeletar = async () => {
    await deletarOrdem(ordem.id);
    navigate('/ordens');
  };

  const handleWhatsApp = () => {
    const servicos = ordem.servicos || [];
    const concluidos = servicos.filter(s => s.statusExecucao === 'Concluído');
    const cancelados = servicos.filter(s => s.statusExecucao === 'Cancelado / Não Executado');
    const emAndamento = servicos.filter(s => s.statusExecucao !== 'Concluído' && s.statusExecucao !== 'Cancelado / Não Executado');

    let msg = `* GCAC | Despachante Bélico *\n_Ordem de Serviço ${formatarNumeroOS(ordem.numero)}_\n\n`;
    msg += `Olá, *${ordem.nomeCliente}*! Tudo bem?\n\n`;

    if (cancelados.length > 0 && emAndamento.length === 0) {
      msg += `Como não conseguimos retorno para finalizar as últimas pendências, informamos que a sua Ordem de Serviço (${formatarNumeroOS(ordem.numero)}) foi finalizada no nosso sistema.\n\n`;
      msg += `Segue o resumo do seu processo:\n\n`;

      if (concluidos.length > 0) {
        msg += `✅ *SERVIÇOS EXECUTADOS COM SUCESSO:*\n`;
        concluidos.forEach(s => {
          let armaInfo = '';
          if (s.armaId || s.armaModelo) {
            armaInfo = ` (${formatarArmaComTipo(s.armaModelo, s.armaId, armasCliente)})`;
          }
          const obs = s.detalhes?.trim() ? ` - _${s.detalhes.trim()}_` : '';
          msg += `• ${s.nome}${armaInfo}${obs}\n`;
        });
        msg += `\n`;
      }

      msg += `❌ *SERVIÇOS NÃO EXECUTADOS (Falta de retorno / Cancelado):*\n`;
      cancelados.forEach(s => {
        const obs = s.detalhes?.trim() ? ` - _${s.detalhes.trim()}_` : '';
        msg += `• ${s.nome}${obs}\n`;
      });
      msg += `\n`;

      msg += `Agradecemos imensamente a confiança no nosso trabalho e continuamos à disposição caso decida retomar os serviços no futuro. Qualquer dúvida, é só chamar!\n`;
    } else {
      msg += `Seguem os detalhes da sua O.S.:\n\n`;
      
      servicos.forEach(s => {
        const icon = s.statusExecucao === 'Concluído' ? '✅' : s.statusExecucao === 'Cancelado / Não Executado' ? '❌' : s.statusExecucao === 'Aguardando Etapa / Programado' ? '⏸️' : '🔹';
        msg += `${icon} *${s.nome}*\n`;
        msg += `   Valor: _${formatarMoeda(s.valor || 0)}_\n`;
        
        const nomeUpper = (s.nome || '').toUpperCase();
        const isGuiaTrafego = nomeUpper.includes('GUIA DE TRÁFEGO') || nomeUpper.includes('GUIA DE TRAFEGO') || nomeUpper.includes('GT');
        
        if (isGuiaTrafego) {
          let armaInfo = '';
          if (s.armaId) {
            const arma = armasCliente.find(a => a.id === s.armaId);
            if (arma) {
              armaInfo = `${arma.fabricante} ${arma.modelo} (${arma.calibre}) - Série: ${arma.numeroSerie}`;
            }
          }
          if (!armaInfo && s.armaModelo) {
            armaInfo = s.armaModelo;
          }
          if (armaInfo) {
            msg += `   Arma: _${armaInfo}_\n`;
          }
        }

        if (s.detalhes && s.detalhes.trim()) {
          msg += `   Obs: _${s.detalhes.trim()}_\n`;
        }
        if (s.pagoGRU) msg += `   GRU: _Paga_\n`;
        if (s.protocolo) msg += `   📑 Prot: _${s.protocolo}_\n`;
        msg += `\n`;
      });
      
      msg += `💰 *Valor Total:* ${formatarMoeda(ordem.valor)}\n\n`;
      msg += `Qualquer dúvida, estamos à disposição!`;
    }
    
    setMensagemWhatsApp(msg);
    setModalWhatsAppAberto(true);
  };

  const handleMudarStatus = async (servicoId: string, novoStatus: StatusExecucaoServico) => {
    if (novoStatus === 'Protocolado — Ag. PF') {
      const serv = ordem.servicos.find(s => s.id === servicoId);
      setServicoParaProtocolo({
        id: servicoId,
        nome: serv?.nome || '',
        protocoloExistente: serv?.protocolo || ''
      });
      setNovoProtocolo(serv?.protocolo || '');
      setModalProtocoloAberto(true);
      setStatusAberto(null);
      return;
    }

    if (novoStatus === 'Concluído') {
      const serv = ordem.servicos.find(s => s.id === servicoId);
      const isGuia = serv?.nome.toUpperCase().includes('GUIA') || serv?.nome.toUpperCase().includes('GT');
      const isCraf = serv?.nome.toUpperCase().includes('CRAF') || serv?.nome.toUpperCase().includes('REGISTRO');
      const isTransfAcervo = ehServicoTransferenciaAcervo(serv?.nome || '');
      
      let defaultTipo: 'Treino' | 'Caça' | 'Manutenção' | 'Transferência' | 'Outro' = 'Treino';
      if (serv?.gtTipo) {
        const t = serv.gtTipo.toLowerCase();
        if (t.includes('caça') && !t.includes('treinamento')) defaultTipo = 'Caça';
        else if (t.includes('manutenção') || t.includes('manutencao')) defaultTipo = 'Manutenção';
        else if (t.includes('transferência') || t.includes('transferencia')) defaultTipo = 'Transferência';
        else if (t.includes('treinamento') || t.includes('treino') || t.includes('competição') || t.includes('competicao')) defaultTipo = 'Treino';
        else defaultTipo = 'Outro';
      }

      const nomeUpper = (serv?.nome || '').toUpperCase();
      const isRenovacaoCraf = nomeUpper.includes('RENOVACAO') || nomeUpper.includes('RENOVAÇÃO') || nomeUpper.includes('2ª VIA') || nomeUpper.includes('SEGUNDA VIA');
      const modoInicialCraf: 'nova' | 'existente' = (isRenovacaoCraf && armasCliente.length > 0) ? 'existente' : 'nova';

      setServicoConclusao({
        id: servicoId,
        nome: serv?.nome || '',
        exigeGt: !!isGuia,
        exigeCraf: !!isCraf,
        isTransfAcervo
      });
      setConclusaoArquivo(null);
      setSalvarNoPerfilCac(isCraf || isTransfAcervo ? true : false);
      setModoArmaCraf(modoInicialCraf);
      setVencimentoGt('');
      setVencimentoCraf('');
      setDestinoGt('');
      setTipoGt(defaultTipo);

      // Resetar dados para cadastro de nova arma
      setNovaArmaTipo('PISTOLA');
      setNovaArmaFabricante('');
      setNovaArmaModelo('');
      setNovaArmaCalibre('');
      setNovaArmaSerie('');
      setNovaArmaSigma('');
      setNovaArmaAcervo('Tiro Desportivo');

      // Se for renovação ou guia, preserva arma vinculada; se for nova solicitação de CRAF, inicia sem arma antiga selecionada
      if (isRenovacaoCraf || isGuia || isTransfAcervo) {
        setArmaSelecionadaId(serv?.armaId || '');
      } else {
        setArmaSelecionadaId('');
      }

      setModalConclusaoAberto(true);
      setStatusAberto(null);
      return;
    }

    try {
      await atualizarStatusServico(ordem.id, servicoId, novoStatus);
      setStatusAberto(null);
    } catch {
      mostrar('erro', 'Erro ao atualizar o status do serviço.');
    }
  };

  const handleDefinirDataProgramada = async (servicoId: string, dataProgramada?: string) => {
    try {
      await atualizarDadosServico(ordem.id, servicoId, { dataProgramada });
      mostrar('sucesso', dataProgramada ? `Serviço agendado para ${dataProgramada.split('-').reverse().join('/')}!` : 'Configurado para aguardar liberação da etapa anterior.');
    } catch {
      mostrar('erro', 'Erro ao atualizar agendamento do serviço.');
    }
  };

  const handleProgramarDias = async (servicoId: string, dias: number) => {
    const dt = new Date();
    dt.setDate(dt.getDate() + dias);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    await handleDefinirDataProgramada(servicoId, iso);
  };

  const handleSalvarMotivoEspera = async (servicoId: string, valorTexto?: string, aplicarEmTodos = false) => {
    const servAtual = (ordem.servicos || []).find(s => s.id === servicoId);
    const textoBruto = valorTexto !== undefined ? valorTexto : (motivosEsperaEdit[servicoId] ?? servAtual?.motivoEspera ?? '');
    const limpo = textoBruto.trim();

    if (!aplicarEmTodos && limpo === (servAtual?.motivoEspera || '').trim()) {
      setMotivosEsperaEdit(prev => {
        const next = { ...prev };
        delete next[servicoId];
        return next;
      });
      return;
    }

    setSalvandoMotivoId(servicoId);
    try {
      if (aplicarEmTodos) {
        const novosServicos = (ordem.servicos || []).map(s =>
          s.statusExecucao === 'Aguardando Etapa / Programado'
            ? { ...s, motivoEspera: limpo || undefined }
            : s
        );
        await atualizarOrdem(ordem.id, { servicos: novosServicos });
        setMotivosEsperaEdit({});
        mostrar('sucesso', 'Observação da espera aplicada a todos os itens em espera desta O.S.!');
      } else {
        await atualizarDadosServico(ordem.id, servicoId, { motivoEspera: limpo || undefined });
        setMotivosEsperaEdit(prev => {
          const next = { ...prev };
          delete next[servicoId];
          return next;
        });
        mostrar('sucesso', limpo ? 'Observação da etapa em espera salva!' : 'Observação da espera removida.');
      }
    } catch {
      mostrar('erro', 'Erro ao salvar observação da etapa em espera.');
    } finally {
      setSalvandoMotivoId(null);
    }
  };

  const confirmarProtocolo = async () => {
    if (!servicoParaProtocolo) return;
    try {
      await atualizarStatusServico(ordem.id, servicoParaProtocolo.id, 'Protocolado — Ag. PF', novoProtocolo);
      setModalProtocoloAberto(false);
      setServicoParaProtocolo(null);
      mostrar('sucesso', 'Status e protocolo atualizados com sucesso!');
    } catch {
      mostrar('erro', 'Erro ao salvar o protocolo.');
    }
  };

  const handleConclusaoArquivoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const base64 = await fileToBase64(file);
      setConclusaoArquivo(base64);

      if (file.type === 'application/pdf' && servicoConclusao?.exigeGt) {
        mostrar('info', 'Analisando arquivo PDF da Guia de Tráfego...');
        try {
          const parsed = await parseGtPdf(file);
          if (parsed) {
            if (parsed.vencimento) {
              setVencimentoGt(parsed.vencimento);
            }
            if (parsed.cidade && parsed.uf) {
              setDestinoGt(`${parsed.cidade} - ${parsed.uf}`);
            }
            setSalvarNoPerfilCac(true);
            mostrar('sucesso', 'Dados da Guia extraídos com sucesso do PDF!');
          }
        } catch (parseErr) {
          console.warn('Erro ao ler PDF de Guia:', parseErr);
        }
      }

      if (file.type === 'application/pdf' && servicoConclusao?.exigeCraf) {
        mostrar('info', 'Analisando arquivo PDF do CRAF...');
        try {
          const parsed = await parseCrafPdf(file);
          if (parsed) {
            if (parsed.vencimento) {
              setVencimentoCraf(parsed.vencimento);
            }
            if (parsed.numeroSerie) {
              setNovaArmaSerie(parsed.numeroSerie);
            }
            if (parsed.numeroSigma) {
              setNovaArmaSigma(parsed.numeroSigma);
            }
            if (parsed.calibre) {
              setNovaArmaCalibre(normalizarCalibre(parsed.calibre));
            }
            if (parsed.tipo) {
              setNovaArmaTipo(normalizarTipoArma(parsed.tipo));
            }
            if (parsed.fabricante) {
              setNovaArmaFabricante(normalizarFabricante(parsed.fabricante));
            }
            if (parsed.modelo) {
              setNovaArmaModelo(normalizarModelo(parsed.modelo));
            }
            setSalvarNoPerfilCac(true);
            mostrar('sucesso', 'Dados do CRAF e validade extraídos com sucesso do PDF!');
          }
        } catch (parseErr) {
          console.warn('Erro ao ler PDF de CRAF:', parseErr);
        }
      }
    } catch (err) {
      console.error(err);
      mostrar('erro', 'Erro ao ler arquivo.');
    }
  };

  const confirmarConclusao = async () => {
    if (!servicoConclusao) return;
    setSalvandoConclusao(true);
    try {
      let finalFileUrl = '';
      
      if (conclusaoArquivo) {
        const { v4: uuidv4 } = await import('uuid');
        const ext = conclusaoArquivo.split(';base64,')[0].split(':')[1].split('/')[1] || 'pdf';
        const path = `${usuario?.empresaId}/ordens/servicos/${servicoConclusao.id}/conclusao_${uuidv4()}.${ext}`;
        const publicUrl = await uploadBase64File(conclusaoArquivo, 'documentos-clientes', path);
        finalFileUrl = publicUrl || '';
      }

      const serv = ordem.servicos.find(s => s.id === servicoConclusao.id);
      
      let targetArmaId = armaSelecionadaId || serv?.armaId;
      let targetArmaModelo = serv?.armaModelo;

      // Tratamento especial para conclusão de CRAF
      if (servicoConclusao.exigeCraf && salvarNoPerfilCac && clienteDaOS) {
        if (modoArmaCraf === 'nova') {
          if (!novaArmaFabricante.trim() || !novaArmaModelo.trim() || !novaArmaCalibre.trim() || !novaArmaSerie.trim()) {
            mostrar('erro', 'Por favor, preencha os dados obrigatórios da nova arma: Fabricante, Modelo, Calibre e Nº de Série.');
            setSalvandoConclusao(false);
            return;
          }

          const { v4: uuidv4 } = await import('uuid');
          const novaArmaId = uuidv4();
          const novaArmaObj = {
            id: novaArmaId,
            clienteId: clienteDaOS.id,
            tipo: normalizarTipoArma(novaArmaTipo),
            fabricante: normalizarFabricante(novaArmaFabricante),
            modelo: normalizarModelo(novaArmaModelo),
            calibre: normalizarCalibre(novaArmaCalibre),
            numeroSerie: novaArmaSerie.trim().toUpperCase(),
            numeroSigma: novaArmaSigma ? novaArmaSigma.trim().toUpperCase() : undefined,
            acervo: novaArmaAcervo,
            vencimentoCraf: vencimentoCraf || undefined,
            crafUrl: finalFileUrl || undefined,
            crafEmRenovacao: false
          };

          await salvarArma(novaArmaObj, clienteDaOS.empresaId);
          targetArmaId = novaArmaId;
          const tipoPrefixo = novaArmaObj.tipo ? `[${novaArmaObj.tipo.toUpperCase()}] ` : '';
          targetArmaModelo = `${tipoPrefixo}${novaArmaObj.fabricante} ${novaArmaObj.modelo} (${novaArmaObj.calibre})`;

          const listaAtualizada = await buscarArmas(clienteDaOS.id, clienteDaOS.empresaId);
          setArmasCliente(listaAtualizada);
        } else {
          // Atualizar CRAF de arma já cadastrada
          if (targetArmaId) {
            const arma = armasCliente.find(a => a.id === targetArmaId);
            if (arma) {
              await salvarArma({
                ...arma,
                vencimentoCraf: vencimentoCraf || undefined,
                crafUrl: finalFileUrl || arma.crafUrl || undefined
              }, clienteDaOS.empresaId);
              const tipoPrefixo = arma.tipo ? `[${arma.tipo.toUpperCase()}] ` : '';
              targetArmaModelo = `${tipoPrefixo}${arma.fabricante} ${arma.modelo} (${arma.calibre})`;
            }
          }
        }
      } else if (targetArmaId) {
        const arma = armasCliente.find(a => a.id === targetArmaId);
        if (arma) {
          const tipoPrefixo = arma.tipo ? `[${arma.tipo.toUpperCase()}] ` : '';
          targetArmaModelo = `${tipoPrefixo}${arma.fabricante} ${arma.modelo} (${arma.calibre})`;
        }
      }

      const resultado = await atualizarStatusServico(
        ordem.id, 
        servicoConclusao.id, 
        'Concluído', 
        undefined, 
        finalFileUrl,
        targetArmaId || undefined,
        targetArmaModelo || undefined
      );

      if (servicoConclusao.exigeGt && salvarNoPerfilCac && targetArmaId) {
        await salvarGt({
          armaId: targetArmaId,
          tipo: tipoGt,
          vencimento: vencimentoGt,
          destino: destinoGt.toUpperCase(),
          arquivoUrl: finalFileUrl || undefined
        });
      }

      // Automação de Transferência entre Acervos: atualiza acervo da arma no perfil do cliente automaticamente
      if (servicoConclusao.isTransfAcervo && targetArmaId && clienteDaOS) {
        const arma = armasCliente.find(a => a.id === targetArmaId);
        if (arma) {
          const novoAcervo = serv?.acervoDestino || 'Caça';
          await salvarArma({
            ...arma,
            acervo: novoAcervo
          }, clienteDaOS.empresaId);
        }
      }

      setModalConclusaoAberto(false);
      setServicoConclusao(null);

      if (resultado && resultado.etapaDesbloqueada) {
        mostrar(
          'sucesso',
          `✅ Serviço concluído! ⚡ Efeito Dominó: A etapa "${resultado.etapaDesbloqueada}" foi liberada automaticamente para a Fila de Protocolar!`
        );
      } else {
        mostrar('sucesso', 'Serviço concluído com sucesso!');
      }
    } catch (err: any) {
      console.error(err);
      mostrar('erro', 'Erro ao concluir o serviço: ' + (err.message || ''));
    } finally {
      setSalvandoConclusao(false);
    }
  };

  const handleMudarStatusOS = async (novoStatus: StatusOS) => {
    try {
      const dados: Partial<OrdemDeServico> = { status: novoStatus };
      if (novoStatus === 'Aguardando Pagamento') dados.formaPagamento = 'Pendente';
      if (novoStatus === 'Gratuidade') dados.formaPagamento = 'A Combinar';
      
      await atualizarOrdem(ordem.id, dados);
      setDropdownPagoAberto(false);
      mostrar('sucesso', 'Status da OS atualizado!');
    } catch {
      mostrar('erro', 'Erro ao atualizar o status da OS.');
    }
  };

  const handleMudarFormaPagamento = async (novaForma: FormaPagamento) => {
    try {
      await atualizarOrdem(ordem.id, { formaPagamento: novaForma });
      setDropdownFormaAberto(false);
      mostrar('sucesso', 'Forma de pagamento atualizada!');
    } catch {
      mostrar('erro', 'Erro ao atualizar a forma de pagamento.');
    }
  };

  const handleToggleGru = async (servicoId: string, pagoAtual: boolean) => {
    try {
      await atualizarGruServico(ordem.id, servicoId, !pagoAtual);
      mostrar('sucesso', `Status da GRU atualizado para ${!pagoAtual ? 'Paga' : 'Pendente'}`);
    } catch {
      mostrar('erro', 'Erro ao atualizar o status da GRU.');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="btn-ghost btn-sm">
            <ArrowLeft size={16} />
          </button>
          {podeExcluir && (
            <button 
              onClick={() => setConfirmandoDelete(true)}
              className="p-1 px-2 bg-red-500/10 text-red-500 border border-red-500/20 rounded-lg hover:bg-red-500 hover:text-white transition-all group"
              title="Excluir O.S."
            >
              <Trash2 size={14} className="group-hover:scale-110 transition-transform" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-white">{formatarNumeroOS(ordem.numero)}</h1>
              {ordem.migrado && (
                <span className="text-[10px] font-black text-brand-blue-light border border-brand-blue/30 px-2 py-0.5 rounded-md uppercase tracking-wider bg-brand-blue/5">Histórico</span>
              )}
            </div>
            <p className="text-sm text-gray-400">Criado em {formatarData(ordem.criadoEm)}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2 flex-wrap">
          {/* Status Geral Operacional da O.S. (Automático) */}
          <div
            className={`px-3 py-1.5 rounded-full text-xs font-black border flex items-center gap-1.5 ${statusOperacionalOS.classe}`}
            title={statusOperacionalOS.resumo}
          >
            <span>{statusOperacionalOS.icone}</span>
            <span>{statusOperacionalOS.rotuloCurto}</span>
          </div>

          {/* Dropdown Status de Pagamento */}
          <div className="relative">
            <button 
              onClick={() => setDropdownPagoAberto(!dropdownPagoAberto)}
              className={`${classeStatus(ordem.status)} cursor-pointer flex items-center gap-2 hover:brightness-110 transition-all`}
            >
              {ordem.status}
              <ChevronDown size={14} className={`transition-transform ${dropdownPagoAberto ? 'rotate-180' : ''}`} />
            </button>

            {dropdownPagoAberto && (
              <div className="absolute right-0 top-full mt-1 z-30 w-48 bg-brand-dark-2 border border-brand-dark-5 rounded-xl shadow-2xl overflow-hidden py-1 animate-scale-up">
                {STATUS_OS.map(s => (
                  <button
                    key={s}
                    onClick={() => handleMudarStatusOS(s)}
                    className={`w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors ${
                      ordem.status === s 
                        ? 'bg-brand-blue/20 text-brand-blue-light' 
                        : 'text-gray-400 hover:bg-brand-dark-5 hover:text-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Ações ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button onClick={handleWhatsApp} className="btn-ghost btn-sm justify-center bg-[#25D366]/10 text-[#25D366] border-[#25D366]/20 hover:bg-[#25D366]/20">
          <MessageCircle size={15} />
          WhatsApp
        </button>
        <button onClick={handleBaixarPdf} disabled={gerandoPdf} className="btn-ghost btn-sm justify-center">
          <FileDown size={15} />
          {gerandoPdf ? 'Gerando...' : 'Baixar PDF'}
        </button>
        <button onClick={handleImprimir} disabled={imprimindo} className="btn-ghost btn-sm justify-center">
          <Printer size={15} />
          {imprimindo ? 'Abrindo...' : 'Imprimir'}
        </button>
        <button onClick={() => navigate(`/ordens/${ordem.id}/editar`)} className="btn-ghost btn-sm justify-center">
          <Edit size={15} />
          Editar
        </button>
        {podeExcluir && (
          <button 
            onClick={() => setConfirmandoDelete(true)} 
            className="btn-danger-soft col-span-2 sm:col-span-4 w-full justify-center text-xs sm:text-sm font-black uppercase tracking-wider"
          >
            <Trash2 size={16} />
            Excluir Ordem de Serviço
          </button>
        )}
      </div>

      {/* ── Status de Sync ── */}
      <div className="card flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          {ordem.ultimaSincronizacao && !ordem.pendenteSincronizacao ? (
            <>
              <CheckCircle size={18} className="text-brand-green" />
              <div>
                <p className="text-sm font-medium text-white">Sincronizado com o Google Drive</p>
                <p className="text-xs text-gray-400">Último sync: {formatarDataHora(ordem.ultimaSincronizacao)}</p>
              </div>
            </>
          ) : (
            <>
              <CloudOff size={18} className="text-yellow-400" />
              <div>
                <p className="text-sm font-medium text-yellow-300">Aguardando sincronização</p>
                <p className="text-xs text-gray-400">Sincronize manualmente ou aguarde conexão</p>
              </div>
            </>
          )}
        </div>
        <button onClick={handleSincronizar} disabled={sincronizando} className="btn-ghost btn-sm">
          <Cloud size={14} />
          {sincronizando ? 'Sincronizando...' : 'Sincronizar'}
        </button>
      </div>

      {/* ── Dados do Cliente ── */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-brand-blue-light uppercase tracking-wider">Dados do Cliente</h3>
          <button 
            onClick={handleSincronizarPerfil}
            disabled={sincronizandoPerfil}
            className="flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-bold bg-brand-blue/10 text-brand-blue-light border border-brand-blue/20 hover:bg-brand-blue/20 transition-all uppercase tracking-widest disabled:opacity-50"
            title="Atualizar dados desta OS com o que está cadastrado no perfil do cliente"
          >
            <RefreshCw size={10} className={sincronizandoPerfil ? 'animate-spin' : ''} />
            {sincronizandoPerfil ? 'Sincronizando...' : 'Sincronizar Perfil'}
          </button>
        </div>
        <dl className="space-y-3">
          <CampoDetalhe rotulo="Nome" valor={ordem.nomeCliente} />
          <CampoDetalhe rotulo="CPF" valor={ordem.cpf} />
          <CampoDetalhe rotulo="Contato" valor={ordem.contato} />
          <CampoDetalhe rotulo="Senha GOV.br" valor={ordem.senhaGov} />
          <CampoDetalhe rotulo="Endereço" valor={ordem.endereco} />
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
            <dt className="text-xs font-semibold text-gray-500 uppercase tracking-wider w-32 flex-shrink-0 text-ellipsis overflow-hidden whitespace-nowrap" title="Clube de Tiro e Caça Filiado">
              Clube Filiado
            </dt>
            <dd className="uppercase text-sm">
              {ordem.filiadoProTiro ? (
                <span className="font-semibold text-brand-green-light">
                  {usuario?.dadosEmpresa?.clubeParceiroPadrao || 'CLUBE DE TIRO E CAÇA PRÓ TIRO'}
                </span>
              ) : (
                <span className="text-gray-400 font-medium">
                  {ordem.clubeFiliado || 'NÃO FILIADO'}
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>

      {/* ── Serviço ── */}
      <div className="card">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h3 className="text-sm font-bold text-brand-green-light uppercase tracking-wider">Descrição do Serviço</h3>
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${statusOperacionalOS.classe}`}>
              {statusOperacionalOS.icone} {statusOperacionalOS.resumo}
            </span>
            <span className="text-xs font-bold text-gray-400 bg-brand-dark-4 px-2 py-1 rounded">
              {servicosConcluidos} / {totalServicos} Concluídos
            </span>
          </div>
        </div>

        {/* Barra de Progresso */}
        <div className="flex items-center gap-3 mb-6">
          <div className="flex-1 h-2.5 bg-brand-dark-4 rounded-full overflow-hidden border border-brand-dark-5 shadow-inner">
            <div 
              className={`h-full transition-all duration-700 ease-out shadow-[0_0_10px_rgba(109,190,69,0.3)] ${
                progresso === 100 ? 'bg-brand-green' : 'bg-brand-blue'
              }`}
              style={{ width: `${progresso}%` }}
            />
          </div>
          <span className={`text-xs font-black min-w-[32px] text-right ${progresso === 100 ? 'text-brand-green' : 'text-brand-blue-light'}`}>
            {progresso}%
          </span>
        </div>
        
        {servicos && servicos.length > 0 ? (
          <div className="space-y-3">
            {servicos.map((serv) => {
              const liberadoPelaData = serv.statusExecucao === 'Aguardando Etapa / Programado' && serv.dataProgramada && isServicoProgramadoLiberado(serv.dataProgramada);
              return (
              <div key={serv.id} className="bg-brand-dark-4 rounded-lg p-4 border border-brand-dark-5 relative">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <div className="flex flex-col items-start gap-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-white text-base leading-tight break-words">• {serv.nome}</p>
                      {serv.etapaOrigemNome && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold">
                          🔗 Etapa de: {serv.etapaOrigemNome}
                        </span>
                      )}
                      {liberadoPelaData && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40 font-black animate-pulse">
                          🚨 DATA ATINGIDA — PRONTO P/ PROTOCOLAR
                        </span>
                      )}
                    </div>
                    
                    {/* Selo de GRU */}
                    {(serv.exigeGRU === true || (serv.exigeGRU === undefined && (serv.taxaPF || 0) > 0)) && (
                      <button
                        onClick={() => handleToggleGru(serv.id, !!serv.pagoGRU)}
                        className={`text-[9px] font-black px-2 py-0.5 rounded border transition-all uppercase tracking-widest flex items-center gap-1 ${
                          serv.pagoGRU 
                            ? 'bg-brand-green/10 text-brand-green border-brand-green/20 hover:bg-brand-green/20' 
                            : 'bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20'
                        }`}
                        title={serv.pagoGRU ? 'Clique para marcar como Pendente' : 'Clique para marcar como Paga'}
                      >
                        {serv.pagoGRU ? (
                          <><span>✅</span> GRU PAGA</>
                        ) : (
                          <><span>❌</span> GRU PENDENTE</>
                        )}
                        {(serv.taxaPF || 0) > 0 && (
                          <span className="opacity-80">({formatarMoeda(serv.taxaPF || 0)})</span>
                        )}
                      </button>
                    )}
                  </div>
                  
                  {/* Bloco à Direita: Botão de Status + Valor Abaixo */}
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    {/* Dropdown de status */}
                    <div className="relative">
                      <button 
                        onClick={() => setStatusAberto(statusAberto === serv.id ? null : serv.id)}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[10px] font-bold border transition-all uppercase tracking-wider ${classeStatusExecucao(serv.statusExecucao)}`}
                      >
                        <span>{iconeStatusExecucao(serv.statusExecucao)}</span>
                        <span>{serv.statusExecucao || 'Não Iniciado'}</span>
                        <ChevronDown size={12} className={`transition-transform ${statusAberto === serv.id ? 'rotate-180' : ''}`} />
                      </button>

                      {statusAberto === serv.id && (
                        <div className="absolute right-0 top-full mt-1 z-20 w-56 bg-brand-dark-2 border border-brand-dark-5 rounded-xl shadow-2xl overflow-hidden py-1 animate-scale-up">
                          {STATUS_EXECUCAO_SERVICO.map(s => (
                            <button
                              key={s}
                              onClick={() => handleMudarStatus(serv.id, s)}
                              className={`w-full text-left px-3 py-2 text-[11px] font-semibold transition-colors flex items-center gap-2 ${
                                serv.statusExecucao === s 
                                  ? 'bg-brand-blue/20 text-brand-blue-light' 
                                  : 'text-gray-400 hover:bg-brand-dark-5 hover:text-white'
                              }`}
                            >
                              <span className="text-sm">{iconeStatusExecucao(s)}</span>
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Valor Individual do Serviço */}
                    <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1">
                      {serv.pagoDireto && (
                        <span className="text-[9px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded uppercase tracking-wider" title="Valor pago diretamente ao parceiro / terceiro">
                          Pago Direto
                        </span>
                      )}
                      <span className="text-xs sm:text-sm font-black text-brand-green-light bg-brand-green/10 border border-brand-green/20 px-2 py-0.5 rounded-md shadow-sm whitespace-nowrap flex items-center gap-1">
                        <span className="text-[10px] text-gray-400 font-semibold uppercase">Valor:</span>
                        <span>{formatarMoeda(serv.valor || 0)}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Painel rápido quando em Aguardando Etapa / Programado */}
                {serv.statusExecucao === 'Aguardando Etapa / Programado' && (() => {
                  const valorMotivoAtual =
                    motivosEsperaEdit[serv.id] !== undefined
                      ? motivosEsperaEdit[serv.id]
                      : (serv.motivoEspera || '');
                  const qtdEmEsperaNaOS = (ordem.servicos || []).filter(
                    s => s.statusExecucao === 'Aguardando Etapa / Programado'
                  ).length;

                  return (
                    <div className="mb-3 p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/25 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-200">
                          <CalendarClock size={14} className="text-indigo-400 shrink-0" />
                          <span className="text-[11px] font-bold">
                            {serv.dataProgramada
                              ? `Programado p/ ${serv.dataProgramada.split('-').reverse().join('/')}`
                              : 'Aguardando conclusão da etapa anterior na PF'}
                          </span>
                          <input
                            type="date"
                            className="bg-brand-dark-3 border border-indigo-500/30 rounded px-2 py-0.5 text-[11px] text-white outline-none"
                            value={serv.dataProgramada || ''}
                            onChange={e => handleDefinirDataProgramada(serv.id, e.target.value || undefined)}
                            title="Alterar data programada"
                          />
                          <button
                            type="button"
                            onClick={() => handleProgramarDias(serv.id, 30)}
                            className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-brand-dark-3 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20"
                          >
                            +30d
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProgramarDias(serv.id, 60)}
                            className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-brand-dark-3 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20"
                          >
                            +60d
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleMudarStatus(serv.id, 'Não Iniciado')}
                          className="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all"
                        >
                          <Zap size={11} />
                          Liberar p/ Fila Agora
                        </button>
                      </div>

                      {/* Campo de observação / motivo da espera */}
                      <div className="pt-2 border-t border-indigo-500/20 space-y-1.5">
                        <div className="flex flex-col sm:flex-row gap-1.5">
                          <input
                            type="text"
                            className="flex-1 bg-brand-dark-3 border border-indigo-500/30 focus:border-indigo-400 rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-gray-500 outline-none"
                            placeholder="Motivo / Etapa aguardada (ex: Aguardando sair Renovação de CRAF — OS #0647)"
                            value={valorMotivoAtual}
                            onChange={e =>
                              setMotivosEsperaEdit(prev => ({ ...prev, [serv.id]: e.target.value }))
                            }
                            onBlur={() => handleSalvarMotivoEspera(serv.id)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSalvarMotivoEspera(serv.id);
                              }
                            }}
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={salvandoMotivoId === serv.id}
                              onClick={() => handleSalvarMotivoEspera(serv.id)}
                              className="px-2.5 py-1.5 rounded-md bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 border border-indigo-500/30 text-[10px] font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                            >
                              {salvandoMotivoId === serv.id ? 'Salvando...' : 'Salvar Motivo'}
                            </button>
                            {qtdEmEsperaNaOS > 1 && valorMotivoAtual.trim() && (
                              <button
                                type="button"
                                disabled={salvandoMotivoId === serv.id}
                                onClick={() => handleSalvarMotivoEspera(serv.id, valorMotivoAtual, true)}
                                className="px-2 py-1.5 rounded-md bg-brand-dark-3 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/25 text-[10px] font-bold transition-all disabled:opacity-50"
                                title="Copiar esta mesma observação para todos os serviços em espera desta O.S."
                              >
                                Aplicar em todos ({qtdEmEsperaNaOS})
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Atalhos rápidos com outras O.S. abertas do cliente */}
                        {outrasOrdensAtivasCliente.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] text-indigo-300/80 font-semibold">Atalho rápido:</span>
                            {outrasOrdensAtivasCliente.map(outra => {
                              const nomesUnicos = Array.from(
                                new Set((outra.servicos || []).map(s => s.nome).filter(Boolean))
                              ).slice(0, 2);
                              const textoSugestao = `Aguardando ${nomesUnicos.join(' + ') || 'etapa'} (${formatarNumeroOS(outra.numero)})`;
                              return (
                                <button
                                  key={outra.id}
                                  type="button"
                                  onClick={() => handleSalvarMotivoEspera(serv.id, textoSugestao)}
                                  className="px-2 py-0.5 rounded bg-brand-dark-3/90 hover:bg-indigo-500/25 text-[10px] text-indigo-200 border border-indigo-500/25 transition-colors"
                                  title="Clique para preencher e salvar automaticamente"
                                >
                                  🔗 {textoSugestao}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="flex flex-col gap-1.5 pl-4 border-l-2 border-brand-dark-5">
                  {serv.protocolo && (
                    <div className="flex items-center gap-2">
                       <span className="text-[10px] font-black text-brand-blue-light bg-brand-blue/10 px-2 py-0.5 rounded border border-brand-blue/20 uppercase tracking-widest flex items-center gap-1.5">
                         <List size={10} /> PROTOCOLO: {serv.protocolo}
                       </span>
                    </div>
                  )}

                  {(serv.armaModelo || serv.armaId) && (
                    <div className="flex items-center gap-2 flex-wrap">
                       <span className="text-[10px] font-black text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 uppercase tracking-widest flex items-center gap-1.5" title="Armamento Vinculado">
                         ⚔️ ARMA: {formatarArmaComTipo(serv.armaModelo, serv.armaId, armasCliente)}
                       </span>
                       {serv.acervoDestino && (
                         <span className="text-[10px] font-black text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 uppercase tracking-widest">
                           🎯 DESTINO: {serv.acervoDestino}
                         </span>
                       )}
                    </div>
                  )}

                  {serv.arquivoUrl && (
                    <div className="flex items-center gap-2">
                       <button
                         type="button"
                         onClick={() => {
                           if (serv.arquivoUrl!.startsWith('data:')) {
                             visualizarDocumentoBase64(serv.arquivoUrl!, `Documento-${serv.nome}`);
                           } else {
                             window.open(serv.arquivoUrl, '_blank');
                           }
                         }}
                         className="text-[10px] font-black text-brand-green-light bg-brand-green/10 px-2 py-0.5 rounded border border-brand-green/20 uppercase tracking-widest flex items-center gap-1.5 hover:bg-brand-green/20 transition-all text-left"
                       >
                         📄 VISUALIZAR DOCUMENTO ANEXADO
                       </button>
                    </div>
                  )}

                  {(serv.responsavelNome || serv.valorRepasse) && (
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      {serv.responsavelNome && (
                        <span className="text-[10px] font-black text-gray-400 bg-brand-dark-5 px-2 py-0.5 rounded border border-brand-dark-5 uppercase tracking-widest flex items-center gap-1.5">
                          <Users size={10} /> {serv.responsavelNome}
                        </span>
                      )}
                      {serv.valorRepasse ? (
                        <span className="text-[10px] font-black text-brand-green-light bg-brand-green/10 px-2 py-0.5 rounded border border-brand-green/20 uppercase tracking-widest flex items-center gap-1.5">
                          <CreditCard size={10} /> COMISSÃO: {formatarMoeda(serv.valorRepasse)}
                        </span>
                      ) : null}
                    </div>
                  )}

                  {serv.detalhes.trim() && (
                    <p className="text-sm text-gray-300 whitespace-pre-wrap">
                      {serv.detalhes}
                    </p>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-brand-dark-4 rounded-lg p-4 border border-brand-dark-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <p className="text-sm text-gray-200 whitespace-pre-wrap leading-relaxed">
              {(ordem as any).servico || 'Nenhum serviço registrado.'}
            </p>
            <span className="text-xs sm:text-sm font-black text-brand-green-light bg-brand-green/10 border border-brand-green/20 px-2.5 py-0.5 rounded-lg shadow-sm whitespace-nowrap flex items-center gap-1.5 flex-shrink-0">
              <span className="text-[10px] text-gray-400 font-semibold uppercase">Valor:</span>
              <span>{formatarMoeda(ordem.valor || 0)}</span>
            </span>
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="text-sm font-bold text-yellow-400 uppercase tracking-wider mb-4 flex justify-between items-center">
          Valores e Pagamento
          {ordem.status !== 'Gratuidade' && (
            <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
              ordem.status === 'Pago' ? 'bg-brand-green/20 text-brand-green border-brand-green/30' :
              ordem.status === 'Parcialmente Pago' ? 'bg-orange-500/20 text-orange-400 border-orange-500/30' :
              'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
            }`}>
              {ordem.status}
            </span>
          )}
        </h3>
        
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          <div className="bg-brand-dark-4 rounded-xl p-4 border border-brand-dark-5">
            <p className="text-[10px] text-gray-500 mb-1 font-bold uppercase">Total Bruto</p>
            <p className="text-xl font-black text-white">{formatarMoeda(ordem.valor)}</p>
            <div className="mt-2 pt-2 border-t border-brand-dark-5 space-y-1">
              <p className="text-[9px] text-gray-500 uppercase flex justify-between">Honorários: <span className="text-gray-300">{formatarMoeda(ordem.servicos?.filter((s: any) => !isLaudoExame(s.categoria || '', usuario?.dadosEmpresa?.categoriasServico)).reduce((acc, s) => acc + (s.valor || 0), 0) || 0)}</span></p>
              <p className="text-[9px] text-gray-500 uppercase flex justify-between">Laudos: <span className="text-gray-300">{formatarMoeda(ordem.servicos?.filter((s: any) => isLaudoExame(s.categoria || '', usuario?.dadosEmpresa?.categoriasServico)).reduce((acc, s) => acc + (s.valor || 0), 0) || 0)}</span></p>
            </div>
          </div>

          <div className="bg-brand-dark-4 rounded-xl p-4 border border-brand-dark-5 relative group">
            <div className="flex justify-between items-center mb-1">
              <p className="text-[10px] text-gray-500 font-bold uppercase">Desconto</p>
              {!editandoDesconto && (
                <button 
                  onClick={() => setEditandoDesconto(true)} 
                  className="text-gray-400 hover:text-white transition-colors p-0.5"
                  title="Editar Desconto"
                >
                  <Edit size={10} />
                </button>
              )}
            </div>
            {editandoDesconto ? (
              <div className="flex items-center gap-1 mt-1">
                <span className="text-xs font-bold text-gray-400">R$</span>
                <input 
                  type="text"
                  inputMode="decimal"
                  value={valorDescontoInput}
                  onChange={(e) => setValorDescontoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSalvarDesconto();
                    if (e.key === 'Escape') {
                      setEditandoDesconto(false);
                      setValorDescontoInput(String(ordem.desconto || 0));
                    }
                  }}
                  className="bg-brand-dark-3 border border-brand-dark-5 rounded px-1 py-0.5 text-xs text-white w-14 outline-none focus:border-brand-blue"
                  autoFocus
                />
                <button 
                  onClick={handleSalvarDesconto}
                  className="bg-brand-green hover:bg-brand-green-light text-white text-[9px] font-black px-1 py-0.5 rounded transition-colors"
                >
                  OK
                </button>
              </div>
            ) : (
              <p className="text-xl font-black text-amber-500">
                {ordem.desconto && ordem.desconto > 0 ? `-${formatarMoeda(ordem.desconto)}` : formatarMoeda(0)}
              </p>
            )}
            <div className="mt-2 pt-2 border-t border-brand-dark-5">
              <p className="text-[9px] text-gray-500 uppercase">Líquido: <span className="text-gray-300 font-bold">{formatarMoeda(ordem.valor - (ordem.desconto || 0))}</span></p>
            </div>
          </div>
          
          <div className="bg-brand-dark-4 rounded-xl p-4 border border-brand-dark-5">
            <p className="text-[10px] text-gray-500 mb-1 font-bold uppercase">Valor Recebido</p>
            <p className="text-xl font-black text-brand-green">{formatarMoeda(ordem.valorPago || 0)}</p>
            <div className="mt-2 pt-2 border-t border-brand-dark-5">
               <p className="text-[9px] text-gray-500 uppercase">Última forma: <span className="text-gray-300 font-bold">{ordem.formaPagamento}</span></p>
            </div>
          </div>

          <div className="bg-brand-dark-4 rounded-xl p-4 border border-brand-dark-5">
            <p className="text-[10px] text-gray-500 mb-1 font-bold uppercase">Saldo Devedor</p>
            <p className={`text-xl font-black ${(ordem.valor - (ordem.desconto || 0) - (ordem.valorPago || 0)) > 0 ? 'text-red-400' : 'text-gray-500'}`}>
              {formatarMoeda(Math.max(0, (ordem.valor - (ordem.desconto || 0)) - (ordem.valorPago || 0)))}
            </p>
            <div className="mt-2 pt-2 border-t border-brand-dark-5">
              <p className="text-[9px] text-gray-500 uppercase">Status: <span className="text-gray-300 font-bold">{ordem.status}</span></p>
            </div>
          </div>
        </div>

        {/* Histórico de Pagamentos */}
        {ordem.status !== 'Gratuidade' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h4 className="text-xs font-bold text-gray-500 uppercase tracking-widest flex items-center gap-2">
                <List size={14} className="text-brand-blue" />
                Histórico de Recebimentos
              </h4>
              
              <div className="flex gap-2 items-center flex-wrap justify-end">
                {clienteDaOS && saldoCredito > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-brand-green bg-brand-green/10 border border-brand-green/20 px-2.5 py-1 rounded">
                      SALDO EM HAVER: {formatarMoeda(saldoCredito)}
                    </span>
                    {(ordem.valor - (ordem.desconto || 0)) > (ordem.valorPago || 0) ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const saldoDevedorAtual = Math.max(0, (ordem.valor - (ordem.desconto || 0)) - (ordem.valorPago || 0));
                          const valorAbater = Math.min(saldoDevedorAtual, saldoCredito);
                          if (valorAbater <= 0) return;
                          try {
                            const numFormatado = formatarNumeroOS(ordem.numero);
                            const nomesServicos = (ordem.servicos || []).map(s => s.nome).join(', ');
                            await adicionarCredito({
                              clienteId: clienteDaOS.id,
                              tipo: 'saida',
                              valor: valorAbater,
                              descricao: `Baixa referente à ${numFormatado}${nomesServicos ? ` — ${nomesServicos}` : ''}`,
                              origemId: ordem.id,
                              criadoPorNome: usuario?.nome
                            });
                            await registrarPagamento(ordem.id, valorAbater, 'Crédito de Cliente');
                            await recarregarSaldoEReconciliar();
                            mostrar('sucesso', `Baixa de ${formatarMoeda(valorAbater)} realizada no Saldo em Haver!`);
                          } catch {
                            mostrar('erro', 'Erro ao registrar baixa no Saldo em Haver.');
                          }
                        }}
                        className="bg-brand-green hover:bg-brand-green-light text-white text-[10px] font-bold px-2.5 py-1 rounded transition-colors uppercase"
                      >
                        Abater com Haver
                      </button>
                    ) : (
                      ordem.status === 'Pago' &&
                      ordem.formaPagamento !== 'Crédito de Cliente' &&
                      !(ordem.historicoPagamentos || []).some(p => p.metodo === 'Crédito de Cliente') &&
                      Math.max(0, ordem.valor - (ordem.desconto || 0)) <= saldoCredito && (
                        <button
                          type="button"
                          onClick={async () => {
                            const valorLiquido = Math.max(0, ordem.valor - (ordem.desconto || 0));
                            if (valorLiquido <= 0) return;
                            if (!window.confirm(`Deseja converter o pagamento desta O.S. (${formatarMoeda(valorLiquido)}) para Saldo em Haver e dar baixa no saldo do cliente?`)) return;
                            try {
                              const numFormatado = formatarNumeroOS(ordem.numero);
                              const nomesServicos = (ordem.servicos || []).map(s => s.nome).join(', ');
                              await adicionarCredito({
                                clienteId: clienteDaOS.id,
                                tipo: 'saida',
                                valor: valorLiquido,
                                descricao: `Baixa referente à ${numFormatado}${nomesServicos ? ` — ${nomesServicos}` : ''}`,
                                origemId: ordem.id,
                                criadoPorNome: usuario?.nome
                              });
                              const novoHistorico = (ordem.historicoPagamentos && ordem.historicoPagamentos.length > 0)
                                ? ordem.historicoPagamentos.map((p, i) => i === 0 ? { ...p, metodo: 'Crédito de Cliente' as FormaPagamento } : p)
                                : [{
                                    id: crypto.randomUUID(),
                                    valor: valorLiquido,
                                    metodo: 'Crédito de Cliente' as FormaPagamento,
                                    data: new Date().toISOString()
                                  }];
                              await atualizarOrdem(ordem.id, {
                                formaPagamento: 'Crédito de Cliente',
                                historicoPagamentos: novoHistorico,
                                valorPago: valorLiquido,
                                status: 'Pago'
                              });
                              await recarregarSaldoEReconciliar();
                              mostrar('sucesso', `Pagamento convertido para Saldo em Haver e baixa de ${formatarMoeda(valorLiquido)} realizada!`);
                            } catch {
                              mostrar('erro', 'Erro ao converter pagamento para Saldo em Haver.');
                            }
                          }}
                          className="bg-brand-green/20 hover:bg-brand-green/30 text-brand-green-light border border-brand-green/30 text-[10px] font-bold px-2.5 py-1 rounded transition-colors uppercase"
                        >
                          Usar Saldo em Haver nesta O.S.
                        </button>
                      )
                    )}
                  </div>
                )}
              {(ordem.valor - (ordem.desconto || 0)) > (ordem.valorPago || 0) && (
                <div className="flex gap-2 items-center flex-wrap">
                  <input 
                    type="number" 
                    id="quick-pag-valor"
                    className="bg-brand-dark-3 border border-brand-dark-5 rounded px-2 py-1 text-xs text-white w-24 focus:border-brand-blue outline-none transition-colors"
                    placeholder="Valor"
                  />
                  <select 
                    id="quick-pag-metodo"
                    className="bg-brand-dark-3 border border-brand-dark-5 rounded px-2 py-1 text-xs text-white focus:border-brand-blue outline-none transition-colors"
                  >
                    {FORMAS_PAGAMENTO.filter(f => f !== 'Pendente').map(f => (
                      <option key={f} value={f}>
                        {f === 'Crédito de Cliente' ? 'Crédito de Cliente (Saldo em Haver)' : f}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    id="quick-pag-data"
                    defaultValue={new Date().toISOString().split('T')[0]}
                    className="bg-brand-dark-3 border border-brand-dark-5 rounded px-2 py-1 text-xs text-white focus:border-brand-blue outline-none transition-colors cursor-pointer"
                    title="Data do Pagamento"
                  />
                    <button 
                      onClick={async () => {
                        const input = document.getElementById('quick-pag-valor') as HTMLInputElement;
                        const metodo = (document.getElementById('quick-pag-metodo') as HTMLSelectElement).value as FormaPagamento;
                        const dataInput = document.getElementById('quick-pag-data') as HTMLInputElement | null;
                        const dataIso = dataInput?.value ? formatarParaISO(dataInput.value) : new Date().toISOString();
                        const saldoDevedorAtual = Math.max(0, (ordem.valor - (ordem.desconto || 0)) - (ordem.valorPago || 0));
                        const valor = parseFloat(input.value) || (metodo === 'Crédito de Cliente' ? Math.min(saldoDevedorAtual, saldoCredito) : saldoDevedorAtual);
                        if (valor > 0) {
                          if (metodo === 'Crédito de Cliente' && valor > saldoCredito) {
                            mostrar('erro', 'Saldo em Haver insuficiente para este pagamento.');
                            return;
                          }
                          
                          const numFormatado = formatarNumeroOS(ordem.numero);
                          const nomesServicos = (ordem.servicos || []).map(s => s.nome).join(', ');

                          if (metodo === 'Crédito de Cliente' && clienteDaOS) {
                            await adicionarCredito({
                              clienteId: clienteDaOS.id,
                              tipo: 'saida',
                              valor: valor,
                              descricao: `Baixa referente à ${numFormatado}${nomesServicos ? ` — ${nomesServicos}` : ''}`,
                              origemId: ordem.id,
                              criadoPorNome: usuario?.nome
                            });
                          }

                          await registrarPagamento(ordem.id, valor, metodo, dataIso);
                          
                          if (valor > saldoDevedorAtual && clienteDaOS && metodo !== 'Crédito de Cliente') {
                            const troco = valor - saldoDevedorAtual;
                            if (window.confirm(`Este pagamento gera um troco de ${formatarMoeda(troco)}. Deseja adicionar este troco como crédito (Haver) para o cliente?`)) {
                              await adicionarCredito({
                                clienteId: clienteDaOS.id,
                                tipo: 'entrada',
                                valor: troco,
                                descricao: `Troco ${numFormatado}`,
                                origemId: ordem.id,
                                criadoPorNome: usuario?.nome
                              });
                            }
                          }
                          
                          input.value = '';
                          await recarregarSaldoEReconciliar();
                        }
                      }}
                      className="bg-brand-blue hover:bg-brand-blue-light text-white text-[10px] font-bold px-3 py-1 rounded transition-colors"
                    >
                      REGISTRAR
                    </button>
                  </div>
              )}
            </div>
            </div>

            <div className="bg-brand-dark-3 rounded-xl border border-brand-dark-5 overflow-hidden">
              <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[460px]">
                <thead>
                  <tr className="bg-brand-dark-2 border-b border-brand-dark-5">
                    <th className="px-4 py-2 font-bold text-gray-500 uppercase">Data</th>
                    <th className="px-4 py-2 font-bold text-gray-500 uppercase">Método</th>
                    <th className="px-4 py-2 font-bold text-gray-500 uppercase text-right">Valor</th>
                    <th className="px-4 py-2 font-bold text-gray-500 uppercase text-right w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-dark-5">
                  {(ordem.historicoPagamentos && ordem.historicoPagamentos.length > 0) ? (
                    ordem.historicoPagamentos.map((p) => (
                      <tr key={p.id} className="hover:bg-white/5 transition-colors">
                        <td className="px-4 py-3 text-gray-400">
                          <input
                            type="date"
                            value={extrairDataYMD(p.data)}
                            onChange={async (e) => {
                              const novaData = e.target.value;
                              if (!novaData) return;
                              const novoIso = formatarParaISO(novaData);
                              const novoHistorico = (ordem.historicoPagamentos || []).map(item =>
                                item.id === p.id ? { ...item, data: novoIso } : item
                              );
                              await atualizarOrdem(ordem.id, {
                                historicoPagamentos: novoHistorico
                              });
                              mostrar('sucesso', 'Data de pagamento atualizada!');
                            }}
                            className="bg-brand-dark-2 border border-brand-dark-5 rounded px-2 py-1 text-xs text-gray-200 outline-none focus:border-brand-blue cursor-pointer"
                            title="Alterar data do pagamento"
                          />
                        </td>
                        <td className="px-4 py-3 font-bold text-white uppercase">
                          <select
                            value={p.metodo}
                            onChange={async (e) => {
                              const novoMetodo = e.target.value as FormaPagamento;
                              const metodoAntigo = p.metodo;
                              if (novoMetodo === metodoAntigo) return;

                              if (novoMetodo === 'Crédito de Cliente' && p.valor > saldoCredito) {
                                mostrar('erro', `Saldo em Haver insuficiente (${formatarMoeda(saldoCredito)} disponível).`);
                                return;
                              }

                              try {
                                const numFormatado = formatarNumeroOS(ordem.numero);
                                const nomesServicos = (ordem.servicos || []).map(s => s.nome).join(', ');

                                if (novoMetodo === 'Crédito de Cliente' && clienteDaOS) {
                                  await adicionarCredito({
                                    clienteId: clienteDaOS.id,
                                    tipo: 'saida',
                                    valor: p.valor,
                                    descricao: `Baixa referente à ${numFormatado}${nomesServicos ? ` — ${nomesServicos}` : ''}`,
                                    origemId: ordem.id,
                                    criadoPorNome: usuario?.nome
                                  });
                                } else if (metodoAntigo === 'Crédito de Cliente' && clienteDaOS) {
                                  await adicionarCredito({
                                    clienteId: clienteDaOS.id,
                                    tipo: 'entrada',
                                    valor: p.valor,
                                    descricao: `Estorno de pagamento ${numFormatado}`,
                                    origemId: ordem.id,
                                    criadoPorNome: usuario?.nome
                                  });
                                }

                                const novoHistorico = (ordem.historicoPagamentos || []).map(item =>
                                  item.id === p.id ? { ...item, metodo: novoMetodo } : item
                                );
                                await atualizarOrdem(ordem.id, {
                                  historicoPagamentos: novoHistorico,
                                  formaPagamento: novoMetodo
                                });
                                await recarregarSaldoEReconciliar();
                                mostrar('sucesso', 'Forma de pagamento atualizada com sucesso!');
                              } catch {
                                mostrar('erro', 'Erro ao alterar forma de pagamento.');
                              }
                            }}
                            className="bg-brand-dark-2 border border-brand-dark-5 rounded px-2 py-1 text-xs font-bold text-white outline-none focus:border-brand-blue"
                          >
                            {FORMAS_PAGAMENTO.filter(f => f !== 'Pendente').map(f => (
                              <option key={f} value={f}>
                                {f === 'Crédito de Cliente' ? 'Crédito de Cliente (Saldo em Haver)' : f}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 font-black text-brand-green text-right">{formatarMoeda(p.valor)}</td>
                        <td className="px-4 py-3 text-right">
                          <button 
                            onClick={async () => {
                              if (window.confirm(`Tem certeza que deseja excluir o pagamento de ${formatarMoeda(p.valor)}?`)) {
                                if (p.metodo === 'Crédito de Cliente' && clienteDaOS) {
                                  if (window.confirm('Este pagamento usou créditos do cliente. Deseja estornar esse valor de volta para a carteira do cliente?')) {
                                    await adicionarCredito({
                                      clienteId: clienteDaOS.id,
                                      tipo: 'entrada',
                                      valor: p.valor,
                                      descricao: `Estorno de pagamento ${formatarNumeroOS(ordem.numero)}`,
                                      origemId: ordem.id,
                                      criadoPorNome: usuario?.nome
                                    });
                                  }
                                }
                                await removerPagamento(ordem.id, p.id);
                                await recarregarSaldoEReconciliar();
                              }
                            }}
                            className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                            title="Remover Pagamento"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-gray-500 italic">Nenhum pagamento registrado.</td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Observações ── */}
      {ordem.observacoes && (
        <div className="card">
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Observações</h3>
          <p className="text-sm text-gray-300 whitespace-pre-wrap">{ordem.observacoes}</p>
        </div>
      )}

      {/* ── Canal de Atendimento ── */}
      {(ordem.canalAtendimento || ordem.observacaoContato) && (
        <div className="card">
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Canal de Atendimento</h3>
          <div className="flex flex-col gap-2">
            {ordem.canalAtendimento && (
              <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold w-fit ${
                ordem.canalAtendimento === 'WhatsApp'   ? 'bg-green-500/20 text-green-300 border border-green-500/30'
              : ordem.canalAtendimento === 'Presencial' ? 'bg-brand-blue/20 text-brand-blue-light border border-brand-blue/30'
              : ordem.canalAtendimento === 'Ligação'    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
              : ordem.canalAtendimento === 'E-mail'     ? 'bg-orange-500/20 text-orange-300 border border-orange-500/30'
              :                                           'bg-brand-metal/20 text-gray-300 border border-brand-metal/30'
              }`}>
                <CanalIcone canal={ordem.canalAtendimento} />
                {ordem.canalAtendimento}
              </div>
            )}
            {ordem.observacaoContato && (
              <p className="text-sm text-gray-300">{ordem.observacaoContato}</p>
            )}
          </div>
        </div>
      )}

      {/* ── Linha do Tempo / Histórico ── */}
      <div className="card border-l-4 border-brand-blue">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-6 flex items-center gap-2">
          <History size={18} className="text-brand-blue-light" />
          Linha do Tempo / Histórico
        </h3>
        
        <div className="space-y-6 relative before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-brand-dark-5">
          {ordem.historicoStatus && ordem.historicoStatus.length > 0 ? (
            [...ordem.historicoStatus].reverse().map((evento, idx) => (
              <div key={evento.id} className="relative pl-8 animate-fade-in" style={{ animationDelay: `${idx * 50}ms` }}>
                <div className={`absolute left-0 top-1.5 w-4.5 h-4.5 rounded-full border-4 border-brand-dark-2 flex items-center justify-center z-10 ${
                  evento.tipo === 'criacao' ? 'bg-brand-blue shadow-[0_0_8px_rgba(0,123,255,0.4)]' :
                  evento.tipo === 'status_os' ? 'bg-brand-green shadow-[0_0_8px_rgba(109,190,69,0.4)]' :
                  evento.tipo === 'pagamento' ? 'bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.4)]' :
                  evento.tipo === 'protocolo' ? 'bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.4)]' :
                  evento.tipo === 'gru' ? 'bg-brand-green shadow-[0_0_8px_rgba(109,190,69,0.4)]' :
                  evento.tipo === 'edicao' ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.4)]' :
                  evento.tipo === 'arquivo_conclusao' ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.4)]' :
                  'bg-brand-metal'
                }`}>
                   <span className="w-1.5 h-1.5 bg-white rounded-full" />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-bold text-white leading-tight">
                      {evento.descricao}
                    </p>
                    <span className="text-[10px] text-gray-500 font-medium whitespace-nowrap bg-brand-dark-4 px-2 py-0.5 rounded flex items-center gap-1.5">
                      <Clock size={10} />
                      {formatarDataHora(evento.data)}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                    <span>Responsável:</span>
                    <span className="text-brand-blue-light/80">{evento.usuario}</span>
                  </div>

                  {(evento.valorAnterior || evento.valorNovo) && (
                    <div className="mt-1 flex items-center gap-2 text-[10px]">
                      <span className="text-gray-500 bg-brand-dark-4 px-1.5 py-0.5 rounded line-through">{evento.valorAnterior}</span>
                      <span className="text-brand-blue-light">→</span>
                      <span className="text-white bg-brand-blue/20 px-1.5 py-0.5 rounded border border-brand-blue/30 font-bold">{evento.valorNovo}</span>
                    </div>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="py-4 text-center">
              <p className="text-sm text-gray-500 italic">Nenhum evento registrado nesta O.S.</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Auditoria e Rastreio ── */}
      <div className="card bg-brand-dark-3/30 border-dashed border-brand-dark-5">
        <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
          <ShieldCheck size={12} className="text-brand-blue-light/50" />
          Informações de Auditoria
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <p className="text-[10px] text-gray-500 font-bold uppercase">Emissão do Documento</p>
            <p className="text-xs text-white uppercase font-bold">{ordem.criadoPorNome || 'Sistema (Antigo)'}</p>
            <p className="text-[10px] text-gray-500">{formatarDataHora(ordem.criadoEm)}</p>
          </div>
          {ordem.status === 'Pago' && (
            <div className="space-y-1">
              <p className="text-[10px] text-gray-500 font-bold uppercase">Conclusão / Baixa</p>
              <p className="text-xs text-brand-green uppercase font-bold">{ordem.concluidoPorNome || 'Automático'}</p>
              <p className="text-[10px] text-gray-500">{formatarDataHora(ordem.atualizadoEm)}</p>
            </div>
          )}
        </div>
      </div>

      <Notificacao {...notif} onFechar={fechar} />
      <DialogConfirmacao
        aberto={confirmandoDelete}
        titulo="Excluir Ordem de Serviço"
        mensagem={`Tem certeza que deseja excluir a ${formatarNumeroOS(ordem.numero)}? Esta ação não pode ser desfeita.`}
        textoBotaoConfirmar="Sim, excluir"
        onConfirmar={handleDeletar}
        onCancelar={() => setConfirmandoDelete(false)}
      />

      <ModalEscolhaWhatsApp 
        aberto={modalWhatsAppAberto}
        onFechar={() => setModalWhatsAppAberto(false)}
        telefone={ordem.contato}
        mensagem={mensagemWhatsApp}
      />

      {modalProtocoloAberto && servicoParaProtocolo && (
        <Modal
          aberto={modalProtocoloAberto}
          onFechar={() => {
            setModalProtocoloAberto(false);
            setServicoParaProtocolo(null);
          }}
          titulo="Inserir Número de Protocolo"
          tamanho="sm"
        >
          <div className="space-y-4">
            <div>
              <label className="label">Serviço</label>
              <p className="text-sm text-gray-300 font-medium">{servicoParaProtocolo.nome}</p>
            </div>
            <div>
              <label className="label">Número de Protocolo</label>
              <input
                type="text"
                className="w-full bg-brand-dark-3 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-3 py-2 text-sm text-gray-200 outline-none transition-colors uppercase"
                placeholder="Digite o número de protocolo"
                value={novoProtocolo}
                onChange={e => setNovoProtocolo(e.target.value)}
                autoFocus
              />
            </div>
            <div className="flex gap-3 w-full pt-4 border-t border-brand-dark-5">
              <button
                onClick={() => {
                  setModalProtocoloAberto(false);
                  setServicoParaProtocolo(null);
                }}
                className="btn-ghost flex-1 py-2 rounded-lg text-xs font-bold uppercase"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarProtocolo}
                className="btn-primary flex-1 py-2 rounded-lg text-xs font-bold uppercase"
              >
                Confirmar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modalConclusaoAberto && servicoConclusao && (
        <Modal
          aberto={modalConclusaoAberto}
          onFechar={() => {
            setModalConclusaoAberto(false);
            setServicoConclusao(null);
          }}
          titulo={`Concluir Serviço: ${servicoConclusao.nome}`}
          tamanho={servicoConclusao.exigeCraf ? 'lg' : 'md'}
        >
          <div className="space-y-4">
            <div>
              <label className="label">Anexar Documento Comprobatório (PDF/Imagem)</label>
              {conclusaoArquivo ? (
                <div className="flex items-center justify-between text-xs bg-brand-dark-3 p-3 rounded-xl border border-brand-dark-5">
                  <span className="text-gray-300 truncate font-semibold">✓ Documento carregado</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => visualizarDocumentoBase64(conclusaoArquivo, 'Documento')}
                      className="text-brand-blue-light hover:underline font-bold"
                    >
                      Visualizar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConclusaoArquivo(null)}
                      className="text-red-400 hover:underline font-bold"
                    >
                      Remover
                    </button>
                  </div>
                </div>
              ) : (
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  onChange={handleConclusaoArquivoChange}
                  className="w-full text-xs text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border file:border-brand-dark-5 file:text-xs file:font-bold file:bg-brand-dark-3 file:text-white hover:file:bg-brand-dark-2 cursor-pointer bg-brand-dark-4 border border-brand-dark-5 p-2 rounded-xl"
                />
              )}
            </div>

            {servicoConclusao.exigeGt && (
              <div className="bg-brand-dark-3 p-4 rounded-xl border border-brand-dark-5 space-y-3">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={salvarNoPerfilCac}
                    onChange={e => setSalvarNoPerfilCac(e.target.checked)}
                    className="checkbox checkbox-primary"
                  />
                  <div>
                    <span className="font-bold text-white text-xs">Registrar como Guia de Tráfego ativa no perfil do CAC</span>
                    <p className="text-[10px] text-gray-500">Isso fará o sistema gerenciar o vencimento desta guia automaticamente.</p>
                  </div>
                </label>

                {salvarNoPerfilCac && (
                  <div className="space-y-3 pt-2 border-t border-brand-dark-5/50 animate-scale-up">
                    <div>
                      <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Armamento da Guia</label>
                      <div className="flex gap-2">
                        <select
                          className="flex-1 min-w-0 bg-brand-dark-4 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-3 py-2 text-xs text-gray-200 outline-none transition-colors"
                          value={armaSelecionadaId}
                          onChange={e => setArmaSelecionadaId(e.target.value)}
                          required={salvarNoPerfilCac}
                        >
                          <option value="">Selecione uma arma...</option>
                          {armasCliente.map(a => (
                            <option key={a.id} value={a.id}>
                              {a.tipo ? `[${a.tipo.toUpperCase()}] ` : ''}{a.fabricante} {a.modelo} ({a.calibre}) - SÉRIE: {a.numeroSerie}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setModalArmaAberto(true)}
                          className="shrink-0 px-3 py-2 bg-brand-blue/20 hover:bg-brand-blue/30 text-brand-blue-light border border-brand-blue/30 rounded-lg text-xs font-bold transition-all whitespace-nowrap"
                        >
                          + Cadastrar
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Tipo da Guia</label>
                        <select
                          className="w-full bg-brand-dark-4 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-2.5 py-1.5 text-xs text-gray-200 outline-none"
                          value={tipoGt}
                          onChange={e => setTipoGt(e.target.value as any)}
                          required={salvarNoPerfilCac}
                        >
                          <option value="Treino">Treino</option>
                          <option value="Caça">Caça</option>
                          <option value="Manutenção">Manutenção</option>
                          <option value="Transferência">Transferência</option>
                          <option value="Outro">Outro</option>
                        </select>
                      </div>
                      <div>
                        <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Data de Vencimento</label>
                        <input
                          type="date"
                          className="input text-xs"
                          value={vencimentoGt}
                          onChange={e => setVencimentoGt(e.target.value)}
                          required={salvarNoPerfilCac}
                        />
                      </div>
                      <div>
                        <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Clube / Destino</label>
                        <input
                          type="text"
                          className="input text-xs uppercase"
                          placeholder="Ex: JATAI-GO"
                          value={destinoGt}
                          onChange={e => setDestinoGt(e.target.value)}
                          required={salvarNoPerfilCac}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {servicoConclusao.exigeCraf && (
              <div className="bg-brand-dark-3 p-4 rounded-xl border border-brand-dark-5 space-y-3">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={salvarNoPerfilCac}
                    onChange={e => setSalvarNoPerfilCac(e.target.checked)}
                    className="checkbox checkbox-primary"
                  />
                  <div>
                    <span className="font-bold text-white text-xs">Registrar/Atualizar CRAF no perfil do cliente</span>
                    <p className="text-[10px] text-gray-500">Salva esta arma e seu documento CRAF diretamente no perfil do cliente.</p>
                  </div>
                </label>

                {salvarNoPerfilCac && (
                  <div className="space-y-3 pt-2 border-t border-brand-dark-5/50 animate-scale-up">
                    {/* Seletor de Modo: Nova Arma ou Arma Existente */}
                    <div className="flex gap-2 p-1 bg-brand-dark-4 rounded-lg border border-brand-dark-5">
                      <button
                        type="button"
                        onClick={() => setModoArmaCraf('nova')}
                        className={`flex-1 py-1.5 px-3 rounded-md text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          modoArmaCraf === 'nova'
                            ? 'bg-brand-blue text-white shadow-sm'
                            : 'text-gray-400 hover:text-gray-200'
                        }`}
                      >
                        ➕ Cadastrar Nova Arma
                      </button>
                      <button
                        type="button"
                        onClick={() => setModoArmaCraf('existente')}
                        className={`flex-1 py-1.5 px-3 rounded-md text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          modoArmaCraf === 'existente'
                            ? 'bg-brand-blue text-white shadow-sm'
                            : 'text-gray-400 hover:text-gray-200'
                        }`}
                      >
                        🔄 Atualizar Arma Já Cadastrada
                      </button>
                    </div>

                    {modoArmaCraf === 'nova' ? (
                      /* Formulário Direto de Cadastro de Nova Arma */
                      <div className="space-y-3 bg-brand-dark-4/70 p-3.5 rounded-xl border border-brand-dark-5">
                        <div className="flex items-center justify-between pb-1 border-b border-brand-dark-5/40">
                          <span className="text-[10px] font-black uppercase tracking-wider text-brand-blue-light flex items-center gap-1.5">
                            ⚔️ Dados da Nova Arma (Será inserida no perfil do cliente)
                          </span>
                          <button
                            type="button"
                            onClick={() => setModalArmaAberto(true)}
                            className="text-[10px] font-bold text-gray-400 hover:text-brand-blue-light underline"
                            title="Abrir modal com foto e recursos avançados"
                          >
                            Abrir cadastro detalhado
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Tipo de Arma *</label>
                            <select
                              className="w-full bg-brand-dark-3 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-2.5 py-2 text-xs text-gray-200 outline-none"
                              value={novaArmaTipo}
                              onChange={e => handleNovaArmaTipoChange(e.target.value)}
                              required={salvarNoPerfilCac && modoArmaCraf === 'nova'}
                            >
                              {tiposArmaLista.map(t => (
                                <option key={t} value={t}>{t}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Acervo</label>
                            <select
                              className="w-full bg-brand-dark-3 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-2.5 py-2 text-xs text-gray-200 outline-none"
                              value={novaArmaAcervo}
                              onChange={e => setNovaArmaAcervo(e.target.value as any)}
                            >
                              <option value="Tiro Desportivo">Tiro Desportivo</option>
                              <option value="Caça">Caça</option>
                              <option value="Coleção">Coleção</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Fabricante *</label>
                            <input
                              type="text"
                              list="datalist-fabricantes-craf"
                              className="input text-xs uppercase"
                              placeholder="Ex: TAURUS, GLOCK, ROSSI..."
                              value={novaArmaFabricante}
                              onChange={e => handleNovaArmaFabricanteChange(e.target.value)}
                              required={salvarNoPerfilCac && modoArmaCraf === 'nova'}
                            />
                            <datalist id="datalist-fabricantes-craf">
                              {fabricantesArmaLista.map(f => (
                                <option key={f} value={f} />
                              ))}
                            </datalist>
                          </div>

                          <div>
                            <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Modelo *</label>
                            <input
                              type="text"
                              list="datalist-modelos-craf"
                              className="input text-xs uppercase"
                              placeholder="Ex: G2C, TS9, PUMA..."
                              value={novaArmaModelo}
                              onChange={e => handleNovaArmaModeloChange(e.target.value)}
                              required={salvarNoPerfilCac && modoArmaCraf === 'nova'}
                            />
                            <datalist id="datalist-modelos-craf">
                              {modelosArmaLista.map(m => (
                                <option key={m} value={m} />
                              ))}
                            </datalist>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Calibre *</label>
                            <input
                              type="text"
                              list="datalist-calibres-craf"
                              className="input text-xs uppercase"
                              placeholder="Ex: 9mm, .357 MAG, .380..."
                              value={novaArmaCalibre}
                              onChange={e => setNovaArmaCalibre(normalizarCalibre(e.target.value))}
                              required={salvarNoPerfilCac && modoArmaCraf === 'nova'}
                            />
                            <datalist id="datalist-calibres-craf">
                              {calibresArmaLista.map(c => (
                                <option key={c} value={c} />
                              ))}
                            </datalist>
                          </div>

                          <div>
                            <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Número de Série *</label>
                            <input
                              type="text"
                              className="input text-xs uppercase"
                              placeholder="Ex: ABC123456"
                              value={novaArmaSerie}
                              onChange={e => setNovaArmaSerie(e.target.value.toUpperCase())}
                              required={salvarNoPerfilCac && modoArmaCraf === 'nova'}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Nº SIGMA / SINARM (Registro CRAF)</label>
                            <input
                              type="text"
                              className="input text-xs uppercase"
                              placeholder="Ex: 12345678"
                              value={novaArmaSigma}
                              onChange={e => setNovaArmaSigma(e.target.value.toUpperCase())}
                            />
                          </div>

                          <div>
                            <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Data de Vencimento do CRAF</label>
                            <input
                              type="date"
                              className="input text-xs"
                              value={vencimentoCraf}
                              onChange={e => setVencimentoCraf(e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Modo Arma Existente (Renovação / Atualização) */
                      <div className="space-y-3 bg-brand-dark-4/70 p-3.5 rounded-xl border border-brand-dark-5">
                        <div>
                          <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Armamento do CRAF *</label>
                          <div className="flex gap-2">
                            <select
                              className="flex-1 min-w-0 bg-brand-dark-4 border border-brand-dark-5 focus:border-brand-blue/50 rounded-lg px-3 py-2 text-xs text-gray-200 outline-none transition-colors"
                              value={armaSelecionadaId}
                              onChange={e => setArmaSelecionadaId(e.target.value)}
                              required={salvarNoPerfilCac && modoArmaCraf === 'existente'}
                            >
                              <option value="">Selecione uma arma...</option>
                              {armasCliente.map(a => (
                                <option key={a.id} value={a.id}>
                                  {a.tipo ? `[${a.tipo.toUpperCase()}] ` : ''}{a.fabricante} {a.modelo} ({a.calibre}) - SÉRIE: {a.numeroSerie}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setModalArmaAberto(true)}
                              className="shrink-0 px-3 py-2 bg-brand-blue/20 hover:bg-brand-blue/30 text-brand-blue-light border border-brand-blue/30 rounded-lg text-xs font-bold transition-all whitespace-nowrap"
                            >
                              + Cadastrar
                            </button>
                          </div>
                          {armasCliente.length === 0 && (
                            <p className="text-[10px] text-amber-400 mt-1">Este cliente ainda não possui armas cadastradas. Alterne para a opção "Cadastrar Nova Arma" acima.</p>
                          )}
                        </div>

                        <div>
                          <label className="label text-[10px] font-bold uppercase tracking-wider text-gray-400">Nova Data de Vencimento do CRAF</label>
                          <input
                            type="date"
                            className="input text-xs"
                            value={vencimentoCraf}
                            onChange={e => setVencimentoCraf(e.target.value)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-3 w-full pt-4 border-t border-brand-dark-5">
              <button
                type="button"
                onClick={() => {
                  setModalConclusaoAberto(false);
                  setServicoConclusao(null);
                }}
                className="btn-ghost flex-1 py-2.5 rounded-lg text-xs font-bold uppercase"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarConclusao}
                disabled={
                  salvandoConclusao ||
                  (salvarNoPerfilCac && (
                    (servicoConclusao.exigeGt && (!vencimentoGt || !destinoGt || !armaSelecionadaId)) ||
                    (servicoConclusao.exigeCraf && (
                      modoArmaCraf === 'nova'
                        ? (!novaArmaFabricante.trim() || !novaArmaModelo.trim() || !novaArmaCalibre.trim() || !novaArmaSerie.trim())
                        : (!armaSelecionadaId)
                    ))
                  ))
                }
                className="btn-primary flex-1 py-2.5 rounded-lg text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                {salvandoConclusao ? 'Processando...' : 'Confirmar Conclusão'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modalArmaAberto && (
        <ModalArma
          onFechar={() => setModalArmaAberto(false)}
          onSalvar={async (armaData) => {
            try {
              if (!clienteDaOS) {
                mostrar('erro', 'Cliente não encontrado para esta ordem de serviço.');
                return;
              }
              const { v4: uuidv4 } = await import('uuid');
              const armaId = armaData.id || uuidv4();
              const novaArmaObj = {
                ...armaData,
                id: armaId,
                tipo: armaData.tipo?.trim(),
                modelo: armaData.modelo?.trim().toUpperCase(),
                calibre: armaData.calibre?.trim().toUpperCase(),
                fabricante: armaData.fabricante?.trim().toUpperCase(),
                numeroSerie: armaData.numeroSerie?.trim().toUpperCase(),
                numeroSigma: armaData.numeroSigma?.trim().toUpperCase(),
                acervo: armaData.acervo,
                vencimentoCraf: armaData.vencimentoCraf,
                crafEmRenovacao: armaData.crafEmRenovacao
              };

              await salvarArma({
                ...novaArmaObj,
                clienteId: clienteDaOS.id
              }, clienteDaOS.empresaId);

              const lista = await buscarArmas(clienteDaOS.id, clienteDaOS.empresaId);
              setArmasCliente(lista);
              setArmaSelecionadaId(armaId);
              setModalArmaAberto(false);
              mostrar('sucesso', 'Armamento cadastrado com sucesso!');
            } catch (err: any) {
              mostrar('erro', 'Erro ao registrar arma: ' + (err.message || 'Verifique os dados informados.'));
            }
          }}
        />
      )}
    </div>
  );
}

function CanalIcone({ canal }: { canal: CanalAtendimento }) {
  switch (canal) {
    case 'WhatsApp':   return <MessageCircle size={14} />;
    case 'Presencial': return <Users size={14} />;
    case 'Ligação':    return <Phone size={14} />;
    case 'E-mail':     return <Mail size={14} />;
    default:           return <HelpCircle size={14} />;
  }
}

function CampoDetalhe({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
      <dt className="text-xs font-semibold text-gray-500 uppercase tracking-wider w-32 flex-shrink-0">{rotulo}</dt>
      <dd className="text-sm text-gray-200 font-medium">{valor || '—'}</dd>
    </div>
  );
}
