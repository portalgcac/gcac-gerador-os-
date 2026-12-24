import jsPDF from 'jspdf';
import { Cliente, CreditoCliente, DadosEmpresa, OrdemDeServico } from '../types';
import { formatarCPF, formatarData, formatarMoeda, formatarNumeroOS } from '../utils/formatters';

const VERDE = '#6DBE45';
const AZUL = '#1B6FBF';
const AMBAR = '#B45309';
const VERMELHO = '#DC2626';
const ESCURO = '#0D0D0D';
const SLATE_HEAD = '#1F2937';
const TEXTO_ESCURO = '#111827';
const CINZA = '#4B5563';
const CINZA_CLARO = '#6B7280';
const BORDA = '#E5E7EB';

export type OrigemCreditoTag = 'permuta' | 'adiantamento' | 'estorno' | 'baixa' | 'geral';

export interface OrigemCreditoParseada {
  tag: OrigemCreditoTag;
  rotulo: string;
  textoLimpo: string;
}

const PREFIXOS_ORIGEM: { prefixo: string; tag: OrigemCreditoTag; rotulo: string }[] = [
  { prefixo: '[PERMUTA]', tag: 'permuta', rotulo: 'Permuta / Troca' },
  { prefixo: '[ADIANTAMENTO]', tag: 'adiantamento', rotulo: 'Adiantamento' },
  { prefixo: '[ESTORNO]', tag: 'estorno', rotulo: 'Estorno / Ajuste' },
];

export function extrairOrigemCredito(descricao: string, tipo: 'entrada' | 'saida'): OrigemCreditoParseada {
  const texto = (descricao || '').trim();
  const upper = texto.toUpperCase();
  for (const item of PREFIXOS_ORIGEM) {
    if (upper.startsWith(item.prefixo)) {
      return {
        tag: item.tag,
        rotulo: item.rotulo,
        textoLimpo: texto.slice(item.prefixo.length).trim(),
      };
    }
  }
  if (tipo === 'saida') {
    return { tag: 'baixa', rotulo: 'Baixa de Saldo', textoLimpo: texto };
  }
  return { tag: 'geral', rotulo: 'Crédito / Entrada', textoLimpo: texto };
}

export function montarDescricaoComOrigem(origem: OrigemCreditoTag, descricaoLimpa: string): string {
  const limpo = descricaoLimpa.trim();
  const encontrado = PREFIXOS_ORIGEM.find(p => p.tag === origem);
  if (!encontrado) return limpo;
  return `${encontrado.prefixo} ${limpo}`;
}

export function calcularSaldoDevedorOS(os: OrdemDeServico): number {
  if (os.status === 'Gratuidade' || os.status === 'Pago') return 0;
  const valorLiquido = Math.max(0, (Number(os.valor) || 0) - (Number(os.desconto) || 0));
  const valorPago = Number(os.valorPago) || 0;
  return Math.max(0, Number((valorLiquido - valorPago).toFixed(2)));
}

export interface DadosExtratoHaver {
  cliente: Cliente;
  creditos: CreditoCliente[];
  ordensEmAberto: OrdemDeServico[];
  dadosEmpresa?: DadosEmpresa;
  empresaId?: string;
  usuarioEmail?: string;
  tipoConta?: string;
}

export function gerarTextoWhatsAppExtratoHaver(dados: DadosExtratoHaver): string {
  const { cliente, creditos, ordensEmAberto, dadosEmpresa } = dados;
  const nomeEmpresa = dadosEmpresa?.razaoSocialFantasia || dadosEmpresa?.nome || 'GCAC Despachante Bélico';
  const totalEntradas = creditos.filter(c => c.tipo === 'entrada').reduce((acc, c) => acc + c.valor, 0);
  const totalSaidas = creditos.filter(c => c.tipo === 'saida').reduce((acc, c) => acc + c.valor, 0);
  const saldoHaver = Number((totalEntradas - totalSaidas).toFixed(2));
  const totalAberto = Number(
    ordensEmAberto.reduce((acc, os) => acc + calcularSaldoDevedorOS(os), 0).toFixed(2)
  );
  const posicaoLiquida = Number((saldoHaver - totalAberto).toFixed(2));
  const hoje = new Date().toLocaleDateString('pt-BR');

  const linhas: string[] = [];
  linhas.push(`*EXTRATO DE ACERTO / SALDO HAVER*`);
  linhas.push(`${nomeEmpresa} — ${hoje}`);
  linhas.push(`Cliente: *${cliente.nome}*`);
  linhas.push('');

  linhas.push(`*1. SALDO EM HAVER (CRÉDITOS)*`);
  linhas.push(`• Total creditado: ${formatarMoeda(totalEntradas)}`);
  linhas.push(`• Já abatido anteriormente: -${formatarMoeda(totalSaidas)}`);
  linhas.push(`• *Saldo disponível em Haver:* *${formatarMoeda(saldoHaver)}*`);

  if (creditos.length > 0) {
    linhas.push('');
    linhas.push(`_Histórico de lançamentos:_`);
    const ordenados = [...creditos].sort(
      (a, b) => new Date(a.criadoEm).getTime() - new Date(b.criadoEm).getTime()
    );
    for (const c of ordenados) {
      const dataStr = formatarData(c.criadoEm);
      const { rotulo, textoLimpo } = extrairOrigemCredito(c.descricao, c.tipo);
      const sinal = c.tipo === 'entrada' ? '+' : '-';
      const tagTxt = c.tipo === 'entrada' && rotulo !== 'Crédito / Entrada' ? `[${rotulo}] ` : '';
      linhas.push(`  ${dataStr}: ${sinal}${formatarMoeda(c.valor)} — ${tagTxt}${textoLimpo}`);
    }
  }

  linhas.push('');
  linhas.push(`*2. ORDENS DE SERVIÇO EM ABERTO*`);
  if (ordensEmAberto.length === 0) {
    linhas.push(`• Nenhuma O.S. pendente de pagamento.`);
  } else {
    for (const os of ordensEmAberto) {
      const saldoOS = calcularSaldoDevedorOS(os);
      const servs = (os.servicos || []).map(s => s.nome).join(', ');
      const infoParcial = (os.valorPago || 0) > 0 ? ` (já pago ${formatarMoeda(os.valorPago)})` : '';
      linhas.push(`• *${formatarNumeroOS(os.numero)}* — ${formatarMoeda(saldoOS)}${infoParcial}${servs ? ` • ${servs}` : ''}`);
    }
    linhas.push(`• *Total em aberto:* *${formatarMoeda(totalAberto)}*`);
  }

  linhas.push('');
  linhas.push(`*3. RESUMO DO ACERTO (ENCONTRO DE CONTAS)*`);
  if (posicaoLiquida < 0) {
    linhas.push(`• Total O.S. em aberto: ${formatarMoeda(totalAberto)}`);
    if (saldoHaver > 0) {
      linhas.push(`• Abatimento do Saldo Haver: -${formatarMoeda(saldoHaver)}`);
    }
    linhas.push(`• *SALDO PENDENTE A PAGAR: ${formatarMoeda(Math.abs(posicaoLiquida))}*`);
  } else if (posicaoLiquida > 0) {
    linhas.push(`• Saldo Haver disponível: ${formatarMoeda(saldoHaver)}`);
    if (totalAberto > 0) {
      linhas.push(`• Total O.S. em aberto: -${formatarMoeda(totalAberto)}`);
    }
    linhas.push(`• *SALDO FAVORÁVEL AO CLIENTE: ${formatarMoeda(posicaoLiquida)}*`);
  } else {
    linhas.push(`• *CONTAS ZERADAS / QUITADAS (R$ 0,00)*`);
  }

  return linhas.join('\n');
}

async function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function carregarImagemComoDataUrl(url: string): Promise<string> {
  if (!url) return '';
  if (url.startsWith('data:image/')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return '';
    const blob = await res.blob();
    return await blobParaBase64(blob);
  } catch {
    return '';
  }
}

function detectarFormatoImagem(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

function limparNomeArquivo(texto: string): string {
  return (texto || 'CLIENTE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase() || 'CLIENTE';
}

export async function gerarPdfExtratoHaverBlob(dados: DadosExtratoHaver): Promise<Blob> {
  const { cliente, creditos, ordensEmAberto } = dados;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const margem = 12;
  const larguraUtil = largura - margem * 2;

  let dadosEmpresa = dados.dadosEmpresa;
  let empresaId = dados.empresaId;
  let usuarioEmail = dados.usuarioEmail;
  let tipoConta = dados.tipoConta;

  if (!dadosEmpresa) {
    try {
      const raw = localStorage.getItem('gcac_usuario');
      if (raw) {
        const u = JSON.parse(raw);
        dadosEmpresa = u.dadosEmpresa;
        empresaId = empresaId || u.empresaId;
        usuarioEmail = usuarioEmail || u.email;
        tipoConta = tipoConta || u.tipoConta;
      }
    } catch {
      // fallback silencioso
    }
  }

  const ehEmpresaPrincipal =
    (empresaId === '00000000-0000-0000-0000-000000000001' ||
      usuarioEmail === 'gui.gomesassis@gmail.com') &&
    tipoConta !== 'cac_individual';

  const nomeEmpresa =
    dadosEmpresa?.razaoSocialFantasia ||
    dadosEmpresa?.nome ||
    (ehEmpresaPrincipal ? 'GCAC Despachante Bélico' : 'Extrato de Conta Corrente');
  const telefone = dadosEmpresa?.contatoTelefone || (ehEmpresaPrincipal ? '(64) 9.9995-9865' : '');
  const cnpj = dadosEmpresa?.cnpj || '';

  let logoBase64 = '';
  if (dadosEmpresa?.logoUrl) {
    logoBase64 = await carregarImagemComoDataUrl(dadosEmpresa.logoUrl);
  }
  if (!logoBase64) {
    logoBase64 = await carregarImagemComoDataUrl(
      ehEmpresaPrincipal ? '/logo_oficial_documentos.png' : '/LOGO PORTAL G CAC 2 SEM FRASE.png'
    );
  }

  const agora = new Date();
  const dataBr = agora.toLocaleDateString('pt-BR');
  const dataHoraBr = agora.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const totalEntradas = creditos.filter(c => c.tipo === 'entrada').reduce((acc, c) => acc + c.valor, 0);
  const totalSaidas = creditos.filter(c => c.tipo === 'saida').reduce((acc, c) => acc + c.valor, 0);
  const saldoHaver = Number((totalEntradas - totalSaidas).toFixed(2));
  const totalAberto = Number(
    ordensEmAberto.reduce((acc, os) => acc + calcularSaldoDevedorOS(os), 0).toFixed(2)
  );
  const posicaoLiquida = Number((saldoHaver - totalAberto).toFixed(2));

  const desenharCabecalho = () => {
    doc.setFillColor(ESCURO);
    doc.rect(0, 0, largura, 28, 'F');
    doc.setFillColor(VERDE);
    doc.rect(0, 28, largura, 1.2, 'F');

    let xDados = margem;
    if (logoBase64) {
      try {
        doc.addImage(logoBase64, detectarFormatoImagem(logoBase64), 7, 3, 22, 22);
        xDados = 33;
      } catch {
        xDados = margem;
      }
    }

    doc.setTextColor('#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(nomeEmpresa.toUpperCase(), xDados, 11);

    doc.setTextColor('#D1D5DB');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const sub = [cnpj ? `CNPJ: ${cnpj}` : '', telefone].filter(Boolean).join('  •  ');
    if (sub) doc.text(sub, xDados, 16.2);

    const badgeW = 58;
    const badgeX = largura - margem - badgeW;
    doc.setFillColor(VERDE);
    doc.roundedRect(badgeX, 6, badgeW, 7, 1.5, 1.5, 'F');
    doc.setTextColor('#0D0D0D');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text('EXTRATO DE ACERTO', badgeX + badgeW / 2, 10.6, { align: 'center' });

    doc.setTextColor('#9CA3AF');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.text(`Emitido em ${dataBr}`, largura - margem, 18.5, { align: 'right' });
  };

  const desenharCabecalhoContinuacao = (): number => {
    doc.setFillColor(ESCURO);
    doc.rect(0, 0, largura, 14, 'F');
    doc.setFillColor(VERDE);
    doc.rect(0, 14, largura, 0.9, 'F');
    doc.setTextColor('#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(`${nomeEmpresa.toUpperCase()} — EXTRATO DE ACERTO`, margem, 9.2);
    doc.setTextColor('#D1D5DB');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text(`${cliente.nome} • ${dataBr}`, largura - margem, 9.2, { align: 'right' });
    return 19;
  };

  desenharCabecalho();

  const limiteInferior = altura - 20;
  let y = 34;

  // Bloco Cliente
  doc.setFillColor('#F3F4F6');
  doc.setDrawColor(BORDA);
  doc.setLineWidth(0.25);
  doc.roundedRect(margem, y, larguraUtil, 14, 1.5, 1.5, 'FD');
  doc.setFillColor(AZUL);
  doc.rect(margem, y + 0.8, 1.4, 12.4, 'F');

  doc.setTextColor(CINZA_CLARO);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('CLIENTE', margem + 4.5, y + 4.8);

  doc.setTextColor(TEXTO_ESCURO);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text((cliente.nome || '').toUpperCase(), margem + 4.5, y + 10.2);

  const infoDir = [
    cliente.cpf ? `CPF: ${formatarCPF(cliente.cpf)}` : '',
    cliente.contato ? `Tel: ${cliente.contato}` : '',
  ]
    .filter(Boolean)
    .join('   •   ');
  if (infoDir) {
    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(infoDir, largura - margem - 3.5, y + 10.2, { align: 'right' });
  }

  y += 18;

  // 3 Cards de Resumo (Haver | O.S. em Aberto | Posição Líquida)
  const gapCard = 4;
  const cardW = (larguraUtil - gapCard * 2) / 3;
  const cardH = 19;

  const desenharCard = (
    x: number,
    titulo: string,
    valorTexto: string,
    subtitulo: string,
    corValor: string,
    corBorda: string
  ) => {
    doc.setFillColor('#FFFFFF');
    doc.setDrawColor(corBorda);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, cardW, cardH, 1.8, 1.8, 'FD');

    doc.setTextColor(CINZA_CLARO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(titulo, x + 3.5, y + 5.2);

    doc.setTextColor(corValor);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(valorTexto, x + 3.5, y + 12.2);

    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(subtitulo, x + 3.5, y + 16.5);
  };

  desenharCard(
    margem,
    'SALDO DISPONÍVEL EM HAVER',
    formatarMoeda(saldoHaver),
    `Créditos: +${formatarMoeda(totalEntradas)} | Baixas: -${formatarMoeda(totalSaidas)}`,
    saldoHaver > 0 ? '#15803D' : TEXTO_ESCURO,
    BORDA
  );

  desenharCard(
    margem + cardW + gapCard,
    `O.S. EM ABERTO (${ordensEmAberto.length})`,
    formatarMoeda(totalAberto),
    ordensEmAberto.length === 0 ? 'Nenhuma pendência aberta' : 'Total pendente nas O.S.',
    totalAberto > 0 ? AMBAR : CINZA,
    BORDA
  );

  const tituloLiquido =
    posicaoLiquida < 0
      ? 'SALDO PENDENTE (A RECEBER)'
      : posicaoLiquida > 0
      ? 'SALDO A FAVOR DO CLIENTE'
      : 'POSIÇÃO LÍQUIDA';
  const valorLiquidoTxt =
    posicaoLiquida === 0 ? 'R$ 0,00 (Quitado)' : formatarMoeda(Math.abs(posicaoLiquida));
  const subLiquido =
    posicaoLiquida < 0
      ? 'Após abater o Saldo em Haver'
      : posicaoLiquida > 0
      ? 'Crédito livre após abater O.S.'
      : 'Contas equilibradas';
  const corLiquido = posicaoLiquida < 0 ? VERMELHO : posicaoLiquida > 0 ? '#15803D' : AZUL;

  desenharCard(
    margem + (cardW + gapCard) * 2,
    tituloLiquido,
    valorLiquidoTxt,
    subLiquido,
    corLiquido,
    corLiquido
  );

  y += cardH + 7;

  // Seção 1: O.S. em Aberto
  doc.setFillColor(SLATE_HEAD);
  doc.roundedRect(margem, y, larguraUtil, 7.5, 1.2, 1.2, 'F');
  doc.setTextColor('#FFFFFF');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`ORDENS DE SERVIÇO EM ABERTO (${ordensEmAberto.length})`, margem + 3.5, y + 5);
  doc.text('SALDO PENDENTE', largura - margem - 3.5, y + 5, { align: 'right' });
  y += 7.5;

  if (ordensEmAberto.length === 0) {
    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.text('Nenhuma Ordem de Serviço pendente de pagamento.', margem + 3.5, y + 6);
    y += 10;
  } else {
    for (let idx = 0; idx < ordensEmAberto.length; idx++) {
      const os = ordensEmAberto[idx];
      const saldoOS = calcularSaldoDevedorOS(os);
      const valorLiq = Math.max(0, (Number(os.valor) || 0) - (Number(os.desconto) || 0));
      const servs = (os.servicos || []).map(s => s.nome).join(', ') || 'Serviço';
      const descLinha = `${formatarNumeroOS(os.numero)} (${formatarData(os.criadoEm)}) — ${servs}`;
      const subLinha =
        (os.valorPago || 0) > 0
          ? `Valor: ${formatarMoeda(valorLiq)}  •  Já pago: ${formatarMoeda(os.valorPago)}  •  Status: ${os.status}`
          : `Valor: ${formatarMoeda(valorLiq)}  •  Status: ${os.status}`;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      const linhasDesc = doc.splitTextToSize(descLinha, larguraUtil - 38);
      const altLinha = Math.max(10.5, linhasDesc.length * 3.8 + 6.5);

      if (y + altLinha > limiteInferior) {
        doc.addPage();
        y = desenharCabecalhoContinuacao();
      }

      if (idx % 2 === 1) {
        doc.setFillColor('#F9FAFB');
        doc.rect(margem, y, larguraUtil, altLinha, 'F');
      }
      doc.setDrawColor(BORDA);
      doc.setLineWidth(0.2);
      doc.line(margem, y + altLinha, largura - margem, y + altLinha);

      doc.setTextColor(TEXTO_ESCURO);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text(linhasDesc, margem + 3.5, y + 4.8);

      doc.setTextColor(CINZA_CLARO);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.text(subLinha, margem + 3.5, y + 4.8 + linhasDesc.length * 3.8 + 0.8);

      doc.setTextColor(AMBAR);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.text(formatarMoeda(saldoOS), largura - margem - 3.5, y + 5.5, { align: 'right' });

      y += altLinha;
    }
  }

  y += 6;

  // Seção 2: Histórico de Movimentações do Saldo Haver
  if (y + 18 > limiteInferior) {
    doc.addPage();
    y = desenharCabecalhoContinuacao();
  }

  doc.setFillColor(SLATE_HEAD);
  doc.roundedRect(margem, y, larguraUtil, 7.5, 1.2, 1.2, 'F');
  doc.setTextColor('#FFFFFF');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('HISTÓRICO DO SALDO EM HAVER', margem + 3.5, y + 5);
  doc.text('VALOR', largura - margem - 32, y + 5, { align: 'right' });
  doc.text('SALDO APÓS', largura - margem - 3.5, y + 5, { align: 'right' });
  y += 7.5;

  const cronologicos = [...creditos].sort(
    (a, b) => new Date(a.criadoEm).getTime() - new Date(b.criadoEm).getTime()
  );

  if (cronologicos.length === 0) {
    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.text('Nenhuma movimentação registrada no Saldo em Haver.', margem + 3.5, y + 6);
    y += 10;
  } else {
    let acumulado = 0;
    for (let idx = 0; idx < cronologicos.length; idx++) {
      const c = cronologicos[idx];
      acumulado += c.tipo === 'entrada' ? c.valor : -c.valor;
      const { rotulo, textoLimpo } = extrairOrigemCredito(c.descricao, c.tipo);
      const dataStr = formatarData(c.criadoEm);
      const titulo = `${dataStr}  •  ${rotulo.toUpperCase()}`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const linhasTexto = doc.splitTextToSize(textoLimpo || '-', larguraUtil - 58);
      const altLinha = Math.max(11, linhasTexto.length * 3.7 + 6.5);

      if (y + altLinha > limiteInferior) {
        doc.addPage();
        y = desenharCabecalhoContinuacao();
      }

      if (idx % 2 === 1) {
        doc.setFillColor('#F9FAFB');
        doc.rect(margem, y, larguraUtil, altLinha, 'F');
      }
      doc.setDrawColor(BORDA);
      doc.setLineWidth(0.2);
      doc.line(margem, y + altLinha, largura - margem, y + altLinha);

      doc.setTextColor(c.tipo === 'entrada' ? '#15803D' : VERMELHO);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.text(titulo, margem + 3.5, y + 4.4);

      doc.setTextColor(TEXTO_ESCURO);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(linhasTexto, margem + 3.5, y + 8.3);

      doc.setTextColor(c.tipo === 'entrada' ? '#15803D' : VERMELHO);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(
        `${c.tipo === 'entrada' ? '+' : '-'}${formatarMoeda(c.valor)}`,
        largura - margem - 32,
        y + 6.5,
        { align: 'right' }
      );

      doc.setTextColor(TEXTO_ESCURO);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.3);
      doc.text(formatarMoeda(acumulado), largura - margem - 3.5, y + 6.5, { align: 'right' });

      y += altLinha;
    }
  }

  // Rodapé em todas as páginas
  const totalPaginas = doc.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);
    doc.setFillColor(ESCURO);
    doc.rect(0, altura - 11, largura, 11, 'F');
    doc.setTextColor('#D1D5DB');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(`${nomeEmpresa} — Extrato de Conta Corrente / Saldo Haver`, largura / 2, altura - 6.3, {
      align: 'center',
    });
    doc.setTextColor('#9CA3AF');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    const pag = totalPaginas > 1 ? `  |  Página ${i}/${totalPaginas}` : '';
    doc.text(`Emitido em ${dataHoraBr}${pag}`, largura / 2, altura - 2.8, { align: 'center' });
  }

  return doc.output('blob');
}

export async function baixarPdfExtratoHaver(dados: DadosExtratoHaver): Promise<void> {
  const blob = await gerarPdfExtratoHaverBlob(dados);
  const url = URL.createObjectURL(blob);
  const nomeCli = limparNomeArquivo(dados.cliente.nome);
  const hojeIso = new Date().toISOString().slice(0, 10);

  const link = document.createElement('a');
  link.href = url;
  link.download = `EXTRATO_ACERTO_${nomeCli}_${hojeIso}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
