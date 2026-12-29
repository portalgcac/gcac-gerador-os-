import React, { useState, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  X,
  Upload,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Sparkles,
  Trash2,
  RefreshCw,
  PlusCircle,
} from 'lucide-react';
import { parseCrafPdf, parseGtPdf } from '../../services/gtParserService';
import { parseIbamaPdf } from '../../services/ibamaParserService';
import { fileToBase64 } from '../../utils/fileUtils';
import { Arma, AutorizacaoManejo, Cliente, GuiaTrafego } from '../../types';
import { normalizarCalibre, normalizarFabricante, normalizarModelo } from '../../utils/formatters';
import { normalizarTipoArma } from '../../data/catalogoArmas';
import { useClientes } from '../../context/ClientesContext';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

type TipoDocLote = 'CR' | 'CR_IBAMA' | 'CRAF' | 'GT' | 'MANEJO';

interface ItemLoteRadar {
  id: string;
  file: File;
  nomeArquivo: string;
  selecionado: boolean;
  tipo: TipoDocLote;
  rawText: string;
  // CR (PF / Exército)
  numeroCr?: string;
  vencimentoCr?: string;
  // CR IBAMA (CTF/APP)
  numeroCrIbama?: string;
  vencimentoCrIbama?: string;
  // CRAF / Arma
  tipoArma?: string;
  fabricante?: string;
  modelo?: string;
  calibre?: string;
  numeroSerie?: string;
  numeroSigma?: string;
  vencimentoCraf?: string;
  acervo?: 'Caça' | 'Tiro Desportivo' | 'Coleção';
  // GT
  gtTipo?: string;
  gtDestino?: string;
  gtVencimento?: string;
  gtArmaTargetKey?: string; // 'existing:<armaId>' ou 'batch:<itemId>'
  gtAcao?: 'nova' | 'atualizar';
  gtExistenteId?: string;
  // Manejo
  numeroCar?: string;
  nomeFazenda?: string;
  nomeProprietario?: string;
  manejoVencimento?: string;
  manejoAcao?: 'nova' | 'atualizar';
  manejoExistenteId?: string;
}

interface ModalImportarLoteRadarProps {
  aberto: boolean;
  onFechar: () => void;
  cliente: Cliente;
  armasExistentes: Arma[];
  gtsExistentesPorArma?: Record<string, GuiaTrafego[]>;
  manejosExistentes?: AutorizacaoManejo[];
  cacEmpresaId?: string;
  onConcluido: () => Promise<void> | void;
}

function normalizarTextoComparacao(valor?: string): string {
  return (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function extrairNucleoCar(car?: string): string {
  const limpo = normalizarTextoComparacao(car);
  // Padrão CAR: UF (2 letras) + 7 dígitos IBGE + hash alfanumérico (até 32 chars)
  const match = limpo.match(/[A-Z]{2}\d{7}[A-Z0-9]{8,32}/);
  return match ? match[0] : limpo;
}

function carsCoincidem(carA?: string, carB?: string): boolean {
  const a = extrairNucleoCar(carA);
  const b = extrairNucleoCar(carB);
  if (a.length < 15 || b.length < 15) return false;
  if (a === b) return true;
  // Compara também quando um registro tem o hash completo e o outro veio com sufixo extra
  const prefixoA = a.slice(0, 25);
  const prefixoB = b.slice(0, 25);
  return a.includes(b) || b.includes(a) || (prefixoA.length >= 20 && prefixoA === prefixoB);
}

function formatarDataBrCurta(iso?: string): string {
  if (!iso) return 'Sem data';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function escolherMaiorDataBr(text: string): string | undefined {
  const datas = text.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g);
  if (!datas || datas.length === 0) return undefined;

  let melhorIso: string | undefined;
  for (const dataStr of datas) {
    const [d, m, y] = dataStr.split('/');
    const ano = Number(y);
    const mes = Number(m);
    const dia = Number(d);
    if (ano < 2000 || ano > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) continue;
    const iso = `${y}-${m}-${d}`;
    if (!melhorIso || iso > melhorIso) {
      melhorIso = iso;
    }
  }
  return melhorIso;
}

async function extrairTextoSimplesPdf(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let rawText = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    rawText += textContent.items.map((item: any) => item.str).join(' ') + '\n';
  }
  return rawText.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

function detectarTipoDocumento(text: string, nomeArquivo: string): TipoDocLote {
  const nome = nomeArquivo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

  // 1. Guia de Tráfego (GT)
  if (
    text.includes('GUIA DE TRAFEGO') ||
    text.includes('GUIA DE TRAFEGO ELETRONICA') ||
    (text.includes('FINALIDADE') && text.includes('ORIGEM') && text.includes('DESTINO')) ||
    /\bGT\b/.test(nome) ||
    nome.includes('GUIA')
  ) {
    return 'GT';
  }

  // 2. CR do IBAMA (Certificado de Regularidade - CTF/APP) — checar ANTES de MANEJO e CR!
  // Obs: o CR do IBAMA pode listar a atividade "Manejo de Fauna Exótica Invasora" na tabela de atividades,
  // por isso verificamos sinais inequívocos de Certificado de Regularidade / CTF antes de classificar como Manejo.
  const temCarNoTexto = /[A-Z]{2}-\d{7}-/.test(text);
  const pareceAutorizacaoSimaf =
    text.includes('SIMAF') ||
    text.includes('AUTORIZACAO DE MANEJO') ||
    temCarNoTexto;

  if (
    !pareceAutorizacaoSimaf &&
    (text.includes('CERTIFICADO DE REGULARIDADE') ||
      text.includes('CADASTRO TECNICO FEDERAL') ||
      text.includes('CTF/APP') ||
      (text.includes('IBAMA') && text.includes('REGULARIDADE')) ||
      (nome.includes('CR') && nome.includes('IBAMA')) ||
      nome.includes('CR_IBAMA') ||
      nome.includes('CR-IBAMA') ||
      nome.includes('REGULARIDADE') ||
      /\bCTF\b/.test(nome))
  ) {
    return 'CR_IBAMA';
  }

  // 3. Autorização de Manejo IBAMA (SIMAF / Javali / CAR)
  if (
    pareceAutorizacaoSimaf ||
    text.includes('JAVALI') ||
    text.includes('MANEJO') ||
    (text.includes('IBAMA') && text.includes('FAZENDA')) ||
    nome.includes('MANEJO') ||
    nome.includes('IBAMA')
  ) {
    return 'MANEJO';
  }

  // 4. CRAF (Arma)
  if (
    text.includes('CERTIFICADO DE REGISTRO DE ARMA') ||
    text.includes('CRAF') ||
    (text.includes('CALIBRE') && (text.includes('SERIE') || text.includes('SIGMA'))) ||
    nome.includes('CRAF')
  ) {
    return 'CRAF';
  }

  // 5. CR (Polícia Federal / Exército)
  if (text.includes('CERTIFICADO DE REGISTRO') || /\bCR\b/.test(nome)) {
    return 'CR';
  }

  return 'CRAF';
}

function extrairDadosCr(text: string): { numeroCr?: string; vencimentoCr?: string } {
  let numeroCr: string | undefined;
  let vencimentoCr: string | undefined;

  const numMatch = text.match(/(?:REGISTRO|N[ºO\.]?\s*DO\s*CR|CR)[\s:]+(\d{4,12})/);
  if (numMatch?.[1]) numeroCr = numMatch[1].trim();

  const valMatch = text.match(/(?:VALIDO ATE|DATA DE VALIDADE|VALIDADE|VENCIMENTO)[\s:]+(\d{2}\/\d{2}\/\d{4})/);
  if (valMatch?.[1]) {
    const [d, m, y] = valMatch[1].split('/');
    vencimentoCr = `${y}-${m}-${d}`;
  } else {
    vencimentoCr = escolherMaiorDataBr(text);
  }
  return { numeroCr, vencimentoCr };
}

function extrairDadosCrIbama(text: string): { numeroCrIbama?: string; vencimentoCrIbama?: string } {
  const norm = text.replace(/\s+/g, ' ').trim();
  let numeroCrIbama: string | undefined;
  let vencimentoCrIbama: string | undefined;

  // 1. Layout oficial IBAMA (CTF/AIDA) em tabela horizontal:
  // "REGISTRO N.º | DATA DA CONSULTA: | CR EMITIDO EM: | CR VALIDO ATE:"
  // "8053814      | 29/12/2026        | 29/12/2026     | 29/03/2027"
  const tabelaOficialMatch = norm.match(
    /REGISTRO\s*(?:N(?:\s*\.?\s*[º°Oª]|UM(?:ERO)?\.?|\.)?)?[\s:]*DATA\s+DA\s+CONSULTA[\s\S]{0,90}?(?:^|[\s:(])(\d{4,12})\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})/
  );
  if (tabelaOficialMatch) {
    numeroCrIbama = tabelaOficialMatch[1].trim();
    const [d, m, y] = tabelaOficialMatch[4].split('/');
    vencimentoCrIbama = `${y}-${m}-${d}`;
  }

  // 2. Padrões específicos para o número do Registro no IBAMA / CTF
  if (!numeroCrIbama) {
    const padroesNumero = [
      // Cabeçalho da tabela seguido diretamente pelo número e pela primeira data (ex.: "CR VALIDO ATE: 8053814 29/12/2026")
      /CR\s+VALIDO\s+ATE[\s:]+(\d{4,12})\s+\d{2}\/\d{2}\/\d{4}/,
      // "REGISTRO N.º 8053814" / "REGISTRO Nº: 8053814" / "REGISTRO NUMERO: 8053814"
      /REGISTRO\s*(?:N\s*\.?\s*[º°Oª]|NUM(?:ERO)?\.?|N\.)[\s:]+(\d{4,12})(?=$|[\s),;])/,
      // "Nº REGISTRO: 8053814" / "NUMERO DE REGISTRO NO IBAMA: 8053814"
      /(?:NUMERO|N\s*\.?\s*[º°Oª]?)\s*(?:DE\s*)?REGISTRO(?:\s*(?:NO|DO)\s*(?:IBAMA|CTF(?:\/APP)?))?[\s:]+(\d{4,12})(?=$|[\s),;])/,
      // "REGISTRO NO IBAMA: 8053814" / "REGISTRO CTF/APP: 8053814"
      /REGISTRO\s*(?:(?:NO|DO)\s*)?(?:IBAMA|CTF(?:\/APP)?)[\s:]+(\d{4,12})(?=$|[\s),;])/,
      // "CTF/APP: 8053814"
      /CTF(?:\/APP)?[\s:]+(\d{4,12})(?=$|[\s),;])/,
    ];

    for (const regex of padroesNumero) {
      const m = norm.match(regex);
      if (m?.[1]) {
        numeroCrIbama = m[1].trim();
        break;
      }
    }
  }

  // 3. Fallback seguro no cabeçalho do certificado (antes de DADOS BASICOS / CPF / CNPJ / ENDERECO / CEP)
  if (!numeroCrIbama) {
    const blocoCabecalho = norm.match(
      /(?:CERTIFICADO\s+DE\s+REGULARIDADE|CADASTROS?\s+TECNICOS?\s+FEDERA(?:IS|L)|REGISTRO\s*N)([\s\S]{0,240}?)(?:DADOS\s+BASICOS|CPF|CNPJ|ENDERECO|CEP|$)/
    );
    if (blocoCabecalho?.[1]) {
      const numBloco = blocoCabecalho[1].match(/(?:^|[\s:(])(\d{5,10})(?=$|[\s),;])/);
      if (numBloco?.[1]) {
        numeroCrIbama = numBloco[1].trim();
      }
    }
  }

  // 4. Fallback genérico final
  if (!numeroCrIbama) {
    const m = norm.match(/\bREGISTRO[\s:]+(\d{5,10})(?=$|[\s),;])/);
    if (m?.[1]) numeroCrIbama = m[1].trim();
  }

  // 5. Vencimento (se não veio da tabela oficial)
  if (!vencimentoCrIbama) {
    // Se após "VALIDO ATE:" vierem várias datas seguidas (tabela horizontal), pega a maior data da sequência
    const seqDatasValidade = norm.match(
      /(?:VALIDO\s*ATE(?:\s*O\s*DIA)?|DATA\s*(?:DE\s*)?VALIDADE|VALIDADE\s*(?:DO\s*CERTIFICADO)?|VENCIMENTO)[\s:]+((?:\d{2}\/\d{2}\/\d{4}\s*){1,4})/
    );
    if (seqDatasValidade?.[1]) {
      vencimentoCrIbama = escolherMaiorDataBr(seqDatasValidade[1]);
    } else {
      vencimentoCrIbama = escolherMaiorDataBr(norm);
    }
  }

  return { numeroCrIbama, vencimentoCrIbama };
}

function encontrarManejoExistentePorCar(
  numeroCar: string | undefined,
  manejosExistentes: AutorizacaoManejo[]
): AutorizacaoManejo | undefined {
  if (!numeroCar || manejosExistentes.length === 0) return undefined;
  return manejosExistentes.find((m) => carsCoincidem(m.numeroCar, numeroCar));
}

function encontrarGtExistenteSugerida(
  armaTargetKey: string | undefined,
  gtTipo: string | undefined,
  gtDestino: string | undefined,
  gtsExistentesPorArma: Record<string, GuiaTrafego[]>
): GuiaTrafego | undefined {
  if (!armaTargetKey || !armaTargetKey.startsWith('existing:')) return undefined;
  const armaId = armaTargetKey.replace('existing:', '');
  const gtsDaArma = gtsExistentesPorArma[armaId] || [];
  if (gtsDaArma.length === 0) return undefined;

  const tipoNorm = normalizarTextoComparacao(gtTipo);
  const destNorm = normalizarTextoComparacao(gtDestino);

  // 1. Match forte: mesma finalidade + mesmo destino (ou um contém o outro)
  if (tipoNorm && destNorm) {
    const exata = gtsDaArma.find((g) => {
      const gTipo = normalizarTextoComparacao(g.tipo);
      const gDest = normalizarTextoComparacao(g.destino);
      return gTipo === tipoNorm && gDest.length >= 3 && (gDest === destNorm || gDest.includes(destNorm) || destNorm.includes(gDest));
    });
    if (exata) return exata;
  }

  // 2. Match por finalidade única na arma (ex: a arma só tem 1 GT de Treino cadastrada -> renovação dessa GT)
  if (tipoNorm) {
    const mesmoTipo = gtsDaArma.filter((g) => normalizarTextoComparacao(g.tipo) === tipoNorm);
    if (mesmoTipo.length === 1) {
      return mesmoTipo[0];
    }
  }

  return undefined;
}

export function ModalImportarLoteRadar({
  aberto,
  onFechar,
  cliente,
  armasExistentes,
  gtsExistentesPorArma = {},
  manejosExistentes = [],
  cacEmpresaId,
  onConcluido,
}: ModalImportarLoteRadarProps) {
  const { atualizarCliente, salvarArma, buscarArmas, salvarGt, salvarManejo } = useClientes();
  const inputRef = useRef<HTMLInputElement>(null);

  const [itens, setItens] = useState<ItemLoteRadar[]>([]);
  const [lendoArquivos, setLendoArquivos] = useState(false);
  const [anexarPdfsOriginais, setAnexarPdfsOriginais] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [resumoSalvo, setResumoSalvo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  if (!aberto) return null;

  const preencherCamposPorTipo = async (
    base: ItemLoteRadar,
    tipo: TipoDocLote
  ): Promise<ItemLoteRadar> => {
    const atualizado: ItemLoteRadar = { ...base, tipo };
    const text = base.rawText;

    if (tipo === 'CR') {
      const cr = extrairDadosCr(text);
      atualizado.numeroCr = cr.numeroCr || cliente.numeroCr || '';
      atualizado.vencimentoCr = cr.vencimentoCr || '';
    } else if (tipo === 'CR_IBAMA') {
      const crIbama = extrairDadosCrIbama(text);
      atualizado.numeroCrIbama = crIbama.numeroCrIbama || cliente.numeroCrIbama || '';
      atualizado.vencimentoCrIbama = crIbama.vencimentoCrIbama || '';
    } else if (tipo === 'CRAF') {
      const craf = await parseCrafPdf(base.file);
      atualizado.tipoArma = normalizarTipoArma(craf.tipo || '') || 'Pistola';
      atualizado.fabricante = normalizarFabricante(craf.fabricante || '');
      atualizado.modelo = normalizarModelo(craf.modelo || '') || base.nomeArquivo.replace(/\.pdf$/i, '');
      atualizado.calibre = normalizarCalibre(craf.calibre || '');
      atualizado.numeroSerie = (craf.numeroSerie || '').toUpperCase();
      atualizado.numeroSigma = (craf.numeroSigma || '').toUpperCase();
      atualizado.vencimentoCraf = craf.vencimento || '';
      atualizado.acervo = text.includes('CACA') ? 'Caça' : text.includes('COLEC') ? 'Coleção' : 'Tiro Desportivo';
    } else if (tipo === 'GT') {
      const gt = await parseGtPdf(base.file);
      atualizado.gtTipo = gt.tipo || 'Treino';
      atualizado.gtDestino = gt.cidade ? `${gt.cidade}${gt.uf ? `/${gt.uf}` : ''}` : '';
      atualizado.gtVencimento = gt.vencimento || '';
      atualizado.gtAcao = 'nova';
      atualizado.gtExistenteId = undefined;
    } else if (tipo === 'MANEJO') {
      const ibama = await parseIbamaPdf(base.file);
      atualizado.numeroCar = ibama.numeroCar || '';
      atualizado.nomeFazenda = ibama.nomeFazenda || '';
      atualizado.nomeProprietario = ibama.nomeProprietario || '';
      atualizado.manejoVencimento = ibama.vencimento || '';

      const manejoMatch = encontrarManejoExistentePorCar(atualizado.numeroCar, manejosExistentes);
      if (manejoMatch) {
        atualizado.manejoAcao = 'atualizar';
        atualizado.manejoExistenteId = manejoMatch.id;
        // Mantém o nome cadastrado se o PDF não trouxe um nome melhor
        if (!atualizado.nomeFazenda) atualizado.nomeFazenda = manejoMatch.nomeFazenda;
      } else {
        atualizado.manejoAcao = 'nova';
        atualizado.manejoExistenteId = undefined;
      }
    }

    return atualizado;
  };

  const vincularGtAuto = (item: ItemLoteRadar, crafsDoLote: ItemLoteRadar[]) => {
    const txt = item.rawText || '';

    const matchExistente = armasExistentes.find((a) => {
      const s = (a.numeroSerie || '').trim().toUpperCase();
      const sig = (a.numeroSigma || '').trim().toUpperCase();
      return (s.length >= 4 && txt.includes(s)) || (sig.length >= 4 && txt.includes(sig));
    });

    if (matchExistente) {
      item.gtArmaTargetKey = `existing:${matchExistente.id}`;
    } else {
      const matchLote = crafsDoLote.find((c) => {
        const s = (c.numeroSerie || '').trim().toUpperCase();
        const sig = (c.numeroSigma || '').trim().toUpperCase();
        return (s.length >= 4 && txt.includes(s)) || (sig.length >= 4 && txt.includes(sig));
      });

      if (matchLote) {
        item.gtArmaTargetKey = `batch:${matchLote.id}`;
      } else if (armasExistentes.length === 1) {
        item.gtArmaTargetKey = `existing:${armasExistentes[0].id}`;
      } else if (crafsDoLote.length === 1) {
        item.gtArmaTargetKey = `batch:${crafsDoLote[0].id}`;
      }
    }

    // Verifica se já existe uma GT compatível na arma vinculada (atualização vs nova guia)
    const gtSugerida = encontrarGtExistenteSugerida(
      item.gtArmaTargetKey,
      item.gtTipo,
      item.gtDestino,
      gtsExistentesPorArma
    );
    if (gtSugerida) {
      item.gtAcao = 'atualizar';
      item.gtExistenteId = gtSugerida.id;
    } else {
      item.gtAcao = 'nova';
      item.gtExistenteId = undefined;
    }
  };

  const processarArquivosSelecionados = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    setLendoArquivos(true);
    setErro(null);
    setResumoSalvo(null);

    try {
      const novosItens: ItemLoteRadar[] = [];
      const arquivos = Array.from(filesList).filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );

      for (const file of arquivos) {
        try {
          const text = await extrairTextoSimplesPdf(file);
          const tipo = detectarTipoDocumento(text, file.name);
          const itemId = `lote-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

          const base: ItemLoteRadar = {
            id: itemId,
            file,
            nomeArquivo: file.name,
            selecionado: true,
            tipo,
            rawText: text,
          };

          const preenchido = await preencherCamposPorTipo(base, tipo);
          novosItens.push(preenchido);
        } catch (errFile) {
          console.warn(`Falha ao ler PDF ${file.name}:`, errFile);
        }
      }

      // Segunda passada: auto-vincular cada GT à arma existente ou CRAF do lote e checar GTs existentes
      const crafsDoLote = [...itens, ...novosItens].filter((i) => i.tipo === 'CRAF');
      novosItens.forEach((item) => {
        if (item.tipo !== 'GT') return;
        vincularGtAuto(item, crafsDoLote);
      });

      setItens((prev) => [...prev, ...novosItens]);
      if (arquivos.length === 0) {
        setErro('Selecione arquivos em formato PDF.');
      }
    } catch (err: any) {
      setErro(err?.message || 'Erro ao ler arquivos PDF.');
    } finally {
      setLendoArquivos(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const atualizarItem = (id: string, patch: Partial<ItemLoteRadar>) => {
    setItens((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const proximo = { ...it, ...patch };

        // Se alterou o CAR de um Manejo, verifica automaticamente se já existe fazenda cadastrada
        if (proximo.tipo === 'MANEJO' && patch.numeroCar !== undefined) {
          const match = encontrarManejoExistentePorCar(patch.numeroCar, manejosExistentes);
          if (match) {
            proximo.manejoAcao = 'atualizar';
            proximo.manejoExistenteId = match.id;
          } else if (proximo.manejoAcao === 'atualizar') {
            proximo.manejoAcao = 'nova';
            proximo.manejoExistenteId = undefined;
          }
        }

        // Se alterou a arma vinculada, finalidade ou destino de uma GT, reavalia as GTs existentes da arma
        if (
          proximo.tipo === 'GT' &&
          (patch.gtArmaTargetKey !== undefined || patch.gtTipo !== undefined || patch.gtDestino !== undefined)
        ) {
          const gtSugerida = encontrarGtExistenteSugerida(
            proximo.gtArmaTargetKey,
            proximo.gtTipo,
            proximo.gtDestino,
            gtsExistentesPorArma
          );
          if (gtSugerida) {
            proximo.gtAcao = 'atualizar';
            proximo.gtExistenteId = gtSugerida.id;
          } else {
            proximo.gtAcao = 'nova';
            proximo.gtExistenteId = undefined;
          }
        }

        return proximo;
      })
    );
  };

  const alterarTipoItem = async (item: ItemLoteRadar, novoTipo: TipoDocLote) => {
    const preenchido = await preencherCamposPorTipo(item, novoTipo);
    if (novoTipo === 'GT') {
      const crafsDoLote = itens.filter((i) => i.tipo === 'CRAF');
      vincularGtAuto(preenchido, crafsDoLote);
    }
    setItens((prev) => prev.map((it) => (it.id === item.id ? preenchido : it)));
  };

  const removerItem = (id: string) => {
    setItens((prev) => prev.filter((it) => it.id !== id));
  };

  const handleSalvarTudo = async () => {
    const selecionados = itens.filter((i) => i.selecionado);
    if (selecionados.length === 0) {
      setErro('Selecione pelo menos um documento para salvar.');
      return;
    }

    // Validação prévia de datas obrigatórias no banco (evita erro de NOT NULL no meio do lote)
    const itemSemVencimento = selecionados.find((i) => {
      if (i.tipo === 'MANEJO') {
        const existente =
          i.manejoAcao === 'atualizar' && i.manejoExistenteId
            ? manejosExistentes.find((m) => m.id === i.manejoExistenteId)
            : undefined;
        return !(i.manejoVencimento || existente?.vencimento);
      }
      if (i.tipo === 'GT') {
        const armaId = i.gtArmaTargetKey?.startsWith('existing:')
          ? i.gtArmaTargetKey.replace('existing:', '')
          : undefined;
        const existente =
          armaId && i.gtAcao === 'atualizar' && i.gtExistenteId
            ? (gtsExistentesPorArma[armaId] || []).find((g) => g.id === i.gtExistenteId)
            : undefined;
        return !(i.gtVencimento || existente?.vencimento);
      }
      return false;
    });
    if (itemSemVencimento) {
      setErro(`Informe a data de vencimento do arquivo "${itemSemVencimento.nomeArquivo}" antes de salvar.`);
      return;
    }

    setSalvando(true);
    setErro(null);

    try {
      let qtdCr = 0;
      let qtdCrIbama = 0;
      let qtdArmas = 0;
      let qtdGtsNovas = 0;
      let qtdGtsAtualizadas = 0;
      let qtdManejosNovos = 0;
      let qtdManejosAtualizados = 0;

      const lerAnexoSeguro = async (file: File) => {
        if (!anexarPdfsOriginais || file.size > 2.5 * 1024 * 1024) return undefined;
        try {
          return await fileToBase64(file);
        } catch {
          return undefined;
        }
      };

      // 1. Salvar CR (PF / Exército) e CR IBAMA (se houver)
      const itemCr = selecionados.find((i) => i.tipo === 'CR');
      const itemCrIbama = selecionados.find((i) => i.tipo === 'CR_IBAMA');

      if (itemCr || itemCrIbama) {
        const mudancasCliente: Partial<Cliente> = {};

        if (itemCr) {
          const crUrl = await lerAnexoSeguro(itemCr.file);
          if (itemCr.numeroCr) mudancasCliente.numeroCr = itemCr.numeroCr.trim().toUpperCase();
          if (itemCr.vencimentoCr) mudancasCliente.vencimentoCr = itemCr.vencimentoCr;
          mudancasCliente.crEmRenovacao = false;
          if (crUrl) mudancasCliente.crUrl = crUrl;
          qtdCr++;
        }

        if (itemCrIbama) {
          const crIbamaUrl = await lerAnexoSeguro(itemCrIbama.file);
          if (itemCrIbama.numeroCrIbama) {
            mudancasCliente.numeroCrIbama = itemCrIbama.numeroCrIbama.trim().toUpperCase();
          }
          if (itemCrIbama.vencimentoCrIbama) {
            mudancasCliente.vencimentoCrIbama = itemCrIbama.vencimentoCrIbama;
          }
          mudancasCliente.crIbamaEmRenovacao = false;
          if (crIbamaUrl) mudancasCliente.crIbamaUrl = crIbamaUrl;
          qtdCrIbama++;
        }

        await atualizarCliente(cliente.id, mudancasCliente, cacEmpresaId);
      }

      // 2. Salvar Armas (CRAF)
      const crafsSelecionados = selecionados.filter((i) => i.tipo === 'CRAF');
      const mapaBatchSerieParaId = new Map<string, string>();

      for (const item of crafsSelecionados) {
        const crafUrl = await lerAnexoSeguro(item.file);
        await salvarArma(
          {
            clienteId: cliente.id,
            tipo: item.tipoArma || 'Pistola',
            fabricante: item.fabricante || '',
            modelo: item.modelo || 'ARMA CRAF',
            calibre: item.calibre || '',
            numeroSerie: item.numeroSerie || '',
            numeroSigma: item.numeroSigma || '',
            acervo: item.acervo || 'Tiro Desportivo',
            vencimentoCraf: item.vencimentoCraf || undefined,
            ...(crafUrl ? { crafUrl } : {}),
          },
          cacEmpresaId
        );
        qtdArmas++;
      }

      // Recarrega armas para obter os IDs reais das armas recém-criadas (para vincular GTs)
      let armasAtualizadas = armasExistentes;
      if (crafsSelecionados.length > 0) {
        armasAtualizadas = await buscarArmas(cliente.id, cacEmpresaId);
        for (const item of crafsSelecionados) {
          const encontrada = armasAtualizadas.find(
            (a) =>
              (item.numeroSerie && a.numeroSerie?.toUpperCase() === item.numeroSerie.toUpperCase()) ||
              (item.numeroSigma && a.numeroSigma?.toUpperCase() === item.numeroSigma.toUpperCase()) ||
              (item.modelo && a.modelo?.toUpperCase() === item.modelo.toUpperCase())
          );
          if (encontrada) {
            mapaBatchSerieParaId.set(`batch:${item.id}`, encontrada.id);
          }
        }
      }

      // 3. Salvar ou Atualizar GTs
      const gtsSelecionadas = selecionados.filter((i) => i.tipo === 'GT');
      for (const item of gtsSelecionadas) {
        let armaIdFinal: string | undefined;
        if (item.gtArmaTargetKey?.startsWith('existing:')) {
          armaIdFinal = item.gtArmaTargetKey.replace('existing:', '');
        } else if (item.gtArmaTargetKey?.startsWith('batch:')) {
          armaIdFinal = mapaBatchSerieParaId.get(item.gtArmaTargetKey);
        }
        if (!armaIdFinal && armasAtualizadas.length > 0) {
          armaIdFinal = armasAtualizadas[0].id;
        }
        if (!armaIdFinal) continue;

        const arquivoUrl = await lerAnexoSeguro(item.file);
        const gtExistente =
          item.gtAcao === 'atualizar' && item.gtExistenteId
            ? (gtsExistentesPorArma[armaIdFinal] || []).find((g) => g.id === item.gtExistenteId)
            : undefined;

        if (gtExistente) {
          // Apenas atualiza vencimento (e anexo/dados se aplicável), mantendo o mesmo registro de GT
          await salvarGt(
            {
              id: gtExistente.id,
              armaId: armaIdFinal,
              tipo: (item.gtTipo as any) || gtExistente.tipo || 'Treino',
              destino: item.gtDestino || gtExistente.destino || '',
              vencimento: item.gtVencimento || gtExistente.vencimento || undefined,
              gtEmRenovacao: false,
              arquivoUrl: arquivoUrl ?? gtExistente.arquivoUrl,
            },
            cacEmpresaId
          );
          qtdGtsAtualizadas++;
        } else {
          await salvarGt(
            {
              armaId: armaIdFinal,
              tipo: (item.gtTipo as any) || 'Treino',
              destino: item.gtDestino || '',
              vencimento: item.gtVencimento || undefined,
              gtEmRenovacao: false,
              ...(arquivoUrl ? { arquivoUrl } : {}),
            },
            cacEmpresaId
          );
          qtdGtsNovas++;
        }
      }

      // 4. Salvar ou Atualizar Autorizações de Manejo IBAMA (verificação pelo CAR)
      const manejosSelecionados = selecionados.filter((i) => i.tipo === 'MANEJO');
      for (const item of manejosSelecionados) {
        const arquivoUrl = await lerAnexoSeguro(item.file);
        const manejoExistente =
          item.manejoAcao === 'atualizar' && item.manejoExistenteId
            ? manejosExistentes.find((m) => m.id === item.manejoExistenteId)
            : undefined;

        if (manejoExistente) {
          // Fazenda já cadastrada pelo CAR: preserva os dados cadastrais da fazenda e ajusta a data de vencimento (e PDF se anexado)
          await salvarManejo(
            {
              id: manejoExistente.id,
              clienteId: cliente.id,
              numeroCar: manejoExistente.numeroCar || item.numeroCar || '',
              nomeFazenda: manejoExistente.nomeFazenda || item.nomeFazenda || 'PROPRIEDADE RURAL',
              nomeProprietario: manejoExistente.nomeProprietario || item.nomeProprietario || '',
              cidade: manejoExistente.cidade || '',
              vencimento: item.manejoVencimento || manejoExistente.vencimento || undefined,
              status: 'Ativo',
              manejoEmRenovacao: false,
              arquivoUrl: arquivoUrl ?? manejoExistente.arquivoUrl,
            },
            cacEmpresaId
          );
          qtdManejosAtualizados++;
        } else {
          await salvarManejo(
            {
              clienteId: cliente.id,
              numeroCar: item.numeroCar || '',
              nomeFazenda: item.nomeFazenda || 'PROPRIEDADE RURAL',
              nomeProprietario: item.nomeProprietario || '',
              cidade: '',
              vencimento: item.manejoVencimento || undefined,
              status: 'Ativo',
              manejoEmRenovacao: false,
              ...(arquivoUrl ? { arquivoUrl } : {}),
            },
            cacEmpresaId
          );
          qtdManejosNovos++;
        }
      }

      await onConcluido();
      const partes: string[] = [];
      if (qtdCr) partes.push(`${qtdCr} CR`);
      if (qtdCrIbama) partes.push(`${qtdCrIbama} CR IBAMA`);
      if (qtdArmas) partes.push(`${qtdArmas} Arma(s)/CRAF`);
      if (qtdGtsAtualizadas) partes.push(`${qtdGtsAtualizadas} GT(s) atualizada(s)`);
      if (qtdGtsNovas) partes.push(`${qtdGtsNovas} Nova(s) GT(s)`);
      if (qtdManejosAtualizados) partes.push(`${qtdManejosAtualizados} Manejo(s) com vencimento atualizado`);
      if (qtdManejosNovos) partes.push(`${qtdManejosNovos} Novo(s) Manejo(s) IBAMA`);
      setResumoSalvo(`Salvo no Radar com sucesso: ${partes.join(' • ')}!`);
      setItens([]);
    } catch (err: any) {
      setErro(err?.message || 'Erro ao salvar lote no Radar.');
    } finally {
      setSalvando(false);
    }
  };

  const opcoesArmasParaGt = [
    ...armasExistentes.map((a) => ({
      key: `existing:${a.id}`,
      label: `[Já cadastrada] ${a.modelo} ${a.calibre || ''} (${a.numeroSerie || 'S/N'})`,
    })),
    ...itens
      .filter((i) => i.tipo === 'CRAF' && i.selecionado)
      .map((c) => ({
        key: `batch:${c.id}`,
        label: `[Nova deste lote] ${c.modelo || c.nomeArquivo} ${c.calibre || ''} (${c.numeroSerie || 'S/N'})`,
      })),
  ];

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-brand-dark-2 border border-brand-dark-5 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-brand-dark-5 bg-brand-dark-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-white uppercase tracking-wider">
                Alimentar Radar de Vencimentos em Lote (PDFs)
              </h3>
              <p className="text-[11px] text-gray-400">
                Cliente: <strong className="text-white">{cliente.nome}</strong> • Selecione vários PDFs de uma vez (CR, CR IBAMA, CRAF, GT e Manejo IBAMA).
              </p>
            </div>
          </div>
          <button type="button" onClick={onFechar} className="text-gray-400 hover:text-white p-1">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Área de upload múltiplo */}
          <div
            onClick={() => inputRef.current?.click()}
            className="border-2 border-dashed border-brand-blue/40 hover:border-brand-blue bg-brand-blue/5 hover:bg-brand-blue/10 rounded-xl p-6 text-center cursor-pointer transition-all"
          >
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
              onChange={(e) => processarArquivosSelecionados(e.target.files)}
            />
            {lendoArquivos ? (
              <div className="flex flex-col items-center gap-2 text-brand-blue-light">
                <Loader2 size={28} className="animate-spin" />
                <p className="text-xs font-bold">Lendo PDFs, extraindo vencimentos e comparando com o cadastro...</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Upload size={26} className="text-brand-blue-light" />
                <p className="text-sm font-bold text-white">
                  Clique aqui para selecionar vários PDFs de uma vez
                </p>
                <p className="text-xs text-gray-400">
                  Detecta automaticamente <strong>CR</strong>, <strong>CR IBAMA</strong>, <strong>CRAF</strong>, <strong>Guia de Tráfego (GT)</strong> e <strong>Manejo IBAMA</strong> — já verificando fazendas pelo <strong>CAR</strong> e <strong>GTs já cadastradas</strong>.
                </p>
              </div>
            )}
          </div>

          {erro && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{erro}</span>
            </div>
          )}

          {resumoSalvo && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2 font-bold">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{resumoSalvo}</span>
            </div>
          )}

          {itens.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">
                  {itens.filter((i) => i.selecionado).length} de {itens.length} documento(s) selecionado(s) para salvar:
                </span>
                <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={anexarPdfsOriginais}
                    onChange={(e) => setAnexarPdfsOriginais(e.target.checked)}
                    className="rounded border-brand-dark-5"
                  />
                  <span>Anexar PDF original (arquivos até 2,5 MB)</span>
                </label>
              </div>

              <div className="space-y-2.5">
                {itens.map((item) => {
                  const armaExistenteIdParaGt = item.gtArmaTargetKey?.startsWith('existing:')
                    ? item.gtArmaTargetKey.replace('existing:', '')
                    : undefined;
                  const gtsDaArmaSelecionada = armaExistenteIdParaGt
                    ? gtsExistentesPorArma[armaExistenteIdParaGt] || []
                    : [];
                  const gtSelecionadaExistente =
                    item.gtAcao === 'atualizar' && item.gtExistenteId
                      ? gtsDaArmaSelecionada.find((g) => g.id === item.gtExistenteId)
                      : undefined;

                  const manejoSelecionadoExistente =
                    item.manejoAcao === 'atualizar' && item.manejoExistenteId
                      ? manejosExistentes.find((m) => m.id === item.manejoExistenteId)
                      : undefined;

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl border space-y-2.5 transition-all ${
                        item.selecionado
                          ? 'bg-brand-dark-3 border-brand-dark-5'
                          : 'bg-brand-dark-4/40 border-brand-dark-5/50 opacity-60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={item.selecionado}
                            onChange={(e) => atualizarItem(item.id, { selecionado: e.target.checked })}
                          />
                          <FileText size={14} className="text-brand-blue-light shrink-0" />
                          <span className="truncate">{item.nomeArquivo}</span>
                        </label>

                        <div className="flex items-center gap-2">
                          <select
                            value={item.tipo}
                            onChange={(e) => alterarTipoItem(item, e.target.value as TipoDocLote)}
                            className="input py-1 px-2 text-xs font-bold w-auto"
                          >
                            <option value="CR">CR (Polícia Federal)</option>
                            <option value="CR_IBAMA">CR IBAMA (Regularidade)</option>
                            <option value="CRAF">CRAF (Arma)</option>
                            <option value="GT">Guia de Tráfego (GT)</option>
                            <option value="MANEJO">Manejo IBAMA</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => removerItem(item.id)}
                            className="text-gray-500 hover:text-red-400 p-1"
                            title="Remover"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {item.tipo === 'CR' && (
                        <div className="space-y-2">
                          {(cliente.numeroCr || cliente.vencimentoCr) && (
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 font-semibold">
                              <RefreshCw size={12} className="shrink-0" />
                              <span>
                                Atualizando CR atual ({cliente.numeroCr || 'S/N'} • venc. {formatarDataBrCurta(cliente.vencimentoCr)}) → novo vencimento: <strong>{formatarDataBrCurta(item.vencimentoCr)}</strong>
                              </span>
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Nº do CR</label>
                              <input
                                type="text"
                                value={item.numeroCr || ''}
                                onChange={(e) => atualizarItem(item.id, { numeroCr: e.target.value })}
                                className="input py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Vencimento do CR</label>
                              <input
                                type="date"
                                value={item.vencimentoCr || ''}
                                onChange={(e) => atualizarItem(item.id, { vencimentoCr: e.target.value })}
                                className="input py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {item.tipo === 'CR_IBAMA' && (
                        <div className="space-y-2">
                          {(cliente.numeroCrIbama || cliente.vencimentoCrIbama) ? (
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 font-semibold">
                              <RefreshCw size={12} className="shrink-0" />
                              <span>
                                CR IBAMA já cadastrado ({cliente.numeroCrIbama || 'S/N'} • venc. {formatarDataBrCurta(cliente.vencimentoCrIbama)}) → atualizando vencimento para <strong>{formatarDataBrCurta(item.vencimentoCrIbama)}</strong>
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-semibold">
                              <PlusCircle size={12} className="shrink-0" />
                              <span>Novo cadastro de CR IBAMA (Certificado de Regularidade) no perfil do cliente</span>
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Nº Registro CR IBAMA</label>
                              <input
                                type="text"
                                value={item.numeroCrIbama || ''}
                                onChange={(e) => atualizarItem(item.id, { numeroCrIbama: e.target.value })}
                                placeholder="Ex: 8223833"
                                className="input py-1.5 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Vencimento CR IBAMA</label>
                              <input
                                type="date"
                                value={item.vencimentoCrIbama || ''}
                                onChange={(e) => atualizarItem(item.id, { vencimentoCrIbama: e.target.value })}
                                className="input py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {item.tipo === 'CRAF' && (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          <div>
                            <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Modelo</label>
                            <input
                              type="text"
                              value={item.modelo || ''}
                              onChange={(e) => atualizarItem(item.id, { modelo: e.target.value })}
                              className="input py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Calibre</label>
                            <input
                              type="text"
                              value={item.calibre || ''}
                              onChange={(e) => atualizarItem(item.id, { calibre: e.target.value })}
                              className="input py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Nº Série</label>
                            <input
                              type="text"
                              value={item.numeroSerie || ''}
                              onChange={(e) => atualizarItem(item.id, { numeroSerie: e.target.value })}
                              className="input py-1.5 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Acervo</label>
                            <select
                              value={item.acervo || 'Tiro Desportivo'}
                              onChange={(e) => atualizarItem(item.id, { acervo: e.target.value as 'Caça' | 'Tiro Desportivo' | 'Coleção' })}
                              className="input py-1.5 text-xs"
                            >
                              <option value="Tiro Desportivo">Tiro Desportivo</option>
                              <option value="Caça">Caça</option>
                              <option value="Coleção">Coleção</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Venc. CRAF</label>
                            <input
                              type="date"
                              value={item.vencimentoCraf || ''}
                              onChange={(e) => atualizarItem(item.id, { vencimentoCraf: e.target.value })}
                              className="input py-1.5 text-xs"
                            />
                          </div>
                        </div>
                      )}

                      {item.tipo === 'GT' && (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Arma Vinculada</label>
                              <select
                                value={item.gtArmaTargetKey || ''}
                                onChange={(e) => atualizarItem(item.id, { gtArmaTargetKey: e.target.value })}
                                className="input py-1.5 text-xs"
                              >
                                <option value="">-- Selecione a arma --</option>
                                {opcoesArmasParaGt.map((op) => (
                                  <option key={op.key} value={op.key}>
                                    {op.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Finalidade</label>
                              <select
                                value={item.gtTipo || 'Treino'}
                                onChange={(e) => atualizarItem(item.id, { gtTipo: e.target.value })}
                                className="input py-1.5 text-xs"
                              >
                                <option value="Treino">Treino</option>
                                <option value="Caça">Caça</option>
                                <option value="Caça Treino">Caça Treino</option>
                                <option value="Manutenção">Manutenção</option>
                                <option value="Transferência">Transferência</option>
                                <option value="Outro">Outro</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Destino</label>
                              <input
                                type="text"
                                value={item.gtDestino || ''}
                                onChange={(e) => atualizarItem(item.id, { gtDestino: e.target.value })}
                                className="input py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Vencimento GT</label>
                              <input
                                type="date"
                                value={item.gtVencimento || ''}
                                onChange={(e) => atualizarItem(item.id, { gtVencimento: e.target.value })}
                                className="input py-1.5 text-xs"
                              />
                            </div>
                          </div>

                          {/* Verificação de GTs já cadastradas na arma vinculada */}
                          {gtsDaArmaSelecionada.length > 0 && (
                            <div
                              className={`p-2.5 rounded-lg border space-y-2 ${
                                gtSelecionadaExistente
                                  ? 'bg-amber-500/10 border-amber-500/35'
                                  : 'bg-brand-blue/10 border-brand-blue/30'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] font-bold flex items-center gap-1.5 ${
                                    gtSelecionadaExistente ? 'text-amber-300' : 'text-brand-blue-light'
                                  }`}
                                >
                                  {gtSelecionadaExistente ? (
                                    <>
                                      <RefreshCw size={12} className="shrink-0" />
                                      <span>
                                        ATUALIZAÇÃO DE VENCIMENTO: GT ({gtSelecionadaExistente.tipo} • {gtSelecionadaExistente.destino || 'Sem destino'}) de{' '}
                                        {formatarDataBrCurta(gtSelecionadaExistente.vencimento)} → <strong>{formatarDataBrCurta(item.gtVencimento)}</strong>
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <PlusCircle size={12} className="shrink-0" />
                                      <span>
                                        NOVA GUIA • Esta arma já possui {gtsDaArmaSelecionada.length} guia(s) cadastrada(s) — confirme abaixo se é uma nova guia ou atualização:
                                      </span>
                                    </>
                                  )}
                                </span>
                              </div>

                              <div>
                                <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">
                                  Ação para esta Guia de Tráfego
                                </label>
                                <select
                                  value={item.gtAcao === 'atualizar' && item.gtExistenteId ? `update:${item.gtExistenteId}` : 'new'}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === 'new') {
                                      atualizarItem(item.id, { gtAcao: 'nova', gtExistenteId: undefined });
                                    } else {
                                      atualizarItem(item.id, {
                                        gtAcao: 'atualizar',
                                        gtExistenteId: val.replace('update:', ''),
                                      });
                                    }
                                  }}
                                  className="input py-1.5 text-xs"
                                >
                                  <option value="new">➕ Cadastrar como NOVA Guia de Tráfego</option>
                                  {gtsDaArmaSelecionada.map((g) => (
                                    <option key={g.id} value={`update:${g.id}`}>
                                      🔄 Atualizar vencimento da GT existente: {g.tipo} • {g.destino || 'Sem destino'} (venc. {formatarDataBrCurta(g.vencimento)})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {item.tipo === 'MANEJO' && (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Fazenda / Propriedade</label>
                              <input
                                type="text"
                                value={item.nomeFazenda || ''}
                                onChange={(e) => atualizarItem(item.id, { nomeFazenda: e.target.value })}
                                className="input py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Nº CAR</label>
                              <input
                                type="text"
                                value={item.numeroCar || ''}
                                onChange={(e) => atualizarItem(item.id, { numeroCar: e.target.value })}
                                className="input py-1.5 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">Vencimento Manejo</label>
                              <input
                                type="date"
                                value={item.manejoVencimento || ''}
                                onChange={(e) => atualizarItem(item.id, { manejoVencimento: e.target.value })}
                                className="input py-1.5 text-xs"
                              />
                            </div>
                          </div>

                          {/* Verificação automática de Fazenda já cadastrada pelo Nº CAR */}
                          {manejosExistentes.length > 0 && (
                            <div
                              className={`p-2.5 rounded-lg border space-y-2 ${
                                manejoSelecionadoExistente
                                  ? 'bg-amber-500/10 border-amber-500/35'
                                  : 'bg-emerald-500/10 border-emerald-500/25'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                {manejoSelecionadoExistente ? (
                                  <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                                    <RefreshCw size={12} className="shrink-0" />
                                    <span>
                                      FAZENDA JÁ CADASTRADA (CAR ENCONTRADO): <strong>{manejoSelecionadoExistente.nomeFazenda}</strong> • Ajustando apenas vencimento de{' '}
                                      {formatarDataBrCurta(manejoSelecionadoExistente.vencimento)} → <strong>{formatarDataBrCurta(item.manejoVencimento)}</strong>
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                                    <PlusCircle size={12} className="shrink-0" />
                                    <span>
                                      CAR não encontrado nas {manejosExistentes.length} fazenda(s) cadastrada(s) — será cadastrada como nova autorização de manejo.
                                    </span>
                                  </span>
                                )}
                              </div>

                              <div>
                                <label className="text-[10px] uppercase font-bold text-gray-400 block mb-1">
                                  Ação para esta Autorização de Manejo
                                </label>
                                <select
                                  value={
                                    item.manejoAcao === 'atualizar' && item.manejoExistenteId
                                      ? `update:${item.manejoExistenteId}`
                                      : 'new'
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === 'new') {
                                      atualizarItem(item.id, { manejoAcao: 'nova', manejoExistenteId: undefined });
                                    } else {
                                      atualizarItem(item.id, {
                                        manejoAcao: 'atualizar',
                                        manejoExistenteId: val.replace('update:', ''),
                                      });
                                    }
                                  }}
                                  className="input py-1.5 text-xs"
                                >
                                  <option value="new">➕ Cadastrar como NOVA Fazenda / Autorização de Manejo</option>
                                  {manejosExistentes.map((m) => (
                                    <option key={m.id} value={`update:${m.id}`}>
                                      🔄 Atualizar vencimento da fazenda: {m.nomeFazenda} (CAR: {m.numeroCar ? m.numeroCar.slice(0, 22) + '...' : 'S/N'} • venc. {formatarDataBrCurta(m.vencimento)})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-brand-dark-5 bg-brand-dark-3 flex items-center justify-end gap-2">
          <button type="button" onClick={onFechar} className="btn-ghost py-2 px-4 text-xs">
            Fechar
          </button>
          <button
            type="button"
            disabled={salvando || itens.filter((i) => i.selecionado).length === 0}
            onClick={handleSalvarTudo}
            className="btn-primary py-2 px-5 text-xs font-bold flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500"
          >
            {salvando ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            <span>{salvando ? 'Salvando no Radar...' : 'Salvar Tudo no Radar'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
