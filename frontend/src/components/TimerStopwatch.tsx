import { Clock, Pause, Play, RotateCcw, X } from 'lucide-react';
import type { ActiveTimer } from '../hooks/useTimers';

interface TimerStopwatchProps {
  timers: ActiveTimer[];
  onRemoveTimer: (id: string) => void;
  stopwatchRunning: boolean;
  stopwatchSeconds: number;
  onStartStopwatch: () => void;
  onPauseStopwatch: () => void;
  onResetStopwatch: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TimerStopwatch({
  timers,
  onRemoveTimer,
  stopwatchRunning,
  stopwatchSeconds,
  onStartStopwatch,
  onPauseStopwatch,
  onResetStopwatch,
}: TimerStopwatchProps) {
  return (
    <div className="hud-panel p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Clock className="w-4 h-4 text-cyan-400" />
        <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">Timers & Stopwatch</h2>
      </div>

      {/* Stopwatch */}
      <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/70 border border-cyan-500/20">
        <div>
          <span className="text-[10px] font-mono text-slate-400 block">STOPWATCH</span>
          <span className="font-mono text-lg text-cyan-300">{formatDuration(stopwatchSeconds)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {stopwatchRunning ? (
            <button
              type="button"
              onClick={onPauseStopwatch}
              aria-label="Pause stopwatch"
              className="p-1.5 rounded bg-orange-500/20 border border-orange-400/40 text-orange-200 hover:bg-orange-500/30"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartStopwatch}
              aria-label="Start stopwatch"
              className="p-1.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onResetStopwatch}
            aria-label="Reset stopwatch"
            className="p-1.5 rounded bg-slate-800 border border-slate-700 text-slate-300 hover:text-cyan-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Active Timers */}
      {timers.length > 0 && (
        <div className="space-y-1.5">
          {timers.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-cyan-950/30 border border-cyan-500/30 text-xs font-mono"
            >
              <span className="text-slate-200 truncate">{t.label}</span>
              <div className="flex items-center gap-2">
                <span className="text-cyan-300 font-semibold">{formatDuration(t.remainingSeconds)}</span>
                <button
                  type="button"
                  onClick={() => onRemoveTimer(t.id)}
                  aria-label="Cancel timer"
                  className="text-slate-400 hover:text-red-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

