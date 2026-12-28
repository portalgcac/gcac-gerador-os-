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

  // Carregar logo oficial (com brasão e texto GCAC Despachante Bélico)
  const logoBase64 = await obterLogoOficialBase64();

  // Definir nome e CPF para a assinatura (permite assinatura por terceiros quando indicado)
  const nomeAssinatura = (dadosExtras?.assinanteNome || nomeCliente).toUpperCase();
  const cpfAssinatura = dadosExtras?.assinanteCpf || cpfCliente;
  const cpfFormatado = cpfAssinatura ? formatarCPF(cpfAssinatura) : '';

  // Verificar se há imagem (print/foto) inserida no corpo da declaração
  const contemImagem = textoHtml.toLowerCase().includes('<img');

  // Ajustes de layout para garantir que declarações com foto caibam em 1 página com a assinatura
  const containerPadding = contemImagem ? '35px 65px 30px 65px' : '50px 75px 60px 75px';
  const logoWidth = contemImagem ? '125px' : '175px';
  const logoHeight = contemImagem ? '125px' : '175px';
  const logoMarginBottom = contemImagem ? '14px' : '25px';
  const tituloMarginBottom = contemImagem ? '16px' : '28px';
  const dataMarginTop = contemImagem ? '16px' : '30px';
  const dataMarginBottom = contemImagem ? '14px' : '25px';
  const assinaturaMarginTop = contemImagem ? '22px' : '35px';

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
  container.style.fontSize = contemImagem ? '13px' : '14px';
  container.style.lineHeight = contemImagem ? '1.5' : '1.6';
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
      <!-- Data no canto superior direito (conforme padrão oficial / planilha) -->
      <div style="display: flex; justify-content: flex-end; font-size: 11.5px; font-weight: bold; color: #222222; margin-bottom: 2px; font-family: Arial, Helvetica, sans-serif;">
        ${dataCurta}
      </div>

      <!-- Logo Oficial Centralizada no Topo (conforme layout oficial de declarações GCAC) -->
      <div style="display: flex; justify-content: center; align-items: center; margin-top: 2px; margin-bottom: ${logoMarginBottom};">
        ${logoBase64 ? `<img src="${logoBase64}" alt="Logo GCAC Despachante Bélico" style="width: ${logoWidth}; height: ${logoHeight}; object-fit: contain;" />` : ''}
      </div>

      <!-- Título da Declaração Centralizado em Negrito -->
      <div style="text-align: center; font-size: ${contemImagem ? '15px' : '16px'}; font-weight: bold; margin-bottom: ${tituloMarginBottom}; text-transform: uppercase; color: #000000; font-family: Arial, Helvetica, sans-serif; letter-spacing: 0.5px;">
        ${titulo}
      </div>

      <!-- Corpo da Declaração Justificado -->
      <div style="text-align: justify; font-size: ${contemImagem ? '13px' : '13.5px'}; color: #000000; font-family: Arial, Helvetica, sans-serif; line-height: ${contemImagem ? '1.55' : '1.65'}; word-wrap: break-word;">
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
    // Evita cortar apenas a linha de assinatura para a página 2 quando há foto/print
    const TOLERANCIA_UMA_PAGINA_MM = contemImagem ? 35 : 10;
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
          <td style="border-top: 1px solid #000000; border-right: 1px solid #000000; ${borderBottom} padding: 3px 6px; text-align: ${align}; width: 29%;">${escaparHtml(arma.produto || '-')}</td>
          <td style="border-top: 1px solid #000000; border-right: 1px solid #000000; ${borderBottom} padding: 3px 6px; text-align: ${align}; width: 13%;">${escaparHtml(arma.marca || '-')}</td>
          <td style="border-top: 1px solid #000000; border-right: 1px solid #000000; ${borderBottom} padding: 3px 6px; text-align: ${align}; width: 17%;">${escaparHtml(arma.modelo || '-')}</td>
          <td style="border-top: 1px solid #000000; border-right: 1px solid #000000; ${borderBottom} padding: 3px 6px; text-align: ${align}; width: 16%;">${escaparHtml(arma.calibre || '-')}</td>
          <td style="border-top: 1px solid #000000; ${borderBottom} padding: 3px 6px; text-align: ${align}; width: 25%;">${escaparHtml(arma.quantidade || '-')}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <div style="width: 100%; background-color: #FFFFFF; color: #000000; font-family: 'Calibri', Arial, Helvetica, sans-serif; font-size: 12.5px; line-height: 1.38; box-sizing: border-box;">
      <!-- Cabeçalho oficial SEM LOGO DO ESCRITÓRIO -->
      <div style="text-align: center; margin-bottom: 6px; line-height: 1.35;">
        <div style="font-size: 12.5px; font-weight: normal; color: #000000;">ANEXO A</div>
        <div style="font-size: 12.5px; font-weight: normal; color: #000000;">MODELO DE REQUERIMENTO PARA AUTORIZAÇÃO DE AQUISIÇÃO DE ARMA DE FOGO DE USO RESTRITO</div>
      </div>

      <!-- Quadro Principal (100% fiel ao Anexo A) -->
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #000000; table-layout: fixed;">
        <!-- Faixa Título -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; text-align: center; font-weight: bold; padding: 4px 6px; font-size: 13px; color: #000000;">
            REQUERIMENTO PARA AUTORIZAÇÃO DE AQUISIÇÃO DE ARMA DE FOGO DE USO RESTRITO
          </td>
        </tr>

        <!-- 1. IDENTIFICAÇÃO DO ADQUIRENTE -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 3px 6px; font-size: 12.5px; color: #000000;">
            1. IDENTIFICAÇÃO DO ADQUIRENTE
          </td>
        </tr>
        <tr>
          <td style="padding: 0; border: 1px solid #000000;">
            <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <tr>
                <td style="border-right: 1px solid #000000; border-bottom: 1px solid #000000; padding: 3px 6px; width: 31%;">
                  Cargo: ${cargo}
                </td>
                <td colspan="2" style="border-bottom: 1px solid #000000; padding: 3px 6px; width: 69%;">
                  Nome: ${nome}
                </td>
              </tr>
              <tr>
                <td style="border-right: 1px solid #000000; border-bottom: 1px solid #000000; padding: 3px 6px; width: 31%;">
                  Identificação: ${identificacao}
                </td>
                <td style="border-right: 1px solid #000000; border-bottom: 1px solid #000000; padding: 3px 6px; width: 29%;">
                  CPF: ${escaparHtml(cpfFmt)}
                </td>
                <td style="border-bottom: 1px solid #000000; padding: 3px 6px; width: 40%; word-break: break-word;">
                  E-mail: ${email}
                </td>
              </tr>
              <tr>
                <td colspan="3" style="border-bottom: 1px solid #000000; padding: 3px 6px;">
                  Endereço: ${endereco}
                </td>
              </tr>
              <tr>
                <td colspan="2" style="border-right: 1px solid #000000; padding: 3px 6px; width: 60%;">
                  Cidade/UF: ${cidadeUf}
                </td>
                <td style="padding: 3px 6px; width: 40%;">
                  Telefone: ${telefone}
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- 2. ARMAS A SEREM ADQUIRIDAS -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 3px 6px; font-size: 12.5px; color: #000000;">
            2. ARMAS A SEREM ADQUIRIDAS
          </td>
        </tr>
        <tr>
          <td style="padding: 0; border: 1px solid #000000;">
            <table style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <tr>
                <th style="border: 1px solid #000000; border-top: none; border-left: none; padding: 3px 6px; text-align: center; font-weight: normal; width: 29%;">Produtos</th>
                <th style="border: 1px solid #000000; border-top: none; padding: 3px 6px; text-align: center; font-weight: normal; width: 13%;">Marca</th>
                <th style="border: 1px solid #000000; border-top: none; padding: 3px 6px; text-align: center; font-weight: normal; width: 17%;">Modelo</th>
                <th style="border: 1px solid #000000; border-top: none; padding: 3px 6px; text-align: center; font-weight: normal; width: 16%;">Calibre</th>
                <th style="border: 1px solid #000000; border-top: none; border-right: none; padding: 3px 6px; text-align: center; font-weight: normal; width: 25%;">Quantidade</th>
              </tr>
              ${linhasArmasHtml}
            </table>
          </td>
        </tr>

        <!-- 3. ANEXOS -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 3px 6px; font-size: 12.5px; color: #000000;">
            3. ANEXOS
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 4px 6px 10px 6px;">
            (conforme previsto no §3º do art. 6º desta Portaria)
          </td>
        </tr>

        <!-- 4. SOLICITAÇÃO DE AUTORIZAÇÃO -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 3px 6px; font-size: 12.5px; color: #000000;">
            4. SOLICITAÇÃO DE AUTORIZAÇÃO
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 5px 6px 6px 6px;">
            <div style="margin-bottom: 3px;">
              Requeiro autorização para aquisição da(s) armas de fogo de uso restrito relacionada(s) no item 2 (ARMAS A SEREM ADQUIRIDAS).
            </div>
            <div style="margin-bottom: 18px;">
              A quantidade de arma(s) de fogo a ser(em) adquirida(s), somada(s) às que já possuo, não excede o previsto no art. 2º da portaria conjunta COLOG/C EX e DPA/PF nº 01, de 29 de novembro de 2024.
            </div>
            <div style="margin-bottom: 38px;">
              ${dataReq}
            </div>
            <div style="text-align: center; line-height: 1.45;">
              <div>Assinatura digital (.gov.br ou ICP-Brasil)</div>
              <div>Requerente</div>
              <div>${nome}</div>
            </div>
          </td>
        </tr>

        <!-- 5. ANUÊNCIA DO ÓRGÃO DE VINCULAÇÃO DO ADQUIRENTE -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 3px 6px; font-size: 12.5px; color: #000000;">
            5. ANUÊNCIA DO ÓRGÃO DE VINCULAÇÃO DO ADQUIRENTE
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 5px 6px 6px 6px;">
            <div>( &nbsp; ) Favorável</div>
            <div>Encaminhe-se à Polícia Federal</div>
            <div>( &nbsp; ) Desfavorável</div>
            <div style="margin-bottom: 24px;">Motivos:</div>
            <div style="text-align: center; line-height: 1.45;">
              <div>Assinatura digital (.gov.br ou ICP-Brasil)</div>
              <div>Órgão de vinculação</div>
            </div>
          </td>
        </tr>

        <!-- 6. DECISÃO DO SINARM -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 3px 6px; font-size: 12.5px; color: #000000;">
            6. DECISÃO DO SINARM
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 5px 6px 6px 6px;">
            <div>( &nbsp; ) Favorável</div>
            <div style="margin-bottom: 14px;">Encaminhe-se ao Serviço de Fiscalização de Produtos Controlados (SFPC) da ________ RM para autorização.</div>
            <div>( &nbsp; ) Desfavorável</div>
            <div style="margin-bottom: 42px;">Motivos: _______________________________________________________________________________</div>
            <div style="text-align: center; line-height: 1.45;">
              <div>Assinatura digital (.gov.br ou ICP-Brasil)</div>
            </div>
          </td>
        </tr>

        <!-- 7. DESPACHO DO SFPC/RM -->
        <tr>
          <td style="border: 1px solid #000000; background-color: #D9D9D9; padding: 3px 6px; font-size: 12.5px; color: #000000;">
            7. DESPACHO DO SFPC/RM
          </td>
        </tr>
        <tr>
          <td style="border: 1px solid #000000; padding: 5px 6px 6px 6px;">
            <div>( &nbsp; ) Deferido em ________ de ____/____/____ &nbsp; Validade da autorização : até ____/____/____ .</div>
            <div>- Informe-se à Polícia Federal.</div>
            <div>( &nbsp; ) Indeferido em ________ de ____/____/____</div>
            <div style="margin-bottom: 58px;">Motivos:</div>
            <div style="text-align: center;">SFPC</div>
          </td>
        </tr>
      </table>
    </div>
  `;
}

export async function gerarPdfAnexoAUsoRestritoBlob(dados: DadosAnexoAUsoRestrito): Promise<Blob> {
  const container = document.createElement('div');
  container.className = 'pdf-render-anexo-a-container';
  container.style.position = 'fixed';
  container.style.left = '0';
  container.style.top = '0';
  container.style.width = '794px'; // A4 a 96 DPI
  container.style.minHeight = '1122px'; // A4 altura
  container.style.padding = '28px 48px 28px 48px';
  container.style.boxSizing = 'border-box';
  container.style.backgroundColor = '#FFFFFF';
  container.style.color = '#000000';
  container.style.zIndex = '-99999';
  container.style.pointerEvents = 'none';
  container.style.opacity = '1';

  container.innerHTML = montarHtmlAnexoAUsoRestrito(dados);
  document.body.appendChild(container);

  try {
    await new Promise((r) => setTimeout(r, 60));

    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      logging: false,
      backgroundColor: '#FFFFFF',
      windowWidth: 794,
    });

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const totalHeightMm = (canvas.height * pageWidthMm) / canvas.width;
    const imgData = canvas.toDataURL('image/jpeg', 0.98);

    // Encaixe exato em 1 única página A4 sem cortes
    const fator = totalHeightMm > pageHeightMm ? pageHeightMm / totalHeightMm : 1;
    const larguraFinal = pageWidthMm * fator;
    const alturaFinal = totalHeightMm * fator;
    const offsetX = (pageWidthMm - larguraFinal) / 2;

    doc.addImage(imgData, 'JPEG', offsetX, 0, larguraFinal, alturaFinal, undefined, 'FAST');
    return doc.output('blob');
  } catch (err) {
    console.error('Erro na renderização do PDF do Anexo A:', err);
    throw err;
  } finally {
    if (document.body.contains(container)) {
      document.body.removeChild(container);
    }
  }
}
