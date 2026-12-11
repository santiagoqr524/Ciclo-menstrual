import { useState } from 'react';
import { Download, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { canInstallAndroid, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canInstallAndroid) {
      await promptInstall();
    } else {
      setShowInstructions((v) => !v);
    }
  };

  return (
    <div className={variant === 'card' || showInstructions ? 'w-full' : 'inline-flex'}>
      {variant === 'card' ? (
        <div className="rounded-2xl bg-[#FDF2F4] border border-[#F3BCC8]/70 p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FCE4E9] text-[#7D2940] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-[#1F242D]">
                Instalar como app en tu celular Android
              </p>
              <p className="text-xs text-[#57606F] mt-0.5 leading-relaxed">
                Ábrela a pantalla completa desde tu inicio sin barra de navegador y consulta tu calendario sin conexión.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClick}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1F242D] text-white text-xs font-medium hover:bg-[#313845] transition-colors inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>{canInstallAndroid ? 'Instalar app en Android' : 'Cómo añadir a pantalla de inicio'}</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="min-h-[40px] px-3 py-2 rounded-xl bg-[#EFF9F4] border border-[#CDE9DC] text-xs font-medium text-[#1F5E4B] hover:bg-[#D6EFE3] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Instalar app</span>
        </button>
      )}

      {showInstructions && (
        <div
          role="region"
          aria-label="Instrucciones para instalar la aplicación"
          className="mt-3 rounded-2xl bg-white border border-[#1F242D]/10 p-4 text-xs text-[#374151] space-y-2 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium text-[#1F242D] inline-flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5 text-[#D66883]" />
              <span>{isIOS ? 'Añadir en iPhone / Safari' : 'Instalar en Android Chrome'}</span>
            </p>
            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              aria-label="Cerrar instrucciones"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#57606F] hover:bg-[#FCFAF9]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {isIOS ? (
            <ol className="list-decimal list-inside space-y-1 text-[#57606F]">
              <li>Toca el botón Compartir en la barra inferior de Safari.</li>
              <li>Desliza y selecciona «Añadir a pantalla de inicio».</li>
            </ol>
          ) : (
            <ol className="list-decimal list-inside space-y-1 text-[#57606F]">
              <li>Abre el menú (tres puntos arriba a la derecha) en Chrome Android.</li>
              <li>Toca «Instalar aplicación» o «Añadir a pantalla de inicio».</li>
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
