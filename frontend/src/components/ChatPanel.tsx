import { useEffect, useRef, useState } from 'react';
import { Send, Trash2, Sparkles, GraduationCap } from 'lucide-react';
import type { ChatMessage, ConversationMode } from '../types/jarvis';

interface ChatPanelProps {
  messages: ChatMessage[];
  isThinking: boolean;
  conversationMode: ConversationMode;
  onSend: (text: string) => void;
  onClearChat: () => void;
}

const STUDENT_PROMPTS = [
  'Prepare 5 viva questions on DBMS normalization',
  'Explain operating system deadlocks in Hinglish',
  'Give me a short note on artificial intelligence',
  'Create a 7-day study plan for Data Structures',
];

export function ChatPanel({ messages, isThinking, conversationMode, onSend, onClearChat }: ChatPanelProps) {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setInput('');
  };

  return (
    <div className="hud-panel p-4 flex flex-col h-[500px] lg:h-[540px]">
      <div className="flex items-center justify-between pb-3 border-b border-cyan-500/20">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">
            Neural Interface // {conversationMode.replace('_', ' ')}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClearChat}
          className="text-xs font-mono text-slate-400 hover:text-red-300 flex items-center gap-1 transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>
      </div>

      {/* Study Mode Quick Presets */}
      {conversationMode === 'study' && (
        <div className="py-2 border-b border-orange-500/20 flex flex-wrap gap-1.5 items-center">
          <span className="text-[11px] font-mono text-orange-300 flex items-center gap-1 mr-1">
            <GraduationCap className="w-3.5 h-3.5" />
            Study:
          </span>
          {STUDENT_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onSend(p)}
              className="text-[11px] font-mono px-2 py-0.5 rounded bg-orange-500/10 border border-orange-400/30 text-orange-200 hover:bg-orange-500/20 transition"
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-3 space-y-3 pr-1">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 px-6">
            <p className="font-hud text-sm text-cyan-300/80 mb-1">JARVIS NEURAL CORE READY</p>
            <p className="text-xs font-mono max-w-md">
              Click the core orb or type below. Ask anything naturally, follow up with “why?” or “make it shorter”, or interrupt JARVIS anytime.
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  isUser
                    ? 'bg-cyan-500/15 border border-cyan-400/40 text-cyan-50'
                    : 'bg-slate-900/85 border border-slate-700/70 text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-400/90">
                    {isUser
                      ? 'You'
                      : `JARVIS${
                          msg.ai_source === 'demo'
                            ? ' [DEMO]'
                            : msg.ai_source === 'command'
                            ? ' [CMD]'
                            : msg.ai_source === 'nvidia'
                            ? ' [NVIDIA]'
                            : ''
                        }`}
                  </span>
                </div>
                {msg.content}
              </div>
            </div>
          );
        })}

        {isThinking && (
          <div className="flex justify-start">
            <div className="rounded-xl px-3.5 py-2.5 bg-slate-900/85 border border-orange-500/30 text-orange-200 text-xs font-mono flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-orange-400 animate-ping" />
              JARVIS is thinking...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="pt-3 border-t border-cyan-500/20 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            conversationMode === 'study'
              ? 'Ask a viva, Hinglish, or coding question...'
              : 'Speak or type a message to JARVIS...'
          }
          className="flex-1 bg-slate-900/80 border border-cyan-500/30 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="px-4 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40 flex items-center gap-1.5 text-sm font-mono transition"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </form>
    </div>
  );
}
