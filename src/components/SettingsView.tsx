import { useEffect, useState } from 'react';
import { Bell, Check, Cloud, LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CycleSettings } from '../types/cycle';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: CycleSettings;
  user: User | null;
  authBusy: boolean;
  authError: string | null;
  onSaveSettings: (next: CycleSettings) => Promise<void> | void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onTriggerReminderPreview: () => void;
  onSyncLocalToCloud: () => Promise<number>;
}

export function SettingsView({
  settings,
  user,
  authBusy,
  authError,
  onSaveSettings,
  onSignInGoogle,
  onSignOut,
  onTriggerReminderPreview,
  onSyncLocalToCloud,
}: SettingsViewProps) {
  const [cycleLengthDays, setCycleLengthDays] = useState(settings.cycleLengthDays);
  const [periodLengthDays, setPeriodLengthDays] = useState(settings.periodLengthDays);
  const [lastPeriodStart, setLastPeriodStart] = useState(settings.lastPeriodStart);
  const [reminderEnabled, setReminderEnabled] = useState(settings.reminderEnabled);
  const [reminderTime, setReminderTime] = useState(settings.reminderTime);
  const [savedOk, setSavedOk] = useState(false);
  const [notificationFeedback, setNotificationFeedback] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  useEffect(() => {
    setCycleLengthDays(settings.cycleLengthDays);
    setPeriodLengthDays(settings.periodLengthDays);
    setLastPeriodStart(settings.lastPeriodStart);
    setReminderEnabled(settings.reminderEnabled);
    setReminderTime(settings.reminderTime);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      cycleLengthDays,
      periodLengthDays,
      lastPeriodStart,
      reminderEnabled,
      reminderTime,
    });
    setSavedOk(true);
    setTimeout(() => setSavedOk(false), 2500);
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationFeedback('Tu navegador no admite notificaciones locales; verás el recordatorio dentro de la app.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setNotificationFeedback('Notificaciones del navegador activadas para tu recordatorio diario.');
      } else {
        setNotificationFeedback('Permiso no concedido. Seguirás viendo el recordatorio diario al abrir la aplicación.');
      }
    } catch {
      setNotificationFeedback('Usaremos el recordatorio visual integrado dentro de la aplicación.');
    }
  };

  const handleCloudSync = async () => {
    setSyncMessage(null);
    setSyncBusy(true);
    try {
      const importedCount = await onSyncLocalToCloud();
      setSyncMessage(
        importedCount > 0
          ? `Se importaron ${importedCount} registros locales a tu cuenta de Google.`
          : 'No había registros locales adicionales para importar.'
      );
    } catch {
      setSyncMessage('No se pudieron respaldar los registros locales en este momento.');
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Cycle & Reminder Preferences */}
      <section className="lg:col-span-7 rounded-3xl bg-white border border-[#1F242D]/8 p-4 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]">
        <div className="mb-5">
          <p className="text-xs font-medium text-[#8F354D]">Personalización del ciclo</p>
          <h2 className="text-2xl font-medium text-[#1F242D] mt-0.5">
            Calendario y recordatorios diarios
          </h2>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cycle-length-input" className="block text-sm font-medium text-[#1F242D] mb-1.5">
                Duración promedio del ciclo (días)
              </label>
              <input
                id="cycle-length-input"
                type="number"
                min={20}
                max={45}
                value={cycleLengthDays}
                onChange={(e) => setCycleLengthDays(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-[#1F242D]/15 bg-[#FCFAF9] px-3.5 py-2 text-sm tabular-nums focus:bg-white focus:border-[#D66883] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="period-length-input" className="block text-sm font-medium text-[#1F242D] mb-1.5">
                Duración habitual del periodo (días)
              </label>
              <input
                id="period-length-input"
                type="number"
                min={2}
                max={10}
                value={periodLengthDays}
                onChange={(e) => setPeriodLengthDays(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-[#1F242D]/15 bg-[#FCFAF9] px-3.5 py-2 text-sm tabular-nums focus:bg-white focus:border-[#D66883] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="last-period-input" className="block text-sm font-medium text-[#1F242D] mb-1.5">
              Inicio de tu último periodo
            </label>
            <input
              id="last-period-input"
              type="date"
              value={lastPeriodStart}
              onChange={(e) => setLastPeriodStart(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#1F242D]/15 bg-[#FCFAF9] px-3.5 py-2 text-sm tabular-nums focus:bg-white focus:border-[#D66883] focus:outline-none"
            />
          </div>

          <div className="pt-4 border-t border-[#1F242D]/8 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[#1F242D]">
                  Recordatorio diario para escribir cómo me siento
                </p>
                <p className="text-xs text-[#57606F] mt-0.5">
                  Aviso suave para registrar palabras de ánimo y síntomas del día.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reminderEnabled}
                aria-label="Activar recordatorio diario"
                onClick={() => setReminderEnabled((v) => !v)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  reminderEnabled
                    ? 'bg-[#D6EFE3] text-[#1A5342] border border-[#3B9679]'
                    : 'bg-[#FCFAF9] text-[#57606F] border border-[#1F242D]/15'
                }`}
              >
                {reminderEnabled ? 'Activado' : 'Desactivado'}
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="reminder-time-input" className="block text-xs font-medium text-[#57606F] mb-1">
                  Hora del recordatorio
                </label>
                <input
                  id="reminder-time-input"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#1F242D]/15 bg-[#FCFAF9] px-3.5 py-2 text-sm tabular-nums focus:bg-white focus:border-[#3B9679] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleRequestNotifications}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#1F242D]/12 bg-[#EFF9F4] text-xs font-medium text-[#1F5E4B] hover:bg-[#D6EFE3] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Bell className="w-4 h-4" />
                <span>Permitir avisos del navegador</span>
              </button>

              <button
                type="button"
                onClick={onTriggerReminderPreview}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#1F242D]/12 bg-[#FCFAF9] text-xs font-medium text-[#1F242D] hover:bg-[#FDF2F4] transition-colors whitespace-nowrap"
              >
                Probar recordatorio hoy
              </button>
            </div>

            {notificationFeedback && (
              <p className="text-xs text-[#1F5E4B] bg-[#EFF9F4] rounded-xl px-3.5 py-2.5">
                {notificationFeedback}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#1F242D] text-white text-sm font-medium hover:bg-[#313845] transition-colors flex items-center justify-center gap-2"
          >
            {savedOk ? (
              <>
                <Check className="w-4 h-4 text-[#8FD0B5]" />
                <span>Configuración guardada</span>
              </>
            ) : (
              <span>Guardar preferencias del ciclo</span>
            )}
          </button>
        </form>
      </section>

      {/* Cloud Sync / Independent Google Account & Android App Install */}
      <div className="lg:col-span-5 space-y-6">
        <section className="rounded-3xl bg-white border border-[#1F242D]/8 p-4 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)] flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-[#1F5E4B]">Cuenta independiente</p>
            <h2 className="text-2xl font-medium text-[#1F242D] mt-0.5">
              Acceso con Google y nube privada
            </h2>
            <p className="text-sm text-[#57606F] leading-relaxed mt-2">
              Cada cuenta de Google mantiene su propio historial menstrual, estados de ánimo y análisis clínicos completamente separados y sincronizados desde cualquier celular.
            </p>
          </div>

          {user ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#EFF9F4] border border-[#CDE9DC] p-4 flex items-center gap-3">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Perfil de Google'}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-[#CDE9DC] shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#D6EFE3] text-[#1A5342] font-medium text-sm flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-[#1F5E4B]">Sesión privada conectada</p>
                  {user.displayName && (
                    <p className="text-sm font-medium text-[#1F242D] truncate">{user.displayName}</p>
                  )}
                  <p className="text-xs text-[#57606F] truncate">
                    {user.email || 'Usuaria verificada'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloudSync}
                disabled={syncBusy}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FDF2F4] border border-[#F3BCC8] text-xs font-medium text-[#7D2940] hover:bg-[#FCE4E9] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <Cloud className="w-4 h-4" />
                <span>{syncBusy ? 'Importando...' : 'Importar registros locales a esta cuenta'}</span>
              </button>

              {syncMessage && (
                <p className="text-xs text-[#1F5E4B] bg-[#EFF9F4] rounded-xl px-3.5 py-2">
                  {syncMessage}
                </p>
              )}

              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#1F242D]/12 text-xs font-medium text-[#57606F] hover:text-[#1F242D] hover:bg-[#FCFAF9] transition-colors flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Cerrar sesión o cambiar de cuenta</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#FDF2F4] p-4 text-xs text-[#7D2940] leading-relaxed">
                Modo local activo · Tus registros actuales solo viven en este dispositivo hasta que inicies sesión con tu cuenta de Google.
              </div>
              {authError && (
                <p role="alert" className="text-xs text-[#7D2940] bg-[#FCE4E9] rounded-xl px-3.5 py-2.5">
                  {authError}
                </p>
              )}
              <button
                type="button"
                onClick={onSignInGoogle}
                disabled={authBusy}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#3B9679] text-white text-sm font-medium hover:bg-[#317F66] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <Cloud className="w-4 h-4" />
                <span>{authBusy ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
              </button>
            </div>
          )}
        </section>

        <PWAInstallButton variant="card" />
      </div>
    </div>
  );
}
