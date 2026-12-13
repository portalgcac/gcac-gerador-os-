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
} from 'lucide-react';
import { parseCrafPdf, parseGtPdf } from '../../services/gtParserService';
import { parseIbamaPdf } from '../../services/ibamaParserService';
import { fileToBase64 } from '../../utils/fileUtils';
import { Arma, Cliente } from '../../types';
import { normalizarCalibre, normalizarFabricante, normalizarModelo } from '../../utils/formatters';
import { normalizarTipoArma } from '../../data/catalogoArmas';
import { useClientes } from '../../context/ClientesContext';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

type TipoDocLote = 'CR' | 'CRAF' | 'GT' | 'MANEJO';

interface ItemLoteRadar {
  id: string;
  file: File;
  nomeArquivo: string;
  selecionado: boolean;
  tipo: TipoDocLote;
  rawText: string;
  // CR
  numeroCr?: string;
  vencimentoCr?: string;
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
  // Manejo
  numeroCar?: string;
  nomeFazenda?: string;
  nomeProprietario?: string;
  manejoVencimento?: string;
}

interface ModalImportarLoteRadarProps {
  aberto: boolean;
  onFechar: () => void;
  cliente: Cliente;
  armasExistentes: Arma[];
  cacEmpresaId?: string;
  onConcluido: () => Promise<void> | void;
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

  if (
    text.includes('GUIA DE TRAFEGO') ||
    text.includes('GUIA DE TRAFEGO ELETRONICA') ||
    text.includes('FINALIDADE') && text.includes('ORIGEM') && text.includes('DESTINO') ||
    /\bGT\b/.test(nome) ||
    nome.includes('GUIA')
  ) {
    return 'GT';
  }

  if (
    text.includes('SIMAF') ||
    text.includes('MANEJO') ||
    text.includes('JAVALI') ||
    text.includes('IBAMA') && (text.includes('FAZENDA') || /[A-Z]{2}-\d{7}-/.test(text)) ||
    nome.includes('MANEJO') ||
    nome.includes('IBAMA')
  ) {
    return 'MANEJO';
  }

  if (
    text.includes('CERTIFICADO DE REGISTRO DE ARMA') ||
    text.includes('CRAF') ||
    (text.includes('CALIBRE') && (text.includes('SERIE') || text.includes('SIGMA'))) ||
    nome.includes('CRAF')
  ) {
    return 'CRAF';
  }

  if (
    text.includes('CERTIFICADO DE REGISTRO') ||
    /\bCR\b/.test(nome)
  ) {
    return 'CR';
  }

  return 'CRAF';
}

function extrairDadosCr(text: string): { numeroCr?: string; vencimentoCr?: string } {
  let numeroCr: string | undefined;
  let vencimentoCr: string | undefined;

  const numMatch = text.match(/(?:REGISTRO|N[ºO\.]?\s*DO\s*CR|CR)[\s:]+(\d{4,12})/);
  if (numMatch?.[1]) numeroCr = numMatch[1].trim();

  const valMatch = text.match(/(?:VALIDO ATE|VALIDADE|VENCIMENTO)[\s:]+(\d{2}\/\d{2}\/\d{4})/);
  if (valMatch?.[1]) {
    const [d, m, y] = valMatch[1].split('/');
    vencimentoCr = `${y}-${m}-${d}`;
  } else {
    const datas = text.match(/\d{2}\/\d{2}\/\d{4}/g);
    if (datas && datas.length > 0) {
      const [d, m, y] = datas[datas.length - 1].split('/');
      vencimentoCr = `${y}-${m}-${d}`;
    }
  }
  return { numeroCr, vencimentoCr };
}

export function ModalImportarLoteRadar({
  aberto,
  onFechar,
  cliente,
  armasExistentes,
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

          if (tipo === 'CR') {
            const cr = extrairDadosCr(text);
            base.numeroCr = cr.numeroCr || cliente.numeroCr || '';
            base.vencimentoCr = cr.vencimentoCr || '';
          } else if (tipo === 'CRAF') {
            const craf = await parseCrafPdf(file);
            base.tipoArma = normalizarTipoArma(craf.tipo || '') || 'Pistola';
            base.fabricante = normalizarFabricante(craf.fabricante || '');
            base.modelo = normalizarModelo(craf.modelo || '') || file.name.replace(/\.pdf$/i, '');
            base.calibre = normalizarCalibre(craf.calibre || '');
            base.numeroSerie = (craf.numeroSerie || '').toUpperCase();
            base.numeroSigma = (craf.numeroSigma || '').toUpperCase();
            base.vencimentoCraf = craf.vencimento || '';
            base.acervo = text.includes('CACA') ? 'Caça' : text.includes('COLEC') ? 'Coleção' : 'Tiro Desportivo';
          } else if (tipo === 'GT') {
            const gt = await parseGtPdf(file);
            base.gtTipo = gt.tipo || 'Treino';
            base.gtDestino = gt.cidade ? `${gt.cidade}${gt.uf ? `/${gt.uf}` : ''}` : '';
            base.gtVencimento = gt.vencimento || '';
          } else if (tipo === 'MANEJO') {
            const ibama = await parseIbamaPdf(file);
            base.numeroCar = ibama.numeroCar || '';
            base.nomeFazenda = ibama.nomeFazenda || '';
            base.nomeProprietario = ibama.nomeProprietario || '';
            base.manejoVencimento = ibama.vencimento || '';
          }

          novosItens.push(base);
        } catch (errFile) {
          console.warn(`Falha ao ler PDF ${file.name}:`, errFile);
        }
      }

      // Segunda passada: tentar auto-vincular cada GT à arma existente ou CRAF do mesmo lote pelo nº de série ou SIGMA
      const crafsDoLote = novosItens.filter((i) => i.tipo === 'CRAF');
      novosItens.forEach((item) => {
        if (item.tipo !== 'GT') return;
        const txt = item.rawText || '';

        const matchExistente = armasExistentes.find((a) => {
          const s = (a.numeroSerie || '').trim().toUpperCase();
          const sig = (a.numeroSigma || '').trim().toUpperCase();
          return (s.length >= 4 && txt.includes(s)) || (sig.length >= 4 && txt.includes(sig));
        });

        if (matchExistente) {
          item.gtArmaTargetKey = `existing:${matchExistente.id}`;
          return;
        }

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
    setItens((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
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

    setSalvando(true);
    setErro(null);

    try {
      let qtdCr = 0;
      let qtdArmas = 0;
      let qtdGts = 0;
      let qtdManejos = 0;

      const lerAnexoSeguro = async (file: File) => {
        if (!anexarPdfsOriginais || file.size > 2.5 * 1024 * 1024) return undefined;
        try {
          return await fileToBase64(file);
        } catch {
          return undefined;
        }
      };

      // 1. Salvar CR (se houver)
      const itemCr = selecionados.find((i) => i.tipo === 'CR');
      if (itemCr) {
        const crUrl = await lerAnexoSeguro(itemCr.file);
        await atualizarCliente(
          cliente.id,
          {
            ...(itemCr.numeroCr ? { numeroCr: itemCr.numeroCr } : {}),
            ...(itemCr.vencimentoCr ? { vencimentoCr: itemCr.vencimentoCr } : {}),
            ...(crUrl ? { crUrl } : {}),
          },
          cacEmpresaId
        );
        qtdCr++;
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

      // 3. Salvar GTs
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
        await salvarGt(
          {
            armaId: armaIdFinal,
            tipo: (item.gtTipo as any) || 'Treino',
            destino: item.gtDestino || '',
            vencimento: item.gtVencimento || undefined,
            ...(arquivoUrl ? { arquivoUrl } : {}),
          },
          cacEmpresaId
        );
        qtdGts++;
      }

      // 4. Salvar Autorizações de Manejo IBAMA
      const manejosSelecionados = selecionados.filter((i) => i.tipo === 'MANEJO');
      for (const item of manejosSelecionados) {
        const arquivoUrl = await lerAnexoSeguro(item.file);
        await salvarManejo(
          {
            clienteId: cliente.id,
            numeroCar: item.numeroCar || '',
            nomeFazenda: item.nomeFazenda || 'PROPRIEDADE RURAL',
            nomeProprietario: item.nomeProprietario || '',
            vencimento: item.manejoVencimento || undefined,
            status: 'Ativo',
            ...(arquivoUrl ? { arquivoUrl } : {}),
          },
          cacEmpresaId
        );
        qtdManejos++;
      }

      await onConcluido();
      const partes: string[] = [];
      if (qtdCr) partes.push(`${qtdCr} CR`);
      if (qtdArmas) partes.push(`${qtdArmas} Arma(s)/CRAF`);
      if (qtdGts) partes.push(`${qtdGts} GT(s)`);
      if (qtdManejos) partes.push(`${qtdManejos} Manejo(s) IBAMA`);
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
                Cliente: <strong className="text-white">{cliente.nome}</strong> • Selecione vários PDFs de uma vez (CR, CRAF, GT e Manejo IBAMA) da pasta do cliente.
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
                <p className="text-xs font-bold">Lendo PDFs e extraindo datas de vencimento...</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Upload size={26} className="text-brand-blue-light" />
                <p className="text-sm font-bold text-white">
                  Clique aqui para selecionar vários PDFs de uma vez
                </p>
                <p className="text-xs text-gray-400">
                  O sistema detecta automaticamente se cada arquivo é <strong>CR</strong>, <strong>CRAF</strong>, <strong>Guia de Tráfego (GT)</strong> ou <strong>Manejo IBAMA</strong>.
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
                {itens.map((item) => (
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
                          onChange={(e) => atualizarItem(item.id, { tipo: e.target.value as TipoDocLote })}
                          className="input py-1 px-2 text-xs font-bold w-auto"
                        >
                          <option value="CR">CR (Certificado Registro)</option>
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
                    )}

                    {item.tipo === 'MANEJO' && (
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
                    )}
                  </div>
                ))}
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
