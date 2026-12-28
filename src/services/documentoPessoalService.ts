// src/services/documentoPessoalService.ts
// Preparação/compressão de imagens (CNH/RG/CIN) + leitura multimodal segura via Edge Function do Supabase.
import { supabase } from '../db/supabase';
import { fileToBase64 } from '../utils/fileUtils';

export interface ArquivoDocumentoPreparado {
  dataUrl: string;
  mimeType: string;
  nome: string;
}

export interface DadosDocumentoPessoalExtraidos {
  tipoDocumento: 'CNH' | 'RG' | 'CIN' | 'OUTRO' | 'ILEGIVEL';
  nome: string;
  cpf: string;
  cpfValido: boolean;
  rg: string;
  dataNascimento: string; // YYYY-MM-DD
  nomePai: string;
  nomeMae: string;
  observacao?: string;
  modeloUtilizado?: string;
}

const MAX_BYTES_PDF = 10 * 1024 * 1024; // 10 MB
const MAX_DIMENSAO_IMG = 1600; // Nítido para IA e protocolo PF, mas leve (~200-350 KB)
const QUALIDADE_JPEG = 0.82;

/**
 * Comprime uma Data URL de imagem para JPEG otimizado (max 1600px, qualidade 82%).
 */
export function comprimirBase64ImagemDocumento(
  dataUrl: string,
  maxDim: number = MAX_DIMENSAO_IMG,
  quality: number = QUALIDADE_JPEG
): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      resolve(dataUrl);
      return;
    }

    const img = new Image();
    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (!width || !height) {
          resolve(dataUrl);
          return;
        }

        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        // Fundo branco para evitar fundo preto caso a imagem original seja PNG transparente
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const comprimida = canvas.toDataURL('image/jpeg', quality);
        resolve(comprimida);
      } catch (err) {
        console.warn('[documentoPessoalService] Fallback sem compressão:', err);
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Prepara um File (PDF ou imagem) para leitura pela IA e armazenamento privado no Supabase.
 * - PDFs: mantidos no formato original (validando limite de 10 MB).
 * - Imagens: convertidas e comprimidas para JPEG otimizado (~200-350 KB).
 */
export async function prepararArquivoDocumentoPessoal(file: File): Promise<ArquivoDocumentoPreparado> {
  const mime = (file.type || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = mime.startsWith('image/');

  if (!isPdf && !isImage) {
    throw new Error('Formato não suportado. Envie um arquivo PDF ou imagem (JPG, PNG ou WEBP).');
  }

  if (isPdf) {
    if (file.size > MAX_BYTES_PDF) {
      throw new Error('O PDF selecionado ultrapassa 10 MB. Envie uma versão mais leve.');
    }
    const dataUrl = await fileToBase64(file);
    return {
      dataUrl,
      mimeType: 'application/pdf',
      nome: file.name || 'documento.pdf',
    };
  }

  const rawDataUrl = await fileToBase64(file);
  const comprimido = await comprimirBase64ImagemDocumento(rawDataUrl);
  return {
    dataUrl: comprimido,
    mimeType: 'image/jpeg',
    nome: file.name || 'documento.jpg',
  };
}

/**
 * Quando o usuário envia 2 fotos (ex: frente e verso do RG), combina ambas em uma única
 * imagem JPEG vertical nítida e compacta (~300-450 KB) para salvar como 1 anexo no cliente.
 */
export function combinarImagensDocumentoVertical(dataUrls: string[]): Promise<string> {
  const imagens = dataUrls.filter(u => u && u.startsWith('data:image/'));
  if (imagens.length === 0) return Promise.resolve('');
  if (imagens.length === 1) return comprimirBase64ImagemDocumento(imagens[0]);

  return new Promise((resolve) => {
    const carregadas: HTMLImageElement[] = [];
    let finalizadas = 0;

    imagens.slice(0, 2).forEach((src, idx) => {
      const img = new Image();
      img.onload = () => {
        carregadas[idx] = img;
        finalizadas++;
        if (finalizadas === Math.min(imagens.length, 2)) {
          try {
            const validas = carregadas.filter(Boolean);
            if (validas.length === 0) {
              resolve(imagens[0]);
              return;
            }
            const larguraAlvo = Math.min(
              1400,
              Math.max(...validas.map(i => i.naturalWidth || i.width))
            );
            const padding = 24;
            const gap = 24;

            const dimensoes = validas.map(i => {
              const w = i.naturalWidth || i.width;
              const h = i.naturalHeight || i.height;
              const escala = larguraAlvo / w;
              return { img: i, w: Math.round(w * escala), h: Math.round(h * escala) };
            });

            const alturaTotal =
              padding * 2 +
              dimensoes.reduce((acc, d) => acc + d.h, 0) +
              gap * (dimensoes.length - 1);

            const canvas = document.createElement('canvas');
            canvas.width = larguraAlvo + padding * 2;
            canvas.height = Math.min(alturaTotal, 3200);

            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(imagens[0]);
              return;
            }

            ctx.fillStyle = '#F3F4F6';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            let y = padding;
            dimensoes.forEach((d, i) => {
              ctx.drawImage(d.img, padding, y, d.w, d.h);
              y += d.h;
              if (i < dimensoes.length - 1) {
                ctx.strokeStyle = '#D1D5DB';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(padding, y + gap / 2);
                ctx.lineTo(canvas.width - padding, y + gap / 2);
                ctx.stroke();
                y += gap;
              }
            });

            resolve(canvas.toDataURL('image/jpeg', 0.80));
          } catch (err) {
            console.warn('[combinarImagensDocumentoVertical] Fallback para primeira imagem:', err);
            resolve(imagens[0]);
          }
        }
      };
      img.onerror = () => {
        finalizadas++;
        if (finalizadas === Math.min(imagens.length, 2)) {
          resolve(imagens[0]);
        }
      };
      img.src = src;
    });
  });
}

/**
 * Envia 1 ou 2 arquivos (PDF/Imagem) para a Edge Function segura "extrair-documento-pessoal"
 * no Supabase e retorna os dados estruturados do titular (CNH / RG / CIN).
 */
export async function extrairDadosDocumentoPessoal(
  arquivos: ArquivoDocumentoPreparado[]
): Promise<DadosDocumentoPessoalExtraidos> {
  if (!arquivos || arquivos.length === 0) {
    throw new Error('Selecione ao menos um documento (CNH ou RG) para leitura.');
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;

  if (!accessToken) {
    throw new Error('Sessão expirada. Recarregue a página e faça login novamente.');
  }

  const payloadArquivos = arquivos.slice(0, 2).map((a) => ({
    base64: a.dataUrl,
    mimeType: a.mimeType,
    nome: a.nome,
  }));

  const { data, error } = await supabase.functions.invoke('extrair-documento-pessoal', {
    body: { arquivos: payloadArquivos },
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (error) {
    // Tenta extrair mensagem detalhada do corpo da resposta da Edge Function
    let detalhe = error.message || 'Falha ao consultar o serviço de leitura de documento.';
    try {
      const ctx = (error as any)?.context;
      if (ctx && typeof ctx.json === 'function') {
        const bodyErr = await ctx.json();
        if (bodyErr?.erro) detalhe = bodyErr.erro;
      }
    } catch {
      // mantém mensagem padrão
    }
    throw new Error(detalhe);
  }

  if (!data?.ok || !data?.dados) {
    throw new Error(data?.erro || 'Não foi possível extrair os dados deste documento.');
  }

  return data.dados as DadosDocumentoPessoalExtraidos;
}
