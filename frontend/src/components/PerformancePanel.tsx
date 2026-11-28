import { Gauge, AlertCircle } from 'lucide-react';
import type { PerformanceMetrics } from '../types/jarvis';

interface PerformancePanelProps {
  metrics: PerformanceMetrics | null;
}

function fmtMs(val: number | null): string {
  if (val === null) return '—';
  return val >= 1000 ? `${(val / 1000).toFixed(2)}s` : `${val}ms`;
}

export function PerformancePanel({ metrics }: PerformancePanelProps) {
  return (
    <div className="hud-panel p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">
            Latency Diagnostics
          </h2>
        </div>
        {metrics && (
          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-900/80 border border-cyan-500/25 text-cyan-300">
            {metrics.aiSource.toUpperCase()}
          </span>
        )}
      </div>

      {!metrics ? (
        <p className="text-xs font-mono text-slate-500 py-2">
          Send a voice or text query to measure real-time latency.
        </p>
      ) : (
        <div className="space-y-1.5 text-xs font-mono">
          <div className="flex justify-between text-slate-300">
            <span>Speech Recognition</span>
            <span className="text-cyan-300">{fmtMs(metrics.sttMs)}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>API First-Token</span>
            <span className="text-cyan-300">{fmtMs(metrics.firstTokenMs)}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>TTS First-Audio</span>
            <span className="text-emerald-300">{fmtMs(metrics.firstAudioMs)}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Total AI Response</span>
            <span className="text-cyan-300">{fmtMs(metrics.aiTotalMs)}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Total Turn Duration</span>
            <span className="text-cyan-200 font-semibold">{fmtMs(metrics.totalDurationMs)}</span>
          </div>
          <div className="flex justify-between text-slate-400 pt-1 border-t border-cyan-500/15 text-[11px]">
            <span>Model</span>
            <span className="truncate max-w-[160px]">{metrics.model}</span>
          </div>

          {metrics.error && (
            <div className="mt-1.5 p-2 rounded bg-red-950/50 border border-red-500/40 text-red-200 text-[11px] flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span className="break-words">{metrics.error}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
