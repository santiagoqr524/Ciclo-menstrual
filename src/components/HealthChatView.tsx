import { useState } from 'react';
import { ExternalLink, Send } from 'lucide-react';
import type { ChatMessage } from '../types/cycle';

interface HealthChatViewProps {
  messages: ChatMessage[];
  isSending: boolean;
  errorMessage: string | null;
  onSendMessage: (text: string) => Promise<void>;
}

const SUGGESTED_QUESTIONS = [
  '¿Por qué cambian mis emociones durante la fase lútea?',
  '¿Qué dice la evidencia científica sobre aliviar cólicos menstruales?',
  '¿Es normal tener fatiga o migraña antes del periodo?',
  '¿Cuándo conviene consultar por cambios en la duración del ciclo?',
];

export function HealthChatView({
  messages,
  isSending,
  errorMessage,
  onSendMessage,
}: HealthChatViewProps) {
  const [input, setInput] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  return (
    <section
      aria-label="Asistente educativo sobre ciclo menstrual y síntomas"
      className="rounded-3xl bg-white border border-[#1F242D]/8 p-4 sm:p-6 shadow-[0_1px_3px_rgba(31,36,45,0.04)] flex flex-col min-h-[460px] sm:min-h-[540px]"
    >
      <div className="pb-3.5 sm:pb-4 border-b border-[#1F242D]/8">
        <p className="text-xs font-medium text-[#1F5E4B]">Orientación basada en evidencia</p>
        <h2 className="text-xl sm:text-2xl font-medium text-[#1F242D] mt-0.5">
          Consulta sobre tu ciclo y síntomas
        </h2>
        <p className="text-xs text-[#57606F] mt-1">
          Pregunta dudas sobre fases hormonales, dolor, estado de ánimo o hábitos de cuidado. Las respuestas educativas se apoyan en fuentes clínicas verificadas y no sustituyen valoración médica.
        </p>
      </div>

      {/* Messages feed */}
      <div className="flex-1 py-3.5 sm:py-5 space-y-3 sm:space-y-4 overflow-y-auto max-h-[38dvh] sm:max-h-[460px]">
        {messages.length === 0 && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#FCFAF9] border border-[#1F242D]/8 p-4 text-sm text-[#57606F]">
              Puedes escribir tu pregunta abajo o elegir uno de estos temas frecuentes para comenzar:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendMessage(q)}
                  className="min-h-[44px] text-left rounded-2xl border border-[#1F242D]/10 bg-[#FDF2F4]/60 hover:bg-[#FCE4E9] px-4 py-3 text-xs font-medium text-[#7D2940] transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  isUser
                    ? 'bg-[#FCE4E9] text-[#4C1726]'
                    : 'bg-[#EFF9F4] text-[#1F242D] border border-[#CDE9DC]'
                }`}
              >
                {msg.text}

                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-[#1F242D]/10 space-y-1">
                    <p className="text-[11px] font-medium text-[#1F5E4B]">Fuentes consultadas</p>
                    {msg.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[11px] text-[#1F5E4B] hover:underline break-all"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span>{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <span className="text-[11px] text-[#8A92A0] mt-1 px-1 tabular-nums">
                {isUser ? 'Tú' : 'Asistente'} · {msg.timestamp}
              </span>
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-start">
            <div className="rounded-2xl bg-[#EFF9F4] border border-[#CDE9DC] px-4 py-3 text-xs text-[#1F5E4B]">
              Buscando evidencia clínica y redactando respuesta...
            </div>
          </div>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-3 rounded-xl bg-[#FDF2F4] border border-[#F3BCC8] px-3.5 py-2.5 text-xs text-[#7D2940]"
        >
          {errorMessage}
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="pt-3 border-t border-[#1F242D]/8 flex items-center gap-2">
        <label htmlFor="health-chat-input" className="sr-only">
          Escribe tu pregunta sobre el ciclo menstrual
        </label>
        <input
          id="health-chat-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Escribe tu duda sobre síntomas, fases o bienestar..."
          className="flex-1 min-h-[48px] rounded-2xl border border-[#1F242D]/12 bg-[#FCFAF9] px-4 py-2.5 text-sm text-[#1F242D] placeholder:text-[#8A92A0] focus:bg-white focus:border-[#3B9679] focus:outline-none"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          aria-label="Enviar consulta"
          className="min-h-[48px] min-w-[48px] px-4 rounded-2xl bg-[#1F242D] text-white text-sm font-medium hover:bg-[#313845] disabled:opacity-50 inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Enviar</span>
        </button>
      </form>
    </section>
  );
}
