import React, { useState, useEffect } from 'react';
import { Smartphone, X, Download, Share, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

// Evento nativo do Chrome/Android para prompt de instalação
let deferredPromptGlobal: any = null;

// Capturar o evento antes que o browser o descarte
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPromptGlobal = e;
});

/**
 * Detecta se é iOS (iPhone, iPad, iPod, incluindo iPadOS moderno)
 */
function isIOS(): boolean {
  const ua = navigator.userAgent || '';
  return (
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Detecta se está no Safari real no iOS (e não Chrome/WhatsApp/Instagram in-app)
 */
function isSafariNoIOS(): boolean {
  const ua = navigator.userAgent || '';
  const ehWebKit = /WebKit/i.test(ua);
  const naoEhOutroNav = !/CriOS|FxiOS|OPiOS|EdgiOS|WhatsApp|FBAN|FBAV|Instagram/i.test(ua);
  return isIOS() && ehWebKit && naoEhOutroNav;
}

/**
 * Detecta se está rodando como PWA instalado
 */
function isPWAInstalado(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as any).standalone === true;
}

const STORAGE_KEY = 'gcac_install_prompt_dismissed';

export function InstallPwaPrompt() {
  const { usuario } = useAuth();
  const isPsicologa = usuario?.tipoConta === 'psicologa' || usuario?.tipoConta === 'instrutor';
  const [visivel, setVisivel] = useState(false);
  const [ehIOS, setEhIOS] = useState(false);
  const [ehSafariIOS, setEhSafariIOS] = useState(true);
  const [podeMostrarNativo, setPodeMostrarNativo] = useState(false);

  useEffect(() => {
    const ios = isIOS();
    setEhIOS(ios);
    setEhSafariIOS(isSafariNoIOS());

    // Evento manual disparado por botão em Configurações ("Como instalar no celular")
    const handleAbrirManual = () => {
      setEhIOS(isIOS());
      setEhSafariIOS(isSafariNoIOS());
      setPodeMostrarNativo(!!deferredPromptGlobal);
      setVisivel(true);
    };
    window.addEventListener('gcac-abrir-instalar-pwa', handleAbrirManual);

    // Não mostrar automaticamente se já está instalado ou se o usuário já fechou antes
    if (isPWAInstalado() || localStorage.getItem(STORAGE_KEY) === 'true') {
      return () => {
        window.removeEventListener('gcac-abrir-instalar-pwa', handleAbrirManual);
      };
    }

    if (ios) {
      const timer = setTimeout(() => setVisivel(true), 3000);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('gcac-abrir-instalar-pwa', handleAbrirManual);
      };
    } else {
      const verificar = () => {
        if (deferredPromptGlobal) {
          setPodeMostrarNativo(true);
          setVisivel(true);
        }
      };

      verificar();

      const handler = () => { verificar(); };
      window.addEventListener('beforeinstallprompt', handler);
      return () => {
        window.removeEventListener('beforeinstallprompt', handler);
        window.removeEventListener('gcac-abrir-instalar-pwa', handleAbrirManual);
      };
    }
  }, []);

  const fechar = () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    setVisivel(false);
  };

  const instalar = async () => {
    if (deferredPromptGlobal) {
      deferredPromptGlobal.prompt();
      const { outcome } = await deferredPromptGlobal.userChoice;
      deferredPromptGlobal = null;
      if (outcome === 'accepted') {
        fechar();
      }
    }
  };

  if (!visivel) return null;

  const subtitulo = isPsicologa
    ? 'Agenda, financeiro e lembrete diário'
    : 'Acesso rápido + notificações';

  const textoIntro = isPsicologa
    ? 'Adicione o Portal G CAC à tela inicial do celular para abrir em tela cheia e receber o lembrete diário de fechamento:'
    : 'Para receber alertas de vencimento no celular, adicione o app à sua tela inicial:';

  return (
    <div className="fixed bottom-20 sm:bottom-4 left-4 right-4 z-[200] animate-slide-up">
      <div className="bg-brand-dark-2 border border-brand-blue/30 rounded-2xl shadow-2xl p-4 max-w-sm mx-auto">
        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isPsicologa ? 'bg-purple-500/15' : 'bg-brand-blue/10'}`}>
              <Smartphone size={18} className={isPsicologa ? 'text-purple-400' : 'text-brand-blue'} />
            </div>
            <div>
              <p className="text-sm font-black text-white">Instalar o Portal G CAC</p>
              <p className="text-[10px] text-gray-500">{subtitulo}</p>
            </div>
          </div>
          <button
            onClick={fechar}
            className="p-1 text-gray-600 hover:text-white transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Conteúdo por plataforma */}
        {ehIOS ? (
          <div className="space-y-2.5">
            <p className="text-xs text-gray-300 leading-relaxed">{textoIntro}</p>

            {!ehSafariIOS && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-[11px] text-amber-300">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>
                  Você está fora do Safari (ex.: WhatsApp ou Chrome). Toque no ícone do <strong>Safari</strong> para abrir lá e conseguir instalar no iPhone.
                </span>
              </div>
            )}

            <div className="bg-brand-dark-3 rounded-xl p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs text-gray-200">
                <span className="w-5 h-5 rounded-full bg-brand-blue/20 text-brand-blue-light flex items-center justify-center text-[10px] font-black shrink-0">1</span>
                <span>
                  No <strong>Safari</strong>, toque em <strong className="text-white inline-flex items-center gap-0.5">Compartilhar <Share size={11} className="inline" /></strong> (quadrado com seta ↑ na barra inferior)
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-gray-200">
                <span className="w-5 h-5 rounded-full bg-brand-blue/20 text-brand-blue-light flex items-center justify-center text-[10px] font-black shrink-0">2</span>
                <span>
                  Role para baixo e toque em <strong className="text-white">"Adicionar à Tela de Início"</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-gray-200">
                <span className="w-5 h-5 rounded-full bg-brand-blue/20 text-brand-blue-light flex items-center justify-center text-[10px] font-black shrink-0">3</span>
                <span>
                  Toque em <strong className="text-white">"Adicionar"</strong> no canto superior direito
                </span>
              </div>
            </div>
            <button
              onClick={fechar}
              className="w-full py-2 text-xs font-bold text-gray-400 hover:text-white transition-colors"
            >
              Entendi / Fazer depois
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-gray-300 leading-relaxed">
              {isPsicologa
                ? 'Instale o app na tela inicial para abrir em tela cheia e receber lembretes de fechamento do dia.'
                : 'Instale o app na sua tela inicial para acesso rápido e receber notificações de vencimentos diretamente no celular.'}
            </p>
            <div className="flex gap-2">
              <button
                onClick={fechar}
                className="flex-1 py-2 text-xs font-bold text-gray-500 hover:text-white border border-brand-dark-5 rounded-xl transition-colors"
              >
                Agora não
              </button>
              {podeMostrarNativo ? (
                <button
                  onClick={instalar}
                  className="flex-1 py-2 text-xs font-black text-white bg-brand-blue hover:bg-brand-blue/90 rounded-xl transition-colors flex items-center justify-center gap-1.5"
                >
                  <Download size={13} /> Instalar
                </button>
              ) : (
                <button
                  onClick={fechar}
                  className="flex-1 py-2 text-xs font-bold text-brand-blue-light border border-brand-blue/30 rounded-xl transition-colors"
                >
                  Entendi
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
