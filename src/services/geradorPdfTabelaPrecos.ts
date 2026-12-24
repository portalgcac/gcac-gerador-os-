import jsPDF from 'jspdf';
import { DadosEmpresa, ServicoConfig } from '../types';
import { formatarMoeda } from '../utils/formatters';
import { isLaudoExame, obterRotuloCategoria } from '../utils/categoriaHelper';
import { calcularDescontoPercentual, formatarPercentualDesconto } from '../utils/precificacaoHelper';

const VERDE = '#6DBE45';
const AZUL = '#1B6FBF';
const AMBAR = '#B45309';
const ESCURO = '#0D0D0D';
const SLATE_HEAD = '#1F2937';
const TEXTO_ESCURO = '#111827';
const CINZA = '#4B5563';
const CINZA_CLARO = '#6B7280';
const BORDA = '#E5E7EB';

export interface OpcoesPdfTabelaPrecos {
  dadosEmpresa?: DadosEmpresa;
  empresaId?: string;
  usuarioEmail?: string;
  tipoConta?: string;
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
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  if (dataUrl.startsWith('data:image/webp')) {
    return 'WEBP';
  }
  return 'PNG';
}

function limparNomeArquivo(texto: string): string {
  return (texto || 'EMPRESA')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase() || 'EMPRESA';
}

export async function gerarPdfTabelaPrecosBlob(
  servicos: ServicoConfig[],
  opcoes?: OpcoesPdfTabelaPrecos
): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const margem = 12;
  const larguraUtil = largura - margem * 2;

  // Resolver dados da empresa (prioriza props atuais, com fallback no localStorage)
  let dadosEmpresa = opcoes?.dadosEmpresa;
  let empresaId = opcoes?.empresaId;
  let usuarioEmail = opcoes?.usuarioEmail;
  let tipoConta = opcoes?.tipoConta;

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
    (ehEmpresaPrincipal ? 'GCAC Despachante Bélico' : 'Tabela de Serviços');
  const responsavel =
    dadosEmpresa?.responsavelNome ||
    (ehEmpresaPrincipal ? 'Guilherme Gomes' : '');
  const cnpj = dadosEmpresa?.cnpj || '';
  const telefone =
    dadosEmpresa?.contatoTelefone ||
    (ehEmpresaPrincipal ? '(64) 9.9995-9865' : '');
  const endereco =
    dadosEmpresa?.endereco ||
    (ehEmpresaPrincipal
      ? 'Av. Goias, n 1802, Sala 04 - Bairro Santa Maria - Jatai-GO'
      : '');
  const clubeParceiro = dadosEmpresa?.clubeParceiroPadrao?.trim() || '';
  const categoriasConfig = dadosEmpresa?.categoriasServico || [];

  // Carregar logotipo
  let logoBase64 = '';
  if (dadosEmpresa?.logoUrl) {
    logoBase64 = await carregarImagemComoDataUrl(dadosEmpresa.logoUrl);
  }
  if (!logoBase64) {
    logoBase64 = await carregarImagemComoDataUrl(
      ehEmpresaPrincipal ? '/logo_oficial_documentos.png' : '/LOGO PORTAL G CAC 2 SEM FRASE.png'
    );
  }
  if (!logoBase64) {
    logoBase64 = await carregarImagemComoDataUrl('/LOGO PORTAL G CAC 2 SEM FRASE.png');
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

  // Organizar serviços por categoria (Honorários/Serviços primeiro, depois demais, depois Laudos)
  const gruposMap = new Map<string, ServicoConfig[]>();
  const ordenados = [...servicos].sort((a, b) =>
    (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' })
  );

  for (const s of ordenados) {
    const catChave = (s.categoria || 'Honorário').trim() || 'Honorário';
    const lista = gruposMap.get(catChave) || [];
    lista.push(s);
    gruposMap.set(catChave, lista);
  }

  const grupos = Array.from(gruposMap.entries()).sort(([catA], [catB]) => {
    const laudoA = isLaudoExame(catA, categoriasConfig) ? 1 : 0;
    const laudoB = isLaudoExame(catB, categoriasConfig) ? 1 : 0;
    if (laudoA !== laudoB) return laudoA - laudoB;
    const honA = catA.toUpperCase().startsWith('HONOR') ? 0 : 1;
    const honB = catB.toUpperCase().startsWith('HONOR') ? 0 : 1;
    if (honA !== honB) return honA - honB;
    return catA.localeCompare(catB, 'pt-BR', { sensitivity: 'base' });
  });

  const exibirSubtituloCategoria = grupos.length > 1;

  // Posições das colunas da tabela
  const xNum = margem + 2.5;
  const xServico = margem + 10.5;
  const xTaxaPFRight = largura - margem - 2.5;
  const xFiliadoRight = xTaxaPFRight - 26.5;
  const xDescontoRight = xFiliadoRight - 27;
  const xNaoFiliadoRight = xDescontoRight - 17.5;
  const larguraColServico = xNaoFiliadoRight - 24 - xServico;

  const desenharCabecalhoPrincipal = (): number => {
    // Barra superior escura
    doc.setFillColor(ESCURO);
    doc.rect(0, 0, largura, 34, 'F');

    // Faixa verde de destaque na base do cabeçalho
    doc.setFillColor(VERDE);
    doc.rect(0, 34, largura, 1.3, 'F');

    // Logo
    let xDados = margem;
    if (logoBase64) {
      try {
        doc.addImage(logoBase64, detectarFormatoImagem(logoBase64), 7, 3, 27, 28);
        xDados = 38;
      } catch {
        xDados = margem;
      }
    }

    // Bloco direito (Título do documento)
    const badgeW = 54;
    const badgeX = largura - margem - badgeW;
    const larguraInfoEmpresa = Math.max(60, badgeX - xDados - 4);

    // Dados da empresa
    doc.setTextColor('#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const linhasEmpresa = doc.splitTextToSize(nomeEmpresa.toUpperCase(), larguraInfoEmpresa);
    doc.text(linhasEmpresa[0] || nomeEmpresa.toUpperCase(), xDados, 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor('#D1D5DB');
    let yInfo = 14.5;

    const linhaRespCnpj = [responsavel, cnpj ? `CNPJ: ${cnpj}` : ''].filter(Boolean).join('  •  ');
    if (linhaRespCnpj) {
      doc.text(doc.splitTextToSize(linhaRespCnpj, larguraInfoEmpresa)[0], xDados, yInfo);
      yInfo += 4.2;
    }
    if (telefone) {
      doc.text(telefone, xDados, yInfo);
      yInfo += 4.2;
    }
    if (endereco) {
      const linhasEnd = doc.splitTextToSize(endereco, larguraInfoEmpresa);
      doc.text(linhasEnd.slice(0, 2), xDados, yInfo);
    }

    // Badge TABELA DE PREÇOS à direita
    doc.setFillColor(VERDE);
    doc.roundedRect(badgeX, 6.5, badgeW, 7.5, 1.5, 1.5, 'F');
    doc.setTextColor('#0D0D0D');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('TABELA DE PREÇOS', badgeX + badgeW / 2, 11.4, { align: 'center' });

    doc.setTextColor('#E5E7EB');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(
      `${servicos.length} ${servicos.length === 1 ? 'SERVIÇO' : 'SERVIÇOS'}`,
      largura - margem,
      19.5,
      { align: 'right' }
    );

    doc.setTextColor('#9CA3AF');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Atualizada em: ${dataBr}`, largura - margem, 24.5, { align: 'right' });

    // Barra informativa logo abaixo do cabeçalho
    let yAtual = 39;
    const textoInfo = clubeParceiro
      ? `Valores de referência com Preço Base, desconto percentual para Filiados (${clubeParceiro}) e Taxa PF correspondente. Valores em Reais (R$).`
      : 'Valores de referência com Preço Base, desconto percentual para Filiados e Taxa PF correspondente. Valores em Reais (R$).';

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const linhasInfo = doc.splitTextToSize(textoInfo, larguraUtil - 8);
    const alturaInfo = Math.max(8, linhasInfo.length * 3.8 + 3.6);

    doc.setFillColor('#F3F4F6');
    doc.setDrawColor(BORDA);
    doc.setLineWidth(0.25);
    doc.roundedRect(margem, yAtual, larguraUtil, alturaInfo, 1.5, 1.5, 'FD');

    doc.setFillColor(AZUL);
    doc.rect(margem, yAtual + 0.8, 1.4, alturaInfo - 1.6, 'F');

    doc.setTextColor(CINZA);
    doc.text(linhasInfo, margem + 4.5, yAtual + 4.8);

    return yAtual + alturaInfo + 4;
  };

  const desenharCabecalhoContinuacao = (): number => {
    doc.setFillColor(ESCURO);
    doc.rect(0, 0, largura, 16, 'F');
    doc.setFillColor(VERDE);
    doc.rect(0, 16, largura, 1, 'F');

    doc.setTextColor('#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(nomeEmpresa.toUpperCase(), margem, 10.5);

    doc.setTextColor('#D1D5DB');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`TABELA DE PREÇOS  •  ${dataBr}`, largura - margem, 10.5, { align: 'right' });

    return 21;
  };

  const desenharCabecalhoTabela = (yPos: number): number => {
    doc.setFillColor(SLATE_HEAD);
    doc.roundedRect(margem, yPos, larguraUtil, 8.5, 1.2, 1.2, 'F');

    doc.setTextColor('#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('#', xNum, yPos + 5.6);
    doc.text('SERVIÇO', xServico, yPos + 5.6);
    doc.text('NÃO FILIADO', xNaoFiliadoRight, yPos + 5.6, { align: 'right' });

    // Destaque sutil na coluna Desconto (%)
    doc.setTextColor('#86EFAC');
    doc.text('DESC.', xDescontoRight, yPos + 5.6, { align: 'right' });

    // Destaque sutil na coluna Filiado
    doc.setTextColor('#93C5FD');
    doc.text('FILIADO', xFiliadoRight, yPos + 5.6, { align: 'right' });

    // Destaque sutil na coluna Taxa PF
    doc.setTextColor('#FCD34D');
    doc.text('TAXA PF', xTaxaPFRight, yPos + 5.6, { align: 'right' });

    return yPos + 8.5;
  };

  const limiteInferior = altura - 22;
  let y = desenharCabecalhoPrincipal();
  y = desenharCabecalhoTabela(y);

  let indiceGlobal = 0;

  if (servicos.length === 0) {
    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.text('Nenhum serviço cadastrado na tabela de preços.', margem + 4, y + 8);
    y += 14;
  } else {
    for (const [categoriaNome, itensCategoria] of grupos) {
      if (exibirSubtituloCategoria) {
        const alturaCat = 7.5;
        if (y + alturaCat + 10 > limiteInferior) {
          doc.addPage();
          y = desenharCabecalhoContinuacao();
          y = desenharCabecalhoTabela(y);
        }

        doc.setFillColor('#EEF2F7');
        doc.setDrawColor(BORDA);
        doc.setLineWidth(0.2);
        doc.rect(margem, y, larguraUtil, alturaCat, 'FD');

        doc.setFillColor(VERDE);
        doc.rect(margem, y, 2, alturaCat, 'F');

        doc.setTextColor('#1F2937');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.text(obterRotuloCategoria(categoriaNome), margem + 4.5, y + 5);

        y += alturaCat;
      }

      for (const servico of itensCategoria) {
        indiceGlobal += 1;
        const nomeLimpo = (servico.nome || 'SERVIÇO SEM NOME').trim().toUpperCase();
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        const linhasNome = doc.splitTextToSize(nomeLimpo, larguraColServico);
        const alturaLinha = Math.max(8.8, linhasNome.length * 4 + 4.4);

        if (y + alturaLinha > limiteInferior) {
          doc.addPage();
          y = desenharCabecalhoContinuacao();
          y = desenharCabecalhoTabela(y);
        }

        // Fundo zebrado suave
        if (indiceGlobal % 2 === 0) {
          doc.setFillColor('#F9FAFB');
          doc.rect(margem, y, larguraUtil, alturaLinha, 'F');
        }

        // Borda inferior da linha
        doc.setDrawColor(BORDA);
        doc.setLineWidth(0.2);
        doc.line(margem, y + alturaLinha, largura - margem, y + alturaLinha);

        // Índice
        const yTextoBase = y + 5.6;
        doc.setTextColor(CINZA_CLARO);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(String(indiceGlobal).padStart(2, '0'), xNum, yTextoBase);

        // Nome do serviço
        doc.setTextColor(TEXTO_ESCURO);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text(linhasNome, xServico, yTextoBase);

        // Valor Não Filiado (Preço Base), Desconto (%), Filiado e Taxa PF
        const valorNaoFiliado = Number(servico.valorPadrao) || 0;
        const valorFiliadoEfetivo =
          servico.valorFiliado !== undefined &&
          servico.valorFiliado !== null &&
          Number(servico.valorFiliado) > 0
            ? Number(servico.valorFiliado)
            : valorNaoFiliado;
        const pctDesconto = calcularDescontoPercentual(valorNaoFiliado, valorFiliadoEfetivo);
        const valorTaxaPF = Number(servico.taxaPF) || 0;

        doc.setTextColor(TEXTO_ESCURO);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.text(formatarMoeda(valorNaoFiliado), xNaoFiliadoRight, yTextoBase, { align: 'right' });

        // Percentual de desconto para filiado
        doc.setTextColor(pctDesconto > 0 ? '#15803D' : CINZA_CLARO);
        doc.setFont('helvetica', pctDesconto > 0 ? 'bold' : 'normal');
        doc.setFontSize(8);
        doc.text(
          pctDesconto > 0 ? `-${formatarPercentualDesconto(pctDesconto)}` : '—',
          xDescontoRight,
          yTextoBase,
          { align: 'right' }
        );

        // Valor Filiado (destaque azul)
        doc.setTextColor(AZUL);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.text(formatarMoeda(valorFiliadoEfetivo), xFiliadoRight, yTextoBase, { align: 'right' });

        // Valor Taxa PF (destaque âmbar quando > 0, discreto quando 0)
        doc.setTextColor(valorTaxaPF > 0 ? AMBAR : CINZA_CLARO);
        doc.setFont('helvetica', valorTaxaPF > 0 ? 'bold' : 'normal');
        doc.setFontSize(8.2);
        doc.text(formatarMoeda(valorTaxaPF), xTaxaPFRight, yTextoBase, { align: 'right' });

        y += alturaLinha;
      }
    }
  }

  // Nota final de rodapé do conteúdo
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  const linhasNota = doc.splitTextToSize(
    '* Valores sujeitos a alteração sem aviso prévio. Consulte condições de pagamento e documentos necessários junto ao atendimento.',
    larguraUtil - 7
  );
  const alturaNota = Math.max(8, linhasNota.length * 3.6 + (telefone ? 7.5 : 4.2));

  if (y + alturaNota > limiteInferior) {
    doc.addPage();
    y = desenharCabecalhoContinuacao();
  }

  doc.setFillColor('#F9FAFB');
  doc.setDrawColor(BORDA);
  doc.setLineWidth(0.25);
  doc.roundedRect(margem, y, larguraUtil, alturaNota, 1.5, 1.5, 'FD');

  doc.setTextColor(CINZA);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.text(linhasNota, margem + 3.5, y + 4.6);
  if (telefone) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Atendimento / Dúvidas: ${telefone}`, margem + 3.5, y + 4.6 + linhasNota.length * 3.6 + 1.2);
  }

  // Rodapé institucional em todas as páginas
  const totalPaginas = doc.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);

    doc.setDrawColor(BORDA);
    doc.setLineWidth(0.25);
    doc.line(margem, altura - 15.5, largura - margem, altura - 15.5);

    doc.setFillColor(ESCURO);
    doc.rect(0, altura - 12.5, largura, 12.5, 'F');

    doc.setTextColor('#D1D5DB');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(`${nomeEmpresa} — Tabela Oficial de Preços`, largura / 2, altura - 7.3, {
      align: 'center',
    });

    doc.setTextColor('#9CA3AF');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    const paginacao = totalPaginas > 1 ? `  |  Página ${i}/${totalPaginas}` : '';
    doc.text(`Emitida em ${dataHoraBr}${paginacao}`, largura / 2, altura - 3.5, {
      align: 'center',
    });
  }

  return doc.output('blob');
}

export async function baixarPdfTabelaPrecos(
  servicos: ServicoConfig[],
  opcoes?: OpcoesPdfTabelaPrecos
): Promise<void> {
  const blob = await gerarPdfTabelaPrecosBlob(servicos, opcoes);
  const url = URL.createObjectURL(blob);
  const nomeEmp = limparNomeArquivo(
    opcoes?.dadosEmpresa?.razaoSocialFantasia || opcoes?.dadosEmpresa?.nome || 'GCAC'
  );
  const hojeIso = new Date().toISOString().slice(0, 10);

  const link = document.createElement('a');
  link.href = url;
  link.download = `TABELA_PRECOS_${nomeEmp}_${hojeIso}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function imprimirPdfTabelaPrecos(
  servicos: ServicoConfig[],
  opcoes?: OpcoesPdfTabelaPrecos
): Promise<void> {
  const blob = await gerarPdfTabelaPrecosBlob(servicos, opcoes);
  const url = URL.createObjectURL(blob);

  const janela = window.open(url, '_blank');
  if (janela) {
    setTimeout(() => {
      try {
        janela.focus();
        janela.print();
      } catch {
        // Alguns navegadores bloqueiam print automático em PDF viewer; usuário ainda vê e pode imprimir na aba
      }
    }, 600);
  } else {
    // Fallback para download caso popup seja bloqueado (ex: Safari/iOS)
    const nomeEmp = limparNomeArquivo(
      opcoes?.dadosEmpresa?.razaoSocialFantasia || opcoes?.dadosEmpresa?.nome || 'GCAC'
    );
    const hojeIso = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TABELA_PRECOS_${nomeEmp}_${hojeIso}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
