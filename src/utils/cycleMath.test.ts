import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysISO,
  buildComparativeSeries,
  computeBipolarMoodScore,
  computeMoodScoreFromWords,
  computeSymptomsBipolarScore,
  energyLevelToBipolar,
  getUpcomingPredictions,
  predictCycleForDate,
  shouldShowDailyReminder,
  summarizeMonthlyTrends,
} from './cycleMath';
import type { CycleSettings, DailyLog } from '../types/cycle';

const baseSettings: CycleSettings = {
  cycleLengthDays: 28,
  periodLengthDays: 5,
  lastPeriodStart: '2026-11-15',
  reminderEnabled: true,
  reminderTime: '20:00',
};

const sampleLogs: Record<string, DailyLog> = {
  '2026-11-15': {
    date: '2026-11-15',
    flow: 'medium',
    moodWords: ['Cansada', 'Sensible'],
    moodScore: 2,
    energyLevel: 2,
    symptoms: ['Cólicos', 'Fatiga'],
    painLevel: 4,
    note: 'Primer día del periodo.',
  },
  '2026-11-16': {
    date: '2026-11-16',
    flow: 'heavy',
    moodWords: ['Triste', 'Enojada'],
    moodScore: 1,
    energyLevel: 1,
    symptoms: ['Cólicos', 'Dolor lumbar'],
    painLevel: 5,
    note: 'Dolor intenso por la mañana.',
  },
  '2026-11-23': {
    date: '2026-11-23',
    flow: 'none',
    moodWords: ['Serena', 'Energética'],
    moodScore: 5,
    energyLevel: 5,
    symptoms: [],
    painLevel: 0,
    note: 'Muy buena energía en fase folicular.',
  },
  '2026-12-09': {
    date: '2026-12-09',
    flow: 'none',
    moodWords: ['Sensible', 'Irritada'],
    moodScore: 2,
    energyLevel: 2,
    symptoms: ['Hinchazón', 'Sensibilidad mamaria'],
    painLevel: 3,
    note: 'Síntomas premenstruales.',
  },
};

test('computeMoodScoreFromWords and computeBipolarMoodScore compute deterministic scores without emojis', () => {
  assert.equal(computeMoodScoreFromWords(['Serena', 'Equilibrada']), 5);
  assert.equal(computeMoodScoreFromWords(['Irritada', 'Ansiosa']), 1);
  assert.equal(computeMoodScoreFromWords([]), 3);

  assert.equal(computeBipolarMoodScore(['Optimista']), 5);
  assert.equal(computeBipolarMoodScore(['Triste', 'Enojada']), -4.5);
  assert.equal(computeBipolarMoodScore([]), null);
  assert.equal(energyLevelToBipolar(1), -4);
  assert.equal(energyLevelToBipolar(5), 5);
  assert.equal(computeSymptomsBipolarScore(sampleLogs['2026-11-16']), -5);
  assert.equal(computeSymptomsBipolarScore(sampleLogs['2026-11-23']), 0);
});

test('predictCycleForDate identifies phases, ovulation, and future predicted period', () => {
  const day1 = predictCycleForDate('2026-11-15', baseSettings, sampleLogs);
  assert.equal(day1.cycleDay, 1);
  assert.equal(day1.phase, 'menstrual');
  assert.equal(day1.isLoggedPeriod, true);

  const ovulationDay = predictCycleForDate('2026-11-28', baseSettings, sampleLogs);
  assert.equal(ovulationDay.cycleDay, 14);
  assert.equal(ovulationDay.phase, 'ovulation');
  assert.equal(ovulationDay.isOvulationDay, true);

  const predictedStart = predictCycleForDate('2026-12-13', baseSettings, sampleLogs);
  assert.equal(predictedStart.cycleDay, 1);
  assert.equal(predictedStart.isPredictedPeriod, true);
  assert.equal(predictedStart.phase, 'menstrual');
});

test('getUpcomingPredictions returns accurate consecutive cycle windows', () => {
  const windows = getUpcomingPredictions(baseSettings, sampleLogs, '2026-12-10', 2);
  assert.equal(windows.length, 2);
  assert.equal(windows[0].periodStart, '2026-12-13');
  assert.equal(windows[0].periodEnd, '2026-12-17');
  assert.equal(windows[1].periodStart, '2027-01-10');
});

test('buildComparativeSeries aligns 14-day and 28-day humor, ciclo, energía, and síntomas bipolar layers', () => {
  const series28 = buildComparativeSeries(sampleLogs, baseSettings, '2026-12-10', 28);
  assert.equal(series28.length, 28);
  assert.equal(series28[series28.length - 1].date, '2026-12-10');
  const nov16 = series28.find((p) => p.date === '2026-11-16');
  assert.ok(nov16);
  assert.equal(nov16.cycleIntensity, 5);
  assert.equal(nov16.moodBipolar, -4.5);
  assert.equal(nov16.energyBipolar, -4);
  assert.equal(nov16.symptomsBipolar, -5);

  const nov23 = series28.find((p) => p.date === '2026-11-23');
  assert.ok(nov23);
  assert.equal(nov23.moodBipolar, 4);
  assert.equal(nov23.energyBipolar, 5);
  assert.equal(nov23.symptomsBipolar, 0);

  const series14 = buildComparativeSeries(sampleLogs, baseSettings, '2026-12-10', 14);
  assert.equal(series14.length, 14);
  assert.equal(series14[0].date, '2026-11-27');
  assert.equal(series14[series14.length - 1].date, '2026-12-10');
});

test('summarizeMonthlyTrends aggregates factual monthly statistics', () => {
  const summary = summarizeMonthlyTrends(sampleLogs, baseSettings, '2026-11');
  assert.equal(summary.loggedDaysCount, 3);
  assert.equal(summary.periodDaysCount, 2);
  assert.equal(summary.topSymptoms[0].name, 'Cólicos');
  assert.equal(summary.topSymptoms[0].count, 2);
  assert.equal(summary.avgEnergyLevel, 2.7);
});

test('shouldShowDailyReminder triggers only after scheduled time when unlogged', () => {
  const today = '2026-12-10';
  assert.equal(shouldShowDailyReminder(baseSettings, sampleLogs, today, 19 * 60), false);
  assert.equal(shouldShowDailyReminder(baseSettings, sampleLogs, today, 20 * 60 + 5), true);

  const loggedToday: Record<string, DailyLog> = {
    ...sampleLogs,
    [today]: {
      date: today,
      flow: 'none',
      moodWords: ['Serena'],
      moodScore: 5,
      symptoms: [],
      painLevel: 0,
      note: 'Tranquila hoy.',
    },
  };
  assert.equal(shouldShowDailyReminder(baseSettings, loggedToday, today, 21 * 60), false);
  assert.equal(addDaysISO('2026-12-10', 3), '2026-12-13');
});
