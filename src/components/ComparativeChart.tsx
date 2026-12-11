import { useMemo, useState } from 'react';
import type { ComparativeDayPoint, MonthlyTrendsSummary } from '../utils/cycleMath';
import { PHASE_LABELS } from '../utils/cycleMath';

interface ComparativeChartProps {
  series: ComparativeDayPoint[];
  trends: MonthlyTrendsSummary;
  rangeDays: 14 | 28;
  onChangeRangeDays: (days: 14 | 28) => void;
}

type LayerKey = 'all' | 'period' | 'mood' | 'pain';

export function ComparativeChart({
  series,
  trends,
  rangeDays,
  onChangeRangeDays,
}: ComparativeChartProps) {
  const [activeLayer, setActiveLayer] = useState<LayerKey>('all');
  const defaultSelectedIndex = useMemo(() => {
    for (let i = series.length - 1; i >= 0; i--) {
      if (series[i].hasLog) return i;
    }
    return Math.max(0, series.length - 1);
  }, [series]);

  const [selectedIndex, setSelectedIndex] = useState<number>(defaultSelectedIndex);
  const clampedIndex = Math.min(selectedIndex, Math.max(0, series.length - 1));
  const selectedPoint = series[clampedIndex] ?? series[series.length - 1];

  const showPeriod = activeLayer === 'all' || activeLayer === 'period';
  const showPain = activeLayer === 'all' || activeLayer === 'pain';
  const showMood = activeLayer === 'all' || activeLayer === 'mood';

  return (
    <div className="space-y-6">
      {/* Main Overlaid Bar Chart */}
      <section
        aria-label="Gráfica comparativa superpuesta de periodo, ánimo y dolores"
        className="rounded-3xl bg-white border border-[#1F242D]/8 p-4 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 mb-5">
          <div>
            <p className="text-xs font-medium text-[#1F5E4B]">Tendencias diarias superpuestas</p>
            <h2 className="text-xl sm:text-2xl font-medium text-[#1F242D] mt-0.5">
              Periodo, ánimo y síntomas en un mismo plano
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F1F3]" role="group" aria-label="Rango de días">
              {([14, 28] as const).map((days) => {
                const active = rangeDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => onChangeRangeDays(days)}
                    aria-pressed={active}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-white text-[#1F242D] shadow-xs'
                        : 'text-[#57606F] hover:text-[#1F242D]'
                    }`}
                  >
                    {days} días
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F4F1F3]" role="group" aria-label="Filtrar capas de la gráfica">
              {[
                { id: 'all', label: 'Todas' },
                { id: 'period', label: 'Periodo' },
                { id: 'mood', label: 'Ánimo' },
                { id: 'pain', label: 'Dolor' },
              ].map((tab) => {
                const active = activeLayer === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveLayer(tab.id as LayerKey)}
                    aria-pressed={active}
                    className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-white text-[#1F242D] shadow-xs'
                        : 'text-[#57606F] hover:text-[#1F242D]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Color Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#57606F] mb-4">
          <span className="inline-flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-[#F3B3C3] border border-[#D66883]" aria-hidden="true" />
            Periodo / flujo (rosa)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-[#52B592]/85" aria-hidden="true" />
            Dolor y síntomas (verde menta)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-[#8878AC]" aria-hidden="true" />
            Bienestar emocional (lavanda)
          </span>
        </div>

        {/* Interactive Overlaid Bar Chart Canvas */}
        <div className="overflow-x-auto pb-2">
          <div className={`${rangeDays === 14 ? 'min-w-0 w-full' : 'min-w-[600px]'} pt-3 pb-7 pl-7 pr-2`}>
            <div className="relative h-48 border-b border-[#1F242D]/12">
              {/* Y-axis scale lines 1..5 */}
              {[1, 2, 3, 4, 5].map((level) => {
                const bottomPct = (level / 5) * 100;
                return (
                  <div
                    key={level}
                    style={{ bottom: `${bottomPct}%` }}
                    className="absolute -left-7 right-0 flex items-center translate-y-1/2 pointer-events-none"
                  >
                    <span className="w-5 text-[11px] font-mono tabular-nums text-[#8A92A0] text-right pr-1.5 leading-none">
                      {level}
                    </span>
                    <div className="flex-1 border-t border-dashed border-[#1F242D]/8" />
                  </div>
                );
              })}

              {/* Day Columns with Superimposed Bars */}
              <div className="relative h-full flex items-end gap-1 z-10">
                {series.map((point, idx) => {
                  const isSelected = idx === selectedIndex;
                  const periodPct = (point.periodIntensity / 5) * 100;
                  const painPct = (point.painLevel / 5) * 100;
                  const moodPct = (point.moodScore / 5) * 100;

                  return (
                    <button
                      key={point.date}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      aria-label={`${point.date}: flujo ${point.periodIntensity}/5, dolor ${point.painLevel}/5, ánimo ${point.moodScore}/5`}
                      aria-pressed={isSelected}
                      className={`group relative flex-1 h-full flex flex-col justify-end items-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[#1F242D] ${
                        isSelected ? 'bg-[#1F242D]/[0.04]' : 'hover:bg-[#1F242D]/[0.025]'
                      }`}
                    >
                      <div className="relative w-full h-full flex items-end justify-center">
                        {/* Layer 1: Period / Flow (wide pastel rose) */}
                        {showPeriod && point.periodIntensity > 0 && (
                          <div
                            style={{ height: `${Math.max(8, periodPct)}%` }}
                            className={`absolute bottom-0 w-[82%] rounded-t-md transition-all ${
                              point.isPredictedPeriod
                                ? 'bg-[#FDF2F4] border border-dashed border-[#D66883]'
                                : 'bg-[#F3B3C3]/85 border-t border-x border-[#D66883]/60'
                            }`}
                          />
                        )}

                        {/* Layer 2: Pain / Symptoms (medium width mint green overlaid) */}
                        {showPain && point.painLevel > 0 && (
                          <div
                            style={{ height: `${Math.max(8, painPct)}%` }}
                            className="absolute bottom-0 w-[56%] rounded-t-md bg-[#52B592]/80 border-t-2 border-[#2D8265] transition-all"
                          />
                        )}

                        {/* Layer 3: Mood Score (slender foreground lavender bar) */}
                        {showMood && point.moodScore > 0 && (
                          <div
                            style={{ height: `${Math.max(8, moodPct)}%` }}
                            className="absolute bottom-0 w-[28%] rounded-t-sm bg-[#8878AC] transition-all"
                          />
                        )}
                      </div>

                      {/* X-axis tick label */}
                      <span
                        className={`absolute -bottom-6 text-[10px] font-mono tabular-nums whitespace-nowrap ${
                          isSelected
                            ? 'text-[#1F242D] font-semibold'
                            : idx % 3 === 0 && Math.abs(idx - clampedIndex) > 1
                              ? 'text-[#6B7280]'
                              : 'text-transparent group-hover:text-[#6B7280]'
                        }`}
                      >
                        {point.dayLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Selected Day Inspection Strip */}
        {selectedPoint && (
          <div className="mt-5 rounded-2xl bg-[#FCFAF9] border border-[#1F242D]/8 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#57606F]">
                <span className="font-mono font-medium text-[#1F242D] tabular-nums">
                  {selectedPoint.date}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Día {selectedPoint.cycleDay}</span>
                <span aria-hidden="true">·</span>
                <span>{PHASE_LABELS[selectedPoint.phase]}</span>
              </div>
              <p className="text-sm text-[#1F242D] mt-1">
                {selectedPoint.moodWords.length > 0
                  ? `Ánimo: ${selectedPoint.moodWords.join(', ')}`
                  : 'Sin palabras de ánimo registradas este día'}
                {selectedPoint.symptoms.length > 0
                  ? ` · Síntomas: ${selectedPoint.symptoms.join(', ')}`
                  : ''}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
              <div>
                <span className="text-[#8F354D] block">Periodo</span>
                <span className="font-mono font-medium text-[#1F242D]">
                  {selectedPoint.periodIntensity}/5
                </span>
              </div>
              <div>
                <span className="text-[#1F5E4B] block">Dolor</span>
                <span className="font-mono font-medium text-[#1F242D]">
                  {selectedPoint.painLevel}/5
                </span>
              </div>
              <div>
                <span className="text-[#5A4C7C] block">Ánimo</span>
                <span className="font-mono font-medium text-[#1F242D]">
                  {selectedPoint.moodScore > 0 ? `${selectedPoint.moodScore}/5` : '—'}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Secondary Comparative Charts: By Cycle Phase + Top Mood Words & Symptoms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          aria-label="Comparativa por fase del ciclo"
          className="rounded-3xl bg-white border border-[#1F242D]/8 p-5 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
        >
          <p className="text-xs font-medium text-[#8F354D]">Comparación hormonal</p>
          <h3 className="text-lg font-medium text-[#1F242D] mt-0.5 mb-4">
            Promedio de ánimo y dolor por fase
          </h3>

          <div className="space-y-4">
            {trends.phaseAverages.map((phase) => {
              const moodWidth = phase.avgMood !== null ? (phase.avgMood / 5) * 100 : 0;
              const painWidth = phase.avgPain !== null ? (phase.avgPain / 5) * 100 : 0;
              return (
                <div key={phase.phase} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1F242D]">{phase.label}</span>
                    <span className="text-[#57606F] tabular-nums">
                      {phase.days === 1 ? '1 día registrado' : `${phase.days} días registrados`}
                    </span>
                  </div>

                  {/* Superimposed / paired horizontal bars */}
                  <div className="relative h-6 rounded-lg bg-[#F5F3F4] overflow-hidden flex flex-col justify-center gap-0.5 p-1">
                    <div
                      style={{ width: `${moodWidth}%` }}
                      className="h-2 rounded bg-[#8878AC] transition-all"
                      title={`Ánimo promedio: ${phase.avgMood ?? 'sin datos'}`}
                    />
                    <div
                      style={{ width: `${painWidth}%` }}
                      className="h-2 rounded bg-[#52B592] transition-all"
                      title={`Dolor promedio: ${phase.avgPain ?? 'sin datos'}`}
                    />
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-[#57606F] tabular-nums">
                    <span>Ánimo: {phase.avgMood !== null ? `${phase.avgMood}/5` : 'Sin datos'}</span>
                    <span>Dolor: {phase.avgPain !== null ? `${phase.avgPain}/5` : 'Sin datos'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Top Mood Words & Symptoms */}
        <section
          aria-label="Frecuencia de palabras de ánimo y síntomas del mes"
          className="rounded-3xl bg-white border border-[#1F242D]/8 p-5 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
        >
          <p className="text-xs font-medium text-[#1F5E4B]">Resumen del mes</p>
          <h3 className="text-lg font-medium text-[#1F242D] mt-0.5 mb-4">
            Palabras y síntomas más frecuentes
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <p className="text-xs font-medium text-[#5A4C7C] mb-2.5">Estados de ánimo</p>
              {trends.topMoodWords.length === 0 ? (
                <p className="text-xs text-[#6B7280]">Aún no hay palabras registradas este mes.</p>
              ) : (
                <div className="space-y-2.5">
                  {trends.topMoodWords.map((item) => {
                    const maxCount = trends.topMoodWords[0]?.count || 1;
                    const pct = Math.round((item.count / maxCount) * 100);
                    return (
                      <div key={item.word}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-[#1F242D]">{item.word}</span>
                          <span className="font-mono tabular-nums text-[#57606F]">{item.count}d</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F3EFF8] overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#8878AC]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-[#1F5E4B] mb-2.5">Síntomas físicos</p>
              {trends.topSymptoms.length === 0 ? (
                <p className="text-xs text-[#6B7280]">Sin síntomas registrados en este periodo.</p>
              ) : (
                <div className="space-y-2.5">
                  {trends.topSymptoms.map((item) => {
                    const maxCount = trends.topSymptoms[0]?.count || 1;
                    const pct = Math.round((item.count / maxCount) * 100);
                    return (
                      <div key={item.name}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-[#1F242D]">{item.name}</span>
                          <span className="font-mono tabular-nums text-[#57606F]">{item.count}d</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#EFF9F4] overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#52B592]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
