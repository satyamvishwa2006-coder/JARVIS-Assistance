import { Terminal } from 'lucide-react';
import type { ActivityLogItem } from '../types/jarvis';

interface ActivityLogProps {
  logs: ActivityLogItem[];
}

export function ActivityLog({ logs }: ActivityLogProps) {
  return (
    <div className="hud-panel p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <Terminal className="w-4 h-4 text-cyan-400" />
        <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">Activity Log</h2>
      </div>
      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 font-mono text-[11px]">
        {logs.length === 0 ? (
          <p className="text-slate-500 text-center py-3">No recorded events yet.</p>
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              className="flex items-start justify-between gap-2 px-2 py-1 rounded bg-slate-900/50 border border-slate-800/70"
            >
              <div className="min-w-0">
                <span className={log.status === 'error' ? 'text-red-300' : 'text-cyan-300'}>
                  {log.action}
                </span>
                {log.details && <p className="text-slate-400 truncate">{log.details}</p>}
              </div>
              <span className="text-slate-500 shrink-0">
                {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

