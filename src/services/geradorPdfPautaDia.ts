import jsPDF from 'jspdf';
import { Agendamento } from '../types';
import { formatarDataParaWhatsApp } from '../utils/agendamentoFormatador';
import { formatarCPF, formatarTelefone } from '../utils/formatters';

const ROXO_PSICO = '#6D28D9';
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
  let logoBase64 = '';
  let ehEmpresaPrincipal = false;

  try {
    const raw = localStorage.getItem('gcac_usuario');
    if (raw) {
      const u = JSON.parse(raw);
      ehPsicologa = u.tipoConta === 'psicologa';
      ehEmpresaPrincipal =
        u.empresaId === '00000000-0000-0000-0000-000000000001' &&
        u.tipoConta !== 'cac_individual' &&
        u.tipoConta !== 'psicologa';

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

  const corPrimaria = ehPsicologa ? ROXO_PSICO : AZUL_BRAND;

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

  const desenharCabecalho = (paginaNum: number) => {
    let xTexto = margem;
    if (logoBase64) {
      try {
        let format = 'PNG';
        if (logoBase64.startsWith('data:image/jpeg') || logoBase64.startsWith('data:image/jpg')) {
          format = 'JPEG';
        } else if (logoBase64.startsWith('data:image/webp')) {
          format = 'WEBP';
        }
        doc.addImage(logoBase64, format, margem, 10, 18, 18);
        xTexto = margem + 22;
      } catch {
        // ignora erro de imagem
      }
    }

    doc.setTextColor(ESCURO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(nomeClinica, xTexto, 15.5);

    doc.setTextColor(corPrimaria);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      ehPsicologa
        ? 'PAUTA DO DIA — LAUDO DE APTIDÃO PSICOLÓGICA (MANUSEIO DE ARMA DE FOGO)'
        : 'PAUTA DIÁRIA DE AGENDAMENTOS DE LAUDOS',
      xTexto,
      20.5
    );

    if (subtituloProf) {
      doc.setTextColor(CINZA);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(subtituloProf, xTexto, 25.5);
    }

    // Caixa da data à direita
    const boxW = 52;
    const boxX = largura - margem - boxW;
    doc.setFillColor(FUNDO_CABECALHO);
    doc.setDrawColor(BORDA);
    doc.roundedRect(boxX, 10, boxW, 18, 2, 2, 'FD');

    doc.setTextColor(corPrimaria);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(dataBr, boxX + boxW / 2, 16, { align: 'center' });

    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const diaSemana = dataFormatada.split(' ').slice(1).join(' ');
    doc.text(diaSemana || '', boxX + boxW / 2, 20.5, { align: 'center' });

    doc.setTextColor(ESCURO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(
      `${ordenados.length} ${ordenados.length === 1 ? 'CANDIDATO' : 'CANDIDATOS'}`,
      boxX + boxW / 2,
      25.5,
      { align: 'center' }
    );

    // Linha separadora
    doc.setDrawColor(corPrimaria);
    doc.setLineWidth(0.6);
    doc.line(margem, 31, largura - margem, 31);
    doc.setLineWidth(0.2);

    // Cabeçalho da Tabela
    const yHead = 36;
    doc.setFillColor(corPrimaria);
    doc.rect(margem, yHead, largura - margem * 2, 7.5, 'F');

    doc.setTextColor('#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);

    doc.text('#', margem + 2, yHead + 5);
    doc.text('HORÁRIO', margem + 9, yHead + 5);
    doc.text('CANDIDATO', margem + 27, yHead + 5);
    doc.text('CPF', margem + 91, yHead + 5);
    doc.text('DESPACHANTE', margem + 122, yHead + 5);
    doc.text('CONFERÊNCIA', margem + 157, yHead + 5);

    // Rodapé da página
    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Emitido em ${agoraStr} • Portal G CAC`, margem, altura - 8);
    doc.text(`Página ${paginaNum}`, largura - margem, altura - 8, { align: 'right' });
  };

  let pagina = 1;
  desenharCabecalho(pagina);
  let y = 43.5;

  ordenados.forEach((ag, index) => {
    const nomeLinhas = doc.splitTextToSize((ag.clienteNome || '').toUpperCase(), 61);
    const despTexto = (ag.despachante || 'PARTICULAR').toUpperCase();
    const despLinhas = doc.splitTextToSize(despTexto, 33);
    const temContato = Boolean(ag.clienteContato?.trim());

    const linhasTexto = Math.max(nomeLinhas.length, despLinhas.length);
    const alturaLinha = Math.max(12, linhasTexto * 4.2 + (temContato ? 5.5 : 3.5));

    // Quebra de página se necessário
    if (y + alturaLinha > altura - 16) {
      doc.addPage();
      pagina += 1;
      desenharCabecalho(pagina);
      y = 43.5;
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
    doc.setFontSize(9);
    doc.text(ag.horario || '--:--', margem + 9, y + 5.5);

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

    // CPF
    doc.setTextColor(ESCURO);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(formatarCPF(ag.clienteCPF || ''), margem + 91, y + 5.5);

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
