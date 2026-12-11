import { useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type {
  AiClinicalReport,
  CycleSettings,
  DailyLog,
} from '../types/cycle';
import {
  buildComparativeSeries,
  energyLevelToLabel,
  summarizeCyclePhaseTrends,
  summarizeMonthlyTrends,
} from '../utils/cycleMath';
import { ComparativeChart } from './ComparativeChart';

interface AnalysisViewProps {
  todayISO: string;
  settings: CycleSettings;
  logsMap: Record<string, DailyLog>;
  reports: AiClinicalReport[];
  isGenerating: boolean;
  errorMessage: string | null;
  onGenerateReport: (monthKey: string) => Promise<void>;
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-[#1F242D]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function StructuredMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-3 text-sm leading-relaxed text-[#374151]">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('## ')) {
          return (
            <h4
              key={index}
              className="text-base font-medium text-[#1F242D] pt-2 border-t border-[#1F242D]/8 first:border-t-0 first:pt-0"
            >
              {trimmed.replace(/^##\s+/, '')}
            </h4>
          );
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h5 key={index} className="text-sm font-semibold text-[#1F242D] pt-1">
              {trimmed.replace(/^###\s+/, '')}
            </h5>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={index} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#D66883] shrink-0" aria-hidden="true" />
              <p className="flex-1">{renderInlineBold(trimmed.slice(2))}</p>
            </div>
          );
        }
        return <p key={index}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

export function AnalysisView({
  todayISO,
  settings,
  logsMap,
  reports,
  isGenerating,
  errorMessage,
  onGenerateReport,
}: AnalysisViewProps) {
  const [rangeDays, setRangeDays] = useState<14 | 28>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 14 : 28
  );
  const monthKey = todayISO.slice(0, 7);
  const series = buildComparativeSeries(logsMap, settings, todayISO, rangeDays);
  const trends = summarizeMonthlyTrends(logsMap, settings, monthKey);
  const cyclePhaseAverages = summarizeCyclePhaseTrends(logsMap, settings, todayISO, 30);
  const latestReport = reports[0];

  const formattedMoodBipolar =
    trends.avgMoodBipolar !== null
      ? trends.avgMoodBipolar > 0
        ? `+${trends.avgMoodBipolar}`
        : `${trends.avgMoodBipolar}`
      : '—';

  const formattedEnergySummary =
    trends.avgEnergyLevel !== null && trends.avgEnergyBipolar !== null
      ? `${energyLevelToLabel(trends.avgEnergyLevel)} (${
          trends.avgEnergyBipolar > 0 ? `+${trends.avgEnergyBipolar}` : trends.avgEnergyBipolar
        })`
      : '—';

  return (
    <div className="space-y-6">
      {/* 4-Variable KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#FDF2F4] border border-[#F3BCC8]/60 px-4 py-3.5">
          <p className="text-xs text-[#8F354D]">Ciclo (periodo)</p>
          <p className="text-2xl font-medium text-[#7D2940] tabular-nums mt-1">
            {trends.periodDaysCount}d
          </p>
          <p className="text-[11px] text-[#8F354D]/80 tabular-nums mt-0.5">
            {trends.loggedDaysCount} registros este mes
          </p>
        </div>
        <div className="rounded-2xl bg-[#F3EFF8] border border-[#DDD5EC] px-4 py-3.5">
          <p className="text-xs text-[#5A4C7C]">Humor promedio</p>
          <p className="text-2xl font-medium text-[#433563] tabular-nums mt-1">
            {formattedMoodBipolar}
          </p>
          <p className="text-[11px] text-[#5A4C7C]/80 mt-0.5">
            Escala −5 a +5
          </p>
        </div>
        <div className="rounded-2xl bg-[#FDF4EA] border border-[#F2D5B3] px-4 py-3.5">
          <p className="text-xs text-[#9A581B]">Energía promedio</p>
          <p className="text-lg sm:text-xl font-medium text-[#7A4716] tabular-nums mt-1.5">
            {formattedEnergySummary}
          </p>
        </div>
        <div className="rounded-2xl bg-[#EFF9F4] border border-[#CDE9DC] px-4 py-3.5">
          <p className="text-xs text-[#1F5E4B]">Síntomas y dolor</p>
          <p className="text-2xl font-medium text-[#1A5342] tabular-nums mt-1">
            {trends.avgPainLevel !== null ? `${trends.avgPainLevel}/5` : '—'}
          </p>
          <p className="text-[11px] text-[#1F5E4B]/80 truncate mt-0.5">
            {trends.topSymptoms[0]?.name ?? 'Sin síntomas'}
          </p>
        </div>
      </div>

      {/* Comparative Overlaid Line Charts */}
      <ComparativeChart
        series={series}
        trends={trends}
        cyclePhaseAverages={cyclePhaseAverages}
        rangeDays={rangeDays}
        onChangeRangeDays={setRangeDays}
      />

      {/* Evidence-Based AI Written Clinical Analysis */}
      <section
        aria-label="Análisis clínico escrito basado en evidencia científica"
        className="rounded-3xl bg-white border border-[#1F242D]/8 p-4 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#1F242D]/8">
          <div>
            <p className="text-xs font-medium text-[#8F354D]">Inteligencia artificial con respaldo médico</p>
            <h2 className="text-xl sm:text-2xl font-medium text-[#1F242D] mt-0.5">
              Análisis mensual comparado con estudios científicos
            </h2>
            <p className="text-xs text-[#57606F] mt-1">
              Contrasta únicamente tus datos reales del mes con literatura clínica verificada en buscadores médicos, sin inventar cifras.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onGenerateReport(monthKey)}
            disabled={isGenerating}
            className="min-h-[48px] px-5 py-3 rounded-2xl bg-[#1F242D] text-white text-sm font-medium hover:bg-[#313845] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
            <span>{isGenerating ? 'Consultando evidencia...' : 'Generar análisis clínico'}</span>
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-2xl bg-[#FDF2F4] border border-[#F3BCC8] px-4 py-3 text-sm text-[#7D2940]"
          >
            {errorMessage}
          </div>
        )}

        {isGenerating && (
          <div className="mt-5 space-y-3 animate-pulse" aria-live="polite">
            <div className="h-4 bg-[#F3EFF8] rounded w-1/3" />
            <div className="h-3 bg-[#FCFAF9] rounded w-full" />
            <div className="h-3 bg-[#FCFAF9] rounded w-5/6" />
            <div className="h-3 bg-[#EFF9F4] rounded w-2/3" />
          </div>
        )}

        {!isGenerating && !latestReport && (
          <div className="mt-5 rounded-2xl bg-[#FCFAF9] border border-[#1F242D]/8 p-5 text-sm text-[#57606F]">
            Pulsa «Generar análisis clínico» para obtener una lectura personalizada de tus registros del mes comparada con estudios publicados en fuentes científicas como PubMed, NIH y ACOG.
          </div>
        )}

        {!isGenerating && latestReport && (
          <div className="mt-5 space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#57606F]">
              <span>Mes analizado: {latestReport.monthKey}</span>
              <span aria-hidden="true">·</span>
              <span>
                Generado el {new Date(latestReport.createdAt).toLocaleDateString('es-ES')}
              </span>
            </div>

            <StructuredMarkdown content={latestReport.summaryText} />

            {latestReport.groundingMode === 'clinical-baseline' && (
              <p className="text-xs text-[#57606F] bg-[#FCFAF9] border border-[#1F242D]/8 rounded-xl px-3.5 py-2.5">
                Análisis elaborado con conocimiento clínico establecido (sin búsqueda web en vivo en la cuota actual).
              </p>
            )}

            {latestReport.sources.length > 0 && (
              <div className="pt-4 border-t border-[#1F242D]/8">
                <p className="text-xs font-semibold text-[#1F242D] mb-2.5">
                  Fuentes científicas consultadas
                </p>
                <ul className="space-y-1.5">
                  {latestReport.sources.map((src, idx) => (
                    <li key={idx}>
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[#1F5E4B] hover:underline break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{src.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
