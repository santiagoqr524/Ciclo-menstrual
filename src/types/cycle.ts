export type FlowIntensity = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';

export type MoodWord =
  | 'Serena'
  | 'Energética'
  | 'Concentrada'
  | 'Optimista'
  | 'Equilibrada'
  | 'Sensible'
  | 'Melancólica'
  | 'Irritada'
  | 'Ansiosa'
  | 'Cansada'
  | 'Vulnerable'
  | 'Motivada';

export type SymptomName =
  | 'Cólicos'
  | 'Dolor lumbar'
  | 'Migraña'
  | 'Fatiga'
  | 'Hinchazón'
  | 'Sensibilidad mamaria'
  | 'Náuseas'
  | 'Insomnio'
  | 'Tensión muscular'
  | 'Acné hormonal';

export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';

export interface DailyLog {
  date: string; // YYYY-MM-DD
  flow: FlowIntensity;
  moodWords: MoodWord[];
  moodScore: number; // 1 to 5
  symptoms: SymptomName[];
  painLevel: number; // 0 to 5
  note: string;
  updatedAt?: string;
}

export interface CycleSettings {
  cycleLengthDays: number;
  periodLengthDays: number;
  lastPeriodStart: string; // YYYY-MM-DD
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM
}

export interface GroundedSource {
  title: string;
  url: string;
}

export interface AiClinicalReport {
  id?: string;
  monthKey: string; // YYYY-MM
  summaryText: string;
  sources: GroundedSource[];
  groundingMode?: 'web-search' | 'clinical-baseline';
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: GroundedSource[];
  groundingMode?: 'web-search' | 'clinical-baseline';
  timestamp: string;
}
