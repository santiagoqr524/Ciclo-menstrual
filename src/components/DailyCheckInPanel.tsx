import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type {
  CycleSettings,
  DailyLog,
  FlowIntensity,
  MoodWord,
  SymptomName,
} from '../types/cycle';
import {
  ENERGY_OPTIONS,
  FLOW_OPTIONS,
  MOOD_WORDS_CATALOG,
  PHASE_LABELS,
  SYMPTOMS_CATALOG,
  computeMoodScoreFromWords,
  predictCycleForDate,
} from '../utils/cycleMath';

interface DailyCheckInPanelProps {
  selectedDate: string;
  settings: CycleSettings;
  logsMap: Record<string, DailyLog>;
  onSaveLog: (log: DailyLog) => Promise<void> | void;
  focusJournalSignal?: number;
}

const MONTHS_FULL = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function formatLongSpanishDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} de ${MONTHS_FULL[(m || 1) - 1] ?? ''} de ${y}`;
}

export function DailyCheckInPanel({
  selectedDate,
  settings,
  logsMap,
  onSaveLog,
  focusJournalSignal = 0,
}: DailyCheckInPanelProps) {
  const existingLog = logsMap[selectedDate];
  const cycleStatus = predictCycleForDate(selectedDate, settings, logsMap);

  const [flow, setFlow] = useState<FlowIntensity>(existingLog?.flow ?? 'none');
  const [moodWords, setMoodWords] = useState<MoodWord[]>(existingLog?.moodWords ?? []);
  const [energyLevel, setEnergyLevel] = useState<number>(existingLog?.energyLevel ?? 3);
  const [symptoms, setSymptoms] = useState<SymptomName[]>(existingLog?.symptoms ?? []);
  const [painLevel, setPainLevel] = useState<number>(existingLog?.painLevel ?? 0);
  const [note, setNote] = useState<string>(existingLog?.note ?? '');
  const [savedNotice, setSavedNotice] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const log = logsMap[selectedDate];
    setFlow(log?.flow ?? 'none');
    setMoodWords(log?.moodWords ?? []);
    setEnergyLevel(log?.energyLevel ?? 3);
    setSymptoms(log?.symptoms ?? []);
    setPainLevel(log?.painLevel ?? 0);
    setNote(log?.note ?? '');
    setSavedNotice(false);
  }, [selectedDate, logsMap]);

  useEffect(() => {
    if (focusJournalSignal > 0) {
      const textarea = document.getElementById('daily-note-input');
      textarea?.focus();
    }
  }, [focusJournalSignal]);

  const toggleMoodWord = (word: MoodWord) => {
    setSavedNotice(false);
    setMoodWords((prev) => {
      if (prev.includes(word)) {
        return prev.filter((item) => item !== word);
      }
      if (prev.length >= 5) {
        return [...prev.slice(1), word];
      }
      return [...prev, word];
    });
  };

  const toggleSymptom = (name: SymptomName) => {
    setSavedNotice(false);
    setSymptoms((prev) => {
      if (prev.includes(name)) {
        return prev.filter((item) => item !== name);
      }
      if (prev.length >= 8) {
        return prev;
      }
      return [...prev, name];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSaveLog({
        date: selectedDate,
        flow,
        moodWords,
        moodScore: computeMoodScoreFromWords(moodWords),
        energyLevel,
        symptoms,
        painLevel,
        note: note.trim().slice(0, 600),
      });
      setSavedNotice(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-label="Registro diario de periodo, palabras de ánimo y síntomas"
      className="rounded-3xl bg-white border border-[#1F242D]/8 p-4 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
    >
      <div className="mb-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#57606F]">
          <span className="tabular-nums font-medium text-[#8F354D]">
            Día {cycleStatus.cycleDay} del ciclo
          </span>
          <span aria-hidden="true">·</span>
          <span>{PHASE_LABELS[cycleStatus.phase]}</span>
        </div>
        <h2 className="text-xl font-medium text-[#1F242D] mt-1">
          {formatLongSpanishDate(selectedDate)}
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Flow selector */}
        <div>
          <p className="text-sm font-medium text-[#1F242D] mb-2">Flujo menstrual</p>
          <div className="flex flex-wrap gap-2">
            {FLOW_OPTIONS.map((opt) => {
              const active = flow === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setFlow(opt.value);
                    setSavedNotice(false);
                  }}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D66883] ${
                    active
                      ? 'bg-[#F9D8DF] text-[#7D2940] border border-[#D66883]'
                      : 'bg-[#FCFAF9] text-[#57606F] border border-[#1F242D]/10 hover:bg-[#FDF2F4]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Word-based Mood selector (explicitly no emojis or faces) */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <p className="text-sm font-medium text-[#1F242D]">
              Estado de ánimo en palabras
            </p>
            <span className="text-xs text-[#57606F] tabular-nums">
              {moodWords.length}/5 seleccionadas
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {MOOD_WORDS_CATALOG.map((item) => {
              const active = moodWords.includes(item.word);
              return (
                <button
                  key={item.word}
                  type="button"
                  onClick={() => toggleMoodWord(item.word)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-center whitespace-nowrap truncate transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8878AC] ${
                    active
                      ? 'bg-[#ECE7F4] text-[#433563] border border-[#8878AC]'
                      : 'bg-[#FCFAF9] text-[#4B5563] border border-[#1F242D]/10 hover:bg-[#F5F2F9]'
                  }`}
                >
                  {item.word}
                </button>
              );
            })}
          </div>
        </div>

        {/* Energy selector (word-based, no emojis) */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <p className="text-sm font-medium text-[#1F242D]">Nivel de energía</p>
            <span className="text-xs text-[#9A581B] font-medium">
              {ENERGY_OPTIONS.find((opt) => opt.level === energyLevel)?.label ?? 'Estable'}
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {ENERGY_OPTIONS.map((opt) => {
              const active = energyLevel === opt.level;
              return (
                <button
                  key={opt.level}
                  type="button"
                  onClick={() => {
                    setEnergyLevel(opt.level);
                    setSavedNotice(false);
                  }}
                  aria-pressed={active}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-medium text-center whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D48A45] ${
                    active
                      ? 'bg-[#FDF4EA] text-[#7A4716] border border-[#D48A45]'
                      : 'bg-[#FCFAF9] text-[#4B5563] border border-[#1F242D]/10 hover:bg-[#FDF6EE]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Symptoms multi-select */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <p className="text-sm font-medium text-[#1F242D]">Síntomas y dolores</p>
            <span className="text-xs text-[#57606F] tabular-nums">
              {symptoms.length}/8 activos
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SYMPTOMS_CATALOG.map((sym) => {
              const active = symptoms.includes(sym.name);
              return (
                <button
                  key={sym.name}
                  type="button"
                  onClick={() => toggleSymptom(sym.name)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B9679] ${
                    active
                      ? 'bg-[#D6EFE3] text-[#1A5342] border border-[#3B9679]'
                      : 'bg-[#FCFAF9] text-[#57606F] border border-[#1F242D]/10 hover:bg-[#EFF9F4]'
                  }`}
                >
                  {sym.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pain intensity 0-5 */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <p className="text-sm font-medium text-[#1F242D]">Intensidad de dolor o molestia</p>
            <span className="text-xs text-[#1F5E4B] tabular-nums font-medium">
              Nivel {painLevel} / 5
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {[0, 1, 2, 3, 4, 5].map((lvl) => {
              const active = painLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setPainLevel(lvl);
                    setSavedNotice(false);
                  }}
                  aria-label={`Nivel de dolor ${lvl}`}
                  aria-pressed={active}
                  className={`min-h-[44px] rounded-xl text-sm font-mono tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B9679] ${
                    active
                      ? 'bg-[#3B9679] text-white font-medium'
                      : 'bg-[#EFF9F4] text-[#1F5E4B] hover:bg-[#D6EFE3]'
                  }`}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </div>

        {/* Written journal note */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <label htmlFor="daily-note-input" className="text-sm font-medium text-[#1F242D]">
              Cómo me siento hoy (diario)
            </label>
            <span className="text-xs text-[#6B7280] tabular-nums">{note.length}/600</span>
          </div>
          <textarea
            id="daily-note-input"
            rows={3}
            maxLength={600}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setSavedNotice(false);
            }}
            placeholder="Describe con tus palabras tu energía, descanso o sensaciones físicas de hoy..."
            className="w-full rounded-2xl border border-[#1F242D]/12 bg-[#FCFAF9] px-4 py-3 text-sm text-[#1F242D] placeholder:text-[#8A92A0] focus:bg-white focus:border-[#D66883] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#1F242D] text-white text-sm font-medium hover:bg-[#313845] active:scale-[0.99] transition-all disabled:opacity-60 flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F242D]"
          >
            {savedNotice ? (
              <>
                <Check className="w-4 h-4 text-[#8FD0B5]" />
                <span>Registro guardado</span>
              </>
            ) : (
              <span>{isSaving ? 'Guardando...' : 'Guardar registro del día'}</span>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
