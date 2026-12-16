import jsPDF from 'jspdf';
import { Agendamento } from '../types';
import { formatarDataParaWhatsApp } from '../utils/agendamentoFormatador';
import { formatarCPF, formatarTelefone } from '../utils/formatters';

const ROXO_PSICO = '#6D28D9';
const AMBAR_IAT = '#D97706';
const AZUL_BRAND = '#1B6FBF';
const ESCURO = '#111827';
const CINZA = '#4B5563';
const BORDA = '#D1D5DB';
const FUNDO_CABECALHO = '#F3F4F6';

async function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function gerarPdfPautaDiaBlob(
  dataIso: string,
  agendamentosDoDia: Agendamento[]
): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const margem = 12;

  let nomeClinica = 'PORTAL G CAC';
  let subtituloProf = '';
  let ehPsicologa = false;
  let ehInstrutor = false;
  let logoBase64 = '';
  let ehEmpresaPrincipal = false;

  try {
    const raw = localStorage.getItem('gcac_usuario');
    if (raw) {
      const u = JSON.parse(raw);
      ehPsicologa = u.tipoConta === 'psicologa';
      ehInstrutor = u.tipoConta === 'instrutor';
      ehEmpresaPrincipal =
        u.empresaId === '00000000-0000-0000-0000-000000000001' &&
        u.tipoConta !== 'cac_individual' &&
        u.tipoConta !== 'psicologa' &&
        u.tipoConta !== 'instrutor';

      nomeClinica = (
        u.dadosEmpresa?.razaoSocialFantasia ||
        u.dadosEmpresa?.nome ||
        u.empresaNome ||
        u.nome ||
        'PORTAL G CAC'
      ).toUpperCase();

      if (ehPsicologa) {
        const resp = u.dadosEmpresa?.responsavelNome || u.nome || '';
        const crp = u.dadosEmpresa?.crp ? ` • CRP ${u.dadosEmpresa.crp}` : '';
        subtituloProf = resp ? `Psicóloga Credenciada PF: ${resp}${crp}` : 'Psicóloga Credenciada PF';
      } else if (ehInstrutor) {
        const resp = u.dadosEmpresa?.responsavelNome || u.nome || '';
        const iat = u.dadosEmpresa?.numeroIat ? ` • ${u.dadosEmpresa.numeroIat}` : '';
        subtituloProf = resp ? `Instrutor Credenciado PF (IAT): ${resp}${iat}` : 'Instrutor Credenciado PF (IAT)';
      }

      if (u.dadosEmpresa?.logoUrl) {
        logoBase64 = u.dadosEmpresa.logoUrl;
      }
    }

    if (!logoBase64) {
      let logoRes = await fetch(
        ehEmpresaPrincipal ? '/logo_oficial_documentos.png' : '/LOGO PORTAL G CAC 2 SEM FRASE.png'
      );
      if (!logoRes.ok) {
        logoRes = await fetch('/LOGO PORTAL G CAC 2 SEM FRASE.png');
      }
      if (logoRes.ok) {
        const logoBlob = await logoRes.blob();
        logoBase64 = await blobParaBase64(logoBlob);
      }
    }
  } catch {
    // fallback silencioso
  }

  const corPrimaria = ehPsicologa ? ROXO_PSICO : ehInstrutor ? AMBAR_IAT : AZUL_BRAND;

  // Contagem de espécies para o resumo de pista (Instrutor)
  const contagemArmas: Record<string, number> = {};
  if (ehInstrutor) {
    agendamentosDoDia.forEach(ag => {
      const partes = (ag.arma || '')
        .split(',')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean);
      partes.forEach(p => {
        contagemArmas[p] = (contagemArmas[p] || 0) + 1;
      });
    });
  }
  const resumoPistaTexto = ehInstrutor
    ? Object.entries(contagemArmas)
        .map(([arma, qtd]) => `${qtd}x ${arma}`)
        .join('  |  ')
    : '';

  // Ordenar candidatos do dia por horário
  const ordenados = [...agendamentosDoDia].sort((a, b) =>
    (a.horario || '').localeCompare(b.horario || '')
  );

  const dataFormatada = formatarDataParaWhatsApp(dataIso);
  const dataBr = dataIso.split('-').reverse().join('/');
  const agoraStr = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const desenharCabecalho = (paginaNum: number): number => {
    let xTexto = margem;
    if (logoBase64) {
      try {
        let format = 'PNG';
        if (logoBase64.startsWith('data:image/jpeg') || logoBase64.startsWith('data:image/jpg')) {
          format = 'JPEG';
        } else if (logoBase64.startsWith('data:image/webp')) {
          format = 'WEBP';
        }
        doc.addImage(logoBase64, format, margem, 10, 19, 19);
        xTexto = margem + 23;
      } catch {
        // ignora erro de imagem
      }
    }

    // Caixa da data à direita
    const boxW = 46;
    const boxX = largura - margem - boxW;
    const larguraTextoHeader = Math.max(60, boxX - xTexto - 4);

    let yCursor = 14.5;

    doc.setTextColor(ESCURO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    const linhasClinica = doc.splitTextToSize(nomeClinica, larguraTextoHeader);
    doc.text(linhasClinica, xTexto, yCursor);
    yCursor += linhasClinica.length * 4.8;

    doc.setTextColor(corPrimaria);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const tituloPauta = ehPsicologa
      ? 'PAUTA DO DIA — LAUDO DE APTIDÃO PSICOLÓGICA (MANUSEIO DE ARMA DE FOGO)'
      : ehInstrutor
        ? 'PAUTA DE PISTA — LAUDO DE CAPACIDADE TÉCNICA DE TIRO (PF)'
        : 'PAUTA DIÁRIA DE AGENDAMENTOS DE LAUDOS';
    const linhasTitulo = doc.splitTextToSize(tituloPauta, larguraTextoHeader);
    doc.text(linhasTitulo, xTexto, yCursor);
    yCursor += linhasTitulo.length * 3.8 + 0.8;

    if (subtituloProf) {
      doc.setTextColor(CINZA);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const linhasSub = doc.splitTextToSize(subtituloProf, larguraTextoHeader);
      doc.text(linhasSub, xTexto, yCursor);
      yCursor += linhasSub.length * 3.6;
    }

    const boxH = 19;
    doc.setFillColor(FUNDO_CABECALHO);
    doc.setDrawColor(BORDA);
    doc.roundedRect(boxX, 10, boxW, boxH, 2, 2, 'FD');

    doc.setTextColor(corPrimaria);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(dataBr, boxX + boxW / 2, 16, { align: 'center' });

    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const diaSemana = dataFormatada.split(' ').slice(1).join(' ');
    doc.text(diaSemana || '', boxX + boxW / 2, 20.8, { align: 'center' });

    doc.setTextColor(ESCURO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(
      `${ordenados.length} ${ordenados.length === 1 ? 'CANDIDATO' : 'CANDIDATOS'}`,
      boxX + boxW / 2,
      25.8,
      { align: 'center' }
    );

    // Linha separadora dinâmica (nunca colide com texto nem com a caixa de data)
    const ySep = Math.max(32, yCursor + 2);
    doc.setDrawColor(corPrimaria);
    doc.setLineWidth(0.6);
    doc.line(margem, ySep, largura - margem, ySep);
    doc.setLineWidth(0.2);

    let yHead = ySep + 4;

    // Resumo de pista / armamento do dia (Instrutor)
    if (ehInstrutor && resumoPistaTexto) {
      doc.setFillColor('#FFFBEB');
      doc.setDrawColor('#F59E0B');
      doc.roundedRect(margem, ySep + 2.5, largura - margem * 2, 7.5, 1.5, 1.5, 'FD');
      doc.setTextColor('#92400E');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.text(`PREPARAÇÃO DE PISTA:  ${resumoPistaTexto}`, margem + 3, ySep + 7.4);
      yHead = ySep + 12.5;
    }

    // Cabeçalho da Tabela
    doc.setFillColor(corPrimaria);
    doc.rect(margem, yHead, largura - margem * 2, 7.5, 'F');

    doc.setTextColor('#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);

    if (ehInstrutor) {
      doc.text('#', margem + 2, yHead + 5);
      doc.text('HORA', margem + 8, yHead + 5);
      doc.text('CANDIDATO / CPF', margem + 24, yHead + 5);
      doc.text('ESPÉCIE(S) / CLUBE', margem + 84, yHead + 5);
      doc.text('DESPACHANTE', margem + 128, yHead + 5);
      doc.text('RESULTADO / PGTO', margem + 157, yHead + 5);
    } else {
      doc.text('#', margem + 2, yHead + 5);
      doc.text('HORÁRIO', margem + 9, yHead + 5);
      doc.text('CANDIDATO', margem + 27, yHead + 5);
      doc.text('CPF', margem + 91, yHead + 5);
      doc.text('DESPACHANTE', margem + 122, yHead + 5);
      doc.text('CONFERÊNCIA', margem + 157, yHead + 5);
    }

    // Rodapé da página
    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Emitido em ${agoraStr} • Portal G CAC`, margem, altura - 8);
    doc.text(`Página ${paginaNum}`, largura - margem, altura - 8, { align: 'right' });

    return yHead + 7.5;
  };

  let pagina = 1;
  let y = desenharCabecalho(pagina);

  ordenados.forEach((ag, index) => {
    const nomeLinhas = doc.splitTextToSize((ag.clienteNome || '').toUpperCase(), ehInstrutor ? 57 : 61);
    const despTexto = (ag.despachante || 'PARTICULAR').toUpperCase();
    const despLinhas = doc.splitTextToSize(despTexto, ehInstrutor ? 27 : 33);
    const armaTexto = (ag.arma || '—').toUpperCase();
    const armaLinhas = ehInstrutor ? doc.splitTextToSize(armaTexto, 41) : [];
    const localLinhas = ehInstrutor && ag.local ? doc.splitTextToSize(ag.local.toUpperCase(), 41) : [];
    const temContato = Boolean(ag.clienteContato?.trim());

    const linhasTexto = Math.max(
      nomeLinhas.length + (ehInstrutor ? 1 : 0),
      despLinhas.length + (ehInstrutor ? 1 : 0),
      ehInstrutor ? armaLinhas.length + localLinhas.length : 1
    );
    const alturaLinha = Math.max(ehInstrutor ? 15 : ehPsicologa ? 13 : 12, linhasTexto * 4.1 + (temContato ? 5 : 3.5));

    // Quebra de página se necessário
    if (y + alturaLinha > altura - 16) {
      doc.addPage();
      pagina += 1;
      y = desenharCabecalho(pagina);
    }

    // Fundo zebrado suave
    if (index % 2 === 1) {
      doc.setFillColor('#F9FAFB');
      doc.rect(margem, y, largura - margem * 2, alturaLinha, 'F');
    }

    // Borda inferior da linha
    doc.setDrawColor(BORDA);
    doc.line(margem, y + alturaLinha, largura - margem, y + alturaLinha);

    // Número
    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(String(index + 1), margem + 2, y + 5.5);

    // Horário
    doc.setTextColor(corPrimaria);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(ag.horario || '--:--', margem + (ehInstrutor ? 8 : 9), y + 5.5);

    if (ehInstrutor) {
      // Candidato + CPF + Contato
      doc.setTextColor(ESCURO);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text(nomeLinhas, margem + 24, y + 5);

      const ySubCand = y + 5 + nomeLinhas.length * 3.8;
      doc.setTextColor(CINZA);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      const infoCand = temContato
        ? `CPF: ${formatarCPF(ag.clienteCPF || '')} • ${formatarTelefone(ag.clienteContato)}`
        : `CPF: ${formatarCPF(ag.clienteCPF || '')}`;
      doc.text(infoCand, margem + 24, ySubCand);

      // Espécie(s) + Clube
      doc.setTextColor(ESCURO);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(armaLinhas, margem + 84, y + 5);
      if (localLinhas.length > 0) {
        doc.setTextColor(CINZA);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.text(localLinhas, margem + 84, y + 5 + armaLinhas.length * 3.6);
      }

      // Despachante + Status DPA Base
      doc.setTextColor(CINZA);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.text(despLinhas, margem + 128, y + 5);
      doc.setTextColor(ag.agendadoDpaBase ? '#047857' : '#B45309');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.0);
      doc.text(
        ag.agendadoDpaBase ? 'Agendado no DPA Base' : 'Agend. pendente DPA Base',
        margem + 128,
        y + 5 + despLinhas.length * 3.6 + 0.6
      );

      // Conferência de pista: [ ] Apto  [ ] Inapto  [ ] Falta  + Pgto
      const xCheck = margem + 157;
      doc.setDrawColor('#6B7280');
      doc.setLineWidth(0.3);
      doc.rect(xCheck, y + 2.4, 2.8, 2.8);
      doc.setTextColor(ESCURO);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.text('Apto', xCheck + 3.6, y + 4.7);

      doc.rect(xCheck + 13, y + 2.4, 2.8, 2.8);
      doc.text('Inapto', xCheck + 16.6, y + 4.7);

      doc.rect(xCheck, y + 6.6, 2.8, 2.8);
      doc.text('Falta', xCheck + 3.6, y + 8.9);

      doc.rect(xCheck + 13, y + 6.6, 2.8, 2.8);
      doc.text('Pago', xCheck + 16.6, y + 8.9);

      doc.setTextColor(CINZA);
      doc.setFontSize(6.5);
      doc.text(`R$ ${Number(ag.valor || 0).toFixed(0)}`, xCheck, y + 12.8);
    } else {
      // Nome + Contato abaixo (se preenchido)
      doc.setTextColor(ESCURO);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(nomeLinhas, margem + 27, y + 5.2);

      if (temContato) {
        doc.setTextColor(CINZA);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.text(
          `Tel: ${formatarTelefone(ag.clienteContato)}`,
          margem + 27,
          y + 5.2 + nomeLinhas.length * 4
        );
      }

      // CPF (+ Status DPA Base para Psicóloga)
      doc.setTextColor(ESCURO);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(formatarCPF(ag.clienteCPF || ''), margem + 91, y + 5.5);
      if (ehPsicologa) {
        doc.setTextColor(ag.agendadoDpaBase ? '#047857' : '#B45309');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        doc.text(
          ag.agendadoDpaBase ? 'Agendado no DPA Base' : 'Agend. pendente DPA Base',
          margem + 91,
          y + 9.8
        );
      }

      // Despachante
      doc.setTextColor(CINZA);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(despLinhas, margem + 122, y + 5.2);

      // Caixinhas de conferência para riscar na caneta (OK / Falta / Pgto)
      const xCheck = margem + 157;
      doc.setDrawColor('#6B7280');
      doc.setLineWidth(0.3);
      doc.rect(xCheck, y + 2.8, 3.2, 3.2);
      doc.setTextColor(ESCURO);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.text('OK', xCheck + 4.2, y + 5.3);

      doc.rect(xCheck + 12, y + 2.8, 3.2, 3.2);
      doc.text('Falta', xCheck + 16.2, y + 5.3);

      doc.setTextColor(CINZA);
      doc.setFontSize(6.8);
      doc.text('Pgto: ___________', xCheck, y + 10);
    }

    y += alturaLinha;
  });

  return doc.output('blob');
}

export async function imprimirPautaDoDia(
  dataIso: string,
  agendamentosDoDia: Agendamento[]
): Promise<void> {
  const blob = await gerarPdfPautaDiaBlob(dataIso, agendamentosDoDia);
  const url = URL.createObjectURL(blob);

  const novaAba = window.open(url, '_blank');
  if (!novaAba) {
    // Fallback para download caso o navegador/iPhone bloqueie popup
    const link = document.createElement('a');
    link.href = url;
    link.download = `PAUTA_AGENDAMENTOS_${dataIso}.pdf`;
    link.click();
  }

  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
