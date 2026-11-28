import { useState } from 'react';
import { Plus, StickyNote, Trash2 } from 'lucide-react';
import type { NoteItem } from '../types/jarvis';

interface NotesPanelProps {
  notes: NoteItem[];
  onAdd: (title: string, content: string) => void;
  onDelete: (id: number) => void;
}

export function NotesPanel({ notes, onAdd, onDelete }: NotesPanelProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    onAdd(title.trim() || 'Quick Note', content.trim());
    setTitle('');
    setContent('');
  };

  return (
    <div className="hud-panel p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <StickyNote className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">Notes</h2>
        </div>
        <span className="font-mono text-[11px] text-slate-400">{notes.length} saved</span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-1.5 mb-3">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Note title (optional)"
          className="w-full bg-slate-900/80 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <div className="flex gap-1.5">
          <input
            type="text"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write a note..."
            className="flex-1 bg-slate-900/80 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            aria-label="Save note"
            className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 transition"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </form>

      <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
        {notes.length === 0 ? (
          <p className="text-xs font-mono text-slate-500 text-center py-4">No notes saved yet.</p>
        ) : (
          notes.map((n) => (
            <div key={n.id} className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/80 text-xs">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-mono text-cyan-300 font-medium truncate">{n.title}</span>
                <button
                  type="button"
                  onClick={() => onDelete(n.id)}
                  aria-label="Delete note"
                  className="text-slate-500 hover:text-red-400 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-slate-300 whitespace-pre-wrap">{n.content}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

