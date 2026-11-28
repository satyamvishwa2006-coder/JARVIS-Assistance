import { useState } from 'react';
import { Brain, Plus, Trash2 } from 'lucide-react';
import type { MemoryItem } from '../types/jarvis';

interface MemoryPanelProps {
  memories: MemoryItem[];
  onAdd: (content: string) => void;
  onDelete: (id: number) => void;
  onClearAll: () => void;
}

export function MemoryPanel({ memories, onAdd, onDelete, onClearAll }: MemoryPanelProps) {
  const [text, setText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim());
    setText('');
  };

  return (
    <div className="hud-panel p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">Jarvis Memory</h2>
        </div>
        {memories.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-mono text-slate-400 hover:text-red-300 transition"
          >
            Clear All
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-1.5 mb-3">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Save user-approved memory..."
          className="flex-1 bg-slate-900/80 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          aria-label="Save memory"
          className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 transition"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
        {memories.length === 0 ? (
          <p className="text-xs font-mono text-slate-500 text-center py-3">
            No saved memories. Say “Remember that...” to store preferences.
          </p>
        ) : (
          memories.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800/80 text-xs"
            >
              <span className="text-slate-200 truncate">{m.content}</span>
              <button
                type="button"
                onClick={() => onDelete(m.id)}
                aria-label="Delete memory"
                className="text-slate-500 hover:text-red-400 transition shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

