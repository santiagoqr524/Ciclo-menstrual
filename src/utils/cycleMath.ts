import type {
  CyclePhase,
  CycleSettings,
  DailyLog,
  FlowIntensity,
  MoodWord,
  SymptomName,
} from '../types/cycle';

export interface MoodWordMeta {
  word: MoodWord;
  valenceScore: number; // 1 to 5 (legacy compatibility)
  bipolarScore: number; // -5 (negativo inferior) to +5 (positivo superior)
  group: 'armonia' | 'energia' | 'introspeccion';
}

export const MOOD_WORDS_CATALOG: MoodWordMeta[] = [
  { word: 'Serena', valenceScore: 5, bipolarScore: 4, group: 'armonia' },
  { word: 'Equilibrada', valenceScore: 5, bipolarScore: 4, group: 'armonia' },
  { word: 'Optimista', valenceScore: 5, bipolarScore: 5, group: 'energia' },
  { word: 'Energética', valenceScore: 4, bipolarScore: 4, group: 'energia' },
  { word: 'Motivada', valenceScore: 4, bipolarScore: 5, group: 'energia' },
  { word: 'Concentrada', valenceScore: 4, bipolarScore: 3, group: 'armonia' },
  { word: 'Sensible', valenceScore: 3, bipolarScore: -1, group: 'introspeccion' },
  { word: 'Vulnerable', valenceScore: 2, bipolarScore: -2, group: 'introspeccion' },
  { word: 'Cansada', valenceScore: 2, bipolarScore: -3, group: 'introspeccion' },
  { word: 'Melancólica', valenceScore: 2, bipolarScore: -3, group: 'introspeccion' },
  { word: 'Triste', valenceScore: 1, bipolarScore: -4, group: 'introspeccion' },
  { word: 'Ansiosa', valenceScore: 1, bipolarScore: -4, group: 'introspeccion' },
  { word: 'Irritada', valenceScore: 1, bipolarScore: -4, group: 'introspeccion' },
  { word: 'Enojada', valenceScore: 1, bipolarScore: -5, group: 'introspeccion' },
];

export const ENERGY_OPTIONS: { level: number; label: string; bipolarScore: number }[] = [
  { level: 1, label: 'Agotada', bipolarScore: -4 },
  { level: 2, label: 'Baja', bipolarScore: -2 },
  { level: 3, label: 'Estable', bipolarScore: 1 },
  { level: 4, label: 'Alta', bipolarScore: 3 },
  { level: 5, label: 'Plena', bipolarScore: 5 },
];

export const SYMPTOMS_CATALOG: { name: SymptomName; category: 'dolor' | 'fisico' }[] = [
  { name: 'Cólicos', category: 'dolor' },
  { name: 'Dolor lumbar', category: 'dolor' },
  { name: 'Migraña', category: 'dolor' },
  { name: 'Tensión muscular', category: 'dolor' },
  { name: 'Sensibilidad mamaria', category: 'dolor' },
  { name: 'Fatiga', category: 'fisico' },
  { name: 'Hinchazón', category: 'fisico' },
  { name: 'Náuseas', category: 'fisico' },
  { name: 'Insomnio', category: 'fisico' },
  { name: 'Acné hormonal', category: 'fisico' },
];

export const FLOW_OPTIONS: { value: FlowIntensity; label: string; score: number }[] = [
  { value: 'none', label: 'Sin sangrado', score: 0 },
  { value: 'spotting', label: 'Manchado', score: 1 },
  { value: 'light', label: 'Ligero', score: 2 },
  { value: 'medium', label: 'Medio', score: 4 },
  { value: 'heavy', label: 'Abundante', score: 5 },
];

export const PHASE_LABELS: Record<CyclePhase, string> = {
  menstrual: 'Fase menstrual',
  follicular: 'Fase folicular',
  ovulation: 'Ventana ovulatoria',
  luteal: 'Fase lútea',
};

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatISODate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalTodayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, days: number): string {
  const dt = parseISODate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatISODate(dt);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO).getTime();
  const b = parseISODate(toISO).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function computeMoodScoreFromWords(words: MoodWord[]): number {
  if (words.length === 0) return 3;
  const total = words.reduce((acc, w) => {
    const found = MOOD_WORDS_CATALOG.find((m) => m.word === w);
    return acc + (found ? found.valenceScore : 3);
  }, 0);
  const avg = Math.round(total / words.length);
  return Math.max(1, Math.min(5, avg));
}

export function computeBipolarMoodScore(words: MoodWord[]): number | null {
  if (words.length === 0) return null;
  const total = words.reduce((acc, w) => {
    const found = MOOD_WORDS_CATALOG.find((m) => m.word === w);
    return acc + (found ? found.bipolarScore : 0);
  }, 0);
  const avg = Number((total / words.length).toFixed(1));
  return Math.max(-5, Math.min(5, avg));
}

export function inferEnergyLevel(log: DailyLog): number {
  if (typeof log.energyLevel === 'number' && log.energyLevel >= 1 && log.energyLevel <= 5) {
    return Math.round(log.energyLevel);
  }
  if (log.moodWords.includes('Energética') || log.moodWords.includes('Motivada')) {
    return 4;
  }
  if (log.symptoms.includes('Fatiga') || log.moodWords.includes('Cansada') || log.painLevel >= 4) {
    return 2;
  }
  return 3;
}

export function energyLevelToBipolar(level: number): number {
  const found = ENERGY_OPTIONS.find((o) => o.level === Math.round(level));
  return found ? found.bipolarScore : 1;
}

export function energyLevelToLabel(level: number): string {
  const found = ENERGY_OPTIONS.find((o) => o.level === Math.round(level));
  return found ? found.label : 'Estable';
}

export function computeSymptomsBipolarScore(log: DailyLog): number {
  if (log.painLevel > 0) {
    return -Math.min(5, Math.max(1, log.painLevel));
  }
  if (log.symptoms.length > 0) {
    return -Math.min(3, Math.ceil(log.symptoms.length / 2));
  }
  return 0;
}

export function flowToScore(flow: FlowIntensity): number {
  const found = FLOW_OPTIONS.find((f) => f.value === flow);
  return found ? found.score : 0;
}

/**
 * Infers the most recent actual menstrual cycle start date from logged bleeding days,
 * falling back to settings.lastPeriodStart when no recent bleeding episode is logged.
 */
export function inferLatestPeriodStart(
  settings: CycleSettings,
  logsMap: Record<string, DailyLog>,
  upToISO?: string
): string {
  const activeDates = Object.values(logsMap)
    .filter((l) => l.flow === 'light' || l.flow === 'medium' || l.flow === 'heavy')
    .filter((l) => (!upToISO ? true : l.date <= upToISO))
    .map((l) => l.date)
    .sort();

  if (activeDates.length === 0) {
    return settings.lastPeriodStart;
  }

  const episodeStarts: string[] = [activeDates[0]];
  for (let i = 1; i < activeDates.length; i++) {
    const gap = diffDaysISO(activeDates[i - 1], activeDates[i]);
    if (gap > 3) {
      episodeStarts.push(activeDates[i]);
    }
  }

  const latestLoggedStart = episodeStarts[episodeStarts.length - 1];
  return latestLoggedStart > settings.lastPeriodStart
    ? latestLoggedStart
    : settings.lastPeriodStart;
}

export interface DayCycleStatus {
  date: string;
  cycleDay: number;
  phase: CyclePhase;
  isLoggedPeriod: boolean;
  isPredictedPeriod: boolean;
  isOvulationDay: boolean;
  isFertileWindow: boolean;
}

export function predictCycleForDate(
  dateISO: string,
  settings: CycleSettings,
  logsMap: Record<string, DailyLog>
): DayCycleStatus {
  const anchorStart = inferLatestPeriodStart(settings, logsMap);
  const cycleLen = Math.max(20, Math.min(45, settings.cycleLengthDays));
  const periodLen = Math.max(2, Math.min(10, settings.periodLengthDays));

  const delta = diffDaysISO(anchorStart, dateISO);
  const modDay = ((delta % cycleLen) + cycleLen) % cycleLen; // 0-indexed
  const cycleDay = modDay + 1; // 1..cycleLen

  const ovulationCycleDay = Math.max(8, cycleLen - 14);
  const fertileStart = Math.max(1, ovulationCycleDay - 4);
  const fertileEnd = Math.min(cycleLen, ovulationCycleDay + 1);

  const log = logsMap[dateISO];
  const isLoggedPeriod = Boolean(
    log && (log.flow === 'light' || log.flow === 'medium' || log.flow === 'heavy' || log.flow === 'spotting')
  );

  const inPredictedPeriodWindow = cycleDay <= periodLen && delta >= cycleLen;
  const isPredictedPeriod = inPredictedPeriodWindow && !isLoggedPeriod;
  const isOvulationDay = cycleDay === ovulationCycleDay;
  const isFertileWindow = cycleDay >= fertileStart && cycleDay <= fertileEnd;

  let phase: CyclePhase = 'follicular';
  if (isLoggedPeriod || cycleDay <= periodLen) {
    phase = 'menstrual';
  } else if (cycleDay >= fertileStart && cycleDay <= fertileEnd) {
    phase = 'ovulation';
  } else if (cycleDay > fertileEnd) {
    phase = 'luteal';
  }

  return {
    date: dateISO,
    cycleDay,
    phase,
    isLoggedPeriod,
    isPredictedPeriod,
    isOvulationDay,
    isFertileWindow,
  };
}

export interface CyclePredictionWindow {
  cycleIndex: number;
  periodStart: string;
  periodEnd: string;
  ovulationDate: string;
  fertileStart: string;
  fertileEnd: string;
}

export function getUpcomingPredictions(
  settings: CycleSettings,
  logsMap: Record<string, DailyLog>,
  referenceTodayISO: string,
  count: number = 3
): CyclePredictionWindow[] {
  const anchorStart = inferLatestPeriodStart(settings, logsMap);
  const cycleLen = Math.max(20, Math.min(45, settings.cycleLengthDays));
  const periodLen = Math.max(2, Math.min(10, settings.periodLengthDays));
  const ovulationOffset = Math.max(7, cycleLen - 15);

  let nextStart = anchorStart;
  while (nextStart <= referenceTodayISO) {
    nextStart = addDaysISO(nextStart, cycleLen);
  }

  const windows: CyclePredictionWindow[] = [];
  for (let i = 0; i < count; i++) {
    const start = addDaysISO(nextStart, i * cycleLen);
    windows.push({
      cycleIndex: i + 1,
      periodStart: start,
      periodEnd: addDaysISO(start, periodLen - 1),
      ovulationDate: addDaysISO(start, ovulationOffset),
      fertileStart: addDaysISO(start, Math.max(1, ovulationOffset - 4)),
      fertileEnd: addDaysISO(start, ovulationOffset + 1),
    });
  }
  return windows;
}

export function getMonthCalendarDays(year: number, monthZeroIndexed: number): {
  dateISO: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}[] {
  const firstDay = new Date(Date.UTC(year, monthZeroIndexed, 1));
  // Monday = 0, Sunday = 6
  const startOffset = (firstDay.getUTCDay() + 6) % 7;
  const gridStart = new Date(firstDay);
  gridStart.setUTCDate(firstDay.getUTCDate() - startOffset);

  const cells: { dateISO: string; dayNumber: number; inCurrentMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart);
    cellDate.setUTCDate(gridStart.getUTCDate() + i);
    cells.push({
      dateISO: formatISODate(cellDate),
      dayNumber: cellDate.getUTCDate(),
      inCurrentMonth: cellDate.getUTCMonth() === monthZeroIndexed,
    });
  }
  return cells;
}

export interface ComparativeDayPoint {
  date: string;
  dayLabel: string;
  cycleDay: number;
  phase: CyclePhase;
  periodIntensity: number; // 0..5
  cycleIntensity: number; // 0..5 (flujo registrado o estimado)
  moodScore: number; // 0..5 (0 if unlogged)
  moodBipolar: number | null; // -5..+5 (positivos arriba, negativos abajo)
  energyLevel: number | null; // 1..5
  energyBipolar: number | null; // -5..+5 (Agotada/Baja abajo, Estable/Alta/Plena arriba)
  painLevel: number; // 0..5
  symptomsBipolar: number | null; // -5..0 (aspectos negativos abajo)
  hasLog: boolean;
  isPredictedPeriod: boolean;
  isOvulationDay: boolean;
  moodWords: MoodWord[];
  symptoms: SymptomName[];
}

export function buildComparativeSeries(
  logsMap: Record<string, DailyLog>,
  settings: CycleSettings,
  endDateISO: string,
  daysCount: number = 28
): ComparativeDayPoint[] {
  const startISO = addDaysISO(endDateISO, -(daysCount - 1));
  const points: ComparativeDayPoint[] = [];

  for (let i = 0; i < daysCount; i++) {
    const dateISO = addDaysISO(startISO, i);
    const log = logsMap[dateISO];
    const status = predictCycleForDate(dateISO, settings, logsMap);
    const [, m, d] = dateISO.split('-');
    const cycleIntensity = log ? flowToScore(log.flow) : status.isPredictedPeriod ? 2 : 0;
    const energyLvl = log ? inferEnergyLevel(log) : null;

    points.push({
      date: dateISO,
      dayLabel: `${d}/${m}`,
      cycleDay: status.cycleDay,
      phase: status.phase,
      periodIntensity: cycleIntensity,
      cycleIntensity,
      moodScore: log ? log.moodScore : 0,
      moodBipolar: log ? computeBipolarMoodScore(log.moodWords) : null,
      energyLevel: energyLvl,
      energyBipolar: energyLvl !== null ? energyLevelToBipolar(energyLvl) : null,
      painLevel: log ? log.painLevel : 0,
      symptomsBipolar: log ? computeSymptomsBipolarScore(log) : null,
      hasLog: Boolean(log),
      isPredictedPeriod: status.isPredictedPeriod,
      isOvulationDay: status.isOvulationDay,
      moodWords: log ? log.moodWords : [],
      symptoms: log ? log.symptoms : [],
    });
  }

  return points;
}

export interface MonthlyTrendsSummary {
  monthKey: string;
  loggedDaysCount: number;
  periodDaysCount: number;
  avgMoodScore: number | null;
  avgMoodBipolar: number | null;
  avgEnergyLevel: number | null;
  avgEnergyBipolar: number | null;
  avgPainLevel: number | null;
  topMoodWords: { word: MoodWord; count: number; bipolarScore: number }[];
  topSymptoms: { name: SymptomName; count: number }[];
  phaseAverages: {
    phase: CyclePhase;
    label: string;
    days: number;
    avgMood: number | null;
    avgMoodBipolar: number | null;
    avgEnergyBipolar: number | null;
    avgPain: number | null;
    avgSymptomsBipolar: number | null;
  }[];
}

export function summarizeMonthlyTrends(
  logsMap: Record<string, DailyLog>,
  settings: CycleSettings,
  monthKey: string
): MonthlyTrendsSummary {
  const monthLogs = Object.values(logsMap)
    .filter((l) => l.date.startsWith(monthKey))
    .sort((a, b) => a.date.localeCompare(b.date));

  const moodCounts = new Map<MoodWord, number>();
  const symptomCounts = new Map<SymptomName, number>();
  const phaseBuckets: Record<
    CyclePhase,
    {
      moods: number[];
      moodsBipolar: number[];
      energiesBipolar: number[];
      pains: number[];
      symptomsBipolar: number[];
      days: number;
    }
  > = {
    menstrual: { moods: [], moodsBipolar: [], energiesBipolar: [], pains: [], symptomsBipolar: [], days: 0 },
    follicular: { moods: [], moodsBipolar: [], energiesBipolar: [], pains: [], symptomsBipolar: [], days: 0 },
    ovulation: { moods: [], moodsBipolar: [], energiesBipolar: [], pains: [], symptomsBipolar: [], days: 0 },
    luteal: { moods: [], moodsBipolar: [], energiesBipolar: [], pains: [], symptomsBipolar: [], days: 0 },
  };

  let periodDaysCount = 0;
  let moodSum = 0;
  let moodBipolarSum = 0;
  let moodBipolarCount = 0;
  let energySum = 0;
  let energyBipolarSum = 0;
  let painSum = 0;

  for (const log of monthLogs) {
    if (log.flow !== 'none') periodDaysCount++;
    moodSum += log.moodScore;
    painSum += log.painLevel;

    const mBipolar = computeBipolarMoodScore(log.moodWords);
    if (mBipolar !== null) {
      moodBipolarSum += mBipolar;
      moodBipolarCount += 1;
    }
    const eLvl = inferEnergyLevel(log);
    const eBipolar = energyLevelToBipolar(eLvl);
    energySum += eLvl;
    energyBipolarSum += eBipolar;

    const sBipolar = computeSymptomsBipolarScore(log);

    for (const w of log.moodWords) {
      moodCounts.set(w, (moodCounts.get(w) ?? 0) + 1);
    }
    for (const s of log.symptoms) {
      symptomCounts.set(s, (symptomCounts.get(s) ?? 0) + 1);
    }

    const cycleStatus = predictCycleForDate(log.date, settings, logsMap);
    const bucket = phaseBuckets[cycleStatus.phase];
    bucket.days += 1;
    bucket.moods.push(log.moodScore);
    if (mBipolar !== null) bucket.moodsBipolar.push(mBipolar);
    bucket.energiesBipolar.push(eBipolar);
    bucket.pains.push(log.painLevel);
    bucket.symptomsBipolar.push(sBipolar);
  }

  const topMoodWords = Array.from(moodCounts.entries())
    .map(([word, count]) => {
      const meta = MOOD_WORDS_CATALOG.find((m) => m.word === word);
      return { word, count, bipolarScore: meta ? meta.bipolarScore : 0 };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const topSymptoms = Array.from(symptomCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const avgOrNull = (arr: number[]) =>
    arr.length > 0 ? Number((arr.reduce((a, c) => a + c, 0) / arr.length).toFixed(1)) : null;

  const phases: CyclePhase[] = ['menstrual', 'follicular', 'ovulation', 'luteal'];
  const phaseAverages = phases.map((phase) => {
    const b = phaseBuckets[phase];
    return {
      phase,
      label: PHASE_LABELS[phase],
      days: b.days,
      avgMood: avgOrNull(b.moods),
      avgMoodBipolar: avgOrNull(b.moodsBipolar),
      avgEnergyBipolar: avgOrNull(b.energiesBipolar),
      avgPain: avgOrNull(b.pains),
      avgSymptomsBipolar: avgOrNull(b.symptomsBipolar),
    };
  });

  return {
    monthKey,
    loggedDaysCount: monthLogs.length,
    periodDaysCount,
    avgMoodScore: monthLogs.length > 0 ? Number((moodSum / monthLogs.length).toFixed(1)) : null,
    avgMoodBipolar: moodBipolarCount > 0 ? Number((moodBipolarSum / moodBipolarCount).toFixed(1)) : null,
    avgEnergyLevel: monthLogs.length > 0 ? Number((energySum / monthLogs.length).toFixed(1)) : null,
    avgEnergyBipolar: monthLogs.length > 0 ? Number((energyBipolarSum / monthLogs.length).toFixed(1)) : null,
    avgPainLevel: monthLogs.length > 0 ? Number((painSum / monthLogs.length).toFixed(1)) : null,
    topMoodWords,
    topSymptoms,
    phaseAverages,
  };
}

export function summarizeCyclePhaseTrends(
  logsMap: Record<string, DailyLog>,
  settings: CycleSettings,
  endDateISO: string,
  windowDays: number = 30
): MonthlyTrendsSummary['phaseAverages'] {
  const startISO = addDaysISO(endDateISO, -(windowDays - 1));
  const recentLogs = Object.values(logsMap)
    .filter((l) => l.date >= startISO && l.date <= endDateISO)
    .sort((a, b) => a.date.localeCompare(b.date));

  const phaseBuckets: Record<
    CyclePhase,
    {
      moods: number[];
      moodsBipolar: number[];
      energiesBipolar: number[];
      pains: number[];
      symptomsBipolar: number[];
      days: number;
    }
  > = {
    menstrual: { moods: [], moodsBipolar: [], energiesBipolar: [], pains: [], symptomsBipolar: [], days: 0 },
    follicular: { moods: [], moodsBipolar: [], energiesBipolar: [], pains: [], symptomsBipolar: [], days: 0 },
    ovulation: { moods: [], moodsBipolar: [], energiesBipolar: [], pains: [], symptomsBipolar: [], days: 0 },
    luteal: { moods: [], moodsBipolar: [], energiesBipolar: [], pains: [], symptomsBipolar: [], days: 0 },
  };

  for (const log of recentLogs) {
    const cycleStatus = predictCycleForDate(log.date, settings, logsMap);
    const bucket = phaseBuckets[cycleStatus.phase];
    bucket.days += 1;
    bucket.moods.push(log.moodScore);
    const mBipolar = computeBipolarMoodScore(log.moodWords);
    if (mBipolar !== null) bucket.moodsBipolar.push(mBipolar);
    bucket.energiesBipolar.push(energyLevelToBipolar(inferEnergyLevel(log)));
    bucket.pains.push(log.painLevel);
    bucket.symptomsBipolar.push(computeSymptomsBipolarScore(log));
  }

  const avgOrNull = (arr: number[]) =>
    arr.length > 0 ? Number((arr.reduce((a, c) => a + c, 0) / arr.length).toFixed(1)) : null;

  const phases: CyclePhase[] = ['menstrual', 'follicular', 'ovulation', 'luteal'];
  return phases.map((phase) => {
    const b = phaseBuckets[phase];
    return {
      phase,
      label: PHASE_LABELS[phase],
      days: b.days,
      avgMood: avgOrNull(b.moods),
      avgMoodBipolar: avgOrNull(b.moodsBipolar),
      avgEnergyBipolar: avgOrNull(b.energiesBipolar),
      avgPain: avgOrNull(b.pains),
      avgSymptomsBipolar: avgOrNull(b.symptomsBipolar),
    };
  });
}

export function shouldShowDailyReminder(
  settings: CycleSettings,
  logsMap: Record<string, DailyLog>,
  todayISO: string,
  nowMinutesOfDay: number
): boolean {
  if (!settings.reminderEnabled) return false;
  const todayLog = logsMap[todayISO];
  const alreadyLoggedReflection =
    Boolean(todayLog) && (todayLog.moodWords.length > 0 || todayLog.note.trim().length > 0);
  if (alreadyLoggedReflection) return false;

  const [hh, mm] = settings.reminderTime.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return true;
  const scheduledMinutes = hh * 60 + mm;
  return nowMinutesOfDay >= scheduledMinutes;
}
