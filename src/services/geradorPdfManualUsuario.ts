// src/services/geradorPdfManualUsuario.ts
// Gera um PDF A4 profissional, personalizado e pronto para envio no WhatsApp
// a partir do conteúdo estruturado pela IA (ou fallback fiel) para cada usuário.
import jsPDF from 'jspdf';
import {
  DestinatarioManual,
  ManualPersonalizadoGerado,
  mapearFuncoesLiberadasUsuario,
  obterLabelTipoConta,
} from './manualUsuarioIAService';

interface PaletaPerfil {
  primaria: [number, number, number];
  suaveBg: [number, number, number];
  suaveBorda: [number, number, number];
  badgeTexto: string;
}

function obterPaletaPerfil(tipoConta: string): PaletaPerfil {
  if (tipoConta === 'psicologa') {
    return {
      primaria: [124, 58, 237], // roxo
      suaveBg: [245, 243, 255],
      suaveBorda: [196, 181, 253],
      badgeTexto: 'PSICÓLOGA CREDENCIADA PF',
    };
  }
  if (tipoConta === 'instrutor') {
    return {
      primaria: [217, 119, 6], // âmbar
      suaveBg: [255, 251, 235],
      suaveBorda: [252, 211, 77],
      badgeTexto: 'INSTRUTOR DE TIRO (IAT)',
    };
  }
  if (tipoConta === 'cac_individual') {
    return {
      primaria: [16, 185, 129], // esmeralda
      suaveBg: [236, 253, 245],
      suaveBorda: [167, 243, 208],
      badgeTexto: 'ATIRADOR / CAC INDIVIDUAL',
    };
  }
  return {
    primaria: [27, 111, 191], // azul Portal G-CAC
    suaveBg: [239, 246, 255],
    suaveBorda: [147, 197, 253],
    badgeTexto: 'DESPACHANTE BÉLICO / ESCRITÓRIO',
  };
}

/**
 * Higieniza texto para fonte Helvetica (WinAnsi / Latin-1) do jsPDF,
 * preservando acentos do português e removendo emojis ou markdown residual.
 */
function limparTextoPdf(texto: string): string {
  return (texto || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/[•▪▸►]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function carregarLogoBase64(): Promise<{ dataUrl: string; formato: 'PNG' | 'JPEG' } | null> {
  const caminhos = ['/LOGO PORTAL G CAC 2 SEM FRASE.png', '/logo.png'];
  for (const path of caminhos) {
    try {
      const res = await fetch(path);
      if (!res.ok) continue;
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      if (dataUrl) {
        const formato = dataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
        return { dataUrl, formato };
      }
    } catch {
      // tenta próximo caminho
    }
  }
  return null;
}

export async function gerarPdfManualPersonalizado(
  dest: DestinatarioManual,
  manual: ManualPersonalizadoGerado
): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const margemX = 18;
  const larguraUtil = largura - margemX * 2;
  const paleta = obterPaletaPerfil(dest.tipoConta);
  const { funcoes, cargoLabel } = mapearFuncoesLiberadasUsuario(dest);
  const dataHoje = new Date().toLocaleDateString('pt-BR');

  // ════════════════════════════════════════════════════════════════════════
  // PÁGINA 1 — CAPA EXECUTIVA PERSONALIZADA
  // ════════════════════════════════════════════════════════════════════════
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, largura, altura, 'F');

  // Faixa superior na cor do perfil
  doc.setFillColor(...paleta.primaria);
  doc.rect(0, 0, largura, 5, 'F');

  // Logo Portal G-CAC
  const logo = await carregarLogoBase64();
  let yCapa = 26;
  if (logo) {
    try {
      doc.addImage(logo.dataUrl, logo.formato, largura / 2 - 22, yCapa, 44, 44);
      yCapa += 54;
    } catch {
      yCapa += 10;
    }
  } else {
    yCapa += 18;
  }

  // Badge do Perfil
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  const badgeLarg = Math.min(larguraUtil, doc.getTextWidth(paleta.badgeTexto) + 16);
  doc.setFillColor(...paleta.primaria);
  doc.roundedRect(largura / 2 - badgeLarg / 2, yCapa, badgeLarg, 8, 4, 4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(paleta.badgeTexto, largura / 2, yCapa + 5.4, { align: 'center' });
  yCapa += 18;

  // Título Principal
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  const tituloLinhas = doc.splitTextToSize(
    limparTextoPdf(manual.tituloManual || `Manual de Instruções - ${obterLabelTipoConta(dest.tipoConta)}`),
    larguraUtil
  );
  doc.text(tituloLinhas, largura / 2, yCapa, { align: 'center' });
  yCapa += tituloLinhas.length * 9 + 4;

  // Subtítulo
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(190, 205, 225);
  const subLinhas = doc.splitTextToSize(
    limparTextoPdf(manual.subtitulo || `Guia prático personalizado para ${dest.nome}`),
    larguraUtil - 10
  );
  doc.text(subLinhas, largura / 2, yCapa, { align: 'center' });
  yCapa += subLinhas.length * 6 + 12;

  // Linha divisória
  doc.setDrawColor(...paleta.primaria);
  doc.setLineWidth(0.8);
  doc.line(largura * 0.3, yCapa, largura * 0.7, yCapa);
  yCapa += 14;

  // Card de Dados do Acesso na Capa
  const modulosListaTexto = funcoes.map((f) => f.menu).join('  |  ') || 'Acesso personalizado';
  const modulosLinhas = doc.splitTextToSize(limparTextoPdf(modulosListaTexto), larguraUtil - 18);
  const alturaCard = 58 + modulosLinhas.length * 5;

  doc.setFillColor(30, 41, 59); // slate-800
  doc.setDrawColor(...paleta.primaria);
  doc.setLineWidth(0.4);
  doc.roundedRect(margemX, yCapa, larguraUtil, alturaCard, 4, 4, 'FD');

  let yCard = yCapa + 10;
  const escreverLinhaCapa = (rotulo: string, valor: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(rotulo.toUpperCase(), margemX + 9, yCard);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    const valLimpo = limparTextoPdf(valor);
    doc.text(valLimpo.slice(0, 62), margemX + 9, yCard + 5.2);
    yCard += 13;
  };

  escreverLinhaCapa('Usuário(a) Destinatário(a)', `${dest.nome} (${cargoLabel})`);
  escreverLinhaCapa('Conta / Clínica / Escritório', dest.empresaNome);
  escreverLinhaCapa('E-mail Autorizado (Login Google)', dest.email);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('MÓDULOS LIBERADOS NESTE ACESSO', margemX + 9, yCard);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(226, 232, 240);
  doc.text(modulosLinhas, margemX + 9, yCard + 5.2);

  // Rodapé da Capa
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(`Portal G-CAC • Gerado em ${dataHoje}`, largura / 2, altura - 18, { align: 'center' });
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Documento exclusivo de treinamento e onboarding do usuário', largura / 2, altura - 12, { align: 'center' });

  // ════════════════════════════════════════════════════════════════════════
  // PÁGINAS INTERNAS — CONTEÚDO DIDÁTICO
  // ════════════════════════════════════════════════════════════════════════
  let y = 24;

  const novaPagina = () => {
    doc.addPage();
    y = 24;
  };

  const garantirEspaco = (alturaNecessaria: number) => {
    if (y + alturaNecessaria > altura - 22) {
      novaPagina();
    }
  };

  const desenharTituloSecao = (numero: string, titulo: string) => {
    garantirEspaco(18);
    doc.setFillColor(...paleta.primaria);
    doc.roundedRect(margemX, y - 4.5, 2.5, 9, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    const linhas = doc.splitTextToSize(limparTextoPdf(`${numero}. ${titulo}`), larguraUtil - 8);
    doc.text(linhas, margemX + 6, y + 1.5);
    y += linhas.length * 6.5 + 5;
  };

  const desenharPassoNumerado = (indice: number, texto: string) => {
    const limpo = limparTextoPdf(texto);
    if (!limpo) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    const linhas = doc.splitTextToSize(limpo, larguraUtil - 12);
    const alturaBloco = linhas.length * 5.2 + 3.5;
    garantirEspaco(alturaBloco);

    // Bolinha numerada
    doc.setFillColor(...paleta.primaria);
    doc.circle(margemX + 3.2, y - 1.1, 3.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(String(indice), margemX + 3.2, y - 0.1, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(51, 65, 85);
    doc.text(linhas, margemX + 9.5, y);
    y += alturaBloco;
  };

  const desenharCaixaDestaque = (rotulo: string, texto: string) => {
    const limpo = limparTextoPdf(texto);
    if (!limpo) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    const linhas = doc.splitTextToSize(limpo, larguraUtil - 12);
    const alturaBox = linhas.length * 4.8 + 11;
    garantirEspaco(alturaBox + 4);

    doc.setFillColor(...paleta.suaveBg);
    doc.setDrawColor(...paleta.suaveBorda);
    doc.setLineWidth(0.35);
    doc.roundedRect(margemX, y, larguraUtil, alturaBox, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...paleta.primaria);
    doc.text(rotulo.toUpperCase(), margemX + 6, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(30, 41, 59);
    doc.text(linhas, margemX + 6, y + 10.5);
    y += alturaBox + 6;
  };

  // Inicia página 2
  novaPagina();

  // Boas-vindas
  if (manual.mensagemBoasVindas) {
    desenharCaixaDestaque('Boas-vindas ao Portal G-CAC', manual.mensagemBoasVindas);
  }

  // Seção 1: Primeiro Acesso & App no Celular
  let numeroSecao = 1;
  if (Array.isArray(manual.primeiroAcesso) && manual.primeiroAcesso.length > 0) {
    desenharTituloSecao(String(numeroSecao++), 'Primeiro Acesso e Aplicativo no Celular');
    manual.primeiroAcesso.forEach((passo, idx) => {
      desenharPassoNumerado(idx + 1, passo);
    });
    y += 4;
  }

  // Capítulos de cada módulo liberado
  if (Array.isArray(manual.capitulos)) {
    for (const cap of manual.capitulos) {
      desenharTituloSecao(String(numeroSecao++), cap.titulo || 'Funcionalidade');

      if (cap.resumo) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10.5);
        doc.setTextColor(71, 85, 105);
        const linhasResumo = doc.splitTextToSize(limparTextoPdf(cap.resumo), larguraUtil);
        garantirEspaco(linhasResumo.length * 5.2 + 4);
        doc.text(linhasResumo, margemX, y);
        y += linhasResumo.length * 5.2 + 4;
      }

      if (Array.isArray(cap.passos)) {
        cap.passos.forEach((passo, idx) => {
          desenharPassoNumerado(idx + 1, passo);
        });
      }

      if (cap.dicaPratica) {
        y += 1.5;
        desenharCaixaDestaque('Dica Prática', cap.dicaPratica);
      } else {
        y += 4;
      }
    }
  }

  // Rotina Sugerida do Dia a Dia
  if (Array.isArray(manual.rotinaSugerida) && manual.rotinaSugerida.length > 0) {
    desenharTituloSecao(String(numeroSecao++), 'Rotina Sugerida no Dia a Dia');
    manual.rotinaSugerida.forEach((item, idx) => {
      desenharPassoNumerado(idx + 1, item);
    });
    y += 4;
  }

  // Dúvidas Frequentes
  if (Array.isArray(manual.duvidasFrequentes) && manual.duvidasFrequentes.length > 0) {
    desenharTituloSecao(String(numeroSecao++), 'Dúvidas Frequentes');
    for (const faq of manual.duvidasFrequentes) {
      const pLimpa = limparTextoPdf(faq.pergunta);
      const rLimpa = limparTextoPdf(faq.resposta);
      if (!pLimpa || !rLimpa) continue;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      const linhasP = doc.splitTextToSize(pLimpa, larguraUtil);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      const linhasR = doc.splitTextToSize(rLimpa, larguraUtil);

      garantirEspaco(linhasP.length * 5 + linhasR.length * 4.8 + 7);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(linhasP, margemX, y);
      y += linhasP.length * 5 + 1;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(linhasR, margemX, y);
      y += linhasR.length * 4.8 + 5;
    }
  }

  // Bloco final de Suporte Oficial
  desenharCaixaDestaque(
    'Suporte Técnico Portal G-CAC',
    'Ficou com alguma dúvida ou precisa ajustar permissões de acesso? Fale com o suporte oficial do Portal G-CAC pelo WhatsApp: (64) 99995-9865 (Guilherme Gomes).'
  );

  // ════════════════════════════════════════════════════════════════════════
  // CABEÇALHO E RODAPÉ PAGINADOS EM TODAS AS PÁGINAS INTERNAS
  // ════════════════════════════════════════════════════════════════════════
  const totalPaginas = (doc as any).internal.getNumberOfPages();
  for (let i = 2; i <= totalPaginas; i++) {
    doc.setPage(i);

    // Cabeçalho discreto
    doc.setFillColor(...paleta.primaria);
    doc.rect(0, 0, largura, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      limparTextoPdf(`PORTAL G-CAC  |  MANUAL DE INSTRUÇÕES - ${dest.nome.toUpperCase()}`),
      margemX,
      11
    );
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(margemX, 14, largura - margemX, 14);

    // Rodapé
    doc.setDrawColor(226, 232, 240);
    doc.line(margemX, altura - 15, largura - margemX, altura - 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      limparTextoPdf(`${dest.empresaNome} • Acesso: ${dest.email}`),
      margemX,
      altura - 9.5
    );
    doc.text(`Página ${i - 1} de ${totalPaginas - 1}`, largura - margemX, altura - 9.5, {
      align: 'right',
    });
  }

  return doc.output('blob');
}

export function baixarBlobManualPdf(blob: Blob, nomeUsuario: string) {
  const slug = (nomeUsuario || 'usuario')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 35);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Manual_Portal_GCAC_${slug || 'Usuario'}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
