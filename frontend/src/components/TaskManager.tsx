import { useState } from 'react';
import { CheckCircle2, Circle, ListTodo, Plus, Trash2 } from 'lucide-react';
import type { TaskItem } from '../types/jarvis';

interface TaskManagerProps {
  tasks: TaskItem[];
  onAdd: (title: string) => void;
  onToggle: (id: number, completed: boolean) => void;
  onDelete: (id: number) => void;
}

export function TaskManager({ tasks, onAdd, onToggle, onDelete }: TaskManagerProps) {
  const [title, setTitle] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd(title.trim());
    setTitle('');
  };

  return (
    <div className="hud-panel p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <ListTodo className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">Task Manager</h2>
        </div>
        <span className="font-mono text-[11px] text-slate-400">{tasks.filter((t) => !t.completed).length} active</span>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-1.5 mb-3">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a task..."
          className="flex-1 bg-slate-900/80 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          aria-label="Add task"
          className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 transition"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
        {tasks.length === 0 ? (
          <p className="text-xs font-mono text-slate-500 text-center py-4">No tasks yet.</p>
        ) : (
          tasks.map((task) => (
            <div
              key={task.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800/80 text-xs"
            >
              <button
                type="button"
                onClick={() => onToggle(task.id, !task.completed)}
                className="flex items-center gap-2 text-left flex-1 min-w-0"
              >
                {task.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-cyan-400 shrink-0" />
                )}
                <span className={`truncate ${task.completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                  {task.title}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(task.id)}
                aria-label="Delete task"
                className="text-slate-500 hover:text-red-400 transition"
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

