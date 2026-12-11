import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AiClinicalReport,
  CycleSettings,
  DailyLog,
  MoodWord,
  SymptomName,
} from '../types/cycle';
import { DEFAULT_CYCLE_SETTINGS, INITIAL_DEMO_LOGS } from '../utils/seedData';
import { computeMoodScoreFromWords } from '../utils/cycleMath';

const LOCAL_SETTINGS_KEY = 'lumina_ciclo_settings_v1';
const LOCAL_LOGS_KEY = 'lumina_ciclo_logs_v1';
const LOCAL_REPORTS_KEY = 'lumina_ciclo_reports_v1';

const ALLOWED_MOOD_WORDS = new Set<MoodWord>([
  'Serena',
  'Energética',
  'Concentrada',
  'Optimista',
  'Equilibrada',
  'Sensible',
  'Melancólica',
  'Triste',
  'Irritada',
  'Enojada',
  'Ansiosa',
  'Cansada',
  'Vulnerable',
  'Motivada',
]);

const ALLOWED_SYMPTOMS = new Set<SymptomName>([
  'Cólicos',
  'Dolor lumbar',
  'Migraña',
  'Fatiga',
  'Hinchazón',
  'Sensibilidad mamaria',
  'Náuseas',
  'Insomnio',
  'Tensión muscular',
  'Acné hormonal',
]);

export function sanitizeSettings(input: CycleSettings): CycleSettings {
  const cycleLengthDays = Math.max(20, Math.min(45, Math.round(input.cycleLengthDays || 28)));
  const periodLengthDays = Math.max(2, Math.min(10, Math.round(input.periodLengthDays || 5)));
  const lastPeriodStart = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.lastPeriodStart)
    ? input.lastPeriodStart
    : DEFAULT_CYCLE_SETTINGS.lastPeriodStart;
  const reminderTime = /^[0-2][0-9]:[0-5][0-9]$/.test(input.reminderTime)
    ? input.reminderTime
    : '20:00';

  return {
    cycleLengthDays,
    periodLengthDays,
    lastPeriodStart,
    reminderEnabled: Boolean(input.reminderEnabled),
    reminderTime,
  };
}

export function sanitizeDailyLog(input: DailyLog): DailyLog {
  const moodWords = input.moodWords.filter((w) => ALLOWED_MOOD_WORDS.has(w)).slice(0, 5);
  const symptoms = input.symptoms.filter((s) => ALLOWED_SYMPTOMS.has(s)).slice(0, 8);
  const painLevel = Math.max(0, Math.min(5, Math.round(input.painLevel)));
  const energyLevel =
    typeof input.energyLevel === 'number' && !Number.isNaN(input.energyLevel)
      ? Math.max(1, Math.min(5, Math.round(input.energyLevel)))
      : 3;
  const moodScore = computeMoodScoreFromWords(moodWords);
  const note = (input.note ?? '').slice(0, 600);

  return {
    date: input.date,
    flow: input.flow,
    moodWords,
    moodScore,
    energyLevel,
    symptoms,
    painLevel,
    note,
  };
}

export function loadLocalState(): {
  settings: CycleSettings;
  logs: Record<string, DailyLog>;
  reports: AiClinicalReport[];
} {
  try {
    const rawSettings = localStorage.getItem(LOCAL_SETTINGS_KEY);
    const rawLogs = localStorage.getItem(LOCAL_LOGS_KEY);
    const rawReports = localStorage.getItem(LOCAL_REPORTS_KEY);

    const settings = rawSettings
      ? sanitizeSettings(JSON.parse(rawSettings) as CycleSettings)
      : DEFAULT_CYCLE_SETTINGS;

    const logs = rawLogs
      ? (JSON.parse(rawLogs) as Record<string, DailyLog>)
      : INITIAL_DEMO_LOGS;

    if (!rawLogs) {
      localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(INITIAL_DEMO_LOGS));
    }
    if (!rawSettings) {
      localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(DEFAULT_CYCLE_SETTINGS));
    }

    const reports = rawReports ? (JSON.parse(rawReports) as AiClinicalReport[]) : [];

    return { settings, logs, reports };
  } catch {
    return {
      settings: DEFAULT_CYCLE_SETTINGS,
      logs: INITIAL_DEMO_LOGS,
      reports: [],
    };
  }
}

export function saveLocalSettings(settings: CycleSettings): void {
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveLocalLogs(logs: Record<string, DailyLog>): void {
  try {
    localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(logs));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveLocalReports(reports: AiClinicalReport[]): void {
  try {
    localStorage.setItem(LOCAL_REPORTS_KEY, JSON.stringify(reports.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function ensureFirestoreUserProfile(
  uid: string,
  initialSettings: CycleSettings
): Promise<CycleSettings> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return sanitizeSettings({
        cycleLengthDays: Number(data.cycleLengthDays ?? 28),
        periodLengthDays: Number(data.periodLengthDays ?? 5),
        lastPeriodStart: String(data.lastPeriodStart ?? DEFAULT_CYCLE_SETTINGS.lastPeriodStart),
        reminderEnabled: Boolean(data.reminderEnabled ?? true),
        reminderTime: String(data.reminderTime ?? '20:00'),
      });
    }

    const clean = sanitizeSettings(initialSettings);
    await setDoc(ref, {
      userId: uid,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveFirestoreUserSettings(
  uid: string,
  settings: CycleSettings
): Promise<CycleSettings> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const clean = sanitizeSettings(settings);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchFirestoreLogs(uid: string): Promise<Record<string, DailyLog>> {
  const path = `users/${uid}/dailyLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'dailyLogs'),
      where('userId', '==', uid),
      orderBy('date', 'desc'),
      limit(120)
    );
    const snap = await getDocs(q);
    const logsMap: Record<string, DailyLog> = {};
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      logsMap[String(d.date)] = sanitizeDailyLog({
        date: String(d.date),
        flow: (d.flow as DailyLog['flow']) ?? 'none',
        moodWords: Array.isArray(d.moodWords) ? (d.moodWords as MoodWord[]) : [],
        moodScore: Number(d.moodScore ?? 3),
        energyLevel: typeof d.energyLevel === 'number' ? d.energyLevel : undefined,
        symptoms: Array.isArray(d.symptoms) ? (d.symptoms as SymptomName[]) : [],
        painLevel: Number(d.painLevel ?? 0),
        note: String(d.note ?? ''),
      });
    });
    return logsMap;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreDailyLog(uid: string, log: DailyLog): Promise<DailyLog> {
  const clean = sanitizeDailyLog(log);
  const path = `users/${uid}/dailyLogs/${clean.date}`;
  const ref = doc(db, 'users', uid, 'dailyLogs', clean.date);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        userId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        flow: clean.flow,
        moodWords: clean.moodWords,
        moodScore: clean.moodScore,
        energyLevel: clean.energyLevel,
        symptoms: clean.symptoms,
        painLevel: clean.painLevel,
        note: clean.note,
        updatedAt: serverTimestamp(),
      });
    }
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchFirestoreAiReports(uid: string): Promise<AiClinicalReport[]> {
  const path = `users/${uid}/aiReports`;
  try {
    const q = query(
      collection(db, 'users', uid, 'aiReports'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(10)
    );
    const snap = await getDocs(q);
    const items: AiClinicalReport[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const rawSources = Array.isArray(d.sources) ? (d.sources as string[]) : [];
      items.push({
        id: docSnap.id,
        monthKey: String(d.monthKey ?? ''),
        summaryText: String(d.summaryText ?? ''),
        sources: rawSources.map((url) => ({ title: url, url })),
        createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
      });
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreAiReport(
  uid: string,
  report: AiClinicalReport
): Promise<AiClinicalReport> {
  const cleanId = `rep_${Date.now()}`;
  const path = `users/${uid}/aiReports/${cleanId}`;
  const ref = doc(db, 'users', uid, 'aiReports', cleanId);
  const urlList = report.sources.map((s) => s.url.slice(0, 500)).slice(0, 10);
  const cleanSummary = report.summaryText.slice(0, 8000);

  try {
    await setDoc(ref, {
      userId: uid,
      monthKey: report.monthKey.slice(0, 7),
      summaryText: cleanSummary,
      sources: urlList,
      createdAt: serverTimestamp(),
    });
    return {
      ...report,
      id: cleanId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
