import jsPDF from 'jspdf';
import { CursoTreinamento } from '../types';
import { formatarCPF, formatarTelefone } from '../utils/formatters';

const AMBAR_IAT = '#D97706';
const ESCURO = '#111827';
const CINZA = '#4B5563';
const BORDA = '#D1D5DB';

export async function imprimirPautaCurso(curso: CursoTreinamento): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const margem = 12;

  let nomeEscola = 'PORTAL G CAC';
  let subtitulo = 'Instrutor de Armamento e Tiro (IAT)';
  let logoBase64 = '';

  try {
    const raw = localStorage.getItem('gcac_usuario');
    if (raw) {
      const u = JSON.parse(raw);
      nomeEscola = (
        u.dadosEmpresa?.razaoSocialFantasia ||
        u.dadosEmpresa?.nome ||
        u.empresaNome ||
        u.nome ||
        'PORTAL G CAC'
      ).toUpperCase();
      const resp = u.dadosEmpresa?.responsavelNome || u.nome || '';
      const iat = u.dadosEmpresa?.numeroIat ? ` • ${u.dadosEmpresa.numeroIat}` : '';
      subtitulo = resp ? `Instrutor: ${resp}${iat}` : subtitulo;
      if (u.dadosEmpresa?.logoUrl) logoBase64 = u.dadosEmpresa.logoUrl;
    }
  } catch {
    // fallback silencioso
  }

  const dataBr = curso.data ? curso.data.split('-').reverse().join('/') : '--/--/----';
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
        const format = logoBase64.startsWith('data:image/jpeg') || logoBase64.startsWith('data:image/jpg')
          ? 'JPEG'
          : logoBase64.startsWith('data:image/webp')
            ? 'WEBP'
            : 'PNG';
        doc.addImage(logoBase64, format, margem, 10, 18, 18);
        xTexto = margem + 22;
      } catch {
        // ignore
      }
    }

    const boxW = 46;
    const boxX = largura - margem - boxW;
    const larguraHeader = Math.max(60, boxX - xTexto - 4);

    let yCursor = 14.5;
    doc.setTextColor(ESCURO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const lEscola = doc.splitTextToSize(nomeEscola, larguraHeader);
    doc.text(lEscola, xTexto, yCursor);
    yCursor += lEscola.length * 4.6;

    doc.setTextColor(AMBAR_IAT);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const lTitulo = doc.splitTextToSize(
      `LISTA DE PRESENÇA — ${curso.modalidade.toUpperCase()}: ${curso.titulo.toUpperCase()}`,
      larguraHeader
    );
    doc.text(lTitulo, xTexto, yCursor);
    yCursor += lTitulo.length * 3.8 + 0.6;

    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const lSub = doc.splitTextToSize(
      `${subtitulo}${curso.local ? `  |  Local: ${curso.local}` : ''}`,
      larguraHeader
    );
    doc.text(lSub, xTexto, yCursor);
    yCursor += lSub.length * 3.6;

    // Box direita
    doc.setFillColor('#FFFBEB');
    doc.setDrawColor('#F59E0B');
    doc.roundedRect(boxX, 10, boxW, 19, 2, 2, 'FD');
    doc.setTextColor(AMBAR_IAT);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(dataBr, boxX + boxW / 2, 16, { align: 'center' });
    doc.setTextColor(CINZA);
    doc.setFontSize(7.5);
    doc.text(curso.horario || 'Horário livre', boxX + boxW / 2, 20.8, { align: 'center' });
    doc.setTextColor(ESCURO);
    doc.setFontSize(8);
    doc.text(
      `${curso.alunos.length} / ${curso.vagas} ALUNOS`,
      boxX + boxW / 2,
      25.8,
      { align: 'center' }
    );

    const ySep = Math.max(32, yCursor + 2);
    doc.setDrawColor(AMBAR_IAT);
    doc.setLineWidth(0.6);
    doc.line(margem, ySep, largura - margem, ySep);
    doc.setLineWidth(0.2);

    const yHead = ySep + 4;
    doc.setFillColor(AMBAR_IAT);
    doc.rect(margem, yHead, largura - margem * 2, 7.5, 'F');
    doc.setTextColor('#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('#', margem + 2, yHead + 5);
    doc.text('ALUNO', margem + 9, yHead + 5);
    doc.text('CPF / CONTATO', margem + 78, yHead + 5);
    doc.text('PAGAMENTO', margem + 122, yHead + 5);
    doc.text('ASSINATURA / PRESENÇA', margem + 148, yHead + 5);

    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Emitido em ${agoraStr} • Portal G CAC`, margem, altura - 8);
    doc.text(`Página ${paginaNum}`, largura - margem, altura - 8, { align: 'right' });

    return yHead + 7.5;
  };

  let pagina = 1;
  let y = desenharCabecalho(pagina);

  const alunosOrdenados = [...curso.alunos].sort((a, b) => a.nome.localeCompare(b.nome));

  alunosOrdenados.forEach((al, idx) => {
    const nomeLinhas = doc.splitTextToSize(al.nome.toUpperCase(), 66);
    const alturaLinha = Math.max(12, nomeLinhas.length * 4.2 + 4.5);

    if (y + alturaLinha > altura - 20) {
      doc.addPage();
      pagina += 1;
      y = desenharCabecalho(pagina);
    }

    if (idx % 2 === 1) {
      doc.setFillColor('#F9FAFB');
      doc.rect(margem, y, largura - margem * 2, alturaLinha, 'F');
    }

    doc.setDrawColor(BORDA);
    doc.line(margem, y + alturaLinha, largura - margem, y + alturaLinha);

    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(String(idx + 1), margem + 2, y + 6);

    doc.setTextColor(ESCURO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(nomeLinhas, margem + 9, y + 5.5);

    doc.setTextColor(CINZA);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(al.cpf ? formatarCPF(al.cpf) : '—', margem + 78, y + 5.2);
    if (al.contato) {
      doc.text(formatarTelefone(al.contato), margem + 78, y + 9.2);
    }

    const pgtoLabel =
      al.statusPagamento === 'pago'
        ? `PAGO (R$ ${Number(al.valorPago || 0).toFixed(0)})`
        : al.statusPagamento === 'parcial'
          ? `PARCIAL (R$ ${Number(al.valorPago || 0).toFixed(0)})`
          : al.statusPagamento === 'cortesia'
            ? 'CORTESIA'
            : `A RECEBER (R$ ${Number(al.valorInscricao || 0).toFixed(0)})`;

    doc.setTextColor(al.statusPagamento === 'pago' ? '#047857' : ESCURO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(pgtoLabel, margem + 122, y + 6);

    doc.setDrawColor('#9CA3AF');
    doc.line(margem + 148, y + alturaLinha - 3.5, largura - margem - 2, y + alturaLinha - 3.5);

    y += alturaLinha;
  });

  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const novaAba = window.open(url, '_blank');
  if (!novaAba) {
    const a = document.createElement('a');
    a.href = url;
    a.download = `LISTA_CURSO_${curso.data || 'TURMA'}.pdf`;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
