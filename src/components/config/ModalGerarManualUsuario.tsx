import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Sparkles,
  Download,
  Loader2,
  X,
  CheckCircle2,
  AlertTriangle,
  Shield,
  Mail,
  Building2,
} from 'lucide-react';
import {
  DestinatarioManual,
  ManualPersonalizadoGerado,
  mapearFuncoesLiberadasUsuario,
  obterLabelTipoConta,
  gerarConteudoManualComIA,
  montarManualFallbackLocal,
} from '../../services/manualUsuarioIAService';
import {
  gerarPdfManualPersonalizado,
  baixarBlobManualPdf,
} from '../../services/geradorPdfManualUsuario';

interface Props {
  destinatario: DestinatarioManual;
  onFechar: () => void;
}

export function ModalGerarManualUsuario({ destinatario, onFechar }: Props) {
  const [observacoesAdmin, setObservacoesAdmin] = useState('');
  const [gerando, setGerando] = useState(false);
  const [statusTexto, setStatusTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [manualGerado, setManualGerado] = useState<ManualPersonalizadoGerado | null>(null);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);

  const resumo = useMemo(
    () => mapearFuncoesLiberadasUsuario(destinatario),
    [destinatario]
  );

  const perfilLabel = obterLabelTipoConta(destinatario.tipoConta);

  const handleGerar = async (usarFallbackLocal = false) => {
    setGerando(true);
    setErro(null);
    setStatusTexto(
      usarFallbackLocal
        ? 'Montando manual estruturado em PDF...'
        : 'Analisando perfil e redigindo manual personalizado com IA...'
    );

    const payload: DestinatarioManual = {
      ...destinatario,
      observacoesAdmin: observacoesAdmin.trim() || undefined,
    };

    try {
      let conteudo: ManualPersonalizadoGerado;
      if (usarFallbackLocal) {
        conteudo = montarManualFallbackLocal(payload);
      } else {
        conteudo = await gerarConteudoManualComIA(payload);
      }

      setStatusTexto('Diagramando PDF profissional pronto para envio...');
      const blob = await gerarPdfManualPersonalizado(payload, conteudo);
      setManualGerado(conteudo);
      setPdfBlob(blob);
      baixarBlobManualPdf(blob, destinatario.nome);
    } catch (err: any) {
      console.error('[ModalGerarManualUsuario] Erro:', err);
      setErro(
        err?.message ||
          'Não foi possível gerar com a IA neste instante. Você pode tentar novamente ou gerar a versão padrão.'
      );
    } finally {
      setGerando(false);
      setStatusTexto('');
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-brand-dark-3 border border-brand-dark-5 w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden animate-scale-up">
        {/* Header */}
        <div className="bg-brand-dark-2 px-5 py-4 border-b border-brand-dark-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-brand-blue/15 text-brand-blue-light border border-brand-blue/30">
              <BookOpen size={18} />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base">
                Gerar Manual de Instruções (PDF com IA)
              </h3>
              <p className="text-[11px] text-gray-400">
                A IA lê apenas as funções liberadas para este usuário e monta o guia pronto para WhatsApp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Card Destinatário */}
          <div className="rounded-xl bg-brand-dark-4/80 border border-brand-dark-5 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="font-bold text-white text-sm">{destinatario.nome}</p>
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-brand-blue/15 text-brand-blue-light border border-brand-blue/30">
                {perfilLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-gray-400">
              <span className="flex items-center gap-1.5 truncate">
                <Mail size={12} className="text-gray-500 shrink-0" />
                {destinatario.email}
              </span>
              <span className="flex items-center gap-1.5 truncate">
                <Building2 size={12} className="text-gray-500 shrink-0" />
                {destinatario.empresaNome}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-gray-300 pt-1">
              <Shield size={12} className="text-purple-400 shrink-0" />
              <span>Cargo: <strong>{resumo.cargoLabel}</strong></span>
            </div>
          </div>

          {/* Módulos que entrarão no PDF */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Módulos que a IA vai incluir neste manual ({resumo.funcoes.length})
            </p>
            {resumo.funcoes.length === 0 ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
                Nenhum módulo liberado para este usuário. Edite as permissões dele antes de gerar o manual.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {resumo.funcoes.map((f) => (
                  <span
                    key={f.slug}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300"
                  >
                    <CheckCircle2 size={12} />
                    {f.menu}
                  </span>
                ))}
              </div>
            )}
            <p className="text-[11px] text-gray-500">
              Módulos não liberados para este usuário ficam automaticamente fora do PDF para não gerar confusão.
            </p>
          </div>

          {/* Observação Opcional */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
              Instrução ou destaque extra para a IA (Opcional)
            </label>
            <textarea
              value={observacoesAdmin}
              onChange={(e) => setObservacoesAdmin(e.target.value)}
              disabled={gerando}
              rows={2}
              placeholder="Ex: Enfatizar que os laudos precisam ser repassados à PF com 3 dias de antecedência e que o fechamento do dia deve ser feito ao final do expediente..."
              className="input w-full text-xs py-2.5 resize-none"
            />
          </div>

          {/* Feedback de sucesso */}
          {manualGerado && pdfBlob && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-2">
              <div className="flex items-start gap-2 text-emerald-300">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-bold">
                    Manual PDF gerado e baixado com sucesso!
                  </p>
                  <p className="text-emerald-200/80">
                    {manualGerado.capitulos.length} capítulo(s) personalizado(s)
                    {manualGerado.geradoPorIA ? ' • Redigido pela IA do Portal G-CAC' : ' • Versão estruturada padrão'}.
                    Já pronto para enviar no WhatsApp.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => baixarBlobManualPdf(pdfBlob, destinatario.nome)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                >
                  <Download size={13} /> Baixar PDF Novamente
                </button>
              </div>
            </div>
          )}

          {/* Feedback de erro */}
          {erro && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 space-y-2 text-xs text-red-300">
              <div className="flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Falha ao gerar com IA</p>
                  <p className="opacity-90 mt-0.5">{erro}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={gerando}
                onClick={() => handleGerar(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-bold transition-colors"
              >
                <Download size={12} /> Gerar PDF Padrão (sem IA)
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-brand-dark-2 px-5 py-3.5 border-t border-brand-dark-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onFechar}
            disabled={gerando}
            className="btn-ghost px-4 py-2 text-xs font-bold uppercase tracking-wider"
          >
            Fechar
          </button>

          <button
            type="button"
            disabled={gerando || resumo.funcoes.length === 0}
            onClick={() => handleGerar(false)}
            className="btn-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"
          >
            {gerando ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                {statusTexto || 'Gerando...'}
              </>
            ) : (
              <>
                <Sparkles size={15} />
                {manualGerado ? 'Regerar Manual com IA' : 'Gerar Manual em PDF com IA'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
