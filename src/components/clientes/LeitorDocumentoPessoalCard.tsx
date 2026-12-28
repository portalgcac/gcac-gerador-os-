import React, { useState, useRef } from 'react';
import {
  Sparkles,
  Upload,
  Camera,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Eye,
  Trash2,
} from 'lucide-react';
import {
  prepararArquivoDocumentoPessoal,
  comprimirBase64ImagemDocumento,
  combinarImagensDocumentoVertical,
  extrairDadosDocumentoPessoal,
  DadosDocumentoPessoalExtraidos,
  ArquivoDocumentoPreparado,
} from '../../services/documentoPessoalService';
import { visualizarDocumentoBase64 } from '../../utils/fileUtils';
import { ModalUploadCelular } from '../common/ModalUploadCelular';

interface Props {
  documentoPessoalUrl: string;
  nomeClienteAtual?: string;
  accent?: 'blue' | 'purple' | 'amber';
  modoEnxuto?: boolean;
  onDocumentoExtraido: (
    dados: DadosDocumentoPessoalExtraidos,
    arquivoBase64ParaSalvar: string
  ) => void;
  onAlterarAnexo: (novoValor: string) => void;
}

export function LeitorDocumentoPessoalCard({
  documentoPessoalUrl,
  nomeClienteAtual,
  accent = 'blue',
  modoEnxuto = false,
  onDocumentoExtraido,
  onAlterarAnexo,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [lendo, setLendo] = useState(false);
  const [cameraAberta, setCameraAberta] = useState(false);
  const [feedback, setFeedback] = useState<{
    tipo: 'sucesso' | 'aviso' | 'erro';
    titulo: string;
    detalhes?: string;
  } | null>(null);

  const cores = {
    blue: {
      borda: 'border-brand-blue/30 bg-brand-blue/5',
      icone: 'text-brand-blue',
      botao: 'bg-brand-blue/15 hover:bg-brand-blue/25 border-brand-blue/40 text-brand-blue-light',
      badge: 'text-brand-blue-light',
    },
    purple: {
      borda: 'border-purple-500/30 bg-purple-500/5',
      icone: 'text-purple-400',
      botao: 'bg-purple-500/15 hover:bg-purple-500/25 border-purple-500/40 text-purple-300',
      badge: 'text-purple-300',
    },
    amber: {
      borda: 'border-amber-500/30 bg-amber-500/5',
      icone: 'text-amber-400',
      botao: 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300',
      badge: 'text-amber-300',
    },
  }[accent];

  const processarArquivosPreparados = async (preparados: ArquivoDocumentoPreparado[]) => {
    setLendo(true);
    setFeedback(null);

    // Gera o arquivo único otimizado para salvar no Storage privado do cliente
    let arquivoParaSalvar = preparados[0].dataUrl;
    if (preparados.length === 2) {
      const ambasImagens = preparados.every((p) => p.mimeType.startsWith('image/'));
      if (ambasImagens) {
        arquivoParaSalvar = await combinarImagensDocumentoVertical(preparados.map((p) => p.dataUrl));
      }
    }

    // Sempre mantém o documento anexado mesmo se a leitura da IA falhar temporariamente
    onAlterarAnexo(arquivoParaSalvar);

    try {
      const dados = await extrairDadosDocumentoPessoal(preparados);
      onDocumentoExtraido(dados, arquivoParaSalvar);

      const camposLidos: string[] = [];
      if (dados.nome) camposLidos.push('Nome');
      if (dados.cpf) camposLidos.push('CPF');
      if (!modoEnxuto && dados.rg) camposLidos.push('RG');
      if (!modoEnxuto && dados.dataNascimento) camposLidos.push('Nascimento');
      if (!modoEnxuto && dados.nomePai) camposLidos.push('Pai');
      if (!modoEnxuto && dados.nomeMae) camposLidos.push('Mãe');

      if (dados.tipoDocumento === 'ILEGIVEL' || camposLidos.length === 0) {
        setFeedback({
          tipo: 'aviso',
          titulo: 'Documento anexado, mas com baixa legibilidade.',
          detalhes:
            dados.observacao ||
            'Não foi possível identificar os campos com segurança. Preencha manualmente ou envie uma foto mais nítida.',
        });
      } else if (dados.cpf && !dados.cpfValido) {
        setFeedback({
          tipo: 'aviso',
          titulo: `${dados.tipoDocumento} lido (${camposLidos.join(', ')}), mas confira o CPF.`,
          detalhes:
            'Os dígitos do CPF lido não passaram na validação automática — verifique antes de salvar.',
        });
      } else {
        setFeedback({
          tipo: 'sucesso',
          titulo: `${dados.tipoDocumento} reconhecido com sucesso!`,
          detalhes: `Preenchido: ${camposLidos.join(', ')}.${
            dados.observacao ? ` ${dados.observacao}` : ' Confira os campos abaixo antes de salvar.'
          }`,
        });
      }
    } catch (err: any) {
      console.error('[LeitorDocumentoPessoalCard] Erro na leitura:', err);
      setFeedback({
        tipo: 'erro',
        titulo: 'Documento anexado, mas a leitura automática falhou.',
        detalhes:
          err?.message ||
          'Você pode preencher os dados manualmente ou tentar novamente com uma imagem mais nítida.',
      });
    } finally {
      setLendo(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleSelecionarArquivos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 2);
    if (files.length === 0) return;

    setLendo(true);
    setFeedback(null);
    try {
      const preparados: ArquivoDocumentoPreparado[] = [];
      for (const file of files) {
        const prep = await prepararArquivoDocumentoPessoal(file);
        preparados.push(prep);
      }
      await processarArquivosPreparados(preparados);
    } catch (err: any) {
      setFeedback({
        tipo: 'erro',
        titulo: 'Não foi possível preparar o arquivo.',
        detalhes: err?.message || 'Verifique se o arquivo é PDF ou imagem válida.',
      });
      setLendo(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleFotoCelular = async (base64Recebido: string) => {
    setCameraAberta(false);
    if (!base64Recebido) return;

    setLendo(true);
    setFeedback(null);
    try {
      const isPdf = base64Recebido.startsWith('data:application/pdf');
      const dataUrlOtimizada = isPdf
        ? base64Recebido
        : await comprimirBase64ImagemDocumento(base64Recebido);

      await processarArquivosPreparados([
        {
          dataUrl: dataUrlOtimizada,
          mimeType: isPdf ? 'application/pdf' : 'image/jpeg',
          nome: isPdf ? 'documento-celular.pdf' : 'documento-celular.jpg',
        },
      ]);
    } catch (err: any) {
      setFeedback({
        tipo: 'erro',
        titulo: 'Erro ao processar foto enviada pelo celular.',
        detalhes: err?.message || 'Tente novamente.',
      });
      setLendo(false);
    }
  };

  return (
    <div className={`rounded-xl border p-3.5 space-y-3 ${cores.borda}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Sparkles size={16} className={`${cores.icone} shrink-0 mt-0.5`} />
          <div>
            <p className="text-xs font-bold text-white leading-tight">
              Preenchimento Automático por CNH ou RG (IA)
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Envie CNH Digital (PDF), foto do RG/CIN (JPG/PNG) ou frente e verso (até 2 arquivos). O documento também fica salvo no cadastro com acesso privado.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/*"
          multiple
          className="hidden"
          onChange={handleSelecionarArquivos}
          disabled={lendo}
        />

        <button
          type="button"
          disabled={lendo}
          onClick={() => inputRef.current?.click()}
          className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border transition-colors disabled:opacity-60 ${cores.botao}`}
        >
          {lendo ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
          {lendo ? 'Lendo documento...' : 'Ler CNH / RG (PDF ou Foto)'}
        </button>

        <button
          type="button"
          disabled={lendo}
          onClick={() => setCameraAberta(true)}
          className="btn-ghost flex items-center gap-1.5 text-xs px-3 py-2 border border-brand-dark-5 rounded-lg hover:bg-white/5 disabled:opacity-60"
        >
          <Camera size={14} />
          Tirar Foto
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-3 py-2 text-xs border flex items-start gap-2 ${
            feedback.tipo === 'sucesso'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : feedback.tipo === 'aviso'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.tipo === 'sucesso' ? (
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <p className="font-semibold">{feedback.titulo}</p>
            {feedback.detalhes && <p className="text-[11px] opacity-90">{feedback.detalhes}</p>}
          </div>
        </div>
      )}

      {documentoPessoalUrl && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-green">
            <Lock size={12} />
            Documento pessoal anexado (privado)
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                visualizarDocumentoBase64(
                  documentoPessoalUrl,
                  `DOC-PESSOAL-${(nomeClienteAtual || 'cliente').replace(/\s+/g, '-')}`
                )
              }
              className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline ${cores.badge}`}
            >
              <Eye size={13} /> Visualizar
            </button>
            <button
              type="button"
              onClick={() => {
                onAlterarAnexo('');
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-400 hover:text-red-300"
            >
              <Trash2 size={13} /> Remover
            </button>
          </div>
        </div>
      )}

      {cameraAberta && (
        <ModalUploadCelular
          isOpen={cameraAberta}
          onClose={() => setCameraAberta(false)}
          onUploadSuccess={handleFotoCelular}
          titulo="Fotografar CNH ou RG do Cliente"
        />
      )}
    </div>
  );
}
