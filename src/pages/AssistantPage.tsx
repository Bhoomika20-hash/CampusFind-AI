import React, { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { t } from '../i18n/translations.ts';
import { apiFetch } from '../lib/api.ts';
import type { Language } from '../types.ts';

interface AssistantPageProps {
  lang: Language;
  onNavigate: (path: string) => void;
}

interface AssistantSuggestion {
  id: number;
  reportType: string;
  title: string;
  category: string;
  color: string;
  location: string;
  eventDate: string;
  status: string;
  matchReasons: string[];
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  suggestions?: AssistantSuggestion[];
  extracted?: {
    itemName?: string;
    category?: string;
    color?: string;
    location?: string;
  };
}

export const AssistantPage: React.FC<AssistantPageProps> = ({ lang, onNavigate }) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text:
        lang === 'ta'
          ? 'வணக்கம்! நீங்கள் தொலைத்த அல்லது கண்டெடுத்த பொருளை இயல்பான தமிழிலோ ஆங்கிலத்திலோ விவரிக்கவும். நேரடி PostgreSQL தரவுத்தளத்தில் தேடி பொருந்தும் பொருட்களைக் காட்டுவேன்.'
          : 'Hello! Describe the item you lost or found in plain English or Tamil (e.g., "Silver laptop near Central Library" or "Navy wallet in Commons"). I will search real CampusFind PostgreSQL records and guide your claim.',
    },
  ]);

  const quickPrompts =
    lang === 'ta'
      ? [
          'மத்திய நூலகத்தில் வெள்ளி மடிக்கணினி கிடைத்ததா?',
          'நீல நிற பணப்பை தொலைந்துவிட்டது',
          'பொருளுக்கு உரிமை கோருவது எப்படி?',
        ]
      : [
          'Did anyone find a silver laptop near Central Library?',
          'Looking for a navy leather wallet at Student Commons',
          'How do I claim an item and verify handover?',
        ];

  const sendMessage = async (msgText: string) => {
    const clean = msgText.trim();
    if (!clean || sending) return;

    const nextTurns: ChatTurn[] = [...turns, { role: 'user', text: clean }];
    setTurns(nextTurns);
    setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{
        reply: string;
        suggestions: AssistantSuggestion[];
        extractedEntities: ChatTurn['extracted'];
      }>('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: clean,
          language: lang,
          history: nextTurns.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          suggestions: res.suggestions || [],
          extracted: res.extractedEntities,
        },
      ]);
    } catch (err) {
      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Assistant encountered a connection issue.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033]">{t(lang, 'assistantTitle')}</h1>
          <p className="text-sm text-[#4F5D75] mt-1">
            Natural-language bilingual assistant querying live PostgreSQL item records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/report/lost')}
          className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#D8DCF0] bg-white text-[#172033] hover:border-[#6C5CE7] cursor-pointer"
        >
          File Report Manually
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {quickPrompts.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => sendMessage(qp)}
            className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#E5E7F2] text-[#4F5D75] hover:border-[#6C5CE7] hover:text-[#172033] cursor-pointer"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Chat Transcript */}
      <div className="bg-white border border-[#E5E7F2] rounded-xl p-5 sm:p-6 space-y-5 min-h-[380px] max-h-[540px] overflow-y-auto">
        {turns.map((turn, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                turn.role === 'user'
                  ? 'bg-[#6C5CE7] text-white'
                  : 'bg-[#F7F7FF] border border-[#E5E7F2] text-[#172033]'
              }`}
            >
              {turn.role === 'assistant' && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6C5CE7] mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Recovery Assistant</span>
                </div>
              )}
              <div className="whitespace-pre-wrap">{turn.text}</div>

              {turn.extracted &&
                (turn.extracted.category || turn.extracted.color || turn.extracted.location) && (
                  <div className="mt-2 pt-2 border-t border-[#E5E7F2] text-[11px] text-[#4F5D75]">
                    Detected:{' '}
                    {[turn.extracted.category, turn.extracted.color, turn.extracted.location]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
            </div>

            {turn.suggestions && turn.suggestions.length > 0 && (
              <div className="mt-3 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                {turn.suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onNavigate(`/items/${s.id}`)}
                    className="text-left p-3.5 rounded-lg bg-white border border-[#D8DCF0] hover:border-[#6C5CE7] transition-colors cursor-pointer space-y-1"
                  >
                    <div className="text-xs text-[#4F5D75]">
                      <span className="font-semibold text-[#6C5CE7]">{s.reportType.toUpperCase()}</span>
                      <span className="mx-1.5">·</span>
                      <span>{s.category}</span>
                      <span className="mx-1.5">·</span>
                      <span>{s.status}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#172033]">{s.title}</div>
                    <div className="text-xs text-[#4F5D75]">
                      {s.location} · {s.eventDate}
                    </div>
                    {s.matchReasons.length > 0 && (
                      <div className="text-[11px] text-[#008C74] font-medium pt-0.5">
                        Matched on: {s.matchReasons.join(', ')}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {sending && (
          <div className="text-xs text-[#4F5D75]">Searching CampusFind PostgreSQL database...</div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            lang === 'ta'
              ? 'உங்கள் பொருளைப் பற்றி தமிழில் அல்லது ஆங்கிலத்தில் கேளுங்கள்...'
              : 'Describe your lost/found item or ask how to claim...'
          }
          className="flex-1 text-sm bg-white border border-[#D8DCF0] rounded-xl px-4 py-3 focus:outline-none focus:border-[#6C5CE7]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="px-5 py-3 rounded-xl bg-[#6C5CE7] hover:bg-[#5B4BD6] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
};
