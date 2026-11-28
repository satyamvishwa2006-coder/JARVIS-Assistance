import { Activity, Battery, HardDrive, Monitor, RefreshCw, Wifi } from 'lucide-react';
import type { SystemInfo } from '../types/jarvis';

interface SystemMonitorProps {
  info: SystemInfo | null;
  loading: boolean;
  onRefresh: () => void;
}

export function SystemMonitor({ info, loading, onRefresh }: SystemMonitorProps) {
  return (
    <div className="hud-panel p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">System Monitor</h2>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh system stats"
          className="text-slate-400 hover:text-cyan-300 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {!info ? (
        <p className="text-xs font-mono text-slate-400">
          {loading ? 'Reading system telemetry...' : 'Backend offline — telemetry unavailable.'}
        </p>
      ) : (
        <div className="space-y-2.5 text-xs font-mono">
          {/* CPU */}
          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span>CPU ({info.cpu_cores} cores)</span>
              <span className="text-cyan-300">{info.cpu_percent}%</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-500"
                style={{ width: `${Math.min(100, info.cpu_percent)}%` }}
              />
            </div>
          </div>

          {/* RAM */}
          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span className="flex items-center gap-1">
                <HardDrive className="w-3 h-3 text-cyan-400" />
                RAM ({info.ram_used_gb}/{info.ram_total_gb} GB)
              </span>
              <span className="text-cyan-300">{info.ram_percent}%</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-500"
                style={{ width: `${Math.min(100, info.ram_percent)}%` }}
              />
            </div>
          </div>

          {/* Battery */}
          <div className="flex items-center justify-between pt-1 text-slate-300">
            <span className="flex items-center gap-1.5">
              <Battery className="w-3.5 h-3.5 text-cyan-400" />
              Battery
            </span>
            <span className={info.battery.available ? 'text-emerald-300' : 'text-slate-500'}>
              {info.battery.label}
            </span>
          </div>

          {/* Network & OS */}
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-cyan-400" />
              Network
            </span>
            <span className={info.internet_connected ? 'text-emerald-300' : 'text-amber-300'}>
              {info.internet_connected ? 'Connected' : 'Offline'}
            </span>
          </div>

          <div className="flex items-center justify-between text-slate-400 pt-1 border-t border-cyan-500/15">
            <span className="flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-cyan-400" />
              Host OS
            </span>
            <span>
              {info.os} {info.os_release}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

