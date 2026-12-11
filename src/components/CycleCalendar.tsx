import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CycleSettings, DailyLog } from '../types/cycle';
import {
  getMonthCalendarDays,
  getUpcomingPredictions,
  predictCycleForDate,
} from '../utils/cycleMath';

interface CycleCalendarProps {
  year: number;
  monthZeroIndexed: number;
  selectedDate: string;
  todayISO: string;
  settings: CycleSettings;
  logsMap: Record<string, DailyLog>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectDate: (dateISO: string) => void;
}

const WEEKDAYS_ES = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function formatShortSpanishDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const monthName = MONTHS_ES[(m || 1) - 1] ?? '';
  return `${d} ${monthName.slice(0, 3).toLowerCase()} ${y}`;
}

export function CycleCalendar({
  year,
  monthZeroIndexed,
  selectedDate,
  todayISO,
  settings,
  logsMap,
  onPrevMonth,
  onNextMonth,
  onSelectDate,
}: CycleCalendarProps) {
  const cells = getMonthCalendarDays(year, monthZeroIndexed);
  const upcoming = getUpcomingPredictions(settings, logsMap, todayISO, 2);
  const nextCycle = upcoming[0];

  return (
    <section
      aria-label="Calendario menstrual personalizado"
      className="rounded-3xl bg-white border border-[#1F242D]/8 p-4 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
    >
      <div className="flex items-center justify-between gap-4 mb-5">
        <div>
          <p className="text-xs font-medium text-[#57606F]">Calendario y predicciones</p>
          <h2 className="text-xl sm:text-2xl font-medium tracking-tight text-[#1F242D] mt-0.5">
            {MONTHS_ES[monthZeroIndexed]} {year}
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Mes anterior"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#1F242D]/10 text-[#1F242D] hover:bg-[#FDF2F4] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D66883]"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="Mes siguiente"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#1F242D]/10 text-[#1F242D] hover:bg-[#FDF2F4] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D66883]"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Weekday header */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-2 text-center">
        {WEEKDAYS_ES.map((day) => (
          <div
            key={day}
            className="text-xs font-medium text-[#6B7280] py-1"
            aria-hidden="true"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="grid">
        {cells.map((cell) => {
          const status = predictCycleForDate(cell.dateISO, settings, logsMap);
          const log = logsMap[cell.dateISO];
          const isSelected = cell.dateISO === selectedDate;
          const isToday = cell.dateISO === todayISO;
          const hasMoodOrSymptoms = Boolean(
            log && (log.moodWords.length > 0 || log.symptoms.length > 0 || log.note.trim().length > 0)
          );

          let surfaceClasses = 'bg-[#FCFAF9] text-[#1F242D] border border-transparent hover:border-[#1F242D]/15';
          if (status.isLoggedPeriod) {
            surfaceClasses = 'bg-[#FCE4E9] text-[#7D2940] border border-[#F3BCC8]';
          } else if (status.isPredictedPeriod) {
            surfaceClasses = 'bg-[#FDF5F7] text-[#8F354D] border border-dashed border-[#D66883]';
          } else if (status.isOvulationDay) {
            surfaceClasses = 'bg-[#D6EFE3] text-[#1A5342] border border-[#8FD0B5] font-semibold';
          } else if (status.isFertileWindow) {
            surfaceClasses = 'bg-[#EFF9F4] text-[#266752] border border-[#CDE9DC]';
          }

          if (!cell.inCurrentMonth) {
            surfaceClasses += ' opacity-45';
          }

          const stateDescription = [
            cell.dateISO,
            status.isLoggedPeriod
              ? 'periodo registrado'
              : status.isPredictedPeriod
                ? 'periodo estimado'
                : status.isOvulationDay
                  ? 'ovulación estimada'
                  : status.isFertileWindow
                    ? 'ventana fértil'
                    : '',
            hasMoodOrSymptoms ? 'con notas o síntomas' : '',
          ]
            .filter(Boolean)
            .join(', ');

          return (
            <button
              key={cell.dateISO}
              type="button"
              onClick={() => onSelectDate(cell.dateISO)}
              aria-label={`Seleccionar ${stateDescription}`}
              aria-pressed={isSelected}
              className={`relative min-h-[46px] sm:min-h-[52px] rounded-2xl flex flex-col items-center justify-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F242D] ${surfaceClasses} ${
                isSelected ? 'ring-2 ring-[#1F242D] ring-offset-1' : ''
              }`}
            >
              <span className={`text-sm tabular-nums ${isToday ? 'underline decoration-2 underline-offset-4' : ''}`}>
                {cell.dayNumber}
              </span>

              {/* Tiny multi-layer indicator ticks (no emojis) */}
              <div className="flex items-center gap-0.5 mt-1 h-1.5">
                {log && log.flow !== 'none' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D66883]" aria-hidden="true" />
                )}
                {log && log.moodWords.length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8878AC]" aria-hidden="true" />
                )}
                {log && log.symptoms.length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3B9679]" aria-hidden="true" />
                )}
                {!log && status.isOvulationDay && (
                  <span className="text-[9px] leading-none font-mono font-medium text-[#1A5342]" aria-hidden="true">
                    OV
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Clean unboxed legend */}
      <div className="mt-5 pt-4 border-t border-[#1F242D]/8 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#57606F]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-[#FCE4E9] border border-[#F3BCC8]" aria-hidden="true" />
          Periodo registrado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-[#FDF5F7] border border-dashed border-[#D66883]" aria-hidden="true" />
          Próximo periodo estimado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-[#D6EFE3] border border-[#8FD0B5]" aria-hidden="true" />
          Ovulación y días fértiles
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#8878AC]" aria-hidden="true" />
          Ánimo en palabras
        </span>
      </div>

      {/* Next predicted cycle summary */}
      {nextCycle && (
        <div className="mt-4 pt-4 border-t border-[#1F242D]/8 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-2xl bg-[#FDF2F4] px-4 py-3">
            <p className="text-xs text-[#8F354D]">Próximo periodo estimado</p>
            <p className="font-medium text-[#1F242D] tabular-nums mt-0.5">
              {formatShortSpanishDate(nextCycle.periodStart)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#EFF9F4] px-4 py-3">
            <p className="text-xs text-[#1F5E4B]">Ventana fértil</p>
            <p className="font-medium text-[#1F242D] tabular-nums mt-0.5">
              {formatShortSpanishDate(nextCycle.fertileStart)} · {nextCycle.fertileEnd.slice(8, 10)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F6F5F8] px-4 py-3">
            <p className="text-xs text-[#57606F]">Ciclo configurado</p>
            <p className="font-medium text-[#1F242D] tabular-nums mt-0.5">
              {settings.cycleLengthDays} días · {settings.periodLengthDays} de flujo
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
