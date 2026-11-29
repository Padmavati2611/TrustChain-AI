import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Send, Trash2, AlertTriangle, Bot, User } from 'lucide-react';
import type { AssistantScanContext } from '../services/aiService.ts';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
}

interface AiSideAssistantProps {
  context: AssistantScanContext;
  title?: string;
}

export const AiSideAssistant: React.FC<AiSideAssistantProps> = ({
  context,
  title = 'TrustChain AI Side Assistant',
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          context,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI Assistant could not respond.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          model: data.model,
        },
      ]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI Assistant.');
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = context.rawPayload || context.platformName
    ? [
        'Explain this scan & platform',
        'Is this safe to trust?',
        'How do I verify authenticity?',
        'Summarize platform & reviews',
      ]
    : [
        'What QR & barcode formats work?',
        'How does TrustChain verify certificates?',
        'How do you detect UPI vs Certificate QRs?',
        'What should I check before trusting a scan?',
      ];

  return (
    <aside className="rounded-xl border border-slate-800 bg-[#0D1424] flex flex-col h-full min-h-[540px] max-h-[820px] lg:sticky lg:top-6">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg border border-cyan-500/35 bg-cyan-500/10 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{title}</h3>
            <p className="text-[11px] text-slate-400 truncate">
              {context.platformName
                ? `Inspecting: ${context.platformName}`
                : 'Ready for QR, Barcode & Document Q&A'}
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setErrorMsg(null);
            }}
            title="Clear conversation"
            className="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Active Context Strip */}
      <div className="px-4 py-2.5 border-b border-slate-800 bg-[#070B14] text-[11px] space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">Active Context</span>
          <span className="font-mono text-cyan-300 truncate max-w-[190px]">
            {context.category || (context.sourceView === 'document-upload' ? 'Document Upload' : 'Scanner Ready')}
          </span>
        </div>
        {context.rawPayload && (
          <p className="font-mono text-slate-300 truncate">{context.rawPayload}</p>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap gap-1.5">
        {quickPrompts.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void sendPrompt(q)}
            className="text-left rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 disabled:opacity-50 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation History */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && !loading && (
          <div className="rounded-lg border border-dashed border-slate-800 bg-[#070B14] p-4 text-xs text-slate-400 space-y-2">
            <p className="font-semibold text-slate-200">Ask the AI Assistant</p>
            <p className="leading-relaxed">
              Scan any QR code, barcode, or upload a certificate document on the left. Ask me about the detected platform, safety risks, payment URIs, or verification steps.
            </p>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex items-start gap-2.5 text-xs ${
              m.role === 'user' ? 'justify-end' : 'justify-start'
            }`}
          >
            {m.role === 'assistant' && (
              <div className="w-6 h-6 rounded-md border border-cyan-500/30 bg-cyan-500/10 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5 text-cyan-400" />
              </div>
            )}

            <div
              className={`max-w-[85%] rounded-lg px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-cyan-500/15 border border-cyan-500/35 text-slate-100'
                  : 'bg-[#070B14] border border-slate-800 text-slate-200'
              }`}
            >
              <p>{m.content}</p>
              {m.model && (
                <p className="mt-1.5 text-[10px] font-mono text-slate-500">Model: {m.model}</p>
              )}
            </div>

            {m.role === 'user' && (
              <div className="w-6 h-6 rounded-md border border-slate-700 bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-3.5 h-3.5 text-slate-300" />
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-cyan-300">
            <Bot className="w-4 h-4 shrink-0" />
            <span>Analyzing scan &amp; platform context...</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 p-3 flex items-start gap-2 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="p-3 border-t border-slate-800 flex items-center gap-2 bg-[#070B14] rounded-b-xl"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this QR, barcode, or platform..."
          className="flex-1 rounded-lg border border-slate-700 bg-[#0D1424] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message to AI Assistant"
          className="inline-flex items-center justify-center rounded-lg bg-cyan-500 p-2 text-slate-950 hover:bg-cyan-400 disabled:opacity-45 shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
};
