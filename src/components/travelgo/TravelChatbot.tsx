import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { MessageSquare, Send, Sparkles, Trash2, X } from 'lucide-react';
import type { PageRoute } from '../../types.ts';
import type { HubTab } from './TravelHubPage.tsx';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
  mode?: 'ai' | 'rule-based';
}

interface TravelChatbotProps {
  onNavigate?: (page: PageRoute) => void;
  onOpenHub?: (tab: HubTab) => void;
}

const STARTER_PROMPTS = [
  'Which packages are under $1,200?',
  'Show active coupon codes',
  'How do I book or cancel a trip?',
];

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-2" />;
    const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ');
    const content = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : line;
    const parts = content.split(/(\*\*[^*]+\*\*)/g);
    const rendered = parts.map((part, j) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={j} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={j}>{part}</span>;
    });

    if (isBullet) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="text-sky-400 mt-0.5 shrink-0">•</span>
          <span>{rendered}</span>
        </div>
      );
    }
    return <p key={i}>{rendered}</p>;
  });
}

export function TravelChatbot({ onNavigate, onOpenHub }: TravelChatbotProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [assistantMode, setAssistantMode] = useState<'ai' | 'rule-based'>('ai');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I am your TravelGo assistant. Ask about destinations, active coupons, booking steps, or let me help you navigate.',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text };
    const assistantId = `a-${Date.now() + 1}`;
    const historyPayload = [...messages, userMsg]
      .filter((m) => m.id !== 'welcome' && !m.error)
      .slice(-12)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', text: '' }]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: historyPayload }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error((errData as { error?: string }).error || 'Unable to reach assistant right now.');
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let detectedMode: 'ai' | 'rule-based' = 'ai';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() || '';

          for (const evt of events) {
            const line = evt.split('\n').find((l) => l.startsWith('data: '));
            if (!line) continue;
            const raw = line.slice(6).trim();
            if (raw === '[DONE]') continue;
            const parsed = JSON.parse(raw) as { delta?: string; mode?: 'ai' | 'rule-based'; error?: string };
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.mode) detectedMode = parsed.mode;
            if (parsed.delta) {
              accumulated += parsed.delta;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, text: accumulated, mode: detectedMode } : m))
              );
            }
          }
        }
        setAssistantMode(detectedMode);
      } else {
        const data = (await response.json()) as { reply?: string; mode?: 'ai' | 'rule-based' };
        const mode = data.mode || 'rule-based';
        setAssistantMode(mode);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: data.reply || 'No response received.', mode } : m
          )
        );
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Something went wrong.';
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, text: errText, error: true } : m))
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: 'Conversation cleared. How can I help you plan your next TravelGo trip?',
      },
    ]);
  };

  const go = (page: PageRoute) => {
    if (onNavigate) {
      onNavigate(page);
      setOpen(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open ? (
        <section
          aria-label="TravelGo AI Assistant"
          className="w-[min(92vw,410px)] h-[min(78vh,610px)] flex flex-col rounded-2xl border border-slate-700/80 bg-[#0B1526] text-slate-100 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-[#0E1B30]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-teal-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white truncate">TravelGo Assistant</h2>
                <p className="text-[11px] text-slate-400 truncate">
                  {assistantMode === 'rule-based' ? 'Catalog rule-based mode' : 'Itineraries, offers & navigation'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={clearChat}
                aria-label="Clear chat"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Navigation Links */}
          {(onNavigate || onOpenHub) && (
            <div className="flex items-center gap-1.5 px-3 py-2 border-b border-slate-800/80 bg-[#0A1426] overflow-x-auto">
              {onOpenHub &&
                ([
                  ['all', 'All-in-One'],
                  ['flight', 'Flights'],
                  ['train', 'Trains'],
                  ['bus', 'Buses'],
                  ['hotel', 'Hotels'],
                ] as [HubTab, string][]).map(([hubMode, label]) => (
                  <button
                    key={hubMode}
                    type="button"
                    onClick={() => {
                      onOpenHub(hubMode);
                      setOpen(false);
                    }}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#12223C] text-[#A5E8F5] border border-[#39A9DB]/40 hover:border-[#FF9F43] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              {onNavigate &&
                ([
                  ['destinations', 'Destinations'],
                  ['packages', 'Packages'],
                  ['offers', 'Offers'],
                ] as [PageRoute, string][]).map(([route, label]) => (
                  <button
                    key={route}
                    type="button"
                    onClick={() => go(route)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#12223C] text-sky-300 border border-slate-700/80 hover:border-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed space-y-1.5 ${
                    m.role === 'user'
                      ? 'bg-sky-600 text-white rounded-br-sm'
                      : m.error
                      ? 'bg-rose-950/60 border border-rose-800 text-rose-200 rounded-bl-sm'
                      : 'bg-[#12223C] border border-slate-700/70 text-slate-200 rounded-bl-sm'
                  }`}
                >
                  {m.text ? (
                    renderFormattedText(m.text)
                  ) : (
                    <span className="text-slate-400 text-xs">Thinking...</span>
                  )}
                </div>
              </div>
            ))}

            {messages.length === 1 && (
              <div className="pt-2 space-y-2">
                <div className="text-[11px] font-medium text-slate-400">Try asking</div>
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-slate-200 bg-[#102038] border border-slate-700/80 hover:border-sky-500/60 hover:bg-[#152A49] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Composer */}
          <form onSubmit={handleSubmit} className="p-3 border-t border-slate-800 bg-[#0E1B30]">
            <div className="flex items-end gap-2 bg-[#081222] border border-slate-700 rounded-xl px-3 py-2 focus-within:border-sky-500">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about destinations, coupons, or booking..."
                className="flex-1 resize-none bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none max-h-28"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="btn-3d p-2 rounded-lg disabled:opacity-40 shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open TravelGo AI chat assistant"
          className="btn-3d flex items-center gap-2.5 px-4 py-3 rounded-full text-sm font-semibold shadow-2xl cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Ask AI</span>
        </button>
      )}
    </div>
  );
}
