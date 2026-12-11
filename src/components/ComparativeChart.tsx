import { useMemo, useState } from 'react';
import type { ComparativeDayPoint, MonthlyTrendsSummary } from '../utils/cycleMath';
import {
  MOOD_WORDS_CATALOG,
  PHASE_LABELS,
  energyLevelToLabel,
} from '../utils/cycleMath';

interface ComparativeChartProps {
  series: ComparativeDayPoint[];
  trends: MonthlyTrendsSummary;
  cyclePhaseAverages?: MonthlyTrendsSummary['phaseAverages'];
  rangeDays: 14 | 28;
  onChangeRangeDays: (days: 14 | 28) => void;
}

type LayerKey = 'all' | 'mood' | 'cycle' | 'energy' | 'symptoms';

interface CurveSegment {
  d: string;
  dashed: boolean;
}

const COLORS = {
  mood: '#8878AC', // Lavanda
  cycle: '#D66883', // Rosa
  energy: '#D48A45', // Ámbar cálido
  symptoms: '#3B9679', // Verde menta
} as const;

/**
 * Maps a bipolar value in [-5, +5] to percentage from top [0, 100].
 * +5 -> 4% (top padding), 0 -> 50% (center axis), -5 -> 96% (bottom padding).
 */
function bipolarToTopPct(value: number): number {
  const clamped = Math.max(-5, Math.min(5, value));
  return 50 - (clamped / 5) * 44;
}

function bipolarToSvgY(value: number, height: number = 300): number {
  return (bipolarToTopPct(value) / 100) * height;
}

function formatSigned(value: number | null): string {
  if (value === null) return '—';
  if (value > 0) return `+${value}`;
  return `${value}`;
}

function buildSmoothCurveSegments(
  values: (number | null)[],
  svgWidth: number = 1000,
  svgHeight: number = 300
): CurveSegment[] {
  const n = values.length;
  const pts: { idx: number; x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const val = values[i];
    if (val === null) continue;
    pts.push({
      idx: i,
      x: ((i + 0.5) / n) * svgWidth,
      y: bipolarToSvgY(val, svgHeight),
    });
  }

  if (pts.length < 2) return [];

  const m = pts.length;
  const secants: number[] = [];
  for (let k = 0; k < m - 1; k++) {
    const dx = pts[k + 1].x - pts[k].x;
    secants.push(dx !== 0 ? (pts[k + 1].y - pts[k].y) / dx : 0);
  }

  const tangents: number[] = new Array(m).fill(0);
  tangents[0] = secants[0];
  tangents[m - 1] = secants[m - 2];

  for (let k = 1; k < m - 1; k++) {
    const sPrev = secants[k - 1];
    const sNext = secants[k];
    if (sPrev * sNext <= 0) {
      tangents[k] = 0;
    } else {
      const dxPrev = pts[k].x - pts[k - 1].x;
      const dxNext = pts[k + 1].x - pts[k].x;
      const w1 = 2 * dxNext + dxPrev;
      const w2 = dxNext + 2 * dxPrev;
      tangents[k] = (w1 + w2) / (w1 / sPrev + w2 / sNext);
    }
  }

  for (let k = 0; k < m - 1; k++) {
    const s = secants[k];
    if (s === 0) {
      tangents[k] = 0;
      tangents[k + 1] = 0;
    } else {
      const a = tangents[k] / s;
      const b = tangents[k + 1] / s;
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        tangents[k] = t * a * s;
        tangents[k + 1] = t * b * s;
      }
    }
  }

  const minY = bipolarToSvgY(5, svgHeight);
  const maxY = bipolarToSvgY(-5, svgHeight);
  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));

  const segments: CurveSegment[] = [];
  let currentSolidPath = '';

  for (let k = 0; k < m - 1; k++) {
    const p1 = pts[k];
    const p2 = pts[k + 1];
    const dx = p2.x - p1.x;
    const cx1 = p1.x + dx / 3;
    const cy1 = clampY(p1.y + (tangents[k] * dx) / 3);
    const cx2 = p2.x - dx / 3;
    const cy2 = clampY(p2.y - (tangents[k + 1] * dx) / 3);
    const isDashed = p2.idx - p1.idx > 1;
    const cubicCmd = `C ${cx1.toFixed(2)} ${cy1.toFixed(2)}, ${cx2.toFixed(2)} ${cy2.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;

    if (isDashed) {
      if (currentSolidPath) {
        segments.push({ d: currentSolidPath, dashed: false });
        currentSolidPath = '';
      }
      segments.push({
        d: `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} ${cubicCmd}`,
        dashed: true,
      });
    } else {
      if (!currentSolidPath) {
        currentSolidPath = `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} ${cubicCmd}`;
      } else {
        currentSolidPath += ` ${cubicCmd}`;
      }
    }
  }

  if (currentSolidPath) {
    segments.push({ d: currentSolidPath, dashed: false });
  }

  return segments;
}

export function ComparativeChart({
  series,
  trends,
  cyclePhaseAverages,
  rangeDays,
  onChangeRangeDays,
}: ComparativeChartProps) {
  const phaseData = cyclePhaseAverages ?? trends.phaseAverages;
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

  const showMood = activeLayer === 'all' || activeLayer === 'mood';
  const showCycle = activeLayer === 'all' || activeLayer === 'cycle';
  const showEnergy = activeLayer === 'all' || activeLayer === 'energy';
  const showSymptoms = activeLayer === 'all' || activeLayer === 'symptoms';

  const moodSegments = useMemo(
    () => buildSmoothCurveSegments(series.map((p) => p.moodBipolar)),
    [series]
  );
  const cycleSegments = useMemo(
    () => buildSmoothCurveSegments(series.map((p) => p.cycleIntensity)),
    [series]
  );
  const energySegments = useMemo(
    () => buildSmoothCurveSegments(series.map((p) => p.energyBipolar)),
    [series]
  );
  const symptomsSegments = useMemo(
    () => buildSmoothCurveSegments(series.map((p) => p.symptomsBipolar)),
    [series]
  );

  const phaseSegmentsMood = useMemo(
    () => buildSmoothCurveSegments(phaseData.map((p) => p.avgMoodBipolar)),
    [phaseData]
  );
  const phaseSegmentsEnergy = useMemo(
    () => buildSmoothCurveSegments(phaseData.map((p) => p.avgEnergyBipolar)),
    [phaseData]
  );
  const phaseSegmentsSymptoms = useMemo(
    () => buildSmoothCurveSegments(phaseData.map((p) => p.avgSymptomsBipolar)),
    [phaseData]
  );

  const positiveWords = useMemo(
    () => trends.topMoodWords.filter((item) => item.bipolarScore > 0),
    [trends.topMoodWords]
  );
  const negativeWords = useMemo(() => {
    return Object.values(trends.topMoodWords)
      .filter((item) => item.bipolarScore < 0)
      .concat(
        MOOD_WORDS_CATALOG.filter((m) => m.bipolarScore < 0)
          .map((m) => ({
            word: m.word,
            count: 0,
            bipolarScore: m.bipolarScore,
          }))
          .filter(
            (fallback) =>
              !trends.topMoodWords.some((existing) => existing.word === fallback.word)
          )
      )
      .filter((item) => item.count > 0);
  }, [trends.topMoodWords]);

  const yTicks = [5, 2.5, 0, -2.5, -5];

  return (
    <div className="space-y-6">
      {/* Main Overlaid Bipolar Line Chart */}
      <section
        aria-label="Gráfica de líneas superpuestas de humor, ciclo, energía y síntomas"
        className="rounded-3xl bg-white border border-[#1F242D]/8 p-4 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 mb-4">
          <div>
            <p className="text-xs font-medium text-[#1F5E4B]">
              Gráfica de líneas superpuestas
            </p>
            <h2 className="text-xl sm:text-2xl font-medium text-[#1F242D] mt-0.5">
              Humor, ciclo, energía y síntomas en un mismo plano
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F1F3]"
              role="group"
              aria-label="Rango de días"
            >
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

            <div
              className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F4F1F3]"
              role="group"
              aria-label="Filtrar variables de la gráfica"
            >
              {[
                { id: 'all', label: 'Todas' },
                { id: 'mood', label: 'Humor' },
                { id: 'cycle', label: 'Ciclo' },
                { id: 'energy', label: 'Energía' },
                { id: 'symptoms', label: 'Síntomas' },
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

        {/* 4-Variable Color Legend + Polarity cue */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#57606F] mb-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-2">
              <span
                className="w-4 h-0.5 rounded-full inline-block"
                style={{ backgroundColor: COLORS.mood }}
                aria-hidden="true"
              />
              Humor (lavanda)
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="w-4 h-0.5 rounded-full inline-block"
                style={{ backgroundColor: COLORS.cycle }}
                aria-hidden="true"
              />
              Ciclo (rosa)
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="w-4 h-0.5 rounded-full inline-block"
                style={{ backgroundColor: COLORS.energy }}
                aria-hidden="true"
              />
              Energía (ámbar)
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="w-4 h-0.5 rounded-full inline-block"
                style={{ backgroundColor: COLORS.symptoms }}
                aria-hidden="true"
              />
              Síntomas y signos (verde menta)
            </span>
          </div>
          <span className="text-[11px] text-[#57606F]">
            Arriba (+): positivos y energía alta · Abajo (−): dolor, tristeza, enojo y síntomas
          </span>
        </div>

        {/* Overlaid Bipolar Line Chart Canvas */}
        <div className="overflow-x-auto pb-1">
          <div
            className={`${
              rangeDays === 14 ? 'min-w-0 w-full' : 'min-w-[600px]'
            } flex items-stretch gap-2 pt-2 pb-7`}
          >
            {/* Y-axis scale (+5 to -5) */}
            <div className="relative w-9 shrink-0 h-64 select-none" aria-hidden="true">
              {yTicks.map((tick) => (
                <span
                  key={tick}
                  style={{ top: `${bipolarToTopPct(tick)}%` }}
                  className={`absolute right-1 -translate-y-1/2 text-[11px] font-mono tabular-nums leading-none ${
                    tick === 0
                      ? 'text-[#1F242D] font-semibold'
                      : tick > 0
                        ? 'text-[#1F5E4B]'
                        : 'text-[#8F354D]'
                  }`}
                >
                  {tick > 0 ? `+${tick}` : tick}
                </span>
              ))}
            </div>

            {/* Plot Area */}
            <div className="relative flex-1 h-64 rounded-2xl border border-[#1F242D]/10 bg-[#FCFAF9] overflow-visible">
              {/* Top / Bottom Polarity Region Hints */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1/2 bg-[#EFF9F4]/35 rounded-t-2xl pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-1/2 bg-[#FDF2F4]/40 rounded-b-2xl pointer-events-none"
              />

              {/* SVG Gridlines + 4 Overlaid Lines */}
              <svg
                viewBox="0 0 1000 300"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none z-10"
                aria-hidden="true"
              >
                {yTicks.map((tick) => {
                  const y = bipolarToSvgY(tick, 300);
                  const isZero = tick === 0;
                  return (
                    <line
                      key={tick}
                      x1={0}
                      y1={y}
                      x2={1000}
                      y2={y}
                      stroke="#1F242D"
                      strokeOpacity={isZero ? 0.32 : 0.08}
                      strokeWidth={isZero ? 1.5 : 1}
                      strokeDasharray={isZero ? undefined : '4 4'}
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}

                {/* Cycle Line (Rosa) */}
                {showCycle &&
                  cycleSegments.map((seg, i) => (
                    <path
                      key={`cycle-${i}`}
                      d={seg.d}
                      fill="none"
                      stroke={COLORS.cycle}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={seg.dashed ? '5 5' : undefined}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}

                {/* Energy Line (Ámbar) */}
                {showEnergy &&
                  energySegments.map((seg, i) => (
                    <path
                      key={`energy-${i}`}
                      d={seg.d}
                      fill="none"
                      stroke={COLORS.energy}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={seg.dashed ? '5 5' : undefined}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}

                {/* Symptoms & Signs Line (Verde menta) */}
                {showSymptoms &&
                  symptomsSegments.map((seg, i) => (
                    <path
                      key={`sym-${i}`}
                      d={seg.d}
                      fill="none"
                      stroke={COLORS.symptoms}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={seg.dashed ? '5 5' : undefined}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}

                {/* Mood Line (Lavanda) */}
                {showMood &&
                  moodSegments.map((seg, i) => (
                    <path
                      key={`mood-${i}`}
                      d={seg.d}
                      fill="none"
                      stroke={COLORS.mood}
                      strokeWidth={2.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={seg.dashed ? '5 5' : undefined}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
              </svg>

              {/* Interactive Day Hit Columns + Crisp CSS Nodes */}
              <div className="relative z-20 h-full flex">
                {series.map((point, idx) => {
                  const isSelected = idx === clampedIndex;
                  const showTick =
                    isSelected ||
                    (rangeDays === 14
                      ? idx % 2 === 0 && Math.abs(idx - clampedIndex) > 1
                      : idx % 4 === 0 && Math.abs(idx - clampedIndex) > 1);

                  return (
                    <button
                      key={point.date}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      aria-label={`${point.date}: humor ${formatSigned(point.moodBipolar)}, ciclo ${point.cycleIntensity}/5, energía ${formatSigned(point.energyBipolar)}, síntomas ${formatSigned(point.symptomsBipolar)}`}
                      aria-pressed={isSelected}
                      className={`group relative flex-1 h-full transition-colors focus-visible:outline-2 focus-visible:outline-[#1F242D] ${
                        isSelected ? 'bg-[#1F242D]/[0.05]' : 'hover:bg-[#1F242D]/[0.025]'
                      }`}
                    >
                      {/* Ovulation marker along 0 line */}
                      {point.isOvulationDay && (
                        <span
                          style={{ top: '50%' }}
                          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 text-[9px] font-semibold text-[#6F4AA8] bg-white/90 px-1 rounded pointer-events-none"
                          title="Ovulación estimada"
                        >
                          OV
                        </span>
                      )}

                      {/* Cycle Node */}
                      {showCycle && point.cycleIntensity > 0 && (
                        <span
                          style={{ top: `${bipolarToTopPct(point.cycleIntensity)}%` }}
                          className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border-2 transition-transform ${
                            isSelected ? 'scale-125' : ''
                          } ${
                            point.isPredictedPeriod
                              ? 'bg-white border-dashed'
                              : 'bg-[#D66883] border-white'
                          }`}
                        />
                      )}

                      {/* Energy Node */}
                      {showEnergy && point.energyBipolar !== null && (
                        <span
                          style={{ top: `${bipolarToTopPct(point.energyBipolar)}%` }}
                          className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#D48A45] border-2 border-white transition-transform ${
                            isSelected ? 'scale-125' : ''
                          }`}
                        />
                      )}

                      {/* Symptoms Node */}
                      {showSymptoms && point.symptomsBipolar !== null && (
                        <span
                          style={{ top: `${bipolarToTopPct(point.symptomsBipolar)}%` }}
                          className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#3B9679] border-2 border-white transition-transform ${
                            isSelected ? 'scale-125' : ''
                          }`}
                        />
                      )}

                      {/* Mood Node */}
                      {showMood && point.moodBipolar !== null && (
                        <span
                          style={{ top: `${bipolarToTopPct(point.moodBipolar)}%` }}
                          className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#8878AC] border-2 border-white shadow-xs transition-transform ${
                            isSelected ? 'scale-125' : ''
                          }`}
                        />
                      )}

                      {/* X-axis tick label */}
                      <span
                        className={`absolute -bottom-6 left-1/2 -translate-x-1/2 text-[10px] font-mono tabular-nums whitespace-nowrap pointer-events-none ${
                          isSelected
                            ? 'text-[#1F242D] font-semibold'
                            : showTick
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
          <div className="mt-5 rounded-2xl bg-[#FCFAF9] border border-[#1F242D]/8 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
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
                  ? `Humor: ${selectedPoint.moodWords.join(', ')}`
                  : 'Sin palabras de humor registradas este día'}
                {selectedPoint.symptoms.length > 0
                  ? ` · Síntomas: ${selectedPoint.symptoms.join(', ')}`
                  : ''}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums shrink-0">
              <div>
                <span className="text-[#5A4C7C] block">Humor</span>
                <span className="font-mono font-medium text-[#1F242D]">
                  {formatSigned(selectedPoint.moodBipolar)}
                </span>
              </div>
              <div>
                <span className="text-[#8F354D] block">Ciclo</span>
                <span className="font-mono font-medium text-[#1F242D]">
                  {selectedPoint.cycleIntensity}/5
                  {selectedPoint.isPredictedPeriod ? ' (est.)' : ''}
                </span>
              </div>
              <div>
                <span className="text-[#9A581B] block">Energía</span>
                <span className="font-mono font-medium text-[#1F242D]">
                  {selectedPoint.energyLevel !== null
                    ? `${energyLevelToLabel(selectedPoint.energyLevel)} (${formatSigned(selectedPoint.energyBipolar)})`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="text-[#1F5E4B] block">Síntomas</span>
                <span className="font-mono font-medium text-[#1F242D]">
                  {selectedPoint.symptomsBipolar !== null
                    ? `${formatSigned(selectedPoint.symptomsBipolar)} (dolor ${selectedPoint.painLevel}/5)`
                    : '—'}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Secondary Views: Phase Overlaid Line Chart + Qualitative Polarity Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Phase Line Chart */}
        <section
          aria-label="Evolución en línea por fase del ciclo"
          className="rounded-3xl bg-white border border-[#1F242D]/8 p-5 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
        >
          <p className="text-xs font-medium text-[#8F354D]">Comparación hormonal</p>
          <h3 className="text-lg font-medium text-[#1F242D] mt-0.5 mb-3">
            Línea promedio por fase del ciclo
          </h3>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#57606F] mb-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: COLORS.mood }} />
              Humor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: COLORS.energy }} />
              Energía
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: COLORS.symptoms }} />
              Síntomas y signos
            </span>
          </div>

          <div className="flex items-stretch gap-2 pb-6">
            <div className="relative w-8 shrink-0 h-44 select-none" aria-hidden="true">
              {[5, 0, -5].map((tick) => (
                <span
                  key={tick}
                  style={{ top: `${bipolarToTopPct(tick)}%` }}
                  className={`absolute right-1 -translate-y-1/2 text-[10px] font-mono tabular-nums ${
                    tick === 0
                      ? 'text-[#1F242D] font-semibold'
                      : tick > 0
                        ? 'text-[#1F5E4B]'
                        : 'text-[#8F354D]'
                  }`}
                >
                  {tick > 0 ? `+${tick}` : tick}
                </span>
              ))}
            </div>

            <div className="relative flex-1 h-44 rounded-2xl border border-[#1F242D]/10 bg-[#FCFAF9]">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1/2 bg-[#EFF9F4]/35 rounded-t-2xl pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-1/2 bg-[#FDF2F4]/40 rounded-b-2xl pointer-events-none"
              />

              <svg
                viewBox="0 0 1000 300"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                {[5, 0, -5].map((tick) => {
                  const y = bipolarToSvgY(tick, 300);
                  return (
                    <line
                      key={tick}
                      x1={0}
                      y1={y}
                      x2={1000}
                      y2={y}
                      stroke="#1F242D"
                      strokeOpacity={tick === 0 ? 0.3 : 0.08}
                      strokeWidth={tick === 0 ? 1.5 : 1}
                      strokeDasharray={tick === 0 ? undefined : '4 4'}
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}
                {phaseSegmentsEnergy.map((seg, i) => (
                  <path
                    key={`p-e-${i}`}
                    d={seg.d}
                    fill="none"
                    stroke={COLORS.energy}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={seg.dashed ? '5 5' : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                {phaseSegmentsSymptoms.map((seg, i) => (
                  <path
                    key={`p-s-${i}`}
                    d={seg.d}
                    fill="none"
                    stroke={COLORS.symptoms}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={seg.dashed ? '5 5' : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                {phaseSegmentsMood.map((seg, i) => (
                  <path
                    key={`p-m-${i}`}
                    d={seg.d}
                    fill="none"
                    stroke={COLORS.mood}
                    strokeWidth={2.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={seg.dashed ? '5 5' : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>

              <div className="relative z-10 h-full grid grid-cols-4">
                {phaseData.map((phase) => {
                  const shortLabel =
                    phase.phase === 'menstrual'
                      ? 'Menstrual'
                      : phase.phase === 'follicular'
                        ? 'Folicular'
                        : phase.phase === 'ovulation'
                          ? 'Ovulación'
                          : 'Lútea';
                  return (
                    <div key={phase.phase} className="relative h-full">
                      {phase.avgEnergyBipolar !== null && (
                        <span
                          style={{ top: `${bipolarToTopPct(phase.avgEnergyBipolar)}%` }}
                          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#D48A45] border-2 border-white"
                        />
                      )}
                      {phase.avgSymptomsBipolar !== null && (
                        <span
                          style={{ top: `${bipolarToTopPct(phase.avgSymptomsBipolar)}%` }}
                          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#3B9679] border-2 border-white"
                        />
                      )}
                      {phase.avgMoodBipolar !== null && (
                        <span
                          style={{ top: `${bipolarToTopPct(phase.avgMoodBipolar)}%` }}
                          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#8878AC] border-2 border-white"
                        />
                      )}
                      <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[10px] text-[#57606F] whitespace-nowrap">
                        {shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mt-3">
            {phaseData.map((phase) => (
              <div
                key={phase.phase}
                className="rounded-xl bg-[#FCFAF9] border border-[#1F242D]/8 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-medium text-[#1F242D] truncate">{phase.label}</span>
                  <span className="text-[11px] text-[#57606F] tabular-nums shrink-0">
                    {phase.days}d
                  </span>
                </div>
                <p className="text-[11px] text-[#57606F] tabular-nums mt-0.5">
                  Humor {formatSigned(phase.avgMoodBipolar)} · Energía{' '}
                  {formatSigned(phase.avgEnergyBipolar)} · Sínt.{' '}
                  {formatSigned(phase.avgSymptomsBipolar)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Qualitative Positive vs Negative Summary (Zero Bar Charts) */}
        <section
          aria-label="Resumen cualitativo de aspectos positivos y negativos"
          className="rounded-3xl bg-white border border-[#1F242D]/8 p-5 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
        >
          <p className="text-xs font-medium text-[#1F5E4B]">Lectura cualitativa del mes</p>
          <h3 className="text-lg font-medium text-[#1F242D] mt-0.5 mb-4">
            Balance entre estados positivos y negativos
          </h3>

          <div className="space-y-4">
            <div className="rounded-2xl bg-[#EFF9F4]/65 border border-[#CDE9DC] p-4">
              <p className="text-xs font-semibold text-[#1F5E4B] mb-2">
                Zona superior · Aspectos positivos
              </p>
              {positiveWords.length === 0 ? (
                <p className="text-xs text-[#57606F]">
                  Sin estados positivos registrados aún este mes.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {positiveWords.map((item) => (
                    <li
                      key={item.word}
                      className="flex items-center justify-between text-xs text-[#1F242D]"
                    >
                      <span>{item.word}</span>
                      <span className="font-mono tabular-nums text-[#1F5E4B]">
                        {item.count} {item.count === 1 ? 'día' : 'días'} ({formatSigned(item.bipolarScore)})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl bg-[#FDF2F4]/75 border border-[#F3BCC8]/70 p-4">
              <p className="text-xs font-semibold text-[#8F354D] mb-2">
                Zona inferior · Aspectos negativos y síntomas
              </p>
              {negativeWords.length === 0 && trends.topSymptoms.length === 0 ? (
                <p className="text-xs text-[#57606F]">
                  Sin emociones negativas ni síntomas físicos registrados en este periodo.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {negativeWords.length > 0 && (
                    <ul className="space-y-1.5">
                      {negativeWords.map((item) => (
                        <li
                          key={item.word}
                          className="flex items-center justify-between text-xs text-[#1F242D]"
                        >
                          <span>{item.word}</span>
                          <span className="font-mono tabular-nums text-[#8F354D]">
                            {item.count} {item.count === 1 ? 'día' : 'días'} ({formatSigned(item.bipolarScore)})
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {trends.topSymptoms.length > 0 && (
                    <ul className="space-y-1.5 pt-2 border-t border-[#8F354D]/15">
                      {trends.topSymptoms.map((item) => (
                        <li
                          key={item.name}
                          className="flex items-center justify-between text-xs text-[#1F242D]"
                        >
                          <span>{item.name}</span>
                          <span className="font-mono tabular-nums text-[#8F354D]">
                            {item.count} {item.count === 1 ? 'día' : 'días'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
