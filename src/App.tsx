import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  CalendarDays,
  Cloud,
  MessageCircle,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react';
import {
  auth,
  mapAuthErrorToSpanish,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  ensureFirestoreUserProfile,
  fetchFirestoreAiReports,
  fetchFirestoreLogs,
  loadLocalState,
  saveFirestoreAiReport,
  saveFirestoreDailyLog,
  saveFirestoreUserSettings,
  saveLocalLogs,
  saveLocalReports,
  saveLocalSettings,
} from './lib/cycleStorage';
import type {
  AiClinicalReport,
  ChatMessage,
  CycleSettings,
  DailyLog,
} from './types/cycle';
import { DEFAULT_CYCLE_SETTINGS } from './utils/seedData';
import {
  PHASE_LABELS,
  getLocalTodayISO,
  predictCycleForDate,
  shouldShowDailyReminder,
  summarizeMonthlyTrends,
} from './utils/cycleMath';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CycleCalendar } from './components/CycleCalendar';
import { DailyCheckInPanel } from './components/DailyCheckInPanel';
import { AnalysisView } from './components/AnalysisView';
import { HealthChatView } from './components/HealthChatView';
import { SettingsView } from './components/SettingsView';

type TabId = 'calendar' | 'analysis' | 'chat' | 'settings';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FCFAF9] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white border border-[#1F242D]/10 p-6 space-y-3">
            <h1 className="text-xl font-medium text-[#1F242D]">
              Algo interrumpió la vista
            </h1>
            <p className="text-sm text-[#57606F]">
              Puedes recargar la aplicación para continuar con tus registros.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1F242D] text-white text-xs font-medium"
            >
              Recargar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function CycleTrackerApp() {
  const todayISO = useMemo(() => getLocalTodayISO(), []);
  const initialLocal = useMemo(() => loadLocalState(), []);
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<TabId>('calendar');
  const [settings, setSettings] = useState<CycleSettings>(initialLocal.settings);
  const [logsMap, setLogsMap] = useState<Record<string, DailyLog>>(initialLocal.logs);
  const [reports, setReports] = useState<AiClinicalReport[]>(initialLocal.reports);

  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [viewYear, setViewYear] = useState<number>(() => Number(todayISO.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState<number>(() => Number(todayISO.slice(5, 7)) - 1);
  const [focusJournalSignal, setFocusJournalSignal] = useState(0);
  const [forcedReminderVisible, setForcedReminderVisible] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatSending, setIsChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Auth listener & strict per-account Firestore isolation
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser && firebaseUser.emailVerified) {
        setCloudLoading(true);
        try {
          const defaultProfile: CycleSettings = {
            ...DEFAULT_CYCLE_SETTINGS,
            lastPeriodStart: todayISO,
          };
          const cloudSettings = await ensureFirestoreUserProfile(
            firebaseUser.uid,
            defaultProfile
          );
          const [cloudLogs, cloudReports] = await Promise.all([
            fetchFirestoreLogs(firebaseUser.uid),
            fetchFirestoreAiReports(firebaseUser.uid),
          ]);
          setSettings(cloudSettings);
          setLogsMap(cloudLogs);
          setReports(cloudReports);
          setChatMessages([]);
          setAnalysisError(null);
          setChatError(null);
        } catch (err) {
          console.error('Error al cargar datos de Firestore:', err);
          setAuthError('No pudimos cargar tu cuenta desde la nube en este momento.');
        } finally {
          setCloudLoading(false);
        }
      } else {
        const local = loadLocalState();
        setSettings(local.settings);
        setLogsMap(local.logs);
        setReports(local.reports);
        setChatMessages([]);
      }
    });
    return unsubscribe;
  }, [todayISO]);

  // Optional browser notification trigger when scheduled reminder time arrives
  useEffect(() => {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    if (
      shouldShowDailyReminder(settings, logsMap, todayISO, mins) &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      const notifiedKey = `lumina_notified_${todayISO}`;
      if (!sessionStorage.getItem(notifiedKey)) {
        sessionStorage.setItem(notifiedKey, '1');
        new Notification('Lúmina Ciclo — Recordatorio diario', {
          body: 'Tómate un momento para registrar con palabras cómo te sientes hoy.',
        });
      }
    }
  }, [settings, logsMap, todayISO]);

  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const showReminderBanner =
    forcedReminderVisible ||
    shouldShowDailyReminder(settings, logsMap, todayISO, nowMinutes);

  const todayStatus = useMemo(
    () => predictCycleForDate(todayISO, settings, logsMap),
    [todayISO, settings, logsMap]
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSaveLog = async (log: DailyLog) => {
    const updated = { ...logsMap, [log.date]: log };
    setLogsMap(updated);
    if (log.date === todayISO) {
      setForcedReminderVisible(false);
    }

    if (authReady && user && user.emailVerified) {
      await saveFirestoreDailyLog(user.uid, log);
    } else {
      saveLocalLogs(updated);
    }
  };

  const handleSaveSettings = async (next: CycleSettings) => {
    setSettings(next);
    if (authReady && user && user.emailVerified) {
      await saveFirestoreUserSettings(user.uid, next);
    } else {
      saveLocalSettings(next);
    }
  };

  const handleSignInGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(mapAuthErrorToSpanish(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutUser();
      const local = loadLocalState();
      setSettings(local.settings);
      setLogsMap(local.logs);
      setReports(local.reports);
      setChatMessages([]);
    } catch (err) {
      setAuthError(mapAuthErrorToSpanish(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncLocalToCloud = async (): Promise<number> => {
    if (!user || !user.emailVerified) return 0;
    const local = loadLocalState();
    const entries = Object.values(local.logs).slice(0, 45);
    if (entries.length === 0) return 0;

    for (const log of entries) {
      await saveFirestoreDailyLog(user.uid, log);
    }
    const refreshedLogs = await fetchFirestoreLogs(user.uid);
    setLogsMap(refreshedLogs);
    return entries.length;
  };

  const handleJumpToTodayCheckIn = () => {
    setSelectedDate(todayISO);
    setViewYear(Number(todayISO.slice(0, 4)));
    setViewMonth(Number(todayISO.slice(5, 7)) - 1);
    setActiveTab('calendar');
    setFocusJournalSignal((s) => s + 1);
  };

  const handleGenerateAiReport = async (monthKey: string) => {
    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const trendsSummary = summarizeMonthlyTrends(logsMap, settings, monthKey);
      const recentLogs = Object.values(logsMap)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 31);

      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthKey,
          trendsSummary,
          recentLogs,
          settings,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo completar el análisis.');
      }

      const newReport: AiClinicalReport = {
        id: `local_${Date.now()}`,
        monthKey,
        summaryText: data.summaryText,
        sources: Array.isArray(data.sources) ? data.sources : [],
        groundingMode: data.groundingMode,
        createdAt: new Date().toISOString(),
      };

      const nextReports = [newReport, ...reports].slice(0, 12);
      setReports(nextReports);

      if (authReady && user && user.emailVerified) {
        await saveFirestoreAiReport(user.uid, newReport);
      } else {
        saveLocalReports(nextReports);
      }
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Error al generar el análisis.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSendChat = async (text: string) => {
    setChatError(null);
    const timeLabel = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      timestamp: timeLabel,
    };

    const nextMessages = [...chatMessages, userMsg];
    setChatMessages(nextMessages);
    setIsChatSending(true);

    try {
      const monthKey = todayISO.slice(0, 7);
      const contextSummary = {
        currentPhase: PHASE_LABELS[todayStatus.phase],
        cycleDay: todayStatus.cycleDay,
        monthlySummary: summarizeMonthlyTrends(logsMap, settings, monthKey),
      };

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
          contextSummary,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Error al responder tu consulta.');
      }

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        sources: Array.isArray(data.sources) ? data.sources : [],
        groundingMode: data.groundingMode,
        timestamp: new Date().toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Error al conectar con el asistente.'
      );
    } finally {
      setIsChatSending(false);
    }
  };

  const navItems: { id: TabId; label: string; mobileLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'calendar', label: 'Calendario', mobileLabel: 'Calendario', icon: CalendarDays },
    { id: 'analysis', label: 'Análisis', mobileLabel: 'Análisis', icon: BarChart3 },
    { id: 'chat', label: 'Asistente', mobileLabel: 'Chat', icon: MessageCircle },
    { id: 'settings', label: 'Recordatorios', mobileLabel: 'Ajustes', icon: SlidersHorizontal },
  ];

  const firstName = user?.displayName?.split(' ')[0];

  return (
    <div className="min-h-screen bg-[#FCFAF9] text-[#1F242D] pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12">
      {/* Desktop & Mobile Compact Top Bar (strict 3-zone contract) */}
      <header className="sticky top-0 z-30 min-h-14 md:h-16 pt-[env(safe-area-inset-top)] bg-white/88 backdrop-blur-md border-b border-[#1F242D]/8">
        <div className="max-w-6xl mx-auto h-14 md:h-16 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className="font-display text-lg sm:text-xl font-medium tracking-tight text-[#1F242D] whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-[#D66883]"
          >
            Lúmina Ciclo
          </button>

          {/* Zone 2: Concise single-line navigation links on desktop */}
          <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-7">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#D66883] ${
                    active
                      ? 'border-[#D66883] text-[#1F242D]'
                      : 'border-transparent text-[#57606F] hover:text-[#1F242D]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleJumpToTodayCheckIn}
              className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#FCE4E9] text-[#7D2940] text-xs font-semibold hover:bg-[#F9D8DF] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D66883]"
            >
              Registrar hoy
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-4 sm:space-y-6">
        {/* Offline status notice */}
        {!isOnline && (
          <div
            role="status"
            className="rounded-2xl bg-[#FDF2F4] border border-[#F3BCC8] px-4 py-2.5 flex items-center gap-2.5 text-xs text-[#7D2940]"
          >
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Sin conexión · Tus registros diarios se guardan en este dispositivo y se sincronizarán al volver a conectarte.
            </span>
          </div>
        )}

        {/* Independent Google Account & Mobile App Bar */}
        <section
          aria-label="Cuenta personal y aplicación móvil"
          className="rounded-2xl bg-white border border-[#1F242D]/8 px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3"
        >
          {user && user.emailVerified ? (
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Usuaria'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-[#CDE9DC] shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#D6EFE3] text-[#1A5342] text-xs font-semibold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#1F242D] truncate">
                  {firstName ? `Cuenta de ${firstName}` : user.email}
                  <span className="text-[#57606F] font-normal">
                    {' '}· {cloudLoading ? 'Cargando datos...' : `${Object.keys(logsMap).length} días guardados`}
                  </span>
                </p>
                <p className="hidden sm:block text-[11px] text-[#57606F] truncate">
                  {user.email} · Historial independiente en la nube
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#FDF2F4] text-[#8F354D] flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#1F242D]">
                  Guarda tu ciclo de forma independiente con Google
                </p>
                <p className="hidden sm:block text-[11px] text-[#57606F]">
                  Cada cuenta conserva su propio calendario, estados de ánimo y análisis en privado.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            {user && user.emailVerified ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#1F242D]/12 bg-[#FCFAF9] text-xs font-medium text-[#1F242D] hover:bg-[#FDF2F4] transition-colors whitespace-nowrap"
              >
                Mi cuenta
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignInGoogle}
                disabled={authBusy}
                className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#3B9679] text-white text-xs font-medium hover:bg-[#317F66] transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {authBusy ? 'Conectando...' : 'Iniciar con Google'}
              </button>
            )}
          </div>
        </section>

        {authError && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FDF2F4] border border-[#F3BCC8] px-4 py-2.5 text-xs text-[#7D2940]"
          >
            {authError}
          </div>
        )}

        {/* Daily Writing Reminder Banner */}
        {showReminderBanner && (
          <div
            role="region"
            aria-label="Recordatorio diario"
            className="rounded-2xl bg-[#EFF9F4] border border-[#CDE9DC] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D6EFE3] text-[#1F5E4B] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-[#1F242D]">
                  Recordatorio diario · ¿Cómo te sientes hoy?
                </p>
                <p className="text-xs text-[#1F5E4B]">
                  Anota tus palabras de estado de ánimo y cualquier molestia física para mejorar tus predicciones.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleJumpToTodayCheckIn}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#3B9679] text-white text-xs font-medium hover:bg-[#317F66] transition-colors whitespace-nowrap"
              >
                Escribir cómo me siento
              </button>
            </div>
          </div>
        )}

        {/* Active View */}
        {activeTab === 'calendar' && (
          <div className="space-y-4 sm:space-y-6">
            {/* Editorial summary intro */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#57606F]">
                  <span className="tabular-nums">Día {todayStatus.cycleDay} de {settings.cycleLengthDays}</span>
                  <span aria-hidden="true">·</span>
                  <span>{PHASE_LABELS[todayStatus.phase]}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-medium text-[#1F242D] mt-1 text-balance">
                  Tu ritmo mensual en calma y claridad
                </h1>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
              <div className="lg:col-span-7">
                <CycleCalendar
                  year={viewYear}
                  monthZeroIndexed={viewMonth}
                  selectedDate={selectedDate}
                  todayISO={todayISO}
                  settings={settings}
                  logsMap={logsMap}
                  onPrevMonth={handlePrevMonth}
                  onNextMonth={handleNextMonth}
                  onSelectDate={setSelectedDate}
                />
              </div>
              <div className="lg:col-span-5">
                <DailyCheckInPanel
                  selectedDate={selectedDate}
                  settings={settings}
                  logsMap={logsMap}
                  onSaveLog={handleSaveLog}
                  focusJournalSignal={focusJournalSignal}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'analysis' && (
          <AnalysisView
            todayISO={todayISO}
            settings={settings}
            logsMap={logsMap}
            reports={reports}
            isGenerating={isAnalyzing}
            errorMessage={analysisError}
            onGenerateReport={handleGenerateAiReport}
          />
        )}

        {activeTab === 'chat' && (
          <HealthChatView
            messages={chatMessages}
            isSending={isChatSending}
            errorMessage={chatError}
            onSendMessage={handleSendChat}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            user={user}
            authBusy={authBusy}
            authError={authError}
            onSaveSettings={handleSaveSettings}
            onSignInGoogle={handleSignInGoogle}
            onSignOut={handleSignOut}
            onTriggerReminderPreview={() => {
              setForcedReminderVisible(true);
              setActiveTab('calendar');
            }}
            onSyncLocalToCloud={handleSyncLocalToCloud}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (under 15% combined sticky height cap) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 min-h-16 pb-[env(safe-area-inset-bottom)] bg-white/94 backdrop-blur-md border-t border-[#1F242D]/10 grid grid-cols-4 items-center px-2"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors ${
                active ? 'text-[#8F354D]' : 'text-[#57606F]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <CycleTrackerApp />
    </AppErrorBoundary>
  );
}
