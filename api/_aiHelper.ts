import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface GroundedSource {
  title: string;
  url: string;
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function extractGroundedSources(response: unknown): GroundedSource[] {
  const candidate = (
    response as {
      candidates?: Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
    }
  )?.candidates?.[0];
  const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        title: title || uri,
        url: uri,
      });
    }
  }
  return sources.slice(0, 8);
}

export function getApiErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = Number((error as { status?: unknown }).status);
    if (status >= 400 && status < 600) return status;
  }
  return 500;
}

export async function generateWithOptionalSearch(
  ai: GoogleGenAI,
  contents: unknown,
  systemInstruction: string,
  baselineNote: string
) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contents as string,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return {
      text: response.text?.trim() ?? '',
      sources: extractGroundedSources(response),
      groundingMode: 'web-search' as const,
    };
  } catch (err) {
    const status = getApiErrorStatus(err);
    if (status !== 429) {
      throw err;
    }
    const fallbackResponse = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contents as string,
      config: {
        systemInstruction: `${systemInstruction}\n\n${baselineNote}`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return {
      text: fallbackResponse.text?.trim() ?? '',
      sources: [] as GroundedSource[],
      groundingMode: 'clinical-baseline' as const,
    };
  }
}

export async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export async function runAnalyzeCycle(body: Record<string, unknown>): Promise<{
  status: number;
  payload: unknown;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      payload: {
        error: 'El servicio de inteligencia artificial requiere configurar GEMINI_API_KEY en las variables de entorno.',
      },
    };
  }

  const { monthKey, trendsSummary, recentLogs, settings } = body;
  if (!trendsSummary || typeof monthKey !== 'string') {
    return {
      status: 400,
      payload: { error: 'Faltan los datos mensuales para realizar el análisis.' },
    };
  }

  const systemInstruction = `Eres una especialista en salud menstrual y divulgación médica basada en evidencia científica.
Tu tarea es redactar un análisis claro, cálido y riguroso en español sobre las tendencias menstruales de una usuaria.

REGLAS ESTRICTAS ANTI-ALUCINACIÓN:
1. Usa EXCLUSIVAMENTE los datos reales proporcionados en el JSON de tendencias y registros recientes. Si un dato no aparece o es nulo, indícalo claramente ("sin registros suficientes en esta fase") en lugar de inventar cifras o síntomas.
2. Apóyate en literatura clínica reconocida y consensos médicos reales (PubMed/NCBI, NIH, ACOG, OMS/WHO, Mayo Clinic) para explicar los patrones observados (por ejemplo: relación entre fase lútea, progesterona, prostaglandinas, dolor menstrual, migraña menstrual o variaciones del estado de ánimo).
3. No inventes nombres de estudios específicos, autores, URLs ni porcentajes que no hayas verificado. Cita el contexto fisiológico y clínico con precisión y rigor.
4. No realices diagnósticos médicos definitivos. Incluye una breve nota final recomendando consultar con ginecología ante dolor incapacitante, sangrado muy abundante o cambios bruscos.
5. Estructura la respuesta en 4 apartados claros en Markdown ligero (sin usar tablas complejas ni emojis):
   - ## Resumen de tus registros del mes
   - ## Patrones por fase del ciclo
   - ## Comparación con evidencia científica publicada
   - ## Sugerencias prácticas de seguimiento`;

  const userPrompt = `Analiza el mes ${monthKey} con estos datos verificados de la usuaria:

Configuración del ciclo:
${JSON.stringify(settings ?? {}, null, 2)}

Resumen estadístico calculado:
${JSON.stringify(trendsSummary, null, 2)}

Registros diarios recientes (máximo 30 días):
${JSON.stringify(Array.isArray(recentLogs) ? recentLogs.slice(0, 31) : [], null, 2)}

Por favor compara estos patrones reales con la evidencia clínica establecida y redacta el análisis.`;

  try {
    const result = await generateWithOptionalSearch(
      ai,
      userPrompt,
      systemInstruction,
      'IMPORTANTE: No tienes búsqueda web activa en este turno; no incluyas URLs ni inventes títulos de artículos o autores específicos. Limítate al consenso fisiológico y guías clínicas establecidas (ACOG, OMS, NIH).'
    );

    if (!result.text) {
      return {
        status: 502,
        payload: { error: 'No se pudo generar el texto del análisis en este momento.' },
      };
    }

    return {
      status: 200,
      payload: {
        summaryText: result.text,
        sources: result.sources,
        groundingMode: result.groundingMode,
      },
    };
  } catch (error) {
    const status = getApiErrorStatus(error);
    console.error('Error en /api/ai/analyze:', error);
    if (status === 429) {
      return {
        status: 429,
        payload: {
          error: 'Se alcanzó el límite de cuota de la clave API. Revisa tu plan o clave en las variables de entorno.',
        },
      };
    }
    if (status === 400 || status === 403) {
      return {
        status,
        payload: {
          error: 'La clave API no es válida o no tiene permisos. Verifica GEMINI_API_KEY.',
        },
      };
    }
    return {
      status: 500,
      payload: {
        error: 'Ocurrió un error al consultar la evidencia científica. Intenta nuevamente en unos segundos.',
      },
    };
  }
}

export async function runHealthChat(body: Record<string, unknown>): Promise<{
  status: number;
  payload: unknown;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      payload: {
        error: 'El asistente requiere configurar GEMINI_API_KEY en las variables de entorno.',
      },
    };
  }

  const { messages, contextSummary } = body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return {
      status: 400,
      payload: { error: 'Envía al menos un mensaje para iniciar la consulta.' },
    };
  }

  const sanitizedHistory = messages
    .slice(-10)
    .filter((m: unknown): m is { role: 'user' | 'assistant'; text: string } => {
      if (!m || typeof m !== 'object') return false;
      const msg = m as Record<string, unknown>;
      return (
        (msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.text === 'string' &&
        msg.text.trim().length > 0
      );
    });

  if (sanitizedHistory.length === 0) {
    return {
      status: 400,
      payload: { error: 'El mensaje no puede estar vacío.' },
    };
  }

  const systemInstruction = `Eres una asistente de educación y bienestar menstrual basada en evidencia científica, con tono empático, claro y respetuoso en español.
No uses emojis ni caritas en tus respuestas.

REGLAS DE VERACIDAD Y SEGURIDAD:
1. Fundamenta tus explicaciones sobre fisiología del ciclo menstrual, dismenorrea, síndrome premenstrual (SPM), trastorno disfórico premenstrual (TDPM), fases hormonales, ovulación y hábitos de bienestar en consenso médico real (ACOG, NIH, OMS, Mayo Clinic).
2. Nunca inventes cifras, diagnósticos, URLs ni estudios. Si algo depende de la historia clínica personal, dilo con transparencia.
3. Si la usuaria pregunta por sus propios registros, apóyate únicamente en el contexto resumido proporcionado a continuación.
4. Siempre aclara que la orientación es educativa y no sustituye una valoración ginecológica presencial, especialmente ante señales de alerta (dolor severo que impide actividades, sangrado > 7 días o empapar una compresa cada hora, fiebre o mareos intensos).

Contexto actual del ciclo de la usuaria:
${JSON.stringify(contextSummary ?? {}, null, 2)}`;

  const contents = sanitizedHistory.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text.slice(0, 1500) }],
  }));

  try {
    const result = await generateWithOptionalSearch(
      ai,
      contents,
      systemInstruction,
      'IMPORTANTE: No tienes búsqueda web activa en este turno; no incluyas URLs ni inventes referencias bibliográficas específicas. Responde con base en conocimiento clínico establecido.'
    );

    if (!result.text) {
      return {
        status: 502,
        payload: { error: 'No se recibió respuesta del asistente.' },
      };
    }

    return {
      status: 200,
      payload: {
        reply: result.text,
        sources: result.sources,
        groundingMode: result.groundingMode,
      },
    };
  } catch (error) {
    const status = getApiErrorStatus(error);
    console.error('Error en /api/ai/chat:', error);
    if (status === 429) {
      return {
        status: 429,
        payload: {
          error: 'Se alcanzó el límite de cuota de la clave API. Revisa las variables de entorno.',
        },
      };
    }
    return {
      status: 500,
      payload: {
        error: 'No se pudo procesar tu consulta en este momento. Intenta nuevamente.',
      },
    };
  }
}
