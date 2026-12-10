import jsPDF from 'jspdf';
import { Recibo, ReciboOrdemVinculada, ReciboServicoItem } from '../types';
import { formatarMoeda, formatarData } from '../utils/formatters';
import {
  agruparServicosPorOS,
  formatarNumeroOS,
  formatarTextoReferenciaOS,
  obterOrdensVinculadasRecibo
} from '../utils/reciboUtils';

// Cores GCAC
const AZUL_BRAND   = '#1B6FBF';
const AZUL_FUNDO   = '#F0F7FF';
const AZUL_GRUPO   = '#EAF3FC';
const ESCURO_BRAND = '#0D0D0D';
const CINZA_TEXTO  = '#666666';
const LINHA_LEVE   = '#EEEEEE';

export async function gerarPdfReciboBlob(
  recibo: Recibo,
  numeroOSOuOrdens?: string | number | ReciboOrdemVinculada[]
): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth();
  const altura  = doc.internal.pageSize.getHeight();
  let y = 0;

  // Resolver lista de O.S. vinculadas (1 ou múltiplas, com retrocompatibilidade)
  let ordensVinculadas: ReciboOrdemVinculada[] = [];
  if (Array.isArray(numeroOSOuOrdens) && numeroOSOuOrdens.length > 0) {
    ordensVinculadas = numeroOSOuOrdens;
  } else {
    ordensVinculadas = obterOrdensVinculadasRecibo(recibo);
    if (ordensVinculadas.length === 0) {
      const numAvulso =
        typeof numeroOSOuOrdens === 'string' || typeof numeroOSOuOrdens === 'number'
          ? numeroOSOuOrdens
          : (recibo as any).ordemNumero;
      if (numAvulso) {
        ordensVinculadas = [{ id: recibo.ordemId || '', numero: Number(numAvulso) }];
      }
    }
  }

  // 1. Header superior
  try {
    let logoBase64 = '';
    let ehEmpresaPrincipal = false;
    const dadosUsuario = localStorage.getItem('gcac_usuario');
    if (dadosUsuario) {
      const u = JSON.parse(dadosUsuario);
      ehEmpresaPrincipal = u.empresaId === '00000000-0000-0000-0000-000000000001' && u.tipoConta !== 'cac_individual';
      if (u.dadosEmpresa?.logoUrl) {
        logoBase64 = u.dadosEmpresa.logoUrl;
      }
    }

    if (!logoBase64) {
      let logoRes = await fetch(ehEmpresaPrincipal ? '/logo_oficial_documentos.png' : '/LOGO PORTAL G CAC 2 SEM FRASE.png');
      if (!logoRes.ok) {
        logoRes = await fetch('/LOGO PORTAL G CAC 2 SEM FRASE.png');
      }
      if (logoRes.ok) {
        const logoBlob = await logoRes.blob();
        logoBase64 = await blobParaBase64(logoBlob);
      }
    }

    if (logoBase64) {
      let format = 'PNG';
      if (logoBase64.startsWith('data:image/jpeg') || logoBase64.startsWith('data:image/jpg')) {
        format = 'JPEG';
      } else if (logoBase64.startsWith('data:image/webp')) {
        format = 'WEBP';
      }
      doc.addImage(logoBase64, format, 12, 12, 22, 22);
    }
  } catch { /* erro no logo */ }

  // Titulo Empresa
  doc.setTextColor(ESCURO_BRAND);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text((recibo.emitenteNome || 'PORTAL G CAC').toUpperCase(), 38, 20);

  doc.setTextColor(AZUL_BRAND);
  doc.setFontSize(11);
  doc.text('GESTÃO E ASSESSORIA C.A.C.', 38, 26);

  doc.setTextColor(CINZA_TEXTO);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`CNPJ: ${recibo.emitenteCNPJ}`, 38, 30);

  // Bloco Numero Recibo (Preto)
  doc.setFillColor(ESCURO_BRAND);
  doc.roundedRect(largura - 65, 15, 53, 18, 3, 3, 'F');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('NÚMERO DO RECIBO', largura - 38.5, 20, { align: 'center' });
  doc.setFontSize(16);
  doc.text(`# ${String(recibo.numero).padStart(4, '0')}`, largura - 38.5, 28, { align: 'center' });

  doc.setTextColor(CINZA_TEXTO);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text(`EMISSÃO: ${formatarData(recibo.criadoEm)}`, largura - 12, 38, { align: 'right' });

  // Linha grossa separadora do header
  doc.setDrawColor('#000000');
  doc.setLineWidth(0.8);
  doc.line(12, 45, largura - 12, 45);
  doc.setLineWidth(0.1);

  y = 52;

  // 2. Texto Principal (Box Azul Corporativo com altura adaptativa para múltiplas O.S.)
  const xDivisor = largura - 70;
  const maxLarguraTexto = xDivisor - 18 - 4;

  const referenciaOS = formatarTextoReferenciaOS(ordensVinculadas);
  const prefixoRef = referenciaOS ? referenciaOS.prefixo : 'referente aos ';
  const textoRefValor = referenciaOS ? referenciaOS.destaque : 'serviços discriminados abaixo';

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const wRef = doc.getTextWidth(prefixoRef);
  doc.setFont('helvetica', 'bold');
  const cabeNaMesmaLinha = wRef + doc.getTextWidth(textoRefValor) <= maxLarguraTexto;
  const linhasRefWrap = cabeNaMesmaLinha
    ? [textoRefValor]
    : doc.splitTextToSize(`${prefixoRef}${textoRefValor}`, maxLarguraTexto);

  const linhasExtrasRef = Math.max(0, linhasRefWrap.length - 1);
  const boxAltura = 28 + linhasExtrasRef * 4.5;

  doc.setFillColor(AZUL_FUNDO);
  doc.roundedRect(12, y, largura - 24, boxAltura, 2, 2, 'F');
  doc.setDrawColor(AZUL_BRAND);
  doc.setLineWidth(1.2);
  doc.line(12, y, 12, y + boxAltura);
  doc.setLineWidth(0.1);

  // Divisor vertical sutil separando os dados do valor
  doc.setDrawColor('#D0E2F5');
  doc.setLineWidth(0.3);
  doc.line(xDivisor, y + 4, xDivisor, y + boxAltura - 4);
  doc.setLineWidth(0.1);

  doc.setTextColor(ESCURO_BRAND);

  // Linha 1: Recebemos de [Nome]
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Recebemos de ', 18, y + 8);
  const wRecebemos = doc.getTextWidth('Recebemos de ');

  const nomeClienteStr = (recibo.clienteNome || '').toUpperCase();
  let fontNome = 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontNome);
  if (doc.getTextWidth(nomeClienteStr) > maxLarguraTexto - wRecebemos) {
    fontNome = 8.5;
    doc.setFontSize(fontNome);
  }
  const nomeTruncado = doc.splitTextToSize(nomeClienteStr, maxLarguraTexto - wRecebemos);
  doc.text(nomeTruncado[0] || '', 18 + wRecebemos, y + 8);

  // Linha 2: inscrito(a) no CPF/CNPJ [Documento]
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('inscrito(a) no CPF/CNPJ ', 18, y + 14.5);
  const wInscrito = doc.getTextWidth('inscrito(a) no CPF/CNPJ ');
  doc.setFont('helvetica', 'bold');
  doc.text(recibo.clienteCPF || 'NÃO INFORMADO', 18 + wInscrito, y + 14.5);

  // Linha 3: referente à / às [Ordens de Serviço #...]
  doc.setFontSize(10);
  if (cabeNaMesmaLinha) {
    doc.setFont('helvetica', 'normal');
    doc.text(prefixoRef, 18, y + 21);
    doc.setFont('helvetica', 'bold');
    doc.text(textoRefValor, 18 + wRef, y + 21);
  } else {
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.text(linhasRefWrap, 18, y + 21);
  }

  // Bloco da direita: Valor Recebido em Destaque (centralizado verticalmente no box)
  const centroDireita = (xDivisor + (largura - 12)) / 2;
  const centroVerticalBox = y + boxAltura / 2;
  doc.setTextColor(CINZA_TEXTO);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('VALOR RECEBIDO', centroDireita, centroVerticalBox - 4.5, { align: 'center' });

  doc.setTextColor(AZUL_BRAND);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(formatarMoeda(recibo.valorTotal), centroDireita, centroVerticalBox + 5.5, { align: 'center' });

  y += boxAltura + 10;

  // 3. Tabela de Serviços
  doc.setTextColor(CINZA_TEXTO);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('DESCRIÇÃO DOS SERVIÇOS E PRODUTOS', 12, y);
  y += 5;

  const desenharHeaderTabela = (continuacao = false) => {
    doc.setFillColor(ESCURO_BRAND);
    doc.rect(12, y, largura - 24, 10, 'F');
    doc.setTextColor('#FFFFFF');
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(continuacao ? 'ITEM / SERVIÇO (CONT.)' : 'ITEM / SERVIÇO', 18, y + 6.5);
    doc.text('VALOR UNITÁRIO', largura - 18, y + 6.5, { align: 'right' });
    y += 10;
  };

  desenharHeaderTabela(false);

  const calcularAlturaItem = (s: ReciboServicoItem, margemEsquerda: number): number => {
    const larguraTexto = largura - margemEsquerda - 44;
    let h = 2.8;
    const linhasNome = doc.splitTextToSize(s.nome.toUpperCase(), larguraTexto);
    h += linhasNome.length * 4.8;
    if (s.detalhes) {
      h += doc.splitTextToSize(s.detalhes, larguraTexto).length * 3.8 + 1.4;
    }
    if (s.armaModelo) {
      h += doc.splitTextToSize(`ARMA: ${s.armaModelo.toUpperCase()}`, larguraTexto).length * 3.8 + 1.4;
    }
    if (s.protocolo) {
      h += doc.splitTextToSize(`PROTOCOLO: ${s.protocolo.toUpperCase()}`, larguraTexto).length * 3.8 + 1.4;
    }
    return h;
  };

  const desenharItemServico = (s: ReciboServicoItem, margemEsquerda: number) => {
    const larguraTexto = largura - margemEsquerda - 44;
    const alturaNecessaria = calcularAlturaItem(s, margemEsquerda);

    if (y + alturaNecessaria > 220) {
      doc.addPage();
      y = 25;
      desenharHeaderTabela(true);
    }

    doc.setTextColor(s.ehDesconto ? '#B45309' : ESCURO_BRAND);
    doc.setFont('helvetica', s.ehDesconto ? 'bolditalic' : 'bold');
    doc.setFontSize(10);
    const linhasNomeReal = doc.splitTextToSize(s.nome.toUpperCase(), larguraTexto);
    doc.text(linhasNomeReal, margemEsquerda, y + 5.8);
    const alturaNome = linhasNomeReal.length * 4.8;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(formatarMoeda(s.valor), largura - 18, y + 5.8, { align: 'right' });

    let yExtra = 0;

    if (s.detalhes) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(CINZA_TEXTO);
      const detalhes = doc.splitTextToSize(s.detalhes, larguraTexto);
      doc.text(detalhes, margemEsquerda, y + 5.2 + alturaNome + yExtra);
      yExtra += (detalhes.length * 3.8) + 1.4;
    }

    if (s.armaModelo) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor('#B45309');
      const textoArma = `ARMA: ${s.armaModelo.toUpperCase()}`;
      const linhasArma = doc.splitTextToSize(textoArma, larguraTexto);
      doc.text(linhasArma, margemEsquerda, y + 5.2 + alturaNome + yExtra);
      yExtra += (linhasArma.length * 3.8) + 1.4;
    }

    if (s.protocolo) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(AZUL_BRAND);
      const textoProt = `PROTOCOLO: ${s.protocolo.toUpperCase()}`;
      const linhasProt = doc.splitTextToSize(textoProt, larguraTexto);
      doc.text(linhasProt, margemEsquerda, y + 5.2 + alturaNome + yExtra);
      yExtra += (linhasProt.length * 3.8) + 1.4;
    }

    y += alturaNome + yExtra + 2.8;

    doc.setDrawColor(LINHA_LEVE);
    doc.setLineWidth(0.2);
    doc.line(12, y, largura - 12, y);
  };

  const { agrupado, grupos } = agruparServicosPorOS(recibo.servicos, ordensVinculadas);

  if (agrupado) {
    grupos.forEach((grupo) => {
      const alturaPrimeiroItem = grupo.servicos[0]
        ? calcularAlturaItem(grupo.servicos[0], 21)
        : 12;

      // Evita cabeçalho de grupo órfão no fim da página
      if (y + 9 + alturaPrimeiroItem > 220) {
        doc.addPage();
        y = 25;
        desenharHeaderTabela(true);
      }

      // Barra de cabeçalho do grupo da O.S.
      doc.setFillColor(AZUL_GRUPO);
      doc.rect(12, y, largura - 24, 8.5, 'F');
      doc.setDrawColor(AZUL_BRAND);
      doc.setLineWidth(1);
      doc.line(12, y, 12, y + 8.5);
      doc.setLineWidth(0.1);

      const tituloGrupo = grupo.ordemNumero
        ? `OS ${formatarNumeroOS(grupo.ordemNumero)}${grupo.ordemData ? `  •  ${formatarData(grupo.ordemData)}` : ''}`
        : 'OUTROS SERVIÇOS';

      doc.setTextColor(AZUL_BRAND);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(tituloGrupo, 16, y + 5.6);

      doc.setTextColor(ESCURO_BRAND);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(`SUBTOTAL: ${formatarMoeda(grupo.subtotal)}`, largura - 18, y + 5.6, { align: 'right' });

      y += 8.5;

      grupo.servicos.forEach(s => desenharItemServico(s, 21));
    });
  } else {
    recibo.servicos.forEach(s => desenharItemServico(s, 18));
  }

  y += 4;

  // 4. Totais e Pagamento (Box Cinza/Claro)
  const alturaBoxTotais = 28;
  const yAssIn = altura - 48; // 249mm em A4 (mantém espaço limpo acima da linha para a rubrica e abaixo para o rodapé)
  const espacoAcimaLinhaAssinatura = 26; // ~20.5mm da assinatura + margem mínima de respiro

  const temObs = Boolean(recibo.observacoes && recibo.observacoes.trim());
  let linhasObs: string[] = [];
  let alturaObsBox = 0;
  let alturaObsTotal = 0;
  if (temObs) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    linhasObs = doc.splitTextToSize(recibo.observacoes!.trim(), largura - 34);
    alturaObsBox = Math.max(12, (linhasObs.length * 4.5) + 6);
    alturaObsTotal = 6 + 3 + alturaObsBox;
  }

  // Garante que Totais + Observações + Assinatura nunca colidam no fim da página
  if (y + alturaBoxTotais + alturaObsTotal + espacoAcimaLinhaAssinatura > yAssIn) {
    doc.addPage();
    y = 20;
  }

  doc.setFillColor('#F9F9F9');
  doc.roundedRect(12, y, largura - 24, alturaBoxTotais, 2, 2, 'F');
  doc.setDrawColor('#CCCCCC');
  doc.setLineWidth(0.2);
  doc.roundedRect(12, y, largura - 24, alturaBoxTotais, 2, 2, 'S');

  doc.setTextColor(CINZA_TEXTO);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('FORMA DE PAGAMENTO', 18, y + 8.5);
  doc.setTextColor(ESCURO_BRAND);
  doc.text(recibo.formaPagamento.toUpperCase(), largura - 18, y + 8.5, { align: 'right' });

  doc.setLineWidth(0.3);
  doc.line(18, y + 13, largura - 18, y + 13);

  doc.setTextColor(CINZA_TEXTO);
  doc.text('VALOR TOTAL DO RECIBO', 18, y + 21.5);
  doc.setTextColor(AZUL_BRAND);
  doc.setFontSize(22);
  doc.text(formatarMoeda(recibo.valorTotal), largura - 18, y + 23.2, { align: 'right' });

  let yFimConteudo = y + alturaBoxTotais;

  // 4.1 Observações Adicionais (Se houver)
  if (temObs) {
    y = yFimConteudo + 6;
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(CINZA_TEXTO);
    doc.text('OBSERVAÇÕES ADICIONAIS', 12, y);
    y += 3;

    doc.setDrawColor(LINHA_LEVE);
    doc.setLineWidth(0.5);
    doc.roundedRect(12, y, largura - 24, alturaObsBox, 2, 2, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(ESCURO_BRAND);
    doc.text(linhasObs, 18, y + 7);
    yFimConteudo = y + alturaObsBox;
  }

  // Salvaguarda caso observações muito extensas ainda invadam a área da assinatura
  if (yFimConteudo + espacoAcimaLinhaAssinatura > yAssIn) {
    doc.addPage();
  }

  // 5.1 Assinatura (Apenas para empresa do Guilherme) - Desenhar primeiro para ficar por baixo
  let responsavelNome = '';
  let ehEmpresaGuilherme = false;
  try {
    const dadosUsuario = localStorage.getItem('gcac_usuario');
    if (dadosUsuario) {
      const u = JSON.parse(dadosUsuario);
      responsavelNome = u.dadosEmpresa?.responsavelNome || '';
      ehEmpresaGuilherme = u.empresaId === '00000000-0000-0000-0000-000000000001';
    }
  } catch { /* erro no parse */ }

  if (!responsavelNome) {
    responsavelNome = ehEmpresaGuilherme ? 'GUILHERME GOMES' : '';
  }

  const centroResponsavel = (20 + (largura / 2 - 10)) / 2;

  if (ehEmpresaGuilherme) {
    try {
      const assRes = await fetch('/assinatura_guilherme.png');
      if (assRes.ok) {
        const assBlob = await assRes.blob();
        const assBase64 = await blobParaBase64(assBlob);
        // assinatura_guilherme.png é 400x400 (1:1) com a tinta entre 17% e 62% da altura;
        // manter proporção 1:1 e posicionar a 60% acima de yAssIn apoia a rubrica sobre a linha
        const dimAss = 48;
        const xAss = centroResponsavel - dimAss * 0.51;
        const yAss = yAssIn - dimAss * 0.605;
        doc.addImage(assBase64, 'PNG', xAss, yAss, dimAss, dimAss);
      }
    } catch { /* erro na rubrica */ }
  }

  // 5.2 Linha e Textos (Por cima)
  doc.setLineWidth(1);
  doc.setDrawColor(ESCURO_BRAND);
  doc.line(20, yAssIn, largura / 2 - 10, yAssIn);

  doc.setTextColor(CINZA_TEXTO);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('PELO RESPONSÁVEL / EMITENTE', centroResponsavel, yAssIn + 5, { align: 'center' });
  doc.setTextColor(ESCURO_BRAND);
  doc.setFontSize(11);
  doc.text(responsavelNome.toUpperCase(), centroResponsavel, yAssIn + 11.5, { align: 'center' });
  doc.setFontSize(7);
  doc.text(`CNPJ: ${recibo.emitenteCNPJ}`, centroResponsavel, yAssIn + 16, { align: 'center' });

  // Linha do Cliente (Destinatario)
  doc.line(largura / 2 + 10, yAssIn, largura - 20, yAssIn);
  doc.setTextColor(CINZA_TEXTO);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('PELO CLIENTE / BENEFICIÁRIO', (largura / 2 + 10 + largura - 20) / 2, yAssIn + 5, { align: 'center' });
  doc.setTextColor(ESCURO_BRAND);
  doc.setFontSize(11);
  doc.text(recibo.clienteNome.toUpperCase(), (largura / 2 + 10 + largura - 20) / 2, yAssIn + 11.5, { align: 'center' });

  // 6. Rodapé Final
  doc.setLineWidth(1);
  doc.setDrawColor(ESCURO_BRAND);
  doc.line(12, altura - 25, largura - 12, altura - 25);

  doc.setTextColor(CINZA_TEXTO);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  const footer1 = 'ESTE RECIBO É UM DOCUMENTO DE QUITAÇÃO DE PAGAMENTO EMITIDO ELETRONICAMENTE PELA PLATAFORMA PORTAL G CAC.';
  const footer2 = `SISTEMAS PORTAL G CAC © ${new Date().getFullYear()} — TODOS OS DIREITOS RESERVADOS.`;
  const operador = recibo.criadoPorNome ? ` — OPERADOR: ${recibo.criadoPorNome.toUpperCase()}` : '';
  doc.text(footer1, largura / 2, altura - 17, { align: 'center' });
  doc.text(footer2 + operador, largura / 2, altura - 12.5, { align: 'center' });

  return doc.output('blob');
}

// Helpers
async function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function baixarPdfRecibo(
  recibo: Recibo,
  numeroOSOuOrdens?: string | number | ReciboOrdemVinculada[]
): Promise<void> {
  const blob = await gerarPdfReciboBlob(recibo, numeroOSOuOrdens);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `RECIBO_${String(recibo.numero).padStart(4, '0')}_${recibo.clienteNome.replace(/\s/g, '_')}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
