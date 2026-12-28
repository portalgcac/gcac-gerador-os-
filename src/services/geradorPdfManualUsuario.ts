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

async function removerFundoPretoERecortar(
  dataUrl: string
): Promise<{ dataUrl: string; ratio: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve({ dataUrl, ratio: 1 });
          return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, ratio: w / h });
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;

        // Remove fundo preto puro/quase preto mantendo bordas suaves (anti-aliasing limpo)
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = d[idx];
            const g = d[idx + 1];
            const b = d[idx + 2];
            const a = d[idx + 3];
            if (a === 0) continue;

            const maxC = Math.max(r, g, b);
            if (maxC <= 16) {
              d[idx + 3] = 0;
            } else if (maxC < 44) {
              const fator = (maxC - 16) / (44 - 16);
              d[idx + 3] = Math.round(a * fator);
            }

            if (d[idx + 3] > 20) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        if (maxX <= minX || maxY <= minY) {
          resolve({ dataUrl, ratio: w / h });
          return;
        }

        const pad = 6;
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
        const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

        const out = document.createElement('canvas');
        out.width = sw;
        out.height = sh;
        const outCtx = out.getContext('2d');
        if (!outCtx) {
          resolve({ dataUrl: canvas.toDataURL('image/png'), ratio: w / h });
          return;
        }

        outCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        resolve({
          dataUrl: out.toDataURL('image/png'),
          ratio: sw / sh,
        });
      } catch {
        resolve({ dataUrl, ratio: 1 });
      }
    };
    img.onerror = () => resolve({ dataUrl, ratio: 1 });
    img.src = dataUrl;
  });
}

async function carregarLogoBase64(): Promise<{ dataUrl: string; formato: 'PNG' | 'JPEG'; ratio: number } | null> {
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
        const tratada = await removerFundoPretoERecortar(dataUrl);
        return { dataUrl: tratada.dataUrl, formato: 'PNG', ratio: tratada.ratio };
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

  // Logo Portal G-CAC (sem fundo preto, ampliada e bem proporcionada na capa)
  const logo = await carregarLogoBase64();
  let yCapa = 20;
  if (logo) {
    try {
      const logoLarg = 78;
      const logoAlt = Math.min(82, Math.max(58, logoLarg / (logo.ratio || 1)));
      const logoLargFinal = logoAlt * (logo.ratio || 1);
      doc.addImage(
        logo.dataUrl,
        logo.formato,
        largura / 2 - logoLargFinal / 2,
        yCapa,
        logoLargFinal,
        logoAlt
      );
      yCapa += logoAlt + 12;
    } catch {
      yCapa += 14;
    }
  } else {
    yCapa += 22;
  }

  // Badge do Perfil
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  const badgeLarg = Math.min(larguraUtil, doc.getTextWidth(paleta.badgeTexto) + 18);
  doc.setFillColor(...paleta.primaria);
  doc.roundedRect(largura / 2 - badgeLarg / 2, yCapa, badgeLarg, 8, 4, 4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(paleta.badgeTexto, largura / 2, yCapa + 5.4, { align: 'center' });
  yCapa += 16;

  // Título Principal
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  const tituloLinhas = doc.splitTextToSize(
    limparTextoPdf(manual.tituloManual || `Manual de Instruções - ${obterLabelTipoConta(dest.tipoConta)}`),
    larguraUtil
  );
  doc.text(tituloLinhas, largura / 2, yCapa, { align: 'center' });
  yCapa += tituloLinhas.length * 8.5 + 3;

  // Subtítulo
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(190, 205, 225);
  const subLinhas = doc.splitTextToSize(
    limparTextoPdf(manual.subtitulo || `Guia prático personalizado para ${dest.nome}`),
    larguraUtil - 10
  );
  doc.text(subLinhas, largura / 2, yCapa, { align: 'center' });
  yCapa += subLinhas.length * 5.8 + 8;

  // Linha divisória
  doc.setDrawColor(...paleta.primaria);
  doc.setLineWidth(0.8);
  doc.line(largura * 0.3, yCapa, largura * 0.7, yCapa);
  yCapa += 10;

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
