import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  FileText, Plus, Trash2, Edit3, Download, Copy, Check, AlertCircle, Sparkles, User, RefreshCw,
  Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, AlignJustify, Minus, Table,
  ArrowLeft, Upload, Image as ImageIcon, Eye, MapPin, X, Sliders, QrCode, Users, Calendar
} from 'lucide-react';
import { useClientes } from '../../context/ClientesContext';
import { useAuth } from '../../context/AuthContext';
import { Cliente, ModeloDeclaracao } from '../../types';
import {
  gerarPdfDeclaracaoBlob,
  gerarPdfAnexoAUsoRestritoBlob,
  montarHtmlAnexoAUsoRestrito,
  ArmaAnexoAUsoRestrito,
  gerarPdfAnexoMTransferenciaSigmaBlob,
  montarHtmlAnexoMTransferenciaSigma,
  DadosAnexoMTransferenciaSigma,
} from '../../services/geradorPdfDeclaracao';
import { ModalUploadCelular } from '../common/ModalUploadCelular';

function formatarDataBr(dataStr?: string): string {
  if (!dataStr) return '';
  const parts = dataStr.split('-');
  if (parts.length !== 3) return dataStr;
  const [ano, mes, dia] = parts;
  return `${dia}/${mes}/${ano}`;
}

function formatarDataPorExtensoAnexoM(dataStr?: string): string {
  const meses = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  if (!dataStr) {
    const hoje = new Date();
    return `${hoje.getDate()} de ${meses[hoje.getMonth()]} de ${hoje.getFullYear()}`;
  }
  const parts = dataStr.split('-');
  if (parts.length !== 3) return dataStr;
  const ano = Number(parts[0]);
  const mes = Number(parts[1]) - 1;
  const dia = Number(parts[2]);
  if (!ano || mes < 0 || mes > 11 || !dia) return dataStr;
  return `${dia} de ${meses[mes]} de ${ano}`;
}

function inserirHtmlNoCursor(html: string) {
  const selecao = window.getSelection();
  if (!selecao || selecao.rangeCount === 0) return;
  const range = selecao.getRangeAt(0);
  range.deleteContents();
  
  const el = document.createElement("div");
  el.innerHTML = html;
  const frag = document.createDocumentFragment();
  let node, lastNode;
  while ((node = el.firstChild)) {
    lastNode = frag.appendChild(node);
  }
  range.insertNode(frag);
  
  if (lastNode) {
    const newRange = range.cloneRange();
    newRange.setStartAfter(lastNode);
    newRange.collapse(true);
    selecao.removeAllRanges();
    selecao.addRange(newRange);
  }
}

interface ToolbarProps {
  editorRef: React.RefObject<HTMLDivElement | null>;
  onInserirImagem?: (base64: string, nomeArquivo?: string) => void;
  tamanhoImagemPct?: number;
  onAbrirQrCodeCelular?: () => void;
}

function Toolbar({ editorRef, onInserirImagem, tamanhoImagemPct = 45, onAbrirQrCodeCelular }: ToolbarProps) {
  const [mostrarMenuTabela, setMostrarMenuTabela] = useState(false);
  const [estaNaTabela, setEstaNaTabela] = useState(false);
  const [hoveredR, setHoveredR] = useState(0);
  const [hoveredC, setHoveredC] = useState(0);
  const [manualLinhas, setManualLinhas] = useState('3');
  const [manualColunas, setManualColunas] = useState('3');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleEscolherImagem = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (editorRef.current) {
        editorRef.current.focus();
      }
      const maxH = Math.round((tamanhoImagemPct / 100) * 480);
      inserirHtmlNoCursor(`
        <div style="text-align: center; margin: 12px 0;">
          <img src="${base64}" alt="Foto / Print" style="max-width: ${tamanhoImagemPct}%; max-height: ${maxH}px; object-fit: contain; border: 1px solid #d1d5db; border-radius: 6px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); cursor: pointer;" />
        </div>
      `);
      if (editorRef.current) {
        const inputEvent = new Event('input', { bubbles: true });
        editorRef.current.dispatchEvent(inputEvent);
      }
      if (onInserirImagem) {
        onInserirImagem(base64, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Close dropdown on click outside
  useEffect(() => {
    if (!mostrarMenuTabela) return;
    const handleOutsideClick = () => {
      setMostrarMenuTabela(false);
    };
    document.addEventListener('click', handleOutsideClick);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
    };
  }, [mostrarMenuTabela]);

  const obterCelulaAtiva = (): HTMLTableCellElement | null => {
    const selecao = window.getSelection();
    if (!selecao || selecao.rangeCount === 0) return null;
    let node: Node | null = selecao.getRangeAt(0).startContainer;
    while (node && node !== document.body) {
      if (node.nodeName === 'TD' || node.nodeName === 'TH') {
        return node as HTMLTableCellElement;
      }
      node = node.parentNode;
    }
    return null;
  };

  const obterTabelaAtiva = (celula: HTMLTableCellElement): HTMLTableElement | null => {
    let node: Node | null = celula;
    while (node && node !== document.body) {
      if (node.nodeName === 'TABLE') {
        return node as HTMLTableElement;
      }
      node = node.parentNode;
    }
    return null;
  };

  const abrirMenuTabela = (e: React.MouseEvent) => {
    e.stopPropagation();
    const celula = obterCelulaAtiva();
    setEstaNaTabela(!!celula);
    setMostrarMenuTabela(!mostrarMenuTabela);
  };

  const executar = (comando: string, valor: string = '') => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    document.execCommand(comando, false, valor);
    if (editorRef.current) {
      const event = new Event('input', { bubbles: true });
      editorRef.current.dispatchEvent(event);
    }
  };

  const inserirTabelaCustom = (linhas: number, colunas: number) => {
    if (linhas <= 0 || colunas <= 0) return;
    
    let tableHtml = `
      <table style="width: 100%; border-collapse: collapse; margin: 15px 0; font-size: 13px;">
        <thead>
          <tr style="background-color: #f3f4f6;">
    `;
    
    // Header row
    for (let c = 1; c <= colunas; c++) {
      tableHtml += `
            <th style="border: 1px solid #d1d5db; padding: 8px; text-align: left; font-weight: bold; color: #0D0D0D;">Coluna ${c}</th>
      `;
    }
    
    tableHtml += `
          </tr>
        </thead>
        <tbody>
    `;
    
    // Body rows
    for (let r = 2; r <= linhas; r++) {
      tableHtml += `
          <tr>
      `;
      for (let c = 1; c <= colunas; c++) {
        tableHtml += `
            <td style="border: 1px solid #d1d5db; padding: 8px; color: #1F2937;">Dado</td>
        `;
      }
      tableHtml += `
          </tr>
      `;
    }
    
    if (linhas === 1) {
      // no body rows
    }
    
    tableHtml += `
        </tbody>
      </table>
    `;
    
    if (editorRef.current) {
      editorRef.current.focus();
    }
    inserirHtmlNoCursor(tableHtml);
    dispararInput();
  };

  const dispararInput = () => {
    if (editorRef.current) {
      const event = new Event('input', { bubbles: true });
      editorRef.current.dispatchEvent(event);
    }
  };

  const inserirLinha = (acima: boolean) => {
    const celula = obterCelulaAtiva();
    if (!celula) return;
    const trAtiva = celula.parentNode as HTMLTableRowElement;
    if (!trAtiva) return;
    const parent = trAtiva.parentNode as HTMLTableSectionElement;
    if (!parent) return;

    const cellCount = trAtiva.cells.length;
    const rowIndexInParent = Array.from(parent.rows).indexOf(trAtiva);
    const targetIndex = acima ? rowIndexInParent : rowIndexInParent + 1;
    
    const novaLinha = parent.insertRow(targetIndex);
    for (let i = 0; i < cellCount; i++) {
      const cellType = trAtiva.cells[i].nodeName.toLowerCase();
      const novaCelula = document.createElement(cellType);
      
      novaCelula.innerHTML = cellType === 'th' ? 'Coluna' : 'Dado';
      novaCelula.style.border = '1px solid #d1d5db';
      novaCelula.style.padding = '8px';
      
      if (cellType === 'th') {
        novaCelula.style.textAlign = 'left';
        novaCelula.style.fontWeight = 'bold';
        novaCelula.style.color = '#0D0D0D';
      } else {
        novaCelula.style.color = '#1F2937';
      }
      
      novaLinha.appendChild(novaCelula);
    }
    dispararInput();
  };

  const excluirLinha = () => {
    const celula = obterCelulaAtiva();
    if (!celula) return;
    const trAtiva = celula.parentNode as HTMLTableRowElement;
    if (!trAtiva) return;
    trAtiva.parentNode?.removeChild(trAtiva);
    dispararInput();
  };

  const inserirColuna = (esquerda: boolean) => {
    const celula = obterCelulaAtiva();
    if (!celula) return;
    const tabela = obterTabelaAtiva(celula);
    if (!tabela) return;

    const cellIndex = celula.cellIndex;
    const targetIndex = esquerda ? cellIndex : cellIndex + 1;

    for (let i = 0; i < tabela.rows.length; i++) {
      const row = tabela.rows[i];
      const isHeader = row.parentNode?.nodeName === 'THEAD' || i === 0;
      
      const novaCelula = document.createElement(isHeader ? 'th' : 'td');
      novaCelula.innerHTML = isHeader ? 'Coluna' : 'Dado';
      novaCelula.style.border = '1px solid #d1d5db';
      novaCelula.style.padding = '8px';
      
      if (isHeader) {
        novaCelula.style.textAlign = 'left';
        novaCelula.style.fontWeight = 'bold';
        novaCelula.style.color = '#0D0D0D';
      } else {
        novaCelula.style.color = '#1F2937';
      }

      const refCell = row.cells[targetIndex];
      if (refCell) {
        row.insertBefore(novaCelula, refCell);
      } else {
        row.appendChild(novaCelula);
      }
    }
    dispararInput();
  };

  const excluirColuna = () => {
    const celula = obterCelulaAtiva();
    if (!celula) return;
    const tabela = obterTabelaAtiva(celula);
    if (!tabela) return;

    const cellIndex = celula.cellIndex;
    for (let i = 0; i < tabela.rows.length; i++) {
      const row = tabela.rows[i];
      if (row.cells[cellIndex]) {
        row.deleteCell(cellIndex);
      }
    }
    dispararInput();
  };

  const excluirTabela = () => {
    const celula = obterCelulaAtiva();
    if (!celula) return;
    const tabela = obterTabelaAtiva(celula);
    if (!tabela) return;
    tabela.parentNode?.removeChild(tabela);
    dispararInput();
  };

  return (
    <div className="flex flex-wrap gap-1 p-1.5 bg-brand-dark-4 border-b border-brand-dark-5 items-center">
      <button
        type="button"
        onClick={() => executar('bold')}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all"
        title="Negrito"
      >
        <Bold size={14} />
      </button>
      <button
        type="button"
        onClick={() => executar('italic')}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all"
        title="Itálico"
      >
        <Italic size={14} />
      </button>
      <button
        type="button"
        onClick={() => executar('underline')}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all"
        title="Sublinhado"
      >
        <Underline size={14} />
      </button>
      
      <div className="h-4 w-px bg-brand-dark-5 mx-1" />
      
      <button
        type="button"
        onClick={() => executar('justifyLeft')}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all"
        title="Alinhar à Esquerda"
      >
        <AlignLeft size={14} />
      </button>
      <button
        type="button"
        onClick={() => executar('justifyCenter')}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all"
        title="Centralizar"
      >
        <AlignCenter size={14} />
      </button>
      <button
        type="button"
        onClick={() => executar('justifyRight')}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all"
        title="Alinhar à Direita"
      >
        <AlignRight size={14} />
      </button>
      <button
        type="button"
        onClick={() => executar('justifyFull')}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all"
        title="Justificar"
      >
        <AlignJustify size={14} />
      </button>
      
      <div className="h-4 w-px bg-brand-dark-5 mx-1" />
      
      <button
        type="button"
        onClick={() => executar('insertHorizontalRule')}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all"
        title="Inserir Linha Horizontal"
      >
        <Minus size={14} />
      </button>

      <div className="h-4 w-px bg-brand-dark-5 mx-1" />

      {/* Table Dropdown Menu */}
      <div className="relative">
        <button
          type="button"
          onClick={abrirMenuTabela}
          onMouseDown={(e) => e.preventDefault()}
          className={`p-1.5 hover:bg-brand-dark-5 rounded-lg transition-all flex items-center gap-1 ${
            mostrarMenuTabela ? 'bg-brand-dark-5 text-white' : 'text-gray-400 hover:text-white'
          }`}
          title="Opções de Tabela"
        >
          <Table size={14} />
        </button>

        {mostrarMenuTabela && (
          <div className="absolute left-0 mt-1 bg-brand-dark-3 border border-brand-dark-5 rounded-xl shadow-xl py-1.5 w-52 z-50 text-xs text-gray-300 flex flex-col">
            {estaNaTabela && (
              <div className="flex flex-col border-b border-brand-dark-5/50 pb-1.5 mb-1.5">
                <div className="px-3 py-1 text-[10px] text-gray-500 font-bold uppercase tracking-wider">Ações de Célula</div>
                <button
                  type="button"
                  onClick={() => {
                    inserirLinha(true);
                    setMostrarMenuTabela(false);
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="w-full text-left px-3 py-1.5 hover:bg-brand-blue/15 hover:text-white transition-all flex items-center gap-2"
                >
                  <Plus size={12} className="text-brand-blue" />
                  <span>Inserir Linha Acima</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    inserirLinha(false);
                    setMostrarMenuTabela(false);
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="w-full text-left px-3 py-1.5 hover:bg-brand-blue/15 hover:text-white transition-all flex items-center gap-2"
                >
                  <Plus size={12} className="text-brand-blue" />
                  <span>Inserir Linha Abaixo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    excluirLinha();
                    setMostrarMenuTabela(false);
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="w-full text-left px-3 py-1.5 hover:bg-red-500/10 hover:text-red-400 transition-all flex items-center gap-2 border-b border-brand-dark-5/50 pb-2 mb-1.5"
                >
                  <Minus size={12} className="text-red-500" />
                  <span>Excluir Linha</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    inserirColuna(true);
                    setMostrarMenuTabela(false);
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="w-full text-left px-3 py-1.5 hover:bg-brand-blue/15 hover:text-white transition-all flex items-center gap-2"
                >
                  <Plus size={12} className="text-brand-blue" />
                  <span>Inserir Coluna à Esquerda</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    inserirColuna(false);
                    setMostrarMenuTabela(false);
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="w-full text-left px-3 py-1.5 hover:bg-brand-blue/15 hover:text-white transition-all flex items-center gap-2"
                >
                  <Plus size={12} className="text-brand-blue" />
                  <span>Inserir Coluna à Direita</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    excluirColuna();
                    setMostrarMenuTabela(false);
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="w-full text-left px-3 py-1.5 hover:bg-red-500/10 hover:text-red-400 transition-all flex items-center gap-2 border-b border-brand-dark-5/50 pb-2 mb-1.5"
                >
                  <Minus size={12} className="text-red-500" />
                  <span>Excluir Coluna</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    excluirTabela();
                    setMostrarMenuTabela(false);
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="w-full text-left px-3 py-1.5 hover:bg-red-500/15 hover:text-red-400 transition-all flex items-center gap-2 text-red-400 font-medium"
                >
                  <Trash2 size={12} className="text-red-500" />
                  <span>Excluir Tabela</span>
                </button>
              </div>
            )}

            {/* Always show custom Table Generator (Grid selector + manual size inputs) */}
            <div className="flex flex-col gap-2">
              <div className="px-3 text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                {estaNaTabela ? 'Inserir Outra Tabela' : 'Criar Tabela'}
              </div>
              
              <div 
                className="px-3 py-2 flex flex-col items-center gap-2 bg-brand-dark-4/40"
                onMouseLeave={() => {
                  setHoveredR(0);
                  setHoveredC(0);
                }}
              >
                <div className="grid grid-cols-8 gap-1">
                  {Array.from({ length: 8 * 8 }).map((_, idx) => {
                    const r = Math.floor(idx / 8) + 1;
                    const c = (idx % 8) + 1;
                    const isHighlighted = r <= hoveredR && c <= hoveredC;
                    return (
                      <div
                        key={idx}
                        onMouseEnter={() => {
                          setHoveredR(r);
                          setHoveredC(c);
                        }}
                        onClick={() => {
                          inserirTabelaCustom(r, c);
                          setMostrarMenuTabela(false);
                        }}
                        onMouseDown={(e) => e.preventDefault()}
                        className={`w-3.5 h-3.5 rounded-sm border transition-all cursor-pointer ${
                          isHighlighted 
                            ? 'bg-brand-blue border-brand-blue shadow-sm shadow-brand-blue/30 scale-105' 
                            : 'bg-brand-dark-3 border-brand-dark-5 hover:border-gray-400'
                        }`}
                      />
                    );
                  })}
                </div>
                
                <div className="text-[10px] text-gray-400 font-medium text-center h-4 flex items-center justify-center">
                  {hoveredR > 0 && hoveredC > 0 ? (
                    <span className="text-white font-bold">
                      Tabela {hoveredR}x{hoveredC}
                    </span>
                  ) : (
                    <span>Arraste para definir o tamanho</span>
                  )}
                </div>
              </div>

              {/* Manual Input Form */}
              <div className="p-3 border-t border-brand-dark-5/50 flex flex-col gap-2 bg-brand-dark-4/20">
                <div className="text-[9px] text-gray-500 font-bold uppercase tracking-wider">Ou digite o tamanho:</div>
                <div className="flex items-center gap-1.5 justify-between">
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="1"
                      max="50"
                      value={manualLinhas}
                      onChange={(e) => setManualLinhas(e.target.value)}
                      className="w-10 bg-brand-dark-3 border border-brand-dark-5 rounded px-1.5 py-0.5 text-center text-xs text-white focus:outline-none focus:border-brand-blue"
                      placeholder="Linhas"
                    />
                    <span className="text-gray-500 text-xs">x</span>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      value={manualColunas}
                      onChange={(e) => setManualColunas(e.target.value)}
                      className="w-10 bg-brand-dark-3 border border-brand-dark-5 rounded px-1.5 py-0.5 text-center text-xs text-white focus:outline-none focus:border-brand-blue"
                      placeholder="Cols"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const r = parseInt(manualLinhas) || 3;
                      const c = parseInt(manualColunas) || 3;
                      inserirTabelaCustom(r, c);
                      setMostrarMenuTabela(false);
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    className="px-2 py-0.5 bg-brand-blue hover:bg-brand-blue-hover text-white rounded text-[10px] font-bold transition-all"
                  >
                    Inserir
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="h-4 w-px bg-brand-dark-5 mx-1" />

      {/* Botão de Inserir Imagem / Foto */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        onMouseDown={(e) => e.preventDefault()}
        className="p-1.5 hover:bg-brand-dark-5 text-gray-400 hover:text-white rounded-lg transition-all flex items-center gap-1"
        title="Inserir Foto / Print do Computador"
      >
        <ImageIcon size={14} className="text-brand-blue" />
        <span className="text-[11px] font-semibold hidden sm:inline">Foto / Print</span>
      </button>

      {/* Botão de Tirar Foto com o Celular via QR Code */}
      {onAbrirQrCodeCelular && (
        <button
          type="button"
          onClick={onAbrirQrCodeCelular}
          onMouseDown={(e) => e.preventDefault()}
          className="p-1.5 hover:bg-brand-dark-5 text-amber-400 hover:text-amber-300 rounded-lg transition-all flex items-center gap-1"
          title="Tirar Foto pelo Celular via QR Code e inserir direto aqui"
        >
          <QrCode size={14} />
          <span className="text-[11px] font-semibold hidden md:inline">Foto Celular (QR)</span>
        </button>
      )}

      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        className="hidden"
        onChange={handleEscolherImagem}
      />
    </div>
  );
}

export function GerenciadorDeclaracoes() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { clientes, buscarModelosDeclaracao, salvarModeloDeclaracao, deletarModeloDeclaracao, atualizarCliente } = useClientes();
  const { usuario } = useAuth();
  
  const [abaAtiva, setAbaAtiva] = useState<'gerar' | 'modelos'>('gerar');
  const [carregandoModelos, setCarregandoModelos] = useState(true);
  const [modelos, setModelos] = useState<ModeloDeclaracao[]>([]);
  
  // Estado de Geração
  const [clienteSelecionadoId, setClienteSelecionadoId] = useState('');
  const [modeloSelecionadoId, setModeloSelecionadoId] = useState('');
  const [textoEditado, setTextoEditado] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [tituloManual, setTituloManual] = useState('');

  // Anexo de Comprovante de Endereço (Foto/Print)
  const [comprovanteEndereco, setComprovanteEndereco] = useState<{
    arquivoNome: string;
    base64: string;
    tipo: string;
  } | null>(null);
  const [anexarComprovanteNoPdf, setAnexarComprovanteNoPdf] = useState(true);
  const [mostrarModalImagem, setMostrarModalImagem] = useState(false);
  // Tamanho Manual da Imagem no Corpo do Texto (% de 15 a 100)
  const [tamanhoImagemTexto, setTamanhoImagemTexto] = useState<number>(45);

  // Modal de Upload pelo Celular (QR Code)
  const [modalUploadCelularAberto, setModalUploadCelularAberto] = useState(false);
  const [qrCodeOrigem, setQrCodeOrigem] = useState<'painel' | 'editor'>('painel');

  // Estado de Edição de Modelo
  const [modeloEditando, setModeloEditando] = useState<Partial<ModeloDeclaracao> | null>(null);
  const [salvandoModelo, setSalvandoModelo] = useState(false);

  // Refs for WYSIWYG HTML Editors
  const editorRefModel = useRef<HTMLDivElement>(null);
  const editorRefGerar = useRef<HTMLDivElement>(null);

  const handleEditorModelInput = () => {
    if (editorRefModel.current && modeloEditando) {
      setModeloEditando(prev => {
        if (!prev) return null;
        return {
          ...prev,
          texto: editorRefModel.current!.innerHTML
        };
      });
    }
  };

  const handleEditorGerarInput = () => {
    if (editorRefGerar.current) {
      setTextoEditado(editorRefGerar.current.innerHTML);
    }
  };

  // Novos Estados
  const [salvandoDadosCliente, setSalvandoDadosCliente] = useState(false);
  const [dadosCliente, setDadosCliente] = useState({
    nome: '',
    rg: '',
    cpf: '',
    email: '',
    contato: '',
    cidadeUf: '',
    dataNascimento: '',
    nomePai: '',
    nomeMae: '',
    endereco: '',
    numeroCr: '',
    vencimentoCr: '',
    clubeFiliado: ''
  });

  // Estados exclusivos do ANEXO A (Requerimento de Aquisição de Arma de Fogo de Uso Restrito)
  const [cargoUsoRestrito, setCargoUsoRestrito] = useState('CAC');
  const [dataUsoRestrito, setDataUsoRestrito] = useState(() => new Date().toISOString().split('T')[0]);
  const [armasUsoRestrito, setArmasUsoRestrito] = useState<ArmaAnexoAUsoRestrito[]>([
    { produto: '', marca: '', modelo: '', calibre: '', quantidade: '01' }
  ]);

  // Estados exclusivos do ANEXO M (Transferência SIGMA para SIGMA — CAC x CAC)
  const contatoPadraoAnexoM = useMemo(() => {
    const ehEscritorioCasa = usuario?.empresaId === '00000000-0000-0000-0000-000000000001';
    const emp = (usuario as any)?.dadosEmpresa || {};
    const localPadrao = emp.cidade && emp.estado ? `${emp.cidade} - ${emp.estado}` : 'Jataí - GO';
    if (ehEscritorioCasa) {
      return {
        telefone: '(64) 9.9968-1003',
        email: 'gui.gomesassis@gmail.com',
        local: localPadrao,
      };
    }
    return {
      telefone: emp.telefone || usuario?.contato || '',
      email: emp.email || usuario?.email || '',
      local: localPadrao,
    };
  }, [usuario]);

  const [anexoMAdquirenteContato, setAnexoMAdquirenteContato] = useState(() => ({
    telefone: contatoPadraoAnexoM.telefone,
    email: contatoPadraoAnexoM.email,
  }));
  const [anexoMAlienante, setAnexoMAlienante] = useState(() => ({
    nome: '',
    identidade: '',
    cpfCnpj: '',
    cr: '',
    telefone: contatoPadraoAnexoM.telefone,
    email: contatoPadraoAnexoM.email,
  }));
  const [anexoMArma, setAnexoMArma] = useState({
    tipo: '',
    marca: '',
    modelo: '',
    calibre: '',
    numeroSerie: '',
    registroSigma: '',
    outrasEspecificacoes: '',
    acessorios: '(quando for o caso)',
  });
  const [anexoMAcervoDestino, setAnexoMAcervoDestino] = useState('');
  const [anexoMAnexos, setAnexoMAnexos] = useState({
    taxaAquisicao: true,
    identificacaoAdquirente: true,
    identificacaoAlienante: true,
    crafArma: true,
  });
  const [anexoMLocal, setAnexoMLocal] = useState(() => contatoPadraoAnexoM.local);
  const [anexoMData, setAnexoMData] = useState(() => new Date().toISOString().split('T')[0]);

  useEffect(() => {
    setAnexoMAdquirenteContato(prev => ({
      telefone: prev.telefone || contatoPadraoAnexoM.telefone,
      email: prev.email || contatoPadraoAnexoM.email,
    }));
    setAnexoMAlienante(prev => ({
      ...prev,
      telefone: prev.telefone || contatoPadraoAnexoM.telefone,
      email: prev.email || contatoPadraoAnexoM.email,
    }));
    setAnexoMLocal(prev => prev || contatoPadraoAnexoM.local);
  }, [contatoPadraoAnexoM]);
  
  const [dadosClube, setDadosClube] = useState({
    nome: '',
    cnpj: '',
    cr: '',
    crValidade: '',
    endereco: '',
    filiacaoNum: '',
    filiacaoData: ''
  });

  // Dados do Titular do Comprovante (Terceiro Declarante)
  const [dadosTerceiro, setDadosTerceiro] = useState({
    nome: '',
    cpf: '',
    parentescoOuVinculo: ''
  });

  // Dados do Procurador (para modelo PROCURAÇÃO — multi-tenant com padrão salvo por escritório)
  const [dadosProcurador, setDadosProcurador] = useState(() => {
    const empresaId = usuario?.empresaId || 'default';
    const ehEscritorioCasa = empresaId === '00000000-0000-0000-0000-000000000001';
    try {
      const salvo = localStorage.getItem(`gcac_procurador_${empresaId}`);
      if (salvo) return JSON.parse(salvo);
    } catch { /* ignore */ }
    if (ehEscritorioCasa) {
      return {
        nome: 'Guilherme Gomes Lopes Assis',
        cpf: '702.259.601-84',
        rg: '68.726-06 PC GO',
        estadoCivil: 'divorciado',
        endereco: 'Rua Pitão nº524, Vila Fátima em Jataí-GO CEP: 75.803-015',
        profissao: 'Empresário',
        cnpj: '63.820.168/0001-63',
        email: 'gui.gomesassis@gmail.com',
        contato: '(64) 9.9968-1003',
      };
    }
    const emp = (usuario as any)?.dadosEmpresa || {};
    return {
      nome: usuario?.nome || '',
      cpf: usuario?.cpf || '',
      rg: '',
      estadoCivil: '',
      endereco: emp.endereco || '',
      profissao: 'Despachante Bélico',
      cnpj: emp.cnpj || '',
      email: emp.email || usuario?.email || '',
      contato: emp.telefone || usuario?.contato || '',
    };
  });

  const [incluirLogoPdf, setIncluirLogoPdf] = useState(true);

  // Histórico de Residência dos Últimos 5 Anos
  const anoAtual = new Date().getFullYear();
  const [anos5, setAnos5] = useState<{ ano: number; endereco: string }[]>([
    { ano: anoAtual - 5, endereco: '' },
    { ano: anoAtual - 4, endereco: '' },
    { ano: anoAtual - 3, endereco: '' },
    { ano: anoAtual - 2, endereco: '' },
    { ano: anoAtual - 1, endereco: '' }
  ]);
  const [mesmoEnderecoTodosAnos, setMesmoEnderecoTodosAnos] = useState(true);

  const lastSelectedIdRef = React.useRef<string>('');

  const clienteSelecionado = useMemo(() => {
    if (!clienteSelecionadoId) return undefined;
    if (clienteSelecionadoId === 'avulso') {
      return {
        id: 'avulso',
        nome: dadosCliente.nome || 'Pessoa Não Cadastrada',
        rg: dadosCliente.rg,
        cpf: dadosCliente.cpf,
        email: dadosCliente.email,
        contato: dadosCliente.contato,
        dataNascimento: dadosCliente.dataNascimento,
        nomePai: dadosCliente.nomePai,
        nomeMae: dadosCliente.nomeMae,
        endereco: dadosCliente.endereco,
        numeroCr: dadosCliente.numeroCr,
        vencimentoCr: dadosCliente.vencimentoCr,
        clubeFiliado: dadosCliente.clubeFiliado,
      } as Cliente;
    }
    const dbClient = clientes.find(c => c.id === clienteSelecionadoId);
    if (!dbClient) return undefined;
    return {
      ...dbClient,
      nome: dadosCliente.nome,
      rg: dadosCliente.rg,
      cpf: dadosCliente.cpf,
      email: dadosCliente.email,
      contato: dadosCliente.contato,
      dataNascimento: dadosCliente.dataNascimento,
      nomePai: dadosCliente.nomePai,
      nomeMae: dadosCliente.nomeMae,
      endereco: dadosCliente.endereco,
      numeroCr: dadosCliente.numeroCr,
      vencimentoCr: dadosCliente.vencimentoCr,
      clubeFiliado: dadosCliente.clubeFiliado,
    } as Cliente;
  }, [clientes, clienteSelecionadoId, dadosCliente]);

  const modeloSelecionado = useMemo(() => {
    return modelos.find(m => m.id === modeloSelecionadoId);
  }, [modelos, modeloSelecionadoId]);

  const exigeDadosClube = useMemo(() => {
    if (!modeloSelecionado) return false;
    const text = modeloSelecionado.texto;
    return (
      modeloSelecionado.titulo.includes('COMPROMISSO DE PARTICIPAÇÃO') ||
      text.includes('{{clube_')
    );
  }, [modeloSelecionado]);

  const isDeclaracaoTerceiros = useMemo(() => {
    if (!modeloSelecionado) return false;
    const t = (modeloSelecionado.titulo || '').toUpperCase();
    const txt = (modeloSelecionado.texto || '').toUpperCase();
    return t.includes('TERCEIRO') || txt.includes('{{NOME_TERCEIRO}}') || txt.includes('{{CPF_TERCEIRO}}');
  }, [modeloSelecionado]);

  const isDeclaracao5Anos = useMemo(() => {
    if (!modeloSelecionado) return false;
    const t = (modeloSelecionado.titulo || '').toUpperCase();
    const txt = (modeloSelecionado.texto || '').toUpperCase();
    return t.includes('5 ANOS') || txt.includes('{{ANO_1}}') || txt.includes('{{LISTA_ANOS_ENDERECO}}');
  }, [modeloSelecionado]);

  const isDeclaracaoEndereco = useMemo(() => {
    const t = (tituloManual || modeloSelecionado?.titulo || '').toUpperCase();
    return t.includes('ENDEREÇO') || t.includes('ENDERECO') || t.includes('RESIDÊNCIA') || t.includes('RESIDENCIA');
  }, [tituloManual, modeloSelecionado]);

  const isRequerimentoUsoRestrito = useMemo(() => {
    if (!modeloSelecionado) return false;
    const t = (modeloSelecionado.titulo || '').toUpperCase();
    return (
      t.includes('USO RESTRITO') ||
      (t.includes('ANEXO A') && t.includes('AQUISI'))
    );
  }, [modeloSelecionado]);

  const isAnexoMTransferencia = useMemo(() => {
    if (!modeloSelecionado) return false;
    const t = (modeloSelecionado.titulo || '').toUpperCase();
    return (
      t.includes('ANEXO M') ||
      (t.includes('TRANSFER') && t.includes('SIGMA'))
    );
  }, [modeloSelecionado]);

  const isModeloEstruturado = isRequerimentoUsoRestrito || isAnexoMTransferencia;

  const isProcuracao = useMemo(() => {
    if (!modeloSelecionado) return false;
    const t = (modeloSelecionado.titulo || '').toUpperCase();
    const txt = (modeloSelecionado.texto || '').toUpperCase();
    return t.includes('PROCURA') || txt.includes('{{PROCURADOR_NOME}}');
  }, [modeloSelecionado]);

  useEffect(() => {
    setIncluirLogoPdf(true);
  }, [isProcuracao]);

  useEffect(() => {
    if (!usuario?.empresaId) return;
    try {
      localStorage.setItem(`gcac_procurador_${usuario.empresaId}`, JSON.stringify(dadosProcurador));
    } catch { /* ignore */ }
  }, [dadosProcurador, usuario?.empresaId]);

  const htmlPreviewUsoRestrito = useMemo(() => {
    if (!isRequerimentoUsoRestrito) return '';
    return montarHtmlAnexoAUsoRestrito({
      cargo: cargoUsoRestrito || 'CAC',
      nome: dadosCliente.nome || '',
      identificacao: dadosCliente.rg || '',
      cpf: dadosCliente.cpf || '',
      email: dadosCliente.email || '',
      endereco: dadosCliente.endereco || '',
      cidadeUf: dadosCliente.cidadeUf || '',
      telefone: dadosCliente.contato || '',
      dataRequerimento: formatarDataBr(dataUsoRestrito),
      armas: armasUsoRestrito,
    });
  }, [isRequerimentoUsoRestrito, cargoUsoRestrito, dadosCliente, dataUsoRestrito, armasUsoRestrito]);

  const dadosAnexoM = useMemo<DadosAnexoMTransferenciaSigma>(() => {
    const dataExt = formatarDataPorExtensoAnexoM(anexoMData);
    const localLimpo = (anexoMLocal || '').trim();
    return {
      adquirente: {
        nome: dadosCliente.nome || '',
        identidade: dadosCliente.rg || '',
        cpfCnpj: dadosCliente.cpf || '',
        cr: dadosCliente.numeroCr || '',
        telefone: anexoMAdquirenteContato.telefone,
        email: anexoMAdquirenteContato.email,
      },
      alienante: { ...anexoMAlienante },
      arma: { ...anexoMArma },
      acervoDestino: anexoMAcervoDestino,
      anexos: { ...anexoMAnexos },
      localData: localLimpo ? `${localLimpo}, ${dataExt}` : dataExt,
    };
  }, [
    dadosCliente.nome,
    dadosCliente.rg,
    dadosCliente.cpf,
    dadosCliente.numeroCr,
    anexoMAdquirenteContato,
    anexoMAlienante,
    anexoMArma,
    anexoMAcervoDestino,
    anexoMAnexos,
    anexoMLocal,
    anexoMData,
  ]);

  const htmlPreviewAnexoM = useMemo(() => {
    if (!isAnexoMTransferencia) return '';
    return montarHtmlAnexoMTransferenciaSigma(dadosAnexoM);
  }, [isAnexoMTransferencia, dadosAnexoM]);

  const handleVoltar = () => {
    const cid = (clienteSelecionadoId && clienteSelecionadoId !== 'avulso')
      ? clienteSelecionadoId
      : searchParams.get('clienteId');
    if (cid && cid !== 'avulso') {
      navigate(`/clientes/${cid}`);
    } else {
      navigate(-1);
    }
  };

  const handleSelecionarArquivoComprovante = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setComprovanteEndereco({
        arquivoNome: file.name,
        base64,
        tipo: file.type || 'image/png'
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDropComprovante = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Por favor, selecione um arquivo de imagem (PNG, JPG, JPEG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setComprovanteEndereco({
        arquivoNome: file.name,
        base64,
        tipo: file.type || 'image/png'
      });
    };
    reader.readAsDataURL(file);
  };

  const aplicarTamanhoImagemNoTexto = (novoTamanho: number) => {
    setTamanhoImagemTexto(novoTamanho);
    if (editorRefGerar.current) {
      const imgs = editorRefGerar.current.querySelectorAll('img');
      const maxH = Math.round((novoTamanho / 100) * 480);
      imgs.forEach(img => {
        img.style.maxWidth = `${novoTamanho}%`;
        img.style.maxHeight = `${maxH}px`;
        img.style.width = 'auto';
        img.style.height = 'auto';
      });
      handleEditorGerarInput();
    }
  };

  const temImagemNoEditor = useMemo(() => {
    return textoEditado.toLowerCase().includes('<img');
  }, [textoEditado]);

  const abrirModalCelular = (origem: 'painel' | 'editor') => {
    setQrCodeOrigem(origem);
    setModalUploadCelularAberto(true);
  };

  const handleUploadCelularSucesso = (base64Data: string) => {
    const nome = `foto_comprovante_celular_${Date.now()}.jpg`;
    setComprovanteEndereco({
      arquivoNome: nome,
      base64: base64Data,
      tipo: 'image/jpeg'
    });

    if (qrCodeOrigem === 'editor' && editorRefGerar.current) {
      editorRefGerar.current.focus();
      const maxH = Math.round((tamanhoImagemTexto / 100) * 480);
      inserirHtmlNoCursor(`
        <div style="text-align: center; margin: 12px 0;">
          <img src="${base64Data}" alt="Comprovante de Endereço" style="max-width: ${tamanhoImagemTexto}%; max-height: ${maxH}px; object-fit: contain; border: 1px solid #d1d5db; border-radius: 6px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); cursor: pointer;" />
        </div>
      `);
      handleEditorGerarInput();
    }

    setModalUploadCelularAberto(false);
  };

  const handleInserirComprovanteNoTexto = () => {
    if (!comprovanteEndereco) return;
    if (editorRefGerar.current) {
      editorRefGerar.current.focus();
      const maxH = Math.round((tamanhoImagemTexto / 100) * 480);
      inserirHtmlNoCursor(`
        <div style="text-align: center; margin: 12px 0;">
          <img src="${comprovanteEndereco.base64}" alt="Comprovante de Endereço" style="max-width: ${tamanhoImagemTexto}%; max-height: ${maxH}px; object-fit: contain; border: 1px solid #d1d5db; border-radius: 6px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); cursor: pointer;" />
        </div>
      `);
      handleEditorGerarInput();
    }
  };

  const handleEditorGerarPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onload = (event) => {
            const base64 = event.target?.result as string;
            const maxH = Math.round((tamanhoImagemTexto / 100) * 480);
            inserirHtmlNoCursor(`
              <div style="text-align: center; margin: 12px 0;">
                <img src="${base64}" alt="Print / Foto" style="max-width: ${tamanhoImagemTexto}%; max-height: ${maxH}px; object-fit: contain; border: 1px solid #d1d5db; border-radius: 6px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); cursor: pointer;" />
              </div>
            `);
            handleEditorGerarInput();
            setComprovanteEndereco({
              arquivoNome: `print_comprovante_${Date.now()}.png`,
              base64,
              tipo: file.type || 'image/png'
            });
          };
          reader.readAsDataURL(file);
        }
        return;
      }
    }
  };

  const handleImagemInseridaPeloToolbar = (base64: string, nomeArquivo?: string) => {
    handleEditorGerarInput();
    if (!comprovanteEndereco) {
      setComprovanteEndereco({
        arquivoNome: nomeArquivo || `imagem_${Date.now()}.png`,
        base64,
        tipo: 'image/png'
      });
    }
  };

  // Carregar Modelos do DB
  const carregarModelos = async () => {
    setCarregandoModelos(true);
    try {
      const data = await buscarModelosDeclaracao();
      setModelos(data);
    } catch (err) {
      console.error('Erro ao carregar modelos:', err);
    } finally {
      setCarregandoModelos(false);
    }
  };

  useEffect(() => {
    carregarModelos();
  }, []);

  // Pre-selecionar cliente se vier por parâmetro da URL
  useEffect(() => {
    const cid = searchParams.get('clienteId');
    if (cid && clientes.some(c => c.id === cid)) {
      setClienteSelecionadoId(cid);
    }
  }, [searchParams, clientes]);

  // Placeholder Replacement Logic
  const dataAtualPorExtenso = useMemo(() => {
    const meses = [
      'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
      'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
    ];
    const hoje = new Date();
    return `${hoje.getDate()} de ${meses[hoje.getMonth()]} de ${hoje.getFullYear()}`;
  }, []);

  // Synchronize local input state with selected client
  useEffect(() => {
    const shouldLoad = 
      clienteSelecionadoId !== lastSelectedIdRef.current || 
      (clienteSelecionadoId && !dadosCliente.nome && clientes.some(c => c.id === clienteSelecionadoId));

    if (shouldLoad) {
      lastSelectedIdRef.current = clienteSelecionadoId;
      if (clienteSelecionadoId === 'avulso') {
        setDadosCliente({
          nome: '',
          rg: '',
          cpf: '',
          email: '',
          contato: '',
          cidadeUf: '',
          dataNascimento: '',
          nomePai: '',
          nomeMae: '',
          endereco: '',
          numeroCr: '',
          vencimentoCr: '',
          clubeFiliado: ''
        });
      } else if (clienteSelecionadoId) {
        const client = clientes.find(c => c.id === clienteSelecionadoId);
        if (client) {
          let cidadeUfDerivada = '';
          const cidadeCadastrada = (client.cidade || '').trim();
          const pareceCepOuNumero = /^\d{3,}$/.test(cidadeCadastrada);
          if (cidadeCadastrada && !pareceCepOuNumero) {
            cidadeUfDerivada = client.estado ? `${cidadeCadastrada} - ${client.estado}` : cidadeCadastrada;
          } else if (client.endereco) {
            const matchCidadeUf = client.endereco.match(/(?:,|–|-|\s)([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s]{1,35})\s*[-–—/]\s*([A-Z]{2})(?:\s|,|$)/);
            if (matchCidadeUf) {
              cidadeUfDerivada = `${matchCidadeUf[1].trim()} - ${matchCidadeUf[2].trim()}`;
            }
          }

          setDadosCliente({
            nome: client.nome || '',
            rg: client.rg || '',
            cpf: client.cpf || '',
            email: client.email || '',
            contato: client.contato || '',
            cidadeUf: cidadeUfDerivada,
            dataNascimento: client.dataNascimento || '',
            nomePai: client.nomePai || '',
            nomeMae: client.nomeMae || '',
            endereco: client.endereco || '',
            numeroCr: client.numeroCr || '',
            vencimentoCr: client.vencimentoCr || '',
            clubeFiliado: client.clubeFiliado || ''
          });
        }
      } else {
        setDadosCliente({
          nome: '',
          rg: '',
          cpf: '',
          email: '',
          contato: '',
          cidadeUf: '',
          dataNascimento: '',
          nomePai: '',
          nomeMae: '',
          endereco: '',
          numeroCr: '',
          vencimentoCr: '',
          clubeFiliado: ''
        });
      }
    }
  }, [clienteSelecionadoId, clientes, dadosCliente.nome]);

  // Synchronize club data with club selection/defaults
  useEffect(() => {
    const nomeClube = dadosCliente.clubeFiliado || 'CLUBE DE TIRO E CACA PRO TIRO';
    const isProTiro = nomeClube.toUpperCase().includes('PRO TIRO') || nomeClube.toUpperCase().includes('PRO-TIRO');
    
    setDadosClube(prev => ({
      ...prev,
      nome: nomeClube,
      cnpj: isProTiro ? '34.222.235/0001-40' : prev.cnpj || '',
      cr: isProTiro ? '409494' : prev.cr || '',
      endereco: isProTiro 
        ? 'Avenida Goiás, 1802, SALA 03 QUADRA05 LOTE 03, Vila Santa Maria, CEP 75800-133, Jataí - GO' 
        : prev.endereco || '',
    }));
  }, [dadosCliente.clubeFiliado]);

  const obterValorPlaceholder = (chave: string, client?: typeof dadosCliente, club?: typeof dadosClube): string => {
    if (!client) return `{{${chave}}}`;
    switch (chave) {
      case 'nome': return client.nome || '';
      case 'rg': return client.rg || '___________';
      case 'cpf': return client.cpf || '';
      case 'email': return client.email || '___________';
      case 'telefone': return client.contato || '___________';
      case 'endereco': return client.endereco || '___________';
      // Procurador fields
      case 'procurador_nome': return dadosProcurador.nome || '___________';
      case 'procurador_cpf': return dadosProcurador.cpf || '___________';
      case 'procurador_rg': return dadosProcurador.rg || '___________';
      case 'procurador_estado_civil': return dadosProcurador.estadoCivil || '___________';
      case 'procurador_endereco': return dadosProcurador.endereco || '___________';
      case 'procurador_profissao': return dadosProcurador.profissao || '___________';
      case 'procurador_cnpj': return dadosProcurador.cnpj || '___________';
      case 'procurador_email': return dadosProcurador.email || '___________';
      case 'procurador_contato': return dadosProcurador.contato || '___________';
      case 'nome_pai': return client.nomePai || '___________';
      case 'nome_mae': return client.nomeMae || '___________';
      case 'data_nascimento': return formatarDataBr(client.dataNascimento) || '___/___/_____';
      case 'data_atual': return dataAtualPorExtenso;
      case 'numero_cr': return client.numeroCr || '___________';
      case 'vencimento_cr': return formatarDataBr(client.vencimentoCr) || '___/___/_____';
      // Club fields
      case 'clube_nome': return club?.nome || '___________';
      case 'clube_cnpj': return club?.cnpj || '___________';
      case 'clube_cr': return club?.cr || '___________';
      case 'clube_cr_validade': return formatarDataBr(club?.crValidade) || '___/___/_____';
      case 'clube_endereco': return club?.endereco || '___________';
      case 'clube_filiacao_num': return club?.filiacaoNum || '___________';
      case 'clube_filiacao_data': return formatarDataBr(club?.filiacaoData) || '___/___/_____';
      // Terceiros fields
      case 'nome_terceiro': return dadosTerceiro.nome || '___________';
      case 'cpf_terceiro': return dadosTerceiro.cpf || '___________';
      // 5 Anos fields
      case 'ano_1': return String(anos5[0]?.ano || (anoAtual - 5));
      case 'ano_2': return String(anos5[1]?.ano || (anoAtual - 4));
      case 'ano_3': return String(anos5[2]?.ano || (anoAtual - 3));
      case 'ano_4': return String(anos5[3]?.ano || (anoAtual - 2));
      case 'ano_5': return String(anos5[4]?.ano || (anoAtual - 1));
      case 'endereco_ano_1': return (mesmoEnderecoTodosAnos ? client.endereco : (anos5[0]?.endereco || client.endereco)) || '___________';
      case 'endereco_ano_2': return (mesmoEnderecoTodosAnos ? client.endereco : (anos5[1]?.endereco || client.endereco)) || '___________';
      case 'endereco_ano_3': return (mesmoEnderecoTodosAnos ? client.endereco : (anos5[2]?.endereco || client.endereco)) || '___________';
      case 'endereco_ano_4': return (mesmoEnderecoTodosAnos ? client.endereco : (anos5[3]?.endereco || client.endereco)) || '___________';
      case 'endereco_ano_5': return (mesmoEnderecoTodosAnos ? client.endereco : (anos5[4]?.endereco || client.endereco)) || '___________';
      case 'lista_anos_endereco': {
        return anos5.map(a => {
          const end = (mesmoEnderecoTodosAnos ? client.endereco : (a.endereco || client.endereco)) || '___________';
          return `${a.ano}: ${end}`;
        }).join('<br>');
      }
      default: return `{{${chave}}}`;
    }
  };

  const processarPlaceholders = (texto: string, client?: typeof dadosCliente, club?: typeof dadosClube) => {
    if (!texto) return '';
    return texto
      .replace(/{{nome_terceiro}}/g, obterValorPlaceholder('nome_terceiro', client, club))
      .replace(/{{cpf_terceiro}}/g, obterValorPlaceholder('cpf_terceiro', client, club))
      .replace(/{{ano_1}}/g, obterValorPlaceholder('ano_1', client, club))
      .replace(/{{ano_2}}/g, obterValorPlaceholder('ano_2', client, club))
      .replace(/{{ano_3}}/g, obterValorPlaceholder('ano_3', client, club))
      .replace(/{{ano_4}}/g, obterValorPlaceholder('ano_4', client, club))
      .replace(/{{ano_5}}/g, obterValorPlaceholder('ano_5', client, club))
      .replace(/{{endereco_ano_1}}/g, obterValorPlaceholder('endereco_ano_1', client, club))
      .replace(/{{endereco_ano_2}}/g, obterValorPlaceholder('endereco_ano_2', client, club))
      .replace(/{{endereco_ano_3}}/g, obterValorPlaceholder('endereco_ano_3', client, club))
      .replace(/{{endereco_ano_4}}/g, obterValorPlaceholder('endereco_ano_4', client, club))
      .replace(/{{endereco_ano_5}}/g, obterValorPlaceholder('endereco_ano_5', client, club))
      .replace(/{{lista_anos_endereco}}/g, obterValorPlaceholder('lista_anos_endereco', client, club))
      .replace(/{{nome}}/g, obterValorPlaceholder('nome', client, club))
      .replace(/{{rg}}/g, obterValorPlaceholder('rg', client, club))
      .replace(/{{cpf}}/g, obterValorPlaceholder('cpf', client, club))
      .replace(/{{email}}/g, obterValorPlaceholder('email', client, club))
      .replace(/{{telefone}}/g, obterValorPlaceholder('telefone', client, club))
      .replace(/{{endereco}}/g, obterValorPlaceholder('endereco', client, club))
      .replace(/{{procurador_nome}}/g, obterValorPlaceholder('procurador_nome', client, club))
      .replace(/{{procurador_cpf}}/g, obterValorPlaceholder('procurador_cpf', client, club))
      .replace(/{{procurador_rg}}/g, obterValorPlaceholder('procurador_rg', client, club))
      .replace(/{{procurador_estado_civil}}/g, obterValorPlaceholder('procurador_estado_civil', client, club))
      .replace(/{{procurador_endereco}}/g, obterValorPlaceholder('procurador_endereco', client, club))
      .replace(/{{procurador_profissao}}/g, obterValorPlaceholder('procurador_profissao', client, club))
      .replace(/{{procurador_cnpj}}/g, obterValorPlaceholder('procurador_cnpj', client, club))
      .replace(/{{procurador_email}}/g, obterValorPlaceholder('procurador_email', client, club))
      .replace(/{{procurador_contato}}/g, obterValorPlaceholder('procurador_contato', client, club))
      .replace(/{{nome_pai}}/g, obterValorPlaceholder('nome_pai', client, club))
      .replace(/{{nome_mae}}/g, obterValorPlaceholder('nome_mae', client, club))
      .replace(/{{data_nascimento}}/g, obterValorPlaceholder('data_nascimento', client, club))
      .replace(/{{data_atual}}/g, obterValorPlaceholder('data_atual', client, club))
      .replace(/{{numero_cr}}/g, obterValorPlaceholder('numero_cr', client, club))
      .replace(/{{vencimento_cr}}/g, obterValorPlaceholder('vencimento_cr', client, club))
      .replace(/{{clube_nome}}/g, obterValorPlaceholder('clube_nome', client, club))
      .replace(/{{clube_cnpj}}/g, obterValorPlaceholder('clube_cnpj', client, club))
      .replace(/{{clube_cr}}/g, obterValorPlaceholder('clube_cr', client, club))
      .replace(/{{clube_cr_validade}}/g, obterValorPlaceholder('clube_cr_validade', client, club))
      .replace(/{{clube_endereco}}/g, obterValorPlaceholder('clube_endereco', client, club))
      .replace(/{{clube_filiacao_num}}/g, obterValorPlaceholder('clube_filiacao_num', client, club))
      .replace(/{{clube_filiacao_data}}/g, obterValorPlaceholder('clube_filiacao_data', client, club));
  };

  // Sync editor innerHTML when model text changes from outside
  useEffect(() => {
    if (editorRefModel.current) {
      if (modeloEditando) {
        const text = modeloEditando.texto || '';
        const htmlText = (!text.trim().startsWith('<') && !text.includes('</')) 
          ? text.replace(/\n/g, '<br>')
          : text;
        
        if (editorRefModel.current.innerHTML !== htmlText) {
          editorRefModel.current.innerHTML = htmlText;
        }
      } else {
        editorRefModel.current.innerHTML = '';
      }
    }
  }, [modeloEditando?.id, modeloEditando === null]);

  // Sync editor innerHTML when textoEditado changes from outside (e.g. template compile)
  useEffect(() => {
    if (editorRefGerar.current && editorRefGerar.current.innerHTML !== textoEditado) {
      editorRefGerar.current.innerHTML = textoEditado;
    }
  }, [textoEditado]);

  // Atualizar texto editado quando mudar o modelo ou dados do cliente/clube/terceiro/anos
  useEffect(() => {
    if (modeloSelecionado) {
      if (
        modeloSelecionado.titulo.includes('DECLARAÇÃO DE ENDEREÇO') || 
        modeloSelecionado.titulo.includes('DECLARACAO DE ENDERECO')
      ) {
        setTituloManual('DECLARAÇÃO DE ENDEREÇO');
      } else {
        setTituloManual(modeloSelecionado.titulo);
      }
      
      let textoBase = modeloSelecionado.texto;
      // Auto-upgrade old seeded template if it doesn't have the new placeholders
      if (
        modeloSelecionado.titulo === 'DECLARAÇÃO DE COMPROMISSO DE PARTICIPAÇÃO EM TREINAMENTOS E COMPETIÇÕES' &&
        !textoBase.includes('{{clube_cnpj}}')
      ) {
        textoBase = `DADOS DA ENTIDADE DE TIRO DECLARANTE
Nome: {{clube_nome}}
CNPJ: {{clube_cnpj}}
Certificado de Registro: {{clube_cr}} (Vencimento: {{clube_cr_validade}})
Endereço: {{clube_endereco}}

DADOS DO ATIRADOR DESPORTIVO
Nome: {{nome}}
CPF: {{cpf}}
Certificado de Registro: {{numero_cr}} (Vencimento: {{vencimento_cr}})
Endereço: {{endereco}}

FILIAÇÃO À ENTIDADE DE TIRO
Número: {{clube_filiacao_num}}
Data: {{clube_filiacao_data}}

COMPROMISSO
Eu, {{nome}}, portador do CPF nº {{cpf}}, residente no endereço {{endereco}}, portador do RG nº {{rg}}, filiado à Entidade de Tiro acima nomeada, ME COMPROMETO a comprovar, no mínimo, a habitualidade e a participação em treinamentos e competições na forma prevista na legislação vigente (Art. 35 do Decreto nº 11.615/2023).

Por ser expressão da verdade, firmo o presente compromisso.`;
      }
      
      // Convert plain text newlines to <br> for HTML rendering if it's not HTML yet
      if (!textoBase.trim().startsWith('<') && !textoBase.includes('</')) {
        textoBase = textoBase.replace(/\n/g, '<br>');
      }
      
      setTextoEditado(processarPlaceholders(textoBase, dadosCliente, dadosClube));
    } else {
      setTituloManual('');
      setTextoEditado('');
    }
  }, [modeloSelecionadoId, clienteSelecionadoId, dadosCliente, dadosClube, dadosTerceiro, dadosProcurador, anos5, mesmoEnderecoTodosAnos, modelos]);

  // Verificar campos faltantes no cliente
  const camposFaltantes = useMemo(() => {
    if (!clienteSelecionado) return [];
    const faltantes = [];
    if (isAnexoMTransferencia) {
      if (!dadosCliente.rg) faltantes.push('Identidade (RG)');
      if (!dadosCliente.cpf) faltantes.push('CPF/CNPJ');
      if (!dadosCliente.numeroCr) faltantes.push('Nº do CR');
      return faltantes;
    }
    if (isRequerimentoUsoRestrito) {
      if (!dadosCliente.rg) faltantes.push('Identificação (RG)');
      if (!dadosCliente.cpf) faltantes.push('CPF');
      if (!dadosCliente.email) faltantes.push('E-mail');
      if (!dadosCliente.endereco) faltantes.push('Endereço');
      if (!dadosCliente.cidadeUf) faltantes.push('Cidade/UF');
      if (!dadosCliente.contato) faltantes.push('Telefone');
      return faltantes;
    }
    if (!clienteSelecionado.rg) faltantes.push('RG');
    if (!clienteSelecionado.dataNascimento) faltantes.push('Data de Nascimento');
    if (!clienteSelecionado.nomePai) faltantes.push('Nome do Pai');
    if (!clienteSelecionado.nomeMae) faltantes.push('Nome da Mãe');
    if (!clienteSelecionado.endereco) faltantes.push('Endereço');
    return faltantes;
  }, [clienteSelecionado, isRequerimentoUsoRestrito, isAnexoMTransferencia, dadosCliente]);

  const handleCopiarTexto = () => {
    if (!textoEditado) return;
    navigator.clipboard.writeText(`${tituloManual.toUpperCase()}\n\n${textoEditado}`);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  const handleGerarPdf = async () => {
    if (!clienteSelecionado) return;
    if (!isModeloEstruturado && (!textoEditado || !tituloManual)) return;
    setGerandoPdf(true);
    try {
      if (isAnexoMTransferencia) {
        const blob = await gerarPdfAnexoMTransferenciaSigmaBlob(dadosAnexoM);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ANEXO_M_Transferencia_SIGMA_${(dadosCliente.nome || clienteSelecionado.nome).replace(/\s+/g, '_')}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
        return;
      }

      if (isRequerimentoUsoRestrito) {
        const blob = await gerarPdfAnexoAUsoRestritoBlob({
          cargo: cargoUsoRestrito || 'CAC',
          nome: dadosCliente.nome || clienteSelecionado.nome,
          identificacao: dadosCliente.rg || '',
          cpf: dadosCliente.cpf || clienteSelecionado.cpf || '',
          email: dadosCliente.email || '',
          endereco: dadosCliente.endereco || '',
          cidadeUf: dadosCliente.cidadeUf || '',
          telefone: dadosCliente.contato || '',
          dataRequerimento: formatarDataBr(dataUsoRestrito),
          armas: armasUsoRestrito,
        });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ANEXO_A_Requerimento_Uso_Restrito_${(dadosCliente.nome || clienteSelecionado.nome).replace(/\s+/g, '_')}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
        return;
      }

      const isAssinadoPorTerceiro = isDeclaracaoTerceiros && !!dadosTerceiro.nome.trim();
      const assinanteNome = isAssinadoPorTerceiro ? dadosTerceiro.nome.trim() : clienteSelecionado.nome;
      const assinanteCpf = isAssinadoPorTerceiro ? dadosTerceiro.cpf.trim() : clienteSelecionado.cpf;

      const blob = await gerarPdfDeclaracaoBlob(
        tituloManual, 
        textoEditado, 
        clienteSelecionado.nome,
        clienteSelecionado.cpf,
        anexarComprovanteNoPdf && comprovanteEndereco ? {
          imagemBase64: comprovanteEndereco.base64,
          tipo: 'comprovante_endereco',
          titulo: 'COMPROVANTE DE ENDEREÇO'
        } : undefined,
        {
          enderecoCliente: dadosCliente.endereco || clienteSelecionado.endereco,
          assinanteNome: isAssinadoPorTerceiro ? assinanteNome : undefined,
          assinanteCpf: isAssinadoPorTerceiro ? assinanteCpf : undefined,
          tipoAssinante: isAssinadoPorTerceiro ? 'Declarante / Titular do Comprovante de Residência' : undefined,
          semLogo: !incluirLogoPdf
        }
      );
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const sufixoAssinante = isAssinadoPorTerceiro ? `_Assinado_Por_${assinanteNome.replace(/\s+/g, '_')}` : '';
      a.download = `${tituloManual.replace(/\s+/g, '_')}_${clienteSelecionado.nome.replace(/\s+/g, '_')}${sufixoAssinante}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert('Erro ao gerar arquivo PDF.');
    } finally {
      setGerandoPdf(false);
    }
  };

  const handleSalvarDadosNoCadastro = async () => {
    if (!clienteSelecionadoId || clienteSelecionadoId === 'avulso') return;
    setSalvandoDadosCliente(true);
    try {
      const partesCidadeUf = dadosCliente.cidadeUf.split(/[-/]/).map(s => s.trim()).filter(Boolean);
      await atualizarCliente(clienteSelecionadoId, {
        nome: dadosCliente.nome.trim(),
        cpf: dadosCliente.cpf.trim(),
        rg: dadosCliente.rg.trim(),
        email: dadosCliente.email.trim(),
        contato: dadosCliente.contato.trim(),
        ...(partesCidadeUf[0] ? { cidade: partesCidadeUf[0] } : {}),
        ...(partesCidadeUf[1] && partesCidadeUf[1].length === 2 ? { estado: partesCidadeUf[1].toUpperCase() } : {}),
        dataNascimento: dadosCliente.dataNascimento,
        nomePai: dadosCliente.nomePai.trim(),
        nomeMae: dadosCliente.nomeMae.trim(),
        endereco: dadosCliente.endereco.trim(),
        numeroCr: dadosCliente.numeroCr.trim(),
        vencimentoCr: dadosCliente.vencimentoCr,
        clubeFiliado: dadosCliente.clubeFiliado.trim(),
      });
      alert('Dados do cliente salvos com sucesso no cadastro!');
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar os dados do cliente no cadastro.');
    } finally {
      setSalvandoDadosCliente(false);
    }
  };

  const handleSalvarModelo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modeloEditando?.titulo || !modeloEditando?.texto) {
      alert('Preencha título e texto do modelo.');
      return;
    }
    setSalvandoModelo(true);
    try {
      await salvarModeloDeclaracao({
        id: modeloEditando.id,
        titulo: modeloEditando.titulo.trim().toUpperCase(),
        texto: modeloEditando.texto.trim()
      });
      setModeloEditando(null);
      await carregarModelos();
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar modelo.');
    } finally {
      setSalvandoModelo(false);
    }
  };

  const handleDeletarModelo = async (id: string) => {
    if (confirm('Excluir este modelo de declaração permanentemente?')) {
      try {
        await deletarModeloDeclaracao(id);
        if (modeloSelecionadoId === id) {
          setModeloSelecionadoId('');
        }
        await carregarModelos();
      } catch (err) {
        console.error(err);
        alert('Erro ao deletar modelo.');
      }
    }
  };

  const inserirPlaceholderNoModelo = (tag: string) => {
    if (!modeloEditando) return;
    
    if (editorRefModel.current) {
      editorRefModel.current.focus();
    }
    
    inserirHtmlNoCursor(`{{${tag}}}`);
    
    if (editorRefModel.current) {
      setModeloEditando({
        ...modeloEditando,
        texto: editorRefModel.current.innerHTML
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleVoltar}
            className="p-2.5 bg-brand-dark-3 border border-brand-dark-5 hover:border-brand-blue/50 hover:bg-brand-dark-4 rounded-xl text-gray-300 hover:text-white transition-all flex items-center gap-2 group shadow-sm"
            title={clienteSelecionado && clienteSelecionadoId !== 'avulso' ? `Voltar para o perfil de ${clienteSelecionado.nome}` : 'Voltar'}
          >
            <ArrowLeft size={18} className="text-gray-400 group-hover:text-brand-blue group-hover:-translate-x-0.5 transition-all" />
            <span className="text-xs font-bold hidden sm:inline">
              {clienteSelecionado && clienteSelecionadoId !== 'avulso' ? 'Voltar ao Perfil' : 'Voltar'}
            </span>
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <FileText className="text-brand-blue" /> Gerador de Declarações
            </h1>
            <p className="text-sm text-gray-400">Gere e emita declarações e termos oficiais com dados automatizados do acervo.</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-brand-dark-3 border border-brand-dark-5 rounded-xl w-fit">
        <button
          onClick={() => setAbaAtiva('gerar')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all flex items-center gap-2 ${
            abaAtiva === 'gerar' ? 'bg-brand-blue text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <Sparkles size={14} />
          Gerar Declaração
        </button>
        <button
          onClick={() => setAbaAtiva('modelos')}
          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all flex items-center gap-2 ${
            abaAtiva === 'modelos' ? 'bg-brand-blue text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <Edit3 size={14} />
          Modelos Disponíveis
        </button>
      </div>

      {/* Content */}
      {abaAtiva === 'gerar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Parâmetros do Documento */}
          <div className="card space-y-4 lg:col-span-1">
            <h3 className="text-sm font-black text-white uppercase tracking-wider">Parâmetros</h3>
            
            {/* Selecionar Cliente */}
            <div>
              <label className="label">1. Selecione o Cliente</label>
              <select
                className="input font-medium"
                value={clienteSelecionadoId}
                onChange={e => setClienteSelecionadoId(e.target.value)}
              >
                <option value="">Selecione um cliente...</option>
                <option value="avulso" className="text-brand-blue font-semibold">
                  [Pessoa não cadastrada / Avulsa]
                </option>
                {clientes.map(c => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>

            {/* Selecionar Modelo */}
            <div>
              <label className="label">2. Selecione o Modelo de Declaração</label>
              <select
                className="input"
                value={modeloSelecionadoId}
                disabled={carregandoModelos}
                onChange={e => setModeloSelecionadoId(e.target.value)}
              >
                <option value="">
                  {carregandoModelos ? 'Carregando modelos...' : 'Selecione um modelo...'}
                </option>
                {modelos.map(m => (
                  <option key={m.id} value={m.id}>{m.titulo}</option>
                ))}
              </select>
            </div>

            {/* Alerta de dados em falta */}
            {clienteSelecionado && camposFaltantes.length > 0 && (
              <div className="p-3.5 bg-yellow-500/10 border border-yellow-500/30 rounded-xl space-y-2">
                <div className="flex items-start gap-2.5 text-yellow-400">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <p className="font-bold">Atenção! Faltam dados no cadastro:</p>
                    <p className="text-gray-400 mt-1">
                      Os seguintes campos estão vazios no perfil do cliente e aparecerão em branco no documento:
                      <span className="font-semibold text-yellow-300 block mt-0.5">• {camposFaltantes.join(', ')}</span>
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Formulário de Dados para Declaração (Editável na hora) */}
            {clienteSelecionado && (
              <div className="p-3.5 bg-brand-dark-4 border border-brand-dark-5 rounded-xl space-y-3">
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-1.5 border-b border-brand-dark-5 pb-2">
                  <User size={12} className="text-brand-blue" />
                  {isAnexoMTransferencia
                    ? 'Identificação do Adquirente (Perfil do Cliente)'
                    : clienteSelecionadoId === 'avulso'
                      ? 'Dados da Pessoa (Avulsa)'
                      : 'Dados do Cliente (Editável)'}
                </p>

                {isAnexoMTransferencia ? (
                  <div className="space-y-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Nome/Razão</label>
                      <input
                        type="text"
                        placeholder="Nome completo do adquirente"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={dadosCliente.nome}
                        onChange={e => setDadosCliente(prev => ({ ...prev, nome: e.target.value }))}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">CPF/CNPJ</label>
                        <input
                          type="text"
                          placeholder="000.000.000-00"
                          className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                          value={dadosCliente.cpf}
                          onChange={e => setDadosCliente(prev => ({ ...prev, cpf: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Identidade (se CAC)</label>
                        <input
                          type="text"
                          placeholder="Ex: 5833602 SSP GO"
                          className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                          value={dadosCliente.rg}
                          onChange={e => setDadosCliente(prev => ({ ...prev, rg: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">CR (quando for o caso)</label>
                      <input
                        type="text"
                        placeholder="Ex: 300.546.568-34"
                        className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                        value={dadosCliente.numeroCr}
                        onChange={e => setDadosCliente(prev => ({ ...prev, numeroCr: e.target.value }))}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-brand-dark-5/70">
                      <div>
                        <label className="text-[10px] font-bold text-brand-blue uppercase tracking-wider block">
                          Telefone (Despachante)
                        </label>
                        <input
                          type="text"
                          placeholder="(64) 9.9968-1003"
                          className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                          value={anexoMAdquirenteContato.telefone}
                          onChange={e => setAnexoMAdquirenteContato(prev => ({ ...prev, telefone: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-brand-blue uppercase tracking-wider block">
                          E-mail (Despachante)
                        </label>
                        <input
                          type="email"
                          placeholder="gui.gomesassis@gmail.com"
                          className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                          value={anexoMAdquirenteContato.email}
                          onChange={e => setAnexoMAdquirenteContato(prev => ({ ...prev, email: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Nome Completo</label>
                    <input
                      type="text"
                      placeholder="NOME COMPLETO"
                      className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                      value={dadosCliente.nome}
                      onChange={e => setDadosCliente(prev => ({ ...prev, nome: e.target.value }))}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">CPF</label>
                      <input
                        type="text"
                        placeholder="000.000.000-00"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={dadosCliente.cpf}
                        onChange={e => setDadosCliente(prev => ({ ...prev, cpf: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">RG</label>
                      <input
                        type="text"
                        placeholder="RG / Órgão Expedidor"
                        className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                        value={dadosCliente.rg}
                        onChange={e => setDadosCliente(prev => ({ ...prev, rg: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Data de Nascimento</label>
                    <input
                      type="date"
                      className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                      value={dadosCliente.dataNascimento}
                      onChange={e => setDadosCliente(prev => ({ ...prev, dataNascimento: e.target.value }))}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Nº do CR</label>
                      <input
                        type="text"
                        placeholder="Nº DO CR"
                        className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                        value={dadosCliente.numeroCr}
                        onChange={e => setDadosCliente(prev => ({ ...prev, numeroCr: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Vencimento do CR</label>
                      <input
                        type="date"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={dadosCliente.vencimentoCr}
                        onChange={e => setDadosCliente(prev => ({ ...prev, vencimentoCr: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Clube de Tiro Filiado</label>
                    <input
                      type="text"
                      placeholder="NOME DO CLUBE"
                      className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                      value={dadosCliente.clubeFiliado}
                      onChange={e => setDadosCliente(prev => ({ ...prev, clubeFiliado: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Nome do Pai</label>
                    <input
                      type="text"
                      placeholder="NOME DO PAI (OPCIONAL)"
                      className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                      value={dadosCliente.nomePai}
                      onChange={e => setDadosCliente(prev => ({ ...prev, nomePai: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Nome da Mãe</label>
                    <input
                      type="text"
                      placeholder="NOME DA MÃE"
                      className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                      value={dadosCliente.nomeMae}
                      onChange={e => setDadosCliente(prev => ({ ...prev, nomeMae: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Endereço Completo</label>
                    <textarea
                      placeholder="RUA, NÚMERO, BAIRRO, CEP"
                      className="input py-1.5 px-2.5 text-xs font-semibold mt-1 h-16 resize-none leading-normal"
                      value={dadosCliente.endereco}
                      onChange={e => setDadosCliente(prev => ({ ...prev, endereco: e.target.value }))}
                    />
                  </div>

                  {isProcuracao && !isRequerimentoUsoRestrito && (
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">E-mail do Cliente</label>
                      <input
                        type="email"
                        placeholder="email@exemplo.com"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={dadosCliente.email}
                        onChange={e => setDadosCliente(prev => ({ ...prev, email: e.target.value }))}
                      />
                    </div>
                  )}

                  {isRequerimentoUsoRestrito && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">E-mail</label>
                          <input
                            type="email"
                            placeholder="email@exemplo.com"
                            className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                            value={dadosCliente.email}
                            onChange={e => setDadosCliente(prev => ({ ...prev, email: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Telefone</label>
                          <input
                            type="text"
                            placeholder="(64) 99999-9999"
                            className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                            value={dadosCliente.contato}
                            onChange={e => setDadosCliente(prev => ({ ...prev, contato: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Cidade/UF</label>
                          <input
                            type="text"
                            placeholder="Ex: Jataí - GO"
                            className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                            value={dadosCliente.cidadeUf}
                            onChange={e => setDadosCliente(prev => ({ ...prev, cidadeUf: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Cargo (Item 1)</label>
                          <input
                            type="text"
                            placeholder="CAC"
                            className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                            value={cargoUsoRestrito}
                            onChange={e => setCargoUsoRestrito(e.target.value)}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Data do Requerimento (Item 4)</label>
                        <input
                          type="date"
                          className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                          value={dataUsoRestrito}
                          onChange={e => setDataUsoRestrito(e.target.value)}
                        />
                      </div>
                    </>
                  )}
                </div>
                )}

                {clienteSelecionadoId && clienteSelecionadoId !== 'avulso' && (
                  <button
                    type="button"
                    disabled={salvandoDadosCliente}
                    onClick={handleSalvarDadosNoCadastro}
                    className="w-full mt-2 btn-primary py-2 text-xs flex items-center justify-center gap-1.5 bg-brand-blue/80 hover:bg-brand-blue transition-all"
                  >
                    {salvandoDadosCliente ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        Salvando dados...
                      </>
                    ) : (
                      <>
                        <Check size={14} />
                        Salvar no Cadastro
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Formulário de Dados do Clube de Tiro de Vinculação */}
            {clienteSelecionado && exigeDadosClube && (
              <div className="p-3.5 bg-brand-dark-4 border border-brand-dark-5 rounded-xl space-y-3">
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-1.5 border-b border-brand-dark-5 pb-2">
                  <Sparkles size={12} className="text-brand-blue" />
                  Dados da Entidade de Tiro (Clube)
                </p>
                
                <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Nome do Clube de Tiro</label>
                    <input
                      type="text"
                      placeholder="CLUBE DE TIRO"
                      className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                      value={dadosClube.nome}
                      onChange={e => setDadosClube(prev => ({ ...prev, nome: e.target.value }))}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">CNPJ</label>
                      <input
                        type="text"
                        placeholder="00.000.000/0000-00"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={dadosClube.cnpj}
                        onChange={e => setDadosClube(prev => ({ ...prev, cnpj: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">CR da Entidade</label>
                      <input
                        type="text"
                        placeholder="CR ENTIDADE"
                        className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                        value={dadosClube.cr}
                        onChange={e => setDadosClube(prev => ({ ...prev, cr: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Vencimento do CR do Clube</label>
                      <input
                        type="date"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={dadosClube.crValidade}
                        onChange={e => setDadosClube(prev => ({ ...prev, crValidade: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Endereço do Clube</label>
                    <textarea
                      placeholder="ENDEREÇO DO CLUBE"
                      className="input py-1.5 px-2.5 text-xs font-semibold mt-1 h-14 resize-none leading-normal"
                      value={dadosClube.endereco}
                      onChange={e => setDadosClube(prev => ({ ...prev, endereco: e.target.value }))}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Nº de Filiação</label>
                      <input
                        type="text"
                        placeholder="FILIAÇÃO Nº"
                        className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                        value={dadosClube.filiacaoNum}
                        onChange={e => setDadosClube(prev => ({ ...prev, filiacaoNum: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Data de Filiação</label>
                      <input
                        type="date"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={dadosClube.filiacaoData}
                        onChange={e => setDadosClube(prev => ({ ...prev, filiacaoData: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Formulário de Dados do Titular do Comprovante (Terceiro Declarante) */}
            {clienteSelecionado && isDeclaracaoTerceiros && (
              <div className="p-3.5 bg-brand-dark-4 border border-brand-blue/40 rounded-xl space-y-3 shadow-sm shadow-brand-blue/10">
                <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2">
                  <p className="text-[10px] font-black text-brand-blue uppercase tracking-widest flex items-center gap-1.5">
                    <Users size={13} className="text-brand-blue" />
                    Titular da Conta / Terceiro Declarante
                  </p>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-brand-blue/20 text-brand-blue border border-brand-blue/30">
                    Assina a declaração
                  </span>
                </div>
                
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                      Nome do Titular do Comprovante (Terceiro)
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: EDSON SANTOS DE QUELUZ"
                      className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                      value={dadosTerceiro.nome}
                      onChange={e => setDadosTerceiro(prev => ({ ...prev, nome: e.target.value }))}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        CPF do Titular
                      </label>
                      <input
                        type="text"
                        placeholder="000.000.000-00"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={dadosTerceiro.cpf}
                        onChange={e => setDadosTerceiro(prev => ({ ...prev, cpf: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                        Grau / Vínculo (Opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Cônjuge, Locador"
                        className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                        value={dadosTerceiro.parentescoOuVinculo}
                        onChange={e => setDadosTerceiro(prev => ({ ...prev, parentescoOuVinculo: e.target.value }))}
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-gray-400 italic">
                    * A assinatura ao final do documento será automaticamente emitida em nome deste titular.
                  </p>
                </div>
              </div>
            )}

            {/* Configuração de Endereço dos Últimos 5 Anos */}
            {clienteSelecionado && isDeclaracao5Anos && (
              <div className="p-3.5 bg-brand-dark-4 border border-brand-dark-5 rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2">
                  <p className="text-[10px] font-black text-gray-300 uppercase tracking-widest flex items-center gap-1.5">
                    <Calendar size={13} className="text-amber-400" />
                    Histórico de 5 Anos de Residência
                  </p>
                  <span className="text-[9px] font-mono text-amber-400 font-bold">
                    {anos5.map(a => a.ano).join(', ')}
                  </span>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={mesmoEnderecoTodosAnos}
                      onChange={e => setMesmoEnderecoTodosAnos(e.target.checked)}
                      className="rounded border-brand-dark-5 text-brand-blue focus:ring-brand-blue"
                    />
                    <span className="text-xs text-gray-300">
                      Mesmo endereço em todos os 5 anos
                    </span>
                  </label>

                  {!mesmoEnderecoTodosAnos && (
                    <div className="space-y-2 pt-1 border-t border-brand-dark-5 max-h-48 overflow-y-auto pr-1">
                      {anos5.map((item, idx) => (
                        <div key={item.ano}>
                          <span className="text-[10px] font-bold text-brand-blue font-mono">{item.ano}:</span>
                          <input
                            type="text"
                            placeholder={`Endereço em ${item.ano}`}
                            className="input py-1 px-2 text-[11px] mt-0.5"
                            value={item.endereco || dadosCliente.endereco}
                            onChange={e => {
                              const val = e.target.value;
                              setAnos5(prev => {
                                const novo = [...prev];
                                novo[idx] = { ...novo[idx], endereco: val };
                                return novo;
                              });
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Item 2 — Armas a Serem Adquiridas (ANEXO A — Preenchimento Manual) */}
            {clienteSelecionado && isRequerimentoUsoRestrito && (
              <div className="p-3.5 bg-brand-dark-4 border border-amber-500/40 rounded-xl space-y-3 shadow-sm">
                <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2">
                  <p className="text-[10px] font-black text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Sparkles size={13} className="text-amber-400" />
                    2. Armas a Serem Adquiridas
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setArmasUsoRestrito(prev => [
                        ...prev,
                        { produto: '', marca: '', modelo: '', calibre: '', quantidade: '01' }
                      ])
                    }
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center gap-1 transition-all"
                  >
                    <Plus size={11} /> Arma
                  </button>
                </div>

                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {armasUsoRestrito.map((arma, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg bg-brand-dark-3/70 border border-brand-dark-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-400 uppercase">Arma #{idx + 1}</span>
                        {armasUsoRestrito.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setArmasUsoRestrito(prev => prev.filter((_, i) => i !== idx))}
                            className="text-[10px] text-red-400 hover:text-red-300 flex items-center gap-0.5"
                          >
                            <Trash2 size={11} /> Remover
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase block">Produtos</label>
                          <input
                            type="text"
                            placeholder="Ex: REVOLVER"
                            className="input py-1.5 px-2 text-xs font-semibold uppercase mt-0.5"
                            value={arma.produto}
                            onChange={e => {
                              const val = e.target.value.toUpperCase();
                              setArmasUsoRestrito(prev => prev.map((it, i) => (i === idx ? { ...it, produto: val } : it)));
                            }}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase block">Marca</label>
                          <input
                            type="text"
                            placeholder="Ex: TAURUS"
                            className="input py-1.5 px-2 text-xs font-semibold uppercase mt-0.5"
                            value={arma.marca}
                            onChange={e => {
                              const val = e.target.value.toUpperCase();
                              setArmasUsoRestrito(prev => prev.map((it, i) => (i === idx ? { ...it, marca: val } : it)));
                            }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase block">Modelo</label>
                          <input
                            type="text"
                            placeholder="Ex: RM66"
                            className="input py-1.5 px-2 text-xs font-semibold uppercase mt-0.5"
                            value={arma.modelo}
                            onChange={e => {
                              const val = e.target.value.toUpperCase();
                              setArmasUsoRestrito(prev => prev.map((it, i) => (i === idx ? { ...it, modelo: val } : it)));
                            }}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase block">Calibre</label>
                          <input
                            type="text"
                            placeholder="Ex: .357MAG"
                            className="input py-1.5 px-2 text-xs font-semibold uppercase mt-0.5"
                            value={arma.calibre}
                            onChange={e => {
                              const val = e.target.value.toUpperCase();
                              setArmasUsoRestrito(prev => prev.map((it, i) => (i === idx ? { ...it, calibre: val } : it)));
                            }}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase block">Quantidade</label>
                          <input
                            type="text"
                            placeholder="01"
                            className="input py-1.5 px-2 text-xs font-semibold uppercase mt-0.5"
                            value={arma.quantidade}
                            onChange={e => {
                              const val = e.target.value;
                              setArmasUsoRestrito(prev => prev.map((it, i) => (i === idx ? { ...it, quantidade: val } : it)));
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Formulário de Dados do Procurador (PROCURAÇÃO) */}
            {clienteSelecionado && isProcuracao && (
              <div className="p-3.5 bg-brand-dark-4 border border-brand-green/40 rounded-xl space-y-3 shadow-sm">
                <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2">
                  <p className="text-[10px] font-black text-brand-green uppercase tracking-widest flex items-center gap-1.5">
                    <User size={13} className="text-brand-green" />
                    Dados do Procurador (Editável)
                  </p>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-brand-green/15 text-brand-green border border-brand-green/30">
                    Salvo p/ seu escritório
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase block">Nome do Procurador</label>
                    <input
                      type="text"
                      className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                      value={dadosProcurador.nome}
                      onChange={e => setDadosProcurador((prev: any) => ({ ...prev, nome: e.target.value }))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">CPF</label>
                      <input
                        type="text"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                        value={dadosProcurador.cpf}
                        onChange={e => setDadosProcurador((prev: any) => ({ ...prev, cpf: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">RG / Órgão</label>
                      <input
                        type="text"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                        value={dadosProcurador.rg}
                        onChange={e => setDadosProcurador((prev: any) => ({ ...prev, rg: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">Estado Civil</label>
                      <input
                        type="text"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                        value={dadosProcurador.estadoCivil}
                        onChange={e => setDadosProcurador((prev: any) => ({ ...prev, estadoCivil: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">Profissão</label>
                      <input
                        type="text"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                        value={dadosProcurador.profissao}
                        onChange={e => setDadosProcurador((prev: any) => ({ ...prev, profissao: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase block">CNPJ / MEI</label>
                    <input
                      type="text"
                      className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                      value={dadosProcurador.cnpj}
                      onChange={e => setDadosProcurador((prev: any) => ({ ...prev, cnpj: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase block">Endereço do Procurador</label>
                    <input
                      type="text"
                      className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                      value={dadosProcurador.endereco}
                      onChange={e => setDadosProcurador((prev: any) => ({ ...prev, endereco: e.target.value }))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">E-mail</label>
                      <input
                        type="email"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                        value={dadosProcurador.email}
                        onChange={e => setDadosProcurador((prev: any) => ({ ...prev, email: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">Contato</label>
                      <input
                        type="text"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-0.5"
                        value={dadosProcurador.contato}
                        onChange={e => setDadosProcurador((prev: any) => ({ ...prev, contato: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Formulários exclusivos do ANEXO M (Transferência SIGMA para SIGMA — CAC x CAC) */}
            {clienteSelecionado && isAnexoMTransferencia && (
              <>
                {/* Identificação do Alienante */}
                <div className="p-3.5 bg-brand-dark-4 border border-amber-500/40 rounded-xl space-y-3 shadow-sm">
                  <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2">
                    <p className="text-[10px] font-black text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Users size={13} className="text-amber-400" />
                      Identificação do Alienante (Manual)
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">Nome/Razão</label>
                      <input
                        type="text"
                        placeholder="Nome completo do alienante"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={anexoMAlienante.nome}
                        onChange={e => setAnexoMAlienante(prev => ({ ...prev, nome: e.target.value }))}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">CPF/CNPJ</label>
                        <input
                          type="text"
                          placeholder="000.000.000-00"
                          className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                          value={anexoMAlienante.cpfCnpj}
                          onChange={e => setAnexoMAlienante(prev => ({ ...prev, cpfCnpj: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">Identidade (se CAC)</label>
                        <input
                          type="text"
                          placeholder="Ex: 5403755 SPTC GO"
                          className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                          value={anexoMAlienante.identidade}
                          onChange={e => setAnexoMAlienante(prev => ({ ...prev, identidade: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">CR (quando for o caso)</label>
                      <input
                        type="text"
                        placeholder="Ex: 300.546.568-34 ou ------"
                        className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                        value={anexoMAlienante.cr}
                        onChange={e => setAnexoMAlienante(prev => ({ ...prev, cr: e.target.value }))}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-brand-dark-5/70">
                      <div>
                        <label className="text-[10px] font-bold text-brand-blue uppercase block">Telefone (Despachante)</label>
                        <input
                          type="text"
                          placeholder="(64) 9.9968-1003"
                          className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                          value={anexoMAlienante.telefone}
                          onChange={e => setAnexoMAlienante(prev => ({ ...prev, telefone: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-brand-blue uppercase block">E-mail (Despachante)</label>
                        <input
                          type="email"
                          placeholder="gui.gomesassis@gmail.com"
                          className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                          value={anexoMAlienante.email}
                          onChange={e => setAnexoMAlienante(prev => ({ ...prev, email: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Identificação da Arma & Acervo de Destino */}
                <div className="p-3.5 bg-brand-dark-4 border border-brand-blue/40 rounded-xl space-y-3 shadow-sm">
                  <div className="flex items-center justify-between border-b border-brand-dark-5 pb-2">
                    <p className="text-[10px] font-black text-brand-blue uppercase tracking-widest flex items-center gap-1.5">
                      <Sparkles size={13} className="text-brand-blue" />
                      Identificação da Arma & Acervo (Manual)
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">Tipo</label>
                        <input
                          type="text"
                          placeholder="Ex: PISTOLA"
                          className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                          value={anexoMArma.tipo}
                          onChange={e => setAnexoMArma(prev => ({ ...prev, tipo: e.target.value.toUpperCase() }))}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">Marca</label>
                        <input
                          type="text"
                          placeholder="Ex: TAURUS"
                          className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                          value={anexoMArma.marca}
                          onChange={e => setAnexoMArma(prev => ({ ...prev, marca: e.target.value.toUpperCase() }))}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">Modelo</label>
                        <input
                          type="text"
                          placeholder="Ex: TS9"
                          className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                          value={anexoMArma.modelo}
                          onChange={e => setAnexoMArma(prev => ({ ...prev, modelo: e.target.value.toUpperCase() }))}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">Calibre</label>
                        <input
                          type="text"
                          placeholder="Ex: 9X19MM"
                          className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                          value={anexoMArma.calibre}
                          onChange={e => setAnexoMArma(prev => ({ ...prev, calibre: e.target.value.toUpperCase() }))}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">Número de Série</label>
                        <input
                          type="text"
                          placeholder="Ex: ADA841888"
                          className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                          value={anexoMArma.numeroSerie}
                          onChange={e => setAnexoMArma(prev => ({ ...prev, numeroSerie: e.target.value.toUpperCase() }))}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase block">Nº de Registro SIGMA</label>
                        <input
                          type="text"
                          placeholder="Ex: 1800787"
                          className="input py-1.5 px-2.5 text-xs font-semibold uppercase mt-1"
                          value={anexoMArma.registroSigma}
                          onChange={e => setAnexoMArma(prev => ({ ...prev, registroSigma: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">Outras Especificações</label>
                      <input
                        type="text"
                        placeholder="Opcional"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={anexoMArma.outrasEspecificacoes}
                        onChange={e => setAnexoMArma(prev => ({ ...prev, outrasEspecificacoes: e.target.value }))}
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">Acessórios e/ou Sobressalentes</label>
                      <input
                        type="text"
                        placeholder="(quando for o caso)"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={anexoMArma.acessorios}
                        onChange={e => setAnexoMArma(prev => ({ ...prev, acessorios: e.target.value }))}
                      />
                    </div>

                    <div className="pt-2 border-t border-brand-dark-5/70 space-y-1.5">
                      <label className="text-[10px] font-bold text-emerald-400 uppercase block">
                        Acervo de Destino da Arma de Fogo
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {['CAÇA', 'TIRO DESPORTIVO', 'COLEÇÃO'].map(op => (
                          <button
                            key={op}
                            type="button"
                            onClick={() => setAnexoMAcervoDestino(op)}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-all ${
                              anexoMAcervoDestino.toUpperCase() === op
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                : 'bg-brand-dark-3 border-brand-dark-5 text-gray-400 hover:text-white hover:border-gray-500'
                            }`}
                          >
                            {op}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        placeholder="Ex: CAÇA, TIRO DESPORTIVO ou COLEÇÃO"
                        className="input py-1.5 px-2.5 text-xs font-semibold uppercase"
                        value={anexoMAcervoDestino}
                        onChange={e => setAnexoMAcervoDestino(e.target.value.toUpperCase())}
                      />
                    </div>
                  </div>
                </div>

                {/* Anexos e Local/Data */}
                <div className="p-3.5 bg-brand-dark-4 border border-brand-dark-5 rounded-xl space-y-3">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1.5 border-b border-brand-dark-5 pb-2">
                    <Calendar size={13} className="text-brand-blue" />
                    Anexos, Local e Data
                  </p>

                  <div className="space-y-1.5">
                    {[
                      { key: 'taxaAquisicao', label: 'Comprovante de taxa de aquisição' },
                      { key: 'identificacaoAdquirente', label: 'Cópia de identificação do adquirente' },
                      { key: 'identificacaoAlienante', label: 'Cópia de identificação do alienante' },
                      { key: 'crafArma', label: 'Cópia do CRAF da arma objeto de transferência' },
                    ].map(item => (
                      <label key={item.key} className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={(anexoMAnexos as any)[item.key]}
                          onChange={e =>
                            setAnexoMAnexos(prev => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="rounded border-brand-dark-5 text-brand-blue focus:ring-brand-blue"
                        />
                        <span className="text-xs text-gray-300">{item.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-brand-dark-5/70">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">Local (Cidade - UF)</label>
                      <input
                        type="text"
                        placeholder="Jataí - GO"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={anexoMLocal}
                        onChange={e => setAnexoMLocal(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase block">Data</label>
                      <input
                        type="date"
                        className="input py-1.5 px-2.5 text-xs font-semibold mt-1"
                        value={anexoMData}
                        onChange={e => setAnexoMData(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Seção de Anexar ou Inserir Comprovante de Endereço */}
            {clienteSelecionado && !isModeloEstruturado && (
              <div className={`p-3.5 rounded-xl border transition-all ${
                isDeclaracaoEndereco 
                  ? 'bg-brand-blue/5 border-brand-blue/40 shadow-sm shadow-brand-blue/10' 
                  : 'bg-brand-dark-4 border-brand-dark-5'
              }`}>
                <div className="flex items-center justify-between border-b border-brand-dark-5/80 pb-2 mb-3">
                  <div className="flex items-center gap-1.5">
                    <MapPin size={14} className={isDeclaracaoEndereco ? 'text-brand-blue' : 'text-gray-400'} />
                    <span className="text-[11px] font-black uppercase tracking-wider text-white">
                      Comprovante de Endereço
                    </span>
                  </div>
                  {isDeclaracaoEndereco ? (
                    <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-brand-blue/20 text-brand-blue border border-brand-blue/30">
                      Exigido Anexar
                    </span>
                  ) : (
                    <span className="text-[9px] font-semibold text-gray-500">
                      Opcional
                    </span>
                  )}
                </div>

                {!comprovanteEndereco ? (
                  <div className="space-y-2.5">
                    {/* Botão de QR Code Celular */}
                    <button
                      type="button"
                      onClick={() => abrirModalCelular('painel')}
                      className="w-full py-2.5 px-3 bg-gradient-to-r from-amber-500/20 via-brand-blue/20 to-amber-500/20 hover:from-amber-500/30 hover:to-brand-blue/30 text-amber-300 hover:text-white border border-amber-500/40 hover:border-amber-400 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm group"
                    >
                      <QrCode size={16} className="text-amber-400 group-hover:scale-110 transition-transform" />
                      <span>Tirar Foto com o Celular (QR Code)</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <div className="h-px bg-brand-dark-5 flex-1" />
                      <span className="text-[9px] text-gray-500 uppercase font-bold tracking-wider">ou anexar do pc</span>
                      <div className="h-px bg-brand-dark-5 flex-1" />
                    </div>

                    <label 
                      onDragOver={e => e.preventDefault()}
                      onDrop={handleDropComprovante}
                      className="border-2 border-dashed border-brand-dark-5 hover:border-brand-blue/50 rounded-xl p-3 flex flex-col items-center justify-center text-center cursor-pointer transition-all bg-brand-dark-3/50 hover:bg-brand-dark-3 group"
                    >
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={handleSelecionarArquivoComprovante}
                      />
                      <div className="p-2 rounded-full bg-brand-dark-4 text-gray-400 group-hover:text-brand-blue group-hover:bg-brand-blue/10 transition-all mb-1.5">
                        <Upload size={16} />
                      </div>
                      <p className="text-xs font-bold text-gray-300 group-hover:text-white">
                        Anexar Foto ou Print
                      </p>
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        Clique, arraste ou cole com <kbd className="px-1 py-0.5 bg-brand-dark-5 rounded text-gray-300 text-[9px] font-mono">Ctrl+V</kbd>
                      </p>
                      <p className="text-[9px] text-gray-600 mt-0.5">
                        PNG, JPG ou JPEG (Conta de Luz, Água, etc.)
                      </p>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="relative rounded-lg overflow-hidden border border-brand-dark-5 bg-brand-dark-5/30 p-2 flex items-center gap-3">
                      <div 
                        onClick={() => setMostrarModalImagem(true)}
                        className="w-16 h-16 rounded border border-brand-dark-5 overflow-hidden bg-black/40 flex-shrink-0 cursor-pointer relative group"
                        title="Clique para ampliar"
                      >
                        <img 
                          src={comprovanteEndereco.base64} 
                          alt="Comprovante de Endereço" 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Eye size={14} className="text-white" />
                        </div>
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-white truncate" title={comprovanteEndereco.arquivoNome}>
                          {comprovanteEndereco.arquivoNome}
                        </p>
                        <p className="text-[10px] text-brand-green font-medium flex items-center gap-1 mt-0.5">
                          <Check size={11} /> Foto carregada
                        </p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <button
                            type="button"
                            onClick={() => setMostrarModalImagem(true)}
                            className="text-[10px] text-brand-blue hover:underline flex items-center gap-0.5"
                          >
                            <Eye size={10} /> Ver ampliado
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirModalCelular('painel')}
                            className="text-[10px] text-amber-400 hover:underline flex items-center gap-0.5"
                            title="Tirar outra foto pelo celular"
                          >
                            <QrCode size={10} /> Foto Celular
                          </button>
                          <button
                            type="button"
                            onClick={() => setComprovanteEndereco(null)}
                            className="text-[10px] text-red-400 hover:text-red-300 flex items-center gap-0.5"
                          >
                            <Trash2 size={10} /> Remover
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Botão para inserir no corpo do texto */}
                    <button
                      type="button"
                      onClick={handleInserirComprovanteNoTexto}
                      className="w-full py-1.5 px-2 bg-brand-dark-3 hover:bg-brand-dark-4 border border-brand-dark-5 hover:border-brand-blue/30 rounded-lg text-[11px] font-bold text-gray-300 hover:text-white transition-all flex items-center justify-center gap-1.5"
                    >
                      <ImageIcon size={13} className="text-brand-blue" />
                      Inserir foto no corpo do texto
                    </button>

                    {/* Controle Manual de Tamanho da Foto no Documento */}
                    <div className="p-2.5 bg-brand-dark-3/60 border border-brand-dark-5 rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-300 uppercase flex items-center gap-1">
                          <Sliders size={12} className="text-brand-blue" />
                          Tamanho no Texto: <span className="text-white font-mono">{tamanhoImagemTexto}%</span>
                        </span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                          tamanhoImagemTexto <= 50 
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                            : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        }`}>
                          {tamanhoImagemTexto <= 50 ? '✓ Cabe em 1 pág' : '⚠️ Pode gerar 2ª pág'}
                        </span>
                      </div>

                      <input
                        type="range"
                        min="15"
                        max="100"
                        step="5"
                        value={tamanhoImagemTexto}
                        onChange={e => aplicarTamanhoImagemNoTexto(Number(e.target.value))}
                        className="w-full accent-brand-blue cursor-pointer h-1.5 bg-brand-dark-5 rounded-lg"
                        title="Arraste para ajustar o tamanho da foto no texto"
                      />

                      <div className="flex gap-1">
                        {[
                          { label: '30%', val: 30 },
                          { label: '45% Ideal', val: 45 },
                          { label: '60%', val: 60 },
                          { label: '80%', val: 80 },
                          { label: '100%', val: 100 },
                        ].map(p => (
                          <button
                            key={p.val}
                            type="button"
                            onClick={() => aplicarTamanhoImagemNoTexto(p.val)}
                            className={`flex-1 py-1 text-[10px] font-bold rounded transition-all ${
                              tamanhoImagemTexto === p.val 
                                ? 'bg-brand-blue text-white shadow-sm' 
                                : 'bg-brand-dark-4 hover:bg-brand-dark-5 text-gray-400 hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Checkbox para anexar no PDF */}
                    <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={anexarComprovanteNoPdf}
                        onChange={e => setAnexarComprovanteNoPdf(e.target.checked)}
                        className="rounded border-brand-dark-5 text-brand-blue focus:ring-brand-blue mt-0.5"
                      />
                      <span className="text-[11px] text-gray-300 leading-tight">
                        Anexar como página oficial no PDF <span className="text-brand-blue font-semibold">(Exigido p/ SisGCorp/Sinarm)</span>
                      </span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Editor e Preview de Texto */}
          <div className="card space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
              <h3 className="text-sm font-black text-white uppercase tracking-wider">Editor do Documento</h3>
              <div className="flex items-center flex-wrap gap-2">
                {!isModeloEstruturado && modeloSelecionado && (
                  <label className="flex items-center gap-1.5 text-[11px] text-gray-300 bg-brand-dark-4 border border-brand-dark-5 px-2.5 py-1.5 rounded-lg cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={incluirLogoPdf}
                      onChange={e => setIncluirLogoPdf(e.target.checked)}
                      className="rounded border-brand-dark-5 text-brand-blue focus:ring-0"
                    />
                    <span>Logo no PDF</span>
                  </label>
                )}
                {!isModeloEstruturado && (
                  <button
                    onClick={handleCopiarTexto}
                    disabled={!textoEditado}
                    className="btn-ghost py-1.5 px-3 text-xs flex items-center gap-1.5"
                    title="Copiar Texto Formatado"
                  >
                    {copiado ? <Check size={14} className="text-brand-green" /> : <Copy size={14} />}
                    {copiado ? 'Copiado!' : 'Copiar Texto'}
                  </button>
                )}
                <button
                  onClick={handleGerarPdf}
                  disabled={(!isModeloEstruturado && !textoEditado) || !clienteSelecionado || gerandoPdf}
                  className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5"
                >
                  <Download size={14} />
                  {gerandoPdf ? 'Gerando...' : 'Gerar PDF'}
                </button>
              </div>
            </div>

            {modeloSelecionado && isAnexoMTransferencia ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2 text-xs text-emerald-300">
                  <span className="font-bold">
                    ✓ Formato Oficial ANEXO M (Transferência SIGMA para SIGMA — CAC x CAC) — 2 Páginas sem logotipo
                  </span>
                  <span className="text-[11px] text-emerald-200/80">Pré-visualização em tempo real</span>
                </div>
                <div className="rounded-xl border border-brand-dark-5 bg-gray-200 p-3 sm:p-5 overflow-x-auto max-h-[760px] overflow-y-auto">
                  <div
                    className="mx-auto"
                    style={{ width: '720px', minWidth: '680px' }}
                    dangerouslySetInnerHTML={{ __html: htmlPreviewAnexoM }}
                  />
                </div>
              </div>
            ) : modeloSelecionado && isRequerimentoUsoRestrito ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2 text-xs text-emerald-300">
                  <span className="font-bold">
                    ✓ Formato Oficial ANEXO A (Portaria Conjunta COLOG/C Ex e DPA/PF nº 01/2024) — Sem logotipo do escritório
                  </span>
                  <span className="text-[11px] text-emerald-200/80">Pré-visualização em tempo real</span>
                </div>
                <div className="rounded-xl border border-brand-dark-5 bg-gray-200 p-3 sm:p-5 overflow-x-auto max-h-[680px] overflow-y-auto">
                  <div
                    className="mx-auto bg-white shadow-xl"
                    style={{ width: '720px', minWidth: '680px', padding: '24px 36px' }}
                    dangerouslySetInnerHTML={{ __html: htmlPreviewUsoRestrito }}
                  />
                </div>
              </div>
            ) : modeloSelecionado ? (
              <div className="space-y-4">
                <div>
                  <label className="label">Título da Declaração (Editável)</label>
                  <input
                    type="text"
                    className="input uppercase font-bold"
                    value={tituloManual}
                    onChange={e => setTituloManual(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Corpo do Texto (Edite livremente antes de gerar o PDF)</label>
                  <div className="rounded-xl border border-brand-dark-5 overflow-hidden">
                    <Toolbar 
                      editorRef={editorRefGerar} 
                      onInserirImagem={handleImagemInseridaPeloToolbar} 
                      tamanhoImagemPct={tamanhoImagemTexto}
                      onAbrirQrCodeCelular={() => abrirModalCelular('editor')}
                    />

                    {/* Barra de Ajuste de Tamanho da Imagem quando há foto no texto */}
                    {temImagemNoEditor && (
                      <div className="bg-brand-dark-4 border-y border-brand-dark-5 px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2">
                          <Sliders size={14} className="text-brand-blue" />
                          <span className="text-xs font-bold text-white">
                            Ajustar Tamanho da Foto/Print:
                          </span>
                          <span className="text-xs font-mono font-bold text-brand-blue bg-brand-blue/15 px-2 py-0.5 rounded border border-brand-blue/20">
                            {tamanhoImagemTexto}%
                          </span>
                        </div>

                        <div className="flex items-center gap-2 flex-1 min-w-[170px] max-w-xs">
                          <span className="text-[10px] text-gray-400 font-medium">15%</span>
                          <input
                            type="range"
                            min="15"
                            max="100"
                            step="5"
                            value={tamanhoImagemTexto}
                            onChange={e => aplicarTamanhoImagemNoTexto(Number(e.target.value))}
                            className="flex-1 accent-brand-blue cursor-pointer h-1.5 bg-brand-dark-5 rounded-lg"
                            title="Arraste para redimensionar a imagem no texto"
                          />
                          <span className="text-[10px] text-gray-400 font-medium">100%</span>
                        </div>

                        <div className="flex items-center gap-1">
                          {[
                            { label: '30%', val: 30 },
                            { label: '45% Ideal', val: 45 },
                            { label: '60%', val: 60 },
                            { label: '80%', val: 80 }
                          ].map(p => (
                            <button
                              key={p.val}
                              type="button"
                              onClick={() => aplicarTamanhoImagemNoTexto(p.val)}
                              className={`px-2 py-1 text-[10px] font-bold rounded transition-all ${
                                tamanhoImagemTexto === p.val 
                                  ? 'bg-brand-blue text-white shadow-sm' 
                                  : 'bg-brand-dark-3 hover:bg-brand-dark-5 text-gray-400 hover:text-white'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        <div className="text-[10px] flex items-center gap-1">
                          {tamanhoImagemTexto <= 50 ? (
                            <span className="text-emerald-400 font-semibold flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                              <Check size={12} /> Cabe em 1 página com assinatura
                            </span>
                          ) : (
                            <span className="text-amber-400 font-semibold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                              ⚠️ Reduza para ≤ 50% para não cortar a assinatura
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div
                      ref={editorRefGerar}
                      contentEditable
                      suppressContentEditableWarning
                      onInput={handleEditorGerarInput}
                      onPaste={handleEditorGerarPaste}
                      className="input min-h-[450px] h-[450px] overflow-y-auto font-sans text-sm py-3 px-4 leading-relaxed focus:outline-none focus:ring-0 rounded-b-xl border-t-0 bg-brand-dark-3/30"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-center text-gray-500">
                <FileText size={48} className="text-brand-dark-5 mb-3" />
                <p className="font-semibold text-gray-400">Selecione um cliente e um modelo de declaração</p>
                <p className="text-xs text-gray-600 mt-1 max-w-sm">
                  Escolha as opções no painel esquerdo para carregar o modelo e autocompletar com os dados cadastrados.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Tela de Modelos */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Lista de Modelos Cadastrados */}
          <div className="card space-y-4 lg:col-span-1">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white uppercase tracking-wider">Modelos</h3>
              <button
                onClick={() => setModeloEditando({ titulo: '', texto: '' })}
                className="btn-primary py-1 px-2.5 text-[10px] uppercase font-bold flex items-center gap-1"
              >
                <Plus size={12} /> Novo Modelo
              </button>
            </div>

            {carregandoModelos ? (
              <div className="flex justify-center py-6">
                <RefreshCw size={20} className="animate-spin text-brand-blue" />
              </div>
            ) : modelos.length === 0 ? (
              <p className="text-xs text-gray-600 italic">Nenhum modelo cadastrado.</p>
            ) : (
              <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
                {modelos.map(m => (
                  <div
                    key={m.id}
                    onClick={() => setModeloEditando(m)}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                      modeloEditando?.id === m.id
                        ? 'bg-brand-blue/10 border-brand-blue text-white'
                        : 'bg-brand-dark-3/50 border-brand-dark-5 text-gray-400 hover:bg-brand-dark-3 hover:text-white'
                    }`}
                  >
                    <p className="text-xs font-bold truncate">{m.titulo}</p>
                    <p className="text-[10px] text-gray-500 mt-1 truncate">{m.texto}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editor/Form de Modelo */}
          <div className="card space-y-4 lg:col-span-2">
            {modeloEditando ? (
              <form onSubmit={handleSalvarModelo} className="space-y-4">
                <div className="flex items-center justify-between border-b border-brand-dark-5 pb-3">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider">
                    {modeloEditando.id ? 'Editar Modelo' : 'Cadastrar Novo Modelo'}
                  </h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setModeloEditando(null)}
                      className="btn-ghost py-1 px-3 text-xs"
                    >
                      Cancelar
                    </button>
                    {modeloEditando.id && (
                      <button
                        type="button"
                        onClick={() => handleDeletarModelo(modeloEditando.id!)}
                        className="btn-ghost border-red-500/30 text-red-400 hover:bg-red-500/10 py-1 px-3 text-xs flex items-center gap-1"
                      >
                        <Trash2 size={12} /> Excluir
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={salvandoModelo}
                      className="btn-primary py-1 px-3 text-xs"
                    >
                      {salvandoModelo ? 'Salvando...' : 'Salvar Modelo'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Form fields */}
                  <div className="md:col-span-3 space-y-4">
                    <div>
                      <label className="label label-required">Título do Modelo</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: DECLARAÇÃO DE IDONEIDADE"
                        className="input uppercase font-bold"
                        value={modeloEditando.titulo || ''}
                        onChange={e => setModeloEditando({ ...modeloEditando, titulo: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className="label label-required">Corpo do Texto</label>
                      <div className="rounded-xl border border-brand-dark-5 overflow-hidden">
                        <Toolbar editorRef={editorRefModel} />
                        <div
                          ref={editorRefModel}
                          contentEditable
                          suppressContentEditableWarning
                          onInput={handleEditorModelInput}
                          className="input min-h-[380px] h-[380px] overflow-y-auto font-sans text-sm py-3 px-4 leading-relaxed focus:outline-none focus:ring-0 rounded-b-xl border-t-0 bg-brand-dark-3/30"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Variables Helper Panel */}
                  <div className="md:col-span-1 p-4 bg-brand-dark-4 border border-brand-dark-5 rounded-xl h-fit space-y-3">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-brand-dark-5 pb-2">
                      Variáveis Dinâmicas
                    </p>
                    <p className="text-[11px] text-gray-400">
                      Clique em uma variável para inseri-la no final do texto do modelo:
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {[
                        { key: 'nome', label: 'Nome Completo' },
                        { key: 'rg', label: 'RG do Cliente' },
                        { key: 'cpf', label: 'CPF do Cliente' },
                        { key: 'email', label: 'E-mail do Cliente' },
                        { key: 'telefone', label: 'Telefone do Cliente' },
                        { key: 'endereco', label: 'Endereço Completo' },
                        { key: 'procurador_nome', label: 'Nome do Procurador' },
                        { key: 'procurador_cpf', label: 'CPF do Procurador' },
                        { key: 'procurador_rg', label: 'RG do Procurador' },
                        { key: 'procurador_cnpj', label: 'CNPJ/MEI Procurador' },
                        { key: 'nome_pai', label: 'Nome do Pai' },
                        { key: 'nome_mae', label: 'Nome da Mãe' },
                        { key: 'data_nascimento', label: 'Data de Nascimento' },
                        { key: 'data_atual', label: 'Data Atual (por extenso)' },
                        { key: 'numero_cr', label: 'CR do Cliente' },
                        { key: 'vencimento_cr', label: 'Vencimento do CR do Cliente' },
                        { key: 'clube_nome', label: 'Nome do Clube' },
                        { key: 'clube_cnpj', label: 'CNPJ do Clube' },
                        { key: 'clube_cr', label: 'CR do Clube' },
                        { key: 'clube_cr_validade', label: 'Vencimento CR do Clube' },
                        { key: 'clube_endereco', label: 'Endereço do Clube' },
                        { key: 'clube_filiacao_num', label: 'Nº Filiação Clube' },
                        { key: 'clube_filiacao_data', label: 'Data Filiação Clube' },
                        { key: 'nome_terceiro', label: 'Nome Terceiro Declarante' },
                        { key: 'cpf_terceiro', label: 'CPF Terceiro Declarante' },
                        { key: 'ano_1', label: 'Ano 1 (Ex: 2021)' },
                        { key: 'ano_2', label: 'Ano 2 (Ex: 2022)' },
                        { key: 'ano_3', label: 'Ano 3 (Ex: 2023)' },
                        { key: 'ano_4', label: 'Ano 4 (Ex: 2024)' },
                        { key: 'ano_5', label: 'Ano 5 (Ex: 2025)' },
                        { key: 'endereco_ano_1', label: 'Endereço Ano 1' },
                        { key: 'endereco_ano_2', label: 'Endereço Ano 2' },
                        { key: 'endereco_ano_3', label: 'Endereço Ano 3' },
                        { key: 'endereco_ano_4', label: 'Endereço Ano 4' },
                        { key: 'endereco_ano_5', label: 'Endereço Ano 5' },
                        { key: 'lista_anos_endereco', label: 'Lista Completa dos 5 Anos' }
                      ].map(v => (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => inserirPlaceholderNoModelo(v.key)}
                          className="px-2.5 py-1.5 bg-brand-dark-3 hover:bg-brand-blue/20 border border-brand-dark-5 hover:border-brand-blue/40 text-gray-300 hover:text-white rounded-lg text-left text-xs transition-all flex items-center gap-1.5 font-medium shadow-sm cursor-pointer"
                        >
                          <Plus size={12} className="text-brand-blue" />
                          <span>{v.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </form>
            ) : (
              <div className="flex flex-col items-center justify-center py-24 text-center text-gray-500">
                <Edit3 size={48} className="text-brand-dark-5 mb-3" />
                <p className="font-semibold text-gray-400">Selecione um modelo para editar</p>
                <p className="text-xs text-gray-600 mt-1">
                  Ou clique em "Novo Modelo" para redigir uma nova declaração personalizada.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Visualização Ampliada da Foto / Print */}
      {mostrarModalImagem && comprovanteEndereco && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative max-w-4xl max-h-[90vh] bg-brand-dark-3 border border-brand-dark-5 rounded-2xl overflow-hidden flex flex-col shadow-2xl">
            <div className="flex items-center justify-between p-3.5 border-b border-brand-dark-5 bg-brand-dark-4">
              <div className="flex items-center gap-2">
                <MapPin size={16} className="text-brand-blue" />
                <span className="text-sm font-bold text-white truncate max-w-md">
                  {comprovanteEndereco.arquivoNome}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMostrarModalImagem(false)}
                className="p-1.5 hover:bg-brand-dark-5 rounded-lg text-gray-400 hover:text-white transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 overflow-auto max-h-[75vh] flex items-center justify-center bg-brand-dark-2">
              <img
                src={comprovanteEndereco.base64}
                alt="Comprovante de Endereço"
                className="max-w-full max-h-[70vh] object-contain rounded-lg border border-brand-dark-5 shadow-lg"
              />
            </div>
            <div className="p-3 border-t border-brand-dark-5 bg-brand-dark-4 flex items-center justify-between">
              <span className="text-xs text-gray-400">
                Esta foto/print será incluída no PDF oficial gerado.
              </span>
              <button
                type="button"
                onClick={() => setMostrarModalImagem(false)}
                className="btn-primary py-1.5 px-4 text-xs"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal QR Code Upload pelo Celular */}
      {modalUploadCelularAberto && (
        <ModalUploadCelular
          isOpen={modalUploadCelularAberto}
          onClose={() => setModalUploadCelularAberto(false)}
          onUploadSuccess={handleUploadCelularSucesso}
          titulo="Tirar Foto do Comprovante de Endereço"
        />
      )}
    </div>
  );
}
