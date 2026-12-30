import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { formatarCPF } from '../utils/formatters';

async function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function obterLogoOficialBase64(): Promise<string> {
  const baseUrl = typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';
  const cacheBuster = `?v=${Date.now()}`;
  let ehEmpresaPrincipal = false;
  let customLogo = '';
  try {
    const dadosUsuario = localStorage.getItem('gcac_usuario');
    if (dadosUsuario) {
      const u = JSON.parse(dadosUsuario);
      ehEmpresaPrincipal = u.empresaId === '00000000-0000-0000-0000-000000000001' && u.tipoConta !== 'cac_individual';
      customLogo = u.dadosEmpresa?.logoUrl || '';
    }
  } catch { /* ignore */ }

  // Para outras empresas do Portal G CAC (não sendo o escritório principal), prioriza a logo própria da empresa ou a logo do Portal G CAC
  if (!ehEmpresaPrincipal) {
    if (customLogo) {
      if (customLogo.startsWith('data:image/')) return customLogo;
      try {
        const res = await fetch(customLogo);
        if (res.ok) {
          const blob = await res.blob();
          const b64 = await blobParaBase64(blob);
          if (b64) return b64;
        }
      } catch { /* fallback portal */ }
    }
    const logosPortal = [
      `${baseUrl}/LOGO PORTAL G CAC 2 SEM FRASE.png${cacheBuster}`,
      `/LOGO PORTAL G CAC 2 SEM FRASE.png${cacheBuster}`
    ];
    for (const path of logosPortal) {
      try {
        const res = await fetch(encodeURI(path));
        if (res.ok) {
          const blob = await res.blob();
          const b64 = await blobParaBase64(blob);
          if (b64) return b64;
        }
      } catch { /* continue */ }
    }
    return '';
  }

  // 1. Prioridade máxima em declarações do escritório principal: Logo oficial para documentos impressos com a frase "DESPACHANTE BÉLICO" em PRETO nítido
  const logosPretasDocumento = [
    `${baseUrl}/logo_oficial_documentos.png${cacheBuster}`,
    `/logo_oficial_documentos.png${cacheBuster}`,
    `logo_oficial_documentos.png${cacheBuster}`,
    `${baseUrl}/LOGO CORRETA.png${cacheBuster}`,
    `/LOGO CORRETA.png${cacheBuster}`,
    `LOGO CORRETA.png${cacheBuster}`
  ];

  for (const path of logosPretasDocumento) {
    try {
      const res = await fetch(encodeURI(path));
      if (res.ok) {
        const blob = await res.blob();
        const base64 = await blobParaBase64(blob);
        if (base64) return base64;
      }
    } catch {
      // continua para a próxima tentativa
    }
  }

  // 2. Fallback caso as imagens locais não estejam acessíveis
  try {
    const dadosUsuario = localStorage.getItem('gcac_usuario');
    if (dadosUsuario) {
      const u = JSON.parse(dadosUsuario);
      const customLogo = u.dadosEmpresa?.logoUrl;
      if (customLogo) {
        if (customLogo.startsWith('data:image/')) {
          return customLogo;
        }
        try {
          const res = await fetch(customLogo);
          if (res.ok) {
            const blob = await res.blob();
            const b64 = await blobParaBase64(blob);
            if (b64) return b64;
          }
        } catch (e) {
          console.warn('Erro ao carregar logo secundária:', e);
        }
      }
    }
  } catch (e) {
    console.warn('Erro ao ler dados da empresa:', e);
  }

  return '';
}

export interface AnexoDeclaracao {
  imagemBase64: string;
  tipo?: string;
  titulo?: string;
}

export async function gerarPdfDeclaracaoBlob(
  titulo: string, 
  textoHtml: string, 
  nomeCliente: string,
  cpfCliente?: string,
  anexo?: AnexoDeclaracao,
  dadosExtras?: { 
    enderecoCliente?: string;
    assinanteNome?: string;
    assinanteCpf?: string;
    tipoAssinante?: string;
    semLogo?: boolean;
  }
): Promise<Blob> {
  let cidadeEmpresa = 'Jataí';
  let estadoEmpresa = 'GO';

  try {
    const dadosUsuario = localStorage.getItem('gcac_usuario');
    if (dadosUsuario) {
      const u = JSON.parse(dadosUsuario);
      if (u.dadosEmpresa?.cidade) {
        cidadeEmpresa = u.dadosEmpresa.cidade;
      }
      if (u.dadosEmpresa?.estado) {
        estadoEmpresa = u.dadosEmpresa.estado;
      }
    }
  } catch (err) {
    console.error('Erro ao ler dados da empresa:', err);
  }

  // Carregar logo oficial (exceto quando explicitamente solicitado sem logo)
  const logoBase64 = dadosExtras?.semLogo ? '' : await obterLogoOficialBase64();

  // Definir nome e CPF para a assinatura (permite assinatura por terceiros quando indicado)
  const nomeAssinatura = (dadosExtras?.assinanteNome || nomeCliente).toUpperCase();
  const cpfAssinatura = dadosExtras?.assinanteCpf || cpfCliente;
  const cpfFormatado = cpfAssinatura ? formatarCPF(cpfAssinatura) : '';

  // Verificar se há imagem (print/foto) inserida no corpo da declaração ou se é texto longo (ex: Procuração)
  const contemImagem = textoHtml.toLowerCase().includes('<img');
  const textoSemTags = textoHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const ehProcuracao = titulo.toUpperCase().includes('PROCURA');
  const ehTextoLongo = ehProcuracao || textoSemTags.length > 1050;
  const modoCompacto = contemImagem || ehTextoLongo;

  // Ajustes de layout para garantir que declarações com foto ou procurações caibam com folga em 1 página com a assinatura
  const containerPadding = ehTextoLongo
    ? '30px 58px 26px 58px'
    : contemImagem
      ? '35px 65px 30px 65px'
      : '50px 75px 60px 75px';
  const logoWidth = ehTextoLongo ? '118px' : contemImagem ? '125px' : '175px';
  const logoHeight = ehTextoLongo ? '118px' : contemImagem ? '125px' : '175px';
  const logoMarginBottom = ehTextoLongo ? '12px' : contemImagem ? '14px' : '25px';
  const tituloMarginBottom = ehTextoLongo ? '14px' : contemImagem ? '16px' : '28px';
  const dataMarginTop = ehTextoLongo ? '16px' : contemImagem ? '16px' : '30px';
  const dataMarginBottom = ehTextoLongo ? '14px' : contemImagem ? '14px' : '25px';
  const assinaturaMarginTop = ehTextoLongo ? '20px' : contemImagem ? '22px' : '35px';
  const corpoFontSize = ehTextoLongo ? '12.5px' : contemImagem ? '13px' : '13.5px';
  const corpoLineHeight = ehTextoLongo ? '1.46' : contemImagem ? '1.55' : '1.65';

  // Criar container DOM com layout A4 oficial para captura de alta resolução
  const container = document.createElement('div');
  container.className = 'pdf-render-declaracao-container';
  container.style.position = 'fixed';
  container.style.left = '0';
  container.style.top = '0';
  container.style.width = '794px'; // 210mm a 96 DPI
  container.style.minHeight = '1120px'; // Proporção exata da página A4 (297mm)
  container.style.padding = containerPadding;
  container.style.boxSizing = 'border-box';
  container.style.backgroundColor = '#FFFFFF';
  container.style.color = '#000000';
  container.style.fontFamily = 'Arial, Helvetica, sans-serif';
  container.style.fontSize = modoCompacto ? '12.5px' : '14px';
  container.style.lineHeight = modoCompacto ? '1.46' : '1.6';
  container.style.zIndex = '-99999';
  container.style.pointerEvents = 'none';
  container.style.opacity = '1';
  container.style.display = 'flex';
  container.style.flexDirection = 'column';
  container.style.justifyContent = 'space-between';

  const meses = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ];
  const hoje = new Date();
  const dataCurta = `${String(hoje.getDate()).padStart(2, '0')}/${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;
  const dataExtenso = `${cidadeEmpresa} - ${estadoEmpresa}, ${hoje.getDate()} de ${meses[hoje.getMonth()]} de ${hoje.getFullYear()}.`;

  const jaTemFechamento = textoHtml.toLowerCase().includes('por ser verdade');

  container.innerHTML = `
    <!-- Top Content -->
    <div style="flex: 1; display: flex; flex-direction: column;">
      <!-- Data no canto superior direito (ocultada quando semLogo para manter formato limpo de procuração) -->
      ${!dadosExtras?.semLogo ? `
      <div style="display: flex; justify-content: flex-end; font-size: 11.5px; font-weight: bold; color: #222222; margin-bottom: 2px; font-family: Arial, Helvetica, sans-serif;">
        ${dataCurta}
      </div>
      ` : ''}

      <!-- Logo Oficial Centralizada no Topo (conforme layout oficial de declarações GCAC) -->
      ${logoBase64 ? `
      <div style="display: flex; justify-content: center; align-items: center; margin-top: 2px; margin-bottom: ${logoMarginBottom};">
        <img src="${logoBase64}" alt="Logo GCAC Despachante Bélico" style="width: ${logoWidth}; height: ${logoHeight}; object-fit: contain;" />
      </div>
      ` : ''}

      <!-- Título da Declaração Centralizado em Negrito -->
      <div style="text-align: center; font-size: ${modoCompacto ? '15px' : '16px'}; font-weight: bold; margin-bottom: ${tituloMarginBottom}; text-transform: uppercase; color: #000000; font-family: Arial, Helvetica, sans-serif; letter-spacing: 0.5px;">
        ${titulo}
      </div>

      <!-- Corpo da Declaração Justificado -->
      <div style="text-align: justify; font-size: ${corpoFontSize}; color: #000000; font-family: Arial, Helvetica, sans-serif; line-height: ${corpoLineHeight}; word-wrap: break-word;">
        ${textoHtml}
      </div>

      <!-- Fechamento e Data Alinhados à Direita -->
      <div style="text-align: right; font-size: 12.5px; color: #000000; margin-top: ${dataMarginTop}; margin-bottom: ${dataMarginBottom}; font-family: Arial, Helvetica, sans-serif; line-height: 1.4;">
        ${!jaTemFechamento ? 'Por ser verdade, firmo o presente documento.<br>' : ''}
        ${dataExtenso}
      </div>
    </div>

    <!-- Linha de Assinatura Centralizada com Nome e CPF -->
    <div style="display: flex; flex-direction: column; align-items: center; margin-top: ${assinaturaMarginTop}; padding-bottom: 10px;">
      <div style="width: 340px; border-top: 1px solid #000000; margin-bottom: 6px;"></div>
      <span style="font-size: 13px; font-weight: bold; text-transform: uppercase; color: #000000; font-family: Arial, Helvetica, sans-serif;">${nomeAssinatura}</span>
      ${cpfFormatado ? `<span style="font-size: 12px; color: #222222; font-family: Arial, Helvetica, sans-serif; margin-top: 2px;">${cpfFormatado}</span>` : ''}
      ${dadosExtras?.tipoAssinante ? `<span style="font-size: 10px; color: #555555; text-transform: uppercase; font-family: Arial, Helvetica, sans-serif; margin-top: 2px;">(${dadosExtras.tipoAssinante})</span>` : ''}
    </div>
  `;

  document.body.appendChild(container);

  try {
    // Aguardar o carregamento de todas as imagens internas (incluindo a logo)
    const imgs = Array.from(container.querySelectorAll('img'));
    await Promise.all(
      imgs.map(img => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise<void>(res => {
          img.onload = () => res();
          img.onerror = () => res();
        });
      })
    );

    // Intervalo para renderização estável no DOM
    await new Promise(r => setTimeout(r, 60));

    // Captura com html2canvas em alta resolução (scale: 2)
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      logging: false,
      backgroundColor: '#FFFFFF',
      windowWidth: 794
    });

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidthMm = 210;
    const pageHeightMm = 297;

    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const totalHeightMm = (canvasHeight * pageWidthMm) / canvasWidth;

    const imgData = canvas.toDataURL('image/jpeg', 0.98);

    // Tolerância inteligente para caber em 1 página
    // Evita cortar a linha de assinatura para a página 2 (especialmente em Procuração e declarações com foto)
    const TOLERANCIA_UMA_PAGINA_MM = ehProcuracao ? 80 : modoCompacto ? 45 : 25;
    if (totalHeightMm <= pageHeightMm + TOLERANCIA_UMA_PAGINA_MM) {
      // Se excedeu por poucos milímetros, ajusta a escala suavemente para encaixar perfeitamente em 1 página
      const fatorEscala = totalHeightMm > pageHeightMm ? (pageHeightMm / totalHeightMm) : 1;
      const larguraRender = pageWidthMm * fatorEscala;
      const alturaRender = totalHeightMm * fatorEscala;
      const posX = (pageWidthMm - larguraRender) / 2;
      doc.addImage(imgData, 'JPEG', posX, 0, larguraRender, alturaRender, undefined, 'FAST');
    } else {
      // Caso exceda significativamente 1 página, aplica paginação fluida
      let heightLeft = totalHeightMm;
      let position = 0;

      doc.addImage(imgData, 'JPEG', 0, position, pageWidthMm, totalHeightMm, undefined, 'FAST');
      heightLeft -= pageHeightMm;

      while (heightLeft > 5) {
        position -= pageHeightMm;
        doc.addPage();
        doc.addImage(imgData, 'JPEG', 0, position, pageWidthMm, totalHeightMm, undefined, 'FAST');
        heightLeft -= pageHeightMm;
      }
    }

    // Se houver anexo (ex: foto/print do comprovante de endereço), adiciona página oficial de anexo
    if (anexo && anexo.imagemBase64) {
      const anexoContainer = document.createElement('div');
      anexoContainer.className = 'pdf-render-anexo-container';
      anexoContainer.style.position = 'fixed';
      anexoContainer.style.left = '0';
      anexoContainer.style.top = '0';
      anexoContainer.style.width = '794px'; // 210mm a 96 DPI
      anexoContainer.style.minHeight = '1120px'; // A4 (297mm)
      anexoContainer.style.padding = '40px 60px 40px 60px';
      anexoContainer.style.boxSizing = 'border-box';
      anexoContainer.style.backgroundColor = '#FFFFFF';
      anexoContainer.style.color = '#000000';
      anexoContainer.style.fontFamily = 'Arial, Helvetica, sans-serif';
      anexoContainer.style.zIndex = '-99999';
      anexoContainer.style.pointerEvents = 'none';
      anexoContainer.style.display = 'flex';
      anexoContainer.style.flexDirection = 'column';
      anexoContainer.style.justifyContent = 'space-between';

      anexoContainer.innerHTML = `
        <div>
          <!-- Topo com Logo e Título do Anexo -->
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #000000; padding-bottom: 12px; margin-bottom: 20px;">
            <div style="display: flex; align-items: center; gap: 14px;">
              ${logoBase64 ? `<img src="${logoBase64}" alt="Logo GCAC" style="width: 60px; height: 60px; object-fit: contain;" />` : ''}
              <div>
                <div style="font-size: 16px; font-weight: bold; text-transform: uppercase; color: #000000; letter-spacing: 0.5px;">
                  ANEXO — ${anexo.titulo || 'COMPROVANTE DE ENDEREÇO'}
                </div>
                <div style="font-size: 11px; color: #555555; margin-top: 3px;">
                  Documento comprobatório oficial anexado à declaração
                </div>
              </div>
            </div>
            <div style="text-align: right; font-size: 11px; color: #555555;">
              <div style="font-weight: bold; color: #000000;">Portal G CAC</div>
              <div>${dataExtenso}</div>
            </div>
          </div>

          <!-- Caixa de Identificação do Titular e Endereço -->
          <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px 16px; margin-bottom: 20px; font-size: 12px; line-height: 1.5;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
              <span><strong>Requerente / Titular:</strong> ${nomeCliente.toUpperCase()}</span>
              ${cpfFormatado ? `<span><strong>CPF:</strong> ${cpfFormatado}</span>` : ''}
            </div>
            ${dadosExtras?.enderecoCliente ? `<div><strong>Endereço Declarado:</strong> ${dadosExtras.enderecoCliente.toUpperCase()}</div>` : ''}
          </div>

          <!-- Imagem do Comprovante de Endereço -->
          <div style="display: flex; justify-content: center; align-items: center; min-height: 700px; max-height: 780px; background-color: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; box-sizing: border-box;">
            <img 
              src="${anexo.imagemBase64}" 
              alt="Comprovante de Endereço Anexo" 
              style="max-width: 100%; max-height: 750px; object-fit: contain; display: block;" 
            />
          </div>
        </div>

        <!-- Rodapé -->
        <div style="text-align: center; font-size: 10px; color: #666666; border-top: 1px solid #e2e8f0; padding-top: 10px; margin-top: 10px;">
          Documento comprobatório autenticado e anexado pelo despachante/requerente para fins de comprovação legal perante os órgãos públicos de fiscalização (SisGCorp / Sinarm).
        </div>
      `;

      document.body.appendChild(anexoContainer);

      try {
        const anexoImgs = Array.from(anexoContainer.querySelectorAll('img'));
        await Promise.all(
          anexoImgs.map(img => {
            if (img.complete && img.naturalWidth > 0) return Promise.resolve();
            return new Promise<void>(res => {
              img.onload = () => res();
              img.onerror = () => res();
            });
          })
        );
        await new Promise(r => setTimeout(r, 60));

        const anexoCanvas = await html2canvas(anexoContainer, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#FFFFFF',
          windowWidth: 794
        });

        const anexoImgData = anexoCanvas.toDataURL('image/jpeg', 0.98);
        doc.addPage();
        doc.addImage(anexoImgData, 'JPEG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
      } finally {
        if (document.body.contains(anexoContainer)) {
          document.body.removeChild(anexoContainer);
        }
      }
    }

    return doc.output('blob');
  } catch (err) {
    console.error('Erro na renderização do PDF da declaração:', err);
    throw err;
  } finally {
    if (document.body.contains(container)) {
      document.body.removeChild(container);
    }
  }
}

export interface ArmaAnexoAUsoRestrito {
  produto: string;
  marca: string;
  modelo: string;
  calibre: string;
  quantidade: string;
}

export interface DadosAnexoAUsoRestrito {
  cargo: string;
  nome: string;
  identificacao: string;
  cpf: string;
  email: string;
  endereco: string;
  cidadeUf: string;
  telefone: string;
  dataRequerimento: string; // DD/MM/AAAA
  armas: ArmaAnexoAUsoRestrito[];
}

function escaparHtml(valor?: string): string {
  return (valor || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function montarHtmlAnexoAUsoRestrito(dados: DadosAnexoAUsoRestrito): string {
  const cpfFmt = dados.cpf ? formatarCPF(dados.cpf) : '';
  const cargo = escaparHtml(dados.cargo || 'CAC');
  const nome = escaparHtml(dados.nome || '');
  const identificacao = escaparHtml(dados.identificacao || '');
  const email = escaparHtml(dados.email || '');
  const endereco = escaparHtml(dados.endereco || '');
  const cidadeUf = escaparHtml(dados.cidadeUf || '');
  const telefone = escaparHtml(dados.telefone || '');
  const dataReq = escaparHtml(dados.dataRequerimento || '');

  // Garante pelo menos 2 linhas na tabela de armas (igual ao formulário oficial, com "-" na linha vazia)
  const linhasArmas: ArmaAnexoAUsoRestrito[] = [...(dados.armas || [])];
  if (linhasArmas.length === 0) {
    linhasArmas.push({ produto: '', marca: '', modelo: '', calibre: '', quantidade: '' });
  }
  if (linhasArmas.length === 1) {
    linhasArmas.push({ produto: '-', marca: '-', modelo: '-', calibre: '-', quantidade: '-' });
  }

  const linhasArmasHtml = linhasArmas
    .map((arma, idx) => {
      const linhaVazia =
        arma.produto === '-' &&
        arma.marca === '-' &&
        arma.modelo === '-' &&
        arma.calibre === '-' &&
        arma.quantidade === '-';
      const align = linhaVazia ? 'center' : 'left';
      const borderBottom = idx === linhasArmas.length - 1 ? 'border-bottom: none;' : 'border-bottom: 1px solid #000000;';
      return `
        <tr>
          <td style="border-top: 1px solid #000000; border-right: 1px solid #000000; ${borderBottom} padding: 5px 8px 8px 8px; vertical-align: middle; text-align: ${align}; width: 29%;">${escaparHtml(arma.produto || '-')}</td>
          <td style="border-top: 1px solid #000000; border-right: 1px solid #000000; ${borderBottom} padding: 5px 8px 8px 8px; vertical-align: middle; text-align: ${align}; width: 13%;">${escaparHtml(arma.marca || '-')}</td>
          <td style="border-top: 1px solid #000000; border-right: 1px solid #000000; ${borderBottom} padding: 5px 8px 8px 8px; vertical-align: middle; text-align: ${align}; width: 17%;">${escaparHtml(arma.modelo || '-')}</td>
          <td style="border-top: 1px solid #000000; border-right: 1px solid #000000; ${borderBottom} padding: 5px 8px 8px 8px; vertical-align: middle; text-align: ${align}; width: 16%;">${escaparHtml(arma.calibre || '-')}</td>
          <td style="border-top: 1px solid #000000; ${borderBottom} padding: 5px 8px 8px 8px; vertical-align: middle; text-align: ${align}; width: 25%;">${escaparHtml(arma.quantidade || '-')}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <div style="width: 100%; background-color: #FFFFFF; color: #000000; font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; line-height: 1.4; box-sizing: border-box;">
      <!-- Cabeçalho oficial SEM LOGO DO ESCRITÓRIO -->
      <div style="text-align: center; margin-bottom: 10px; line-height: 1.45;">
        <div style="font-size: 12px; font-weight: normal; color: #000000;">ANEXO A</div>
        <div style="font-size: 12px; font-weight: normal; color: #000000;">MODELO DE REQUERIMENTO PARA AUTORIZAÇÃO DE AQUISIÇÃO DE ARMA DE FOGO DE USO RESTRITO</div>
      </div>

      <!-- Quadro Principal (100% fiel ao Anexo A) -->
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #000000; table-layout: fixed;">
        <!-- Faixa Título -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; text-align: center; font-weight: bold; padding: 6px 8px 9px 8px; vertical-align: middle; font-size: 12px; color: #000000;">
            REQUERIMENTO PARA AUTORIZAÇÃO DE AQUISIÇÃO DE ARMA DE FOGO DE USO RESTRITO
          </td>
        </tr>

        <!-- 1. IDENTIFICAÇÃO DO ADQUIRENTE -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 5px 8px 8px 8px; vertical-align: middle; font-size: 11.5px; color: #000000;">
            1. IDENTIFICAÇÃO DO ADQUIRENTE
          </td>
        </tr>
        <tr>
          <td style="padding: 0; border: 1px solid #000000;">
            <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <tr>
                <td style="border-right: 1px solid #000000; border-bottom: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; width: 31%;">
                  Cargo: ${cargo}
                </td>
                <td colspan="2" style="border-bottom: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; width: 69%;">
                  Nome: ${nome}
                </td>
              </tr>
              <tr>
                <td style="border-right: 1px solid #000000; border-bottom: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; width: 31%;">
                  Identificação: ${identificacao}
                </td>
                <td style="border-right: 1px solid #000000; border-bottom: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; width: 29%;">
                  CPF: ${escaparHtml(cpfFmt)}
                </td>
                <td style="border-bottom: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; width: 40%; word-break: break-word;">
                  E-mail: ${email}
                </td>
              </tr>
              <tr>
                <td colspan="3" style="border-bottom: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle;">
                  Endereço: ${endereco}
                </td>
              </tr>
              <tr>
                <td colspan="2" style="border-right: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; width: 60%;">
                  Cidade/UF: ${cidadeUf}
                </td>
                <td style="padding: 5px 8px 8px 8px; vertical-align: middle; width: 40%;">
                  Telefone: ${telefone}
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- 2. ARMAS A SEREM ADQUIRIDAS -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 5px 8px 8px 8px; vertical-align: middle; font-size: 11.5px; color: #000000;">
            2. ARMAS A SEREM ADQUIRIDAS
          </td>
        </tr>
        <tr>
          <td style="padding: 0; border: 1px solid #000000;">
            <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <tr>
                <th style="border-right: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; text-align: center; font-weight: normal; width: 29%;">Produtos</th>
                <th style="border-right: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; text-align: center; font-weight: normal; width: 13%;">Marca</th>
                <th style="border-right: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; text-align: center; font-weight: normal; width: 17%;">Modelo</th>
                <th style="border-right: 1px solid #000000; padding: 5px 8px 8px 8px; vertical-align: middle; text-align: center; font-weight: normal; width: 16%;">Calibre</th>
                <th style="padding: 5px 8px 8px 8px; vertical-align: middle; text-align: center; font-weight: normal; width: 25%;">Quantidade</th>
              </tr>
              ${linhasArmasHtml}
            </table>
          </td>
        </tr>

        <!-- 3. ANEXOS -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 5px 8px 8px 8px; vertical-align: middle; font-size: 11.5px; color: #000000;">
            3. ANEXOS
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 6px 8px 11px 8px; vertical-align: middle;">
            (conforme previsto no §3º do art. 6º desta Portaria)
          </td>
        </tr>

        <!-- 4. SOLICITAÇÃO DE AUTORIZAÇÃO -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 5px 8px 8px 8px; vertical-align: middle; font-size: 11.5px; color: #000000;">
            4. SOLICITAÇÃO DE AUTORIZAÇÃO
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 8px 8px 12px 8px;">
            <div style="margin-bottom: 4px;">
              Requeiro autorização para aquisição da(s) armas de fogo de uso restrito relacionada(s) no item 2 (ARMAS A SEREM ADQUIRIDAS).
            </div>
            <div style="margin-bottom: 16px;">
              A quantidade de arma(s) de fogo a ser(em) adquirida(s), somada(s) às que já possuo, não excede o previsto no art. 2º da portaria conjunta COLOG/C EX e DPA/PF nº 01, de 29 de novembro de 2024.
            </div>
            <div style="margin-bottom: 30px;">
              ${dataReq}
            </div>
            <div style="text-align: center; line-height: 1.5;">
              <div>Assinatura digital (.gov.br ou ICP-Brasil)</div>
              <div>Requerente</div>
              <div>${nome}</div>
            </div>
          </td>
        </tr>

        <!-- 5. ANUÊNCIA DO ÓRGÃO DE VINCULAÇÃO DO ADQUIRENTE -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 5px 8px 8px 8px; vertical-align: middle; font-size: 11.5px; color: #000000;">
            5. ANUÊNCIA DO ÓRGÃO DE VINCULAÇÃO DO ADQUIRENTE
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 8px 8px 12px 8px;">
            <div>( &nbsp; ) Favorável</div>
            <div>Encaminhe-se à Polícia Federal</div>
            <div>( &nbsp; ) Desfavorável</div>
            <div style="margin-bottom: 22px;">Motivos:</div>
            <div style="text-align: center; line-height: 1.5;">
              <div>Assinatura digital (.gov.br ou ICP-Brasil)</div>
              <div>Órgão de vinculação</div>
            </div>
          </td>
        </tr>

        <!-- 6. DECISÃO DO SINARM -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 5px 8px 8px 8px; vertical-align: middle; font-size: 11.5px; color: #000000;">
            6. DECISÃO DO SINARM
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 8px 8px 12px 8px;">
            <div>( &nbsp; ) Favorável</div>
            <div style="margin-bottom: 12px;">Encaminhe-se ao Serviço de Fiscalização de Produtos Controlados (SFPC) da ________ RM para autorização.</div>
            <div>( &nbsp; ) Desfavorável</div>
            <div style="margin-bottom: 34px;">Motivos: ____________________________________________________________________________</div>
            <div style="text-align: center; line-height: 1.5;">
              <div>Assinatura digital (.gov.br ou ICP-Brasil)</div>
            </div>
          </td>
        </tr>

        <!-- 7. DESPACHO DO SFPC/RM -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 5px 8px 8px 8px; vertical-align: middle; font-size: 11.5px; color: #000000;">
            7. DESPACHO DO SFPC/RM
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 8px 8px 12px 8px;">
            <div>( &nbsp; ) Deferido em ________ de ____/____/____ &nbsp; Validade da autorização : até ____/____/____ .</div>
            <div>- Informe-se à Polícia Federal.</div>
            <div>( &nbsp; ) Indeferido em ________ de ____/____/____</div>
            <div style="margin-bottom: 44px;">Motivos:</div>
            <div style="text-align: center;">SFPC</div>
          </td>
        </tr>
      </table>
    </div>
  `;
}

export async function gerarPdfAnexoAUsoRestritoBlob(dados: DadosAnexoAUsoRestrito): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const tableW = pageWidth - marginX * 2; // 182mm

  const cpfFmt = dados.cpf ? formatarCPF(dados.cpf) : '';
  const cargo = dados.cargo || 'CAC';
  const nome = dados.nome || '';
  const identificacao = dados.identificacao || '';
  const email = dados.email || '';
  const endereco = dados.endereco || '';
  const cidadeUf = dados.cidadeUf || '';
  const telefone = dados.telefone || '';
  const dataReq = dados.dataRequerimento || '';

  doc.setDrawColor(0, 0, 0);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.25);

  // Cabeçalho oficial SEM LOGO DO ESCRITÓRIO
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('ANEXO A', pageWidth / 2, 12, { align: 'center' });
  doc.setFontSize(9.5);
  doc.text(
    'MODELO DE REQUERIMENTO PARA AUTORIZAÇÃO DE AQUISIÇÃO DE ARMA DE FOGO DE USO RESTRITO',
    pageWidth / 2,
    16.8,
    { align: 'center' }
  );

  let y = 20.5;

  const drawGrayBar = (texto: string, altura: number, bold = false, centered = false) => {
    doc.setFillColor(217, 217, 217);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, tableW, altura, 'FD');
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 9);
    if (centered) {
      doc.text(texto, pageWidth / 2, y + altura / 2, { align: 'center', baseline: 'middle' });
    } else {
      doc.text(texto, marginX + 2.5, y + altura / 2, { baseline: 'middle' });
    }
    y += altura;
  };

  interface CelulaLinha {
    largura: number;
    texto: string;
    align?: 'left' | 'center';
  }

  const drawTableRow = (celulas: CelulaLinha[], minHeight = 7.2, fontSize = 8.8) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    const padX = 2.2;
    const padY = 2.1;
    const lineH = 3.9;

    const linhasPorCelula = celulas.map((cel) => {
      const maxW = Math.max(8, cel.largura - padX * 2);
      const linhas = doc.splitTextToSize(cel.texto || '', maxW) as string[];
      return linhas.length > 0 ? linhas : [''];
    });

    const maxLinhas = Math.max(...linhasPorCelula.map((l) => l.length));
    const altura = Math.max(minHeight, maxLinhas * lineH + padY * 2);

    let x = marginX;
    celulas.forEach((cel, idx) => {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.rect(x, y, cel.largura, altura, 'S');

      const linhas = linhasPorCelula[idx];
      const blocoAltura = linhas.length * lineH;
      const startY = y + (altura - blocoAltura) / 2 + lineH / 2;

      linhas.forEach((linha, lineIdx) => {
        const textoY = startY + lineIdx * lineH;
        if (cel.align === 'center') {
          doc.text(linha, x + cel.largura / 2, textoY, { align: 'center', baseline: 'middle' });
        } else {
          doc.text(linha, x + padX, textoY, { baseline: 'middle' });
        }
      });

      x += cel.largura;
    });

    y += altura;
  };

  // Faixa título principal
  drawGrayBar('REQUERIMENTO PARA AUTORIZAÇÃO DE AQUISIÇÃO DE ARMA DE FOGO DE USO RESTRITO', 7.4, true, true);

  // 1. IDENTIFICAÇÃO DO ADQUIRENTE
  drawGrayBar('1. IDENTIFICAÇÃO DO ADQUIRENTE', 6.4);
  drawTableRow([
    { largura: 56, texto: `Cargo: ${cargo}` },
    { largura: tableW - 56, texto: `Nome: ${nome}` },
  ]);
  drawTableRow([
    { largura: 56, texto: `Identificação: ${identificacao}` },
    { largura: 52, texto: `CPF: ${cpfFmt}` },
    { largura: tableW - 108, texto: `E-mail: ${email}` },
  ]);
  drawTableRow([{ largura: tableW, texto: `Endereço: ${endereco}` }]);
  drawTableRow([
    { largura: 108, texto: `Cidade/UF: ${cidadeUf}` },
    { largura: tableW - 108, texto: `Telefone: ${telefone}` },
  ]);

  // 2. ARMAS A SEREM ADQUIRIDAS
  drawGrayBar('2. ARMAS A SEREM ADQUIRIDAS', 6.4);
  const colW = [52, 26, 32, 36, 36]; // soma = 182mm
  drawTableRow(
    [
      { largura: colW[0], texto: 'Produtos', align: 'center' },
      { largura: colW[1], texto: 'Marca', align: 'center' },
      { largura: colW[2], texto: 'Modelo', align: 'center' },
      { largura: colW[3], texto: 'Calibre', align: 'center' },
      { largura: colW[4], texto: 'Quantidade', align: 'center' },
    ],
    6.8,
    8.8
  );

  const linhasArmas: ArmaAnexoAUsoRestrito[] = [...(dados.armas || [])];
  if (linhasArmas.length === 0) {
    linhasArmas.push({ produto: '', marca: '', modelo: '', calibre: '', quantidade: '' });
  }
  if (linhasArmas.length === 1) {
    linhasArmas.push({ produto: '-', marca: '-', modelo: '-', calibre: '-', quantidade: '-' });
  }

  linhasArmas.forEach((arma) => {
    const linhaVazia =
      arma.produto === '-' &&
      arma.marca === '-' &&
      arma.modelo === '-' &&
      arma.calibre === '-' &&
      arma.quantidade === '-';
    const align = linhaVazia ? 'center' : 'left';
    drawTableRow(
      [
        { largura: colW[0], texto: arma.produto || '-', align },
        { largura: colW[1], texto: arma.marca || '-', align },
        { largura: colW[2], texto: arma.modelo || '-', align },
        { largura: colW[3], texto: arma.calibre || '-', align },
        { largura: colW[4], texto: arma.quantidade || '-', align },
      ],
      6.8,
      8.8
    );
  });

  // 3. ANEXOS
  drawGrayBar('3. ANEXOS', 6.4);
  drawTableRow([{ largura: tableW, texto: '(conforme previsto no §3º do art. 6º desta Portaria)' }], 8.5, 8.8);

  // 4. SOLICITAÇÃO DE AUTORIZAÇÃO
  drawGrayBar('4. SOLICITAÇÃO DE AUTORIZAÇÃO', 6.4);
  const hSec4 = 45;
  doc.rect(marginX, y, tableW, hSec4, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const p4a = doc.splitTextToSize(
    'Requeiro autorização para aquisição da(s) armas de fogo de uso restrito relacionada(s) no item 2 (ARMAS A SEREM ADQUIRIDAS).',
    tableW - 5
  ) as string[];
  const p4b = doc.splitTextToSize(
    'A quantidade de arma(s) de fogo a ser(em) adquirida(s), somada(s) às que já possuo, não excede o previsto no art. 2º da portaria conjunta COLOG/C EX e DPA/PF nº 01, de 29 de novembro de 2024.',
    tableW - 5
  ) as string[];

  let y4 = y + 4.8;
  p4a.forEach((l) => {
    doc.text(l, marginX + 2.5, y4);
    y4 += 4;
  });
  y4 += 0.6;
  p4b.forEach((l) => {
    doc.text(l, marginX + 2.5, y4);
    y4 += 4;
  });
  doc.text(dataReq, marginX + 2.5, y4 + 3.5);

  doc.text('Assinatura digital (.gov.br ou ICP-Brasil)', pageWidth / 2, y + hSec4 - 11.5, { align: 'center' });
  doc.text('Requerente', pageWidth / 2, y + hSec4 - 7.3, { align: 'center' });
  doc.text(nome, pageWidth / 2, y + hSec4 - 3.1, { align: 'center' });
  y += hSec4;

  // 5. ANUÊNCIA DO ÓRGÃO DE VINCULAÇÃO DO ADQUIRENTE
  drawGrayBar('5. ANUÊNCIA DO ÓRGÃO DE VINCULAÇÃO DO ADQUIRENTE', 6.4);
  const hSec5 = 34;
  doc.rect(marginX, y, tableW, hSec5, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text('(   ) Favorável', marginX + 2.5, y + 4.8);
  doc.text('Encaminhe-se à Polícia Federal', marginX + 2.5, y + 9.0);
  doc.text('(   ) Desfavorável', marginX + 2.5, y + 13.2);
  doc.text('Motivos:', marginX + 2.5, y + 17.4);
  doc.text('Assinatura digital (.gov.br ou ICP-Brasil)', pageWidth / 2, y + hSec5 - 7.5, { align: 'center' });
  doc.text('Órgão de vinculação', pageWidth / 2, y + hSec5 - 3.3, { align: 'center' });
  y += hSec5;

  // 6. DECISÃO DO SINARM
  drawGrayBar('6. DECISÃO DO SINARM', 6.4);
  const hSec6 = 38;
  doc.rect(marginX, y, tableW, hSec6, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text('(   ) Favorável', marginX + 2.5, y + 4.8);
  doc.text(
    'Encaminhe-se ao Serviço de Fiscalização de Produtos Controlados (SFPC) da ________ RM para autorização.',
    marginX + 2.5,
    y + 9.0
  );
  doc.text('(   ) Desfavorável', marginX + 2.5, y + 15.6);
  doc.text(
    'Motivos: ________________________________________________________________________________',
    marginX + 2.5,
    y + 19.8
  );
  doc.text('Assinatura digital (.gov.br ou ICP-Brasil)', pageWidth / 2, y + hSec6 - 3.5, { align: 'center' });
  y += hSec6;

  // 7. DESPACHO DO SFPC/RM
  drawGrayBar('7. DESPACHO DO SFPC/RM', 6.4);
  const hSec7 = Math.max(34, pageHeight - 12 - y);
  doc.rect(marginX, y, tableW, hSec7, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(
    '(   ) Deferido em ________ de ____/____/____   Validade da autorização : até ____/____/____ .',
    marginX + 2.5,
    y + 4.8
  );
  doc.text('- Informe-se à Polícia Federal.', marginX + 2.5, y + 9.0);
  doc.text('(   ) Indeferido em ________ de ____/____/____', marginX + 2.5, y + 13.2);
  doc.text('Motivos:', marginX + 2.5, y + 17.4);
  doc.text('SFPC', pageWidth / 2, y + hSec7 - 3.5, { align: 'center' });

  return doc.output('blob');
}

export interface DadosAnexoMTransferenciaSigma {
  adquirente: {
    nome: string;
    identidade: string;
    cpfCnpj: string;
    cr: string;
    telefone: string;
    email: string;
  };
  alienante: {
    nome: string;
    identidade: string;
    cpfCnpj: string;
    cr: string;
    telefone: string;
    email: string;
  };
  arma: {
    tipo: string;
    marca: string;
    modelo: string;
    calibre: string;
    numeroSerie: string;
    registroSigma: string;
    outrasEspecificacoes: string;
    acessorios: string;
  };
  acervoDestino: string;
  anexos: {
    taxaAquisicao: boolean;
    identificacaoAdquirente: boolean;
    identificacaoAlienante: boolean;
    crafArma: boolean;
  };
  localData: string;
}

function formatarCpfOuCnpj(valor?: string): string {
  const raw = (valor || '').trim();
  if (!raw) return '';
  const numeros = raw.replace(/\D/g, '');
  if (numeros.length === 11) return formatarCPF(numeros);
  if (numeros.length === 14) {
    return numeros.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  }
  return raw;
}

export function montarHtmlAnexoMTransferenciaSigma(dados: DadosAnexoMTransferenciaSigma): string {
  const adqNome = escaparHtml(dados.adquirente.nome || '');
  const adqId = escaparHtml(dados.adquirente.identidade || '');
  const adqCpf = escaparHtml(formatarCpfOuCnpj(dados.adquirente.cpfCnpj));
  const adqCr = escaparHtml(dados.adquirente.cr || '');
  const adqTel = escaparHtml(dados.adquirente.telefone || '');
  const adqEmail = escaparHtml(dados.adquirente.email || '');

  const aliNome = escaparHtml(dados.alienante.nome || '');
  const aliId = escaparHtml(dados.alienante.identidade || '');
  const aliCpf = escaparHtml(formatarCpfOuCnpj(dados.alienante.cpfCnpj));
  const aliCr = escaparHtml(dados.alienante.cr || '');
  const aliTel = escaparHtml(dados.alienante.telefone || '');
  const aliEmail = escaparHtml(dados.alienante.email || '');

  const armaTipo = escaparHtml(dados.arma.tipo || '');
  const armaMarca = escaparHtml(dados.arma.marca || '');
  const armaModelo = escaparHtml(dados.arma.modelo || '');
  const armaCalibre = escaparHtml(dados.arma.calibre || '');
  const armaSerie = escaparHtml(dados.arma.numeroSerie || '');
  const armaSigma = escaparHtml(dados.arma.registroSigma || '');
  const armaOutras = escaparHtml(dados.arma.outrasEspecificacoes || '');
  const armaAcessorios = escaparHtml(dados.arma.acessorios || '(quando for o caso)');

  const acervoDestino = escaparHtml(dados.acervoDestino || '');
  const localData = escaparHtml(dados.localData || '');

  const chk = (marcado: boolean) => (marcado ? '( x )' : '( &nbsp; )');

  const barraPreta = `<tr><td style="background-color: #000000; height: 4px; padding: 0; border: 1px solid #000000;"></td></tr>`;

  return `
    <div style="width: 100%; font-family: 'Times New Roman', Times, serif; color: #000000; font-size: 13px; line-height: 1.45; box-sizing: border-box;">
      <!-- PÁGINA 1 -->
      <div style="background-color: #FFFFFF; padding: 28px 36px 42px 36px; box-shadow: 0 4px 18px rgba(0,0,0,0.18); margin-bottom: 24px;">
        <!-- Cabeçalho Oficial -->
        <div style="text-align: center; margin-bottom: 16px; line-height: 1.4;">
          <div style="font-size: 14px;">Anexo M</div>
          <div style="font-size: 14px;">REQUERIMENTO PARA TRANSFERÊNCIA–</div>
          <div style="font-size: 14px;">SIGMA PARA SIGMA</div>
          <div style="font-size: 13.5px;">(colecionador, atirador desportivo, caçador e entidade de tiro)</div>
        </div>

        <table style="width: 100%; border-collapse: collapse; border: 1px solid #000000; table-layout: fixed;">
          <!-- IDENTIFICAÇÃO DO ADQUIRENTE -->
          ${barraPreta}
          <tr>
            <td style="background-color: #DFDFDF; border: 1px solid #000000; text-align: center; padding: 5px 8px; font-size: 13px;">
              IDENTIFICAÇÃO DO ADQUIRENTE
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #000000; padding: 8px 6px 14px 6px;">
              <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
                <tr>
                  <td style="width: 60%; vertical-align: top; padding-right: 8px; word-break: break-word;">
                    <div>Nome/Razão: ${adqNome}</div>
                    <div>CPF/CNPJ: ${adqCpf}</div>
                    <div style="margin-top: 12px;">Telefone: ${adqTel}</div>
                  </td>
                  <td style="width: 40%; vertical-align: top; word-break: break-word;">
                    <div>Identidade (se CAC): ${adqId}</div>
                    <div>CR (quando for o caso): ${adqCr}</div>
                    <div style="margin-top: 12px;">E-mail: ${adqEmail}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- IDENTIFICAÇÃO DO ALIENANTE -->
          ${barraPreta}
          <tr>
            <td style="background-color: #DFDFDF; border: 1px solid #000000; text-align: center; padding: 5px 8px; font-size: 13px;">
              IDENTIFICAÇÃO DO ALIENANTE
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #000000; padding: 8px 6px 14px 6px;">
              <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
                <tr>
                  <td style="width: 60%; vertical-align: top; padding-right: 8px; word-break: break-word;">
                    <div>Nome/Razão: ${aliNome}</div>
                    <div>CPF/CNPJ: ${aliCpf}</div>
                    <div style="margin-top: 12px;">Telefone: ${aliTel}</div>
                  </td>
                  <td style="width: 40%; vertical-align: top; word-break: break-word;">
                    <div>Identidade (se CAC): ${aliId}</div>
                    <div>CR (quando for o caso): ${aliCr}</div>
                    <div style="margin-top: 12px;">E-mail: ${aliEmail}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- IDENTIFICAÇÃO DA ARMA -->
          ${barraPreta}
          <tr>
            <td style="background-color: #DFDFDF; border: 1px solid #000000; text-align: center; padding: 5px 8px; font-size: 13px;">
              IDENTIFICAÇÃO DA ARMA
            </td>
          </tr>
          <tr>
            <td style="padding: 0; border: 1px solid #000000;">
              <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
                <tr>
                  <td style="width: 34%; border-right: 1px solid #000000; padding: 8px 6px 14px 6px; vertical-align: top; line-height: 1.7; word-break: break-word;">
                    <div>Tipo: ${armaTipo}</div>
                    <div>Marca: ${armaMarca}</div>
                    <div>Modelo: ${armaModelo}</div>
                    <div>Calibre: ${armaCalibre}</div>
                  </td>
                  <td style="width: 66%; padding: 8px 6px 14px 6px; vertical-align: top; line-height: 1.7; word-break: break-word;">
                    <div>Número de série: ${armaSerie}</div>
                    <div>Nº de registro SIGMA: ${armaSigma}</div>
                    <div>Outras especificações: ${armaOutras}</div>
                    <div>Acessórios e/ou sobressalentes: ${armaAcessorios}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #000000; padding: 14px 6px 6px 6px; font-size: 13px;">
              ACERVO DE DESTINO DA ARMA DE FOGO: ${acervoDestino}
            </td>
          </tr>

          <!-- ANEXOS -->
          ${barraPreta}
          <tr>
            <td style="background-color: #DFDFDF; border: 1px solid #000000; text-align: center; padding: 5px 8px; font-size: 13px;">
              ANEXOS
            </td>
          </tr>
          <tr>
            <td style="padding: 0; border: 1px solid #000000;">
              <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
                <tr>
                  <td style="width: 50%; border-right: 1px solid #000000; padding: 10px 6px 10px 6px; vertical-align: top; line-height: 1.6;">
                    <div>${chk(dados.anexos.taxaAquisicao)} comprovante de taxa de aquisição</div>
                    <div>${chk(dados.anexos.identificacaoAdquirente)} cópia de identificação do adquirente</div>
                  </td>
                  <td style="width: 50%; padding: 10px 6px 10px 6px; vertical-align: top; line-height: 1.6;">
                    <div>${chk(dados.anexos.identificacaoAlienante)} cópia de identificação do alienante</div>
                    <div>${chk(dados.anexos.crafArma)} cópia do CRAF da arma objeto de transferência</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- DECLARAÇÃO E ASSINATURAS -->
          <tr>
            <td style="border: 1px solid #000000; padding: 8px 6px 14px 6px;">
              <div style="margin-bottom: 4px;">
                Declaro estar de acordo com a transferência de propriedade da arma objeto da presente transação.
              </div>
              <div style="text-align: center; margin-bottom: 72px;">
                ${localData}
              </div>
              <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
                <tr>
                  <td style="width: 50%; text-align: center; vertical-align: top; padding: 0 12px;">
                    <div style="width: 175px; border-top: 1px solid #000000; margin: 0 auto 4px auto;"></div>
                    <div>adquirente</div>
                    <div style="word-break: break-word;">${adqNome}</div>
                  </td>
                  <td style="width: 50%; text-align: center; vertical-align: top; padding: 0 12px;">
                    <div style="width: 175px; border-top: 1px solid #000000; margin: 0 auto 4px auto;"></div>
                    <div>alienante</div>
                    <div style="word-break: break-word;">${aliNome}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- DESPACHO DA OM DO SISFPC (RODAPÉ PÁG 1) -->
          ${barraPreta}
          <tr>
            <td style="background-color: #DFDFDF; border: 1px solid #000000; text-align: center; padding: 6px 8px 8px 8px; line-height: 1.4;">
              <div style="font-size: 13px; color: #000000;">DESPACHO DA OM DO SISFPC</div>
              <div style="font-size: 12.5px; color: #CC0000;">(A partir daqui, o preenchimento e a assinatura são do SFPC)</div>
            </td>
          </tr>
        </table>
      </div>

      <!-- PÁGINA 2 -->
      <div style="background-color: #FFFFFF; padding: 28px 36px 42px 36px; box-shadow: 0 4px 18px rgba(0,0,0,0.18);">
        <div style="font-size: 10px; font-family: Arial, sans-serif; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px; text-align: right;">
          Página 2 — Despacho do SFPC
        </div>
        <div style="border: 1px solid #000000; padding: 34px 10px 20px 10px; min-height: 295px; display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box;">
          <div>
            <div>( &nbsp;&nbsp;&nbsp; ) DEFERIDO</div>
            <div>Autorizo a transferência da arma de fogo em questão. Publique-se.</div>
            <div style="margin-top: 10px;">( &nbsp;&nbsp;&nbsp; ) INDEFERIDO</div>
          </div>

          <div style="text-align: center; margin-top: 75px; margin-bottom: 48px;">
            Local e data
          </div>

          <div style="text-align: center;">
            <div style="width: 260px; border-top: 1px solid #000000; margin: 0 auto 4px auto;"></div>
            <div>Nome completo e cargo</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function gerarPdfAnexoMTransferenciaSigmaBlob(dados: DadosAnexoMTransferenciaSigma): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const marginX = 16;
  const tableW = pageWidth - marginX * 2; // 178mm

  const adqNome = (dados.adquirente.nome || '').trim();
  const adqId = (dados.adquirente.identidade || '').trim();
  const adqCpf = formatarCpfOuCnpj(dados.adquirente.cpfCnpj);
  const adqCr = (dados.adquirente.cr || '').trim();
  const adqTel = (dados.adquirente.telefone || '').trim();
  const adqEmail = (dados.adquirente.email || '').trim();

  const aliNome = (dados.alienante.nome || '').trim();
  const aliId = (dados.alienante.identidade || '').trim();
  const aliCpf = formatarCpfOuCnpj(dados.alienante.cpfCnpj);
  const aliCr = (dados.alienante.cr || '').trim();
  const aliTel = (dados.alienante.telefone || '').trim();
  const aliEmail = (dados.alienante.email || '').trim();

  const armaTipo = (dados.arma.tipo || '').trim();
  const armaMarca = (dados.arma.marca || '').trim();
  const armaModelo = (dados.arma.modelo || '').trim();
  const armaCalibre = (dados.arma.calibre || '').trim();
  const armaSerie = (dados.arma.numeroSerie || '').trim();
  const armaSigma = (dados.arma.registroSigma || '').trim();
  const armaOutras = (dados.arma.outrasEspecificacoes || '').trim();
  const armaAcessorios = (dados.arma.acessorios || '(quando for o caso)').trim();

  const acervoDestino = (dados.acervoDestino || '').trim();
  const localData = (dados.localData || '').trim();

  const chk = (marcado: boolean) => (marcado ? '( x )' : '(   )');

  doc.setDrawColor(0, 0, 0);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.25);

  // Cabeçalho Página 1 (SEM LOGO DO ESCRITÓRIO)
  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  doc.text('Anexo M', pageWidth / 2, 16, { align: 'center' });
  doc.text('REQUERIMENTO PARA TRANSFERÊNCIA–', pageWidth / 2, 21.2, { align: 'center' });
  doc.text('SIGMA PARA SIGMA', pageWidth / 2, 26.4, { align: 'center' });
  doc.setFontSize(10.5);
  doc.text('(colecionador, atirador desportivo, caçador e entidade de tiro)', pageWidth / 2, 31.4, { align: 'center' });

  let y = 37;

  const drawBlackDivider = () => {
    doc.setFillColor(0, 0, 0);
    doc.setDrawColor(0, 0, 0);
    doc.rect(marginX, y, tableW, 1.4, 'FD');
    y += 1.4;
  };

  const drawSectionBar = (titulo: string, altura = 7.4) => {
    drawBlackDivider();
    doc.setFillColor(223, 223, 223);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, tableW, altura, 'FD');
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(titulo, pageWidth / 2, y + altura / 2 + 0.3, { align: 'center', baseline: 'middle' });
    y += altura;
  };

  const drawPessoaBox = (p: {
    nome: string;
    cpf: string;
    telefone: string;
    identidade: string;
    cr: string;
    email: string;
  }) => {
    doc.setFont('times', 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(0, 0, 0);

    const leftX = marginX + 1.5;
    const rightColOffset = 104;
    const rightX = marginX + rightColOffset;
    const leftMaxW = rightColOffset - 4;
    const rightMaxW = tableW - rightColOffset - 2;
    const lineH = 4.3;

    const lNome = doc.splitTextToSize(`Nome/Razão: ${p.nome}`, leftMaxW) as string[];
    const lCpf = doc.splitTextToSize(`CPF/CNPJ: ${p.cpf}`, leftMaxW) as string[];
    const lTel = doc.splitTextToSize(`Telefone: ${p.telefone}`, leftMaxW) as string[];

    const rId = doc.splitTextToSize(`Identidade (se CAC): ${p.identidade}`, rightMaxW) as string[];
    const rCr = doc.splitTextToSize(`CR (quando for o caso): ${p.cr}`, rightMaxW) as string[];
    const rEmail = doc.splitTextToSize(`E-mail: ${p.email}`, rightMaxW) as string[];

    const row1Lines = Math.max(lNome.length, rId.length);
    const row2Lines = Math.max(lCpf.length, rCr.length);
    const row3Lines = Math.max(lTel.length, rEmail.length);

    const topPad = 5.0;
    const gapBeforeContact = 4.2;
    const bottomPad = 4.5;
    const altura = Math.max(
      24.5,
      topPad + (row1Lines + row2Lines) * lineH + gapBeforeContact + row3Lines * lineH + bottomPad
    );

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, tableW, altura, 'S');

    let curY = y + topPad;
    lNome.forEach((linha, i) => doc.text(linha, leftX, curY + i * lineH));
    rId.forEach((linha, i) => doc.text(linha, rightX, curY + i * lineH));

    curY += row1Lines * lineH;
    lCpf.forEach((linha, i) => doc.text(linha, leftX, curY + i * lineH));
    rCr.forEach((linha, i) => doc.text(linha, rightX, curY + i * lineH));

    curY += row2Lines * lineH + gapBeforeContact;
    lTel.forEach((linha, i) => doc.text(linha, leftX, curY + i * lineH));
    rEmail.forEach((linha, i) => doc.text(linha, rightX, curY + i * lineH));

    y += altura;
  };

  // 1. IDENTIFICAÇÃO DO ADQUIRENTE
  drawSectionBar('IDENTIFICAÇÃO DO ADQUIRENTE');
  drawPessoaBox({
    nome: adqNome,
    cpf: adqCpf,
    telefone: adqTel,
    identidade: adqId,
    cr: adqCr,
    email: adqEmail,
  });

  // 2. IDENTIFICAÇÃO DO ALIENANTE
  drawSectionBar('IDENTIFICAÇÃO DO ALIENANTE');
  drawPessoaBox({
    nome: aliNome,
    cpf: aliCpf,
    telefone: aliTel,
    identidade: aliId,
    cr: aliCr,
    email: aliEmail,
  });

  // 3. IDENTIFICAÇÃO DA ARMA
  drawSectionBar('IDENTIFICAÇÃO DA ARMA');
  {
    doc.setFont('times', 'normal');
    doc.setFontSize(9.8);
    const leftW = 60;
    const rightW = tableW - leftW;
    const lineH = 5.4;

    const leftLines: string[] = [
      ...(doc.splitTextToSize(`Tipo: ${armaTipo}`, leftW - 3.5) as string[]),
      ...(doc.splitTextToSize(`Marca: ${armaMarca}`, leftW - 3.5) as string[]),
      ...(doc.splitTextToSize(`Modelo: ${armaModelo}`, leftW - 3.5) as string[]),
      ...(doc.splitTextToSize(`Calibre: ${armaCalibre}`, leftW - 3.5) as string[]),
    ];

    const rightLines: string[] = [
      ...(doc.splitTextToSize(`Número de série: ${armaSerie}`, rightW - 3.5) as string[]),
      ...(doc.splitTextToSize(`Nº de registro SIGMA: ${armaSigma}`, rightW - 3.5) as string[]),
      ...(doc.splitTextToSize(`Outras especificações: ${armaOutras}`, rightW - 3.5) as string[]),
      ...(doc.splitTextToSize(`Acessórios e/ou sobressalentes: ${armaAcessorios}`, rightW - 3.5) as string[]),
    ];

    const maxLines = Math.max(leftLines.length, rightLines.length);
    const alturaArma = Math.max(30, 5.5 + maxLines * lineH + 3.5);

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, leftW, alturaArma, 'S');
    doc.rect(marginX + leftW, y, rightW, alturaArma, 'S');

    leftLines.forEach((linha, i) => {
      doc.text(linha, marginX + 1.5, y + 5.8 + i * lineH);
    });
    rightLines.forEach((linha, i) => {
      doc.text(linha, marginX + leftW + 1.5, y + 5.8 + i * lineH);
    });

    y += alturaArma;

    // Linha ACERVO DE DESTINO DA ARMA DE FOGO
    const alturaAcervo = 11;
    doc.rect(marginX, y, tableW, alturaAcervo, 'S');
    doc.setFontSize(10);
    doc.text(`ACERVO DE DESTINO DA ARMA DE FOGO: ${acervoDestino}`, marginX + 1.5, y + alturaAcervo - 3.2);
    y += alturaAcervo;
  }

  // 4. ANEXOS
  drawSectionBar('ANEXOS');
  {
    doc.setFont('times', 'normal');
    doc.setFontSize(9.8);
    const halfW = tableW / 2;
    const alturaAnexos = 16;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, halfW, alturaAnexos, 'S');
    doc.rect(marginX + halfW, y, halfW, alturaAnexos, 'S');

    doc.text(`${chk(dados.anexos.taxaAquisicao)} comprovante de taxa de aquisição`, marginX + 1.5, y + 6.5);
    doc.text(`${chk(dados.anexos.identificacaoAdquirente)} cópia de identificação do adquirente`, marginX + 1.5, y + 12.2);

    doc.text(`${chk(dados.anexos.identificacaoAlienante)} cópia de identificação do alienante`, marginX + halfW + 1.5, y + 6.5);
    doc.text(`${chk(dados.anexos.crafArma)} cópia do CRAF da arma objeto de transferência`, marginX + halfW + 1.5, y + 12.2);

    y += alturaAnexos;
  }

  // 5. DECLARAÇÃO + LOCAL/DATA + ASSINATURAS
  {
    const alturaAssinaturas = 52;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, tableW, alturaAssinaturas, 'S');

    doc.setFont('times', 'normal');
    doc.setFontSize(9.8);
    doc.text(
      'Declaro estar de acordo com a transferência de propriedade da arma objeto da presente transação.',
      marginX + 1.5,
      y + 5.2
    );
    doc.text(localData, pageWidth / 2, y + 10.2, { align: 'center' });

    const lineY = y + 36.5;
    const leftCenter = marginX + tableW * 0.25;
    const rightCenter = marginX + tableW * 0.75;
    const sigLineW = 48;

    doc.line(leftCenter - sigLineW / 2, lineY, leftCenter + sigLineW / 2, lineY);
    doc.line(rightCenter - sigLineW / 2, lineY, rightCenter + sigLineW / 2, lineY);

    doc.text('adquirente', leftCenter, lineY + 4.3, { align: 'center' });
    doc.text('alienante', rightCenter, lineY + 4.3, { align: 'center' });

    const adqNomeLinhas = doc.splitTextToSize(adqNome, tableW * 0.45) as string[];
    adqNomeLinhas.slice(0, 2).forEach((l, i) => {
      doc.text(l, leftCenter, lineY + 8.8 + i * 4.0, { align: 'center' });
    });

    const aliNomeLinhas = doc.splitTextToSize(aliNome, tableW * 0.45) as string[];
    aliNomeLinhas.slice(0, 2).forEach((l, i) => {
      doc.text(l, rightCenter, lineY + 8.8 + i * 4.0, { align: 'center' });
    });

    y += alturaAssinaturas;
  }

  // 6. DESPACHO DA OM DO SISFPC (rodapé Página 1)
  {
    drawBlackDivider();
    const alturaDespachoBar = 12;
    doc.setFillColor(223, 223, 223);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, tableW, alturaDespachoBar, 'FD');

    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text('DESPACHO DA OM DO SISFPC', pageWidth / 2, y + 4.8, { align: 'center' });

    doc.setFontSize(9.5);
    doc.setTextColor(204, 0, 0);
    doc.text('(A partir daqui, o preenchimento e a assinatura são do SFPC)', pageWidth / 2, y + 9.4, { align: 'center' });
    doc.setTextColor(0, 0, 0);
  }

  // PÁGINA 2 — DESPACHO DO SFPC
  doc.addPage();
  {
    const boxY = 14;
    const boxH = 95;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.rect(marginX, boxY, tableW, boxH, 'S');

    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);

    doc.text('(     ) DEFERIDO', marginX + 1.5, boxY + 14.5);
    doc.text('Autorizo a transferência da arma de fogo em questão. Publique-se.', marginX + 1.5, boxY + 19.3);
    doc.text('(     ) INDEFERIDO', marginX + 1.5, boxY + 26.0);

    doc.text('Local e data', pageWidth / 2, boxY + 62, { align: 'center' });

    const lineY = boxY + 84.5;
    const lineW = 72;
    doc.line(pageWidth / 2 - lineW / 2, lineY, pageWidth / 2 + lineW / 2, lineY);
    doc.text('Nome completo e cargo', pageWidth / 2, lineY + 4.6, { align: 'center' });
  }

  return doc.output('blob');
}
