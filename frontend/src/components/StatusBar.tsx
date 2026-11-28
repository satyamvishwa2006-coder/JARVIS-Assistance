import { useEffect, useState } from 'react';
import { Cpu, Globe, Mic, Power, Settings, ShieldCheck, WifiOff } from 'lucide-react';
import type { ConnectionState, ConversationMode } from '../types/jarvis';

interface StatusBarProps {
  connectionState: ConnectionState;
  connectionMessage?: string;
  aiMode: string;
  aiModel: string;
  internetConnected: boolean | null;
  micSupported: boolean;
  isListening: boolean;
  wakeActive: boolean;
  conversationMode: ConversationMode;
  autoListen: boolean;
  onChangeMode: (mode: ConversationMode) => void;
  onToggleAutoListen: () => void;
  onOpenSettings: () => void;
  onShutdown: () => void;
}

const MODES: Array<{ key: ConversationMode; label: string }> = [
  { key: 'normal', label: 'Normal' },
  { key: 'study', label: 'Study' },
  { key: 'deep_think', label: 'Deep Think' },
  { key: 'quick', label: 'Quick' },
  { key: 'companion', label: 'Companion' },
];

export function StatusBar({
  connectionState,
  connectionMessage,
  aiMode,
  aiModel,
  internetConnected,
  micSupported,
  isListening,
  wakeActive,
  conversationMode,
  autoListen,
  onChangeMode,
  onToggleAutoListen,
  onOpenSettings,
  onShutdown,
}: StatusBarProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <header className="hud-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/50 flex items-center justify-center shadow-hud-cyan">
          <ShieldCheck className="w-5 h-5 text-cyan-300" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-hud text-base sm:text-lg font-bold tracking-[0.18em] text-cyan-300">
              J.A.R.V.I.S.
            </h1>
            <span className="hidden sm:inline font-mono text-[9px] px-1.5 py-0.5 rounded border border-cyan-500/30 text-cyan-400/80 tracking-widest">
              STARK-HUD OS
            </span>
          </div>
          <p className="font-mono text-[10px] text-slate-400 tracking-wider">
            {now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} •{' '}
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
        </div>
      </div>

      {/* Live Status Indicators */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
        <span
          title={connectionMessage || connectionState}
          className={`px-2.5 py-1 rounded-md border flex items-center gap-1.5 ${
            connectionState === 'CONNECTED'
              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
              : connectionState === 'CONNECTING'
              ? 'border-cyan-500/40 bg-cyan-950/30 text-cyan-300'
              : connectionState === 'RATE_LIMITED'
              ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
              : 'border-red-500/40 bg-red-950/30 text-red-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              connectionState === 'CONNECTED'
                ? 'bg-emerald-400 animate-pulse'
                : connectionState === 'CONNECTING'
                ? 'bg-cyan-400 animate-ping'
                : connectionState === 'RATE_LIMITED'
                ? 'bg-amber-400'
                : 'bg-red-400'
            }`}
          />
          {connectionState.replace('_', ' ')}
        </span>

        <span className="px-2.5 py-1 rounded-md border border-cyan-500/30 bg-slate-900/70 text-cyan-200 flex items-center gap-1.5">
          <Cpu className="w-3.5 h-3.5 text-cyan-400" />
          AI: {aiMode === 'gemini' ? aiModel : aiMode === 'nvidia' ? 'NVIDIA NIM' : 'DEMO MODE'}
        </span>

        <span className="px-2.5 py-1 rounded-md border border-cyan-500/25 bg-slate-900/70 text-slate-300 flex items-center gap-1.5">
          <Mic className={`w-3.5 h-3.5 ${isListening || wakeActive ? 'text-cyan-300 animate-pulse' : 'text-slate-400'}`} />
          {!micSupported ? 'MIC: N/A' : isListening ? 'MIC: ACTIVE' : wakeActive ? 'WAKE: ON' : 'MIC: READY'}
        </span>

        <span className="px-2.5 py-1 rounded-md border border-cyan-500/25 bg-slate-900/70 text-slate-300 flex items-center gap-1.5">
          {internetConnected === false ? (
            <>
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
              NET: OFFLINE
            </>
          ) : (
            <>
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              NET: {internetConnected ? 'CONNECTED' : 'CHECKING'}
            </>
          )}
        </span>
      </div>

      {/* Mode Selector, Conversation Mode & Power */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Conversation Mode"
          value={conversationMode}
          onChange={(e) => onChangeMode(e.target.value as ConversationMode)}
          className="bg-slate-900/80 border border-cyan-500/35 rounded-lg px-2.5 py-1.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
        >
          {MODES.map((m) => (
            <option key={m.key} value={m.key}>
              Mode: {m.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onToggleAutoListen}
          className={`px-2.5 py-1.5 rounded-lg font-mono text-xs border transition ${
            autoListen
              ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200 shadow-hud-cyan'
              : 'bg-slate-900/70 border-cyan-500/25 text-slate-400 hover:text-slate-200'
          }`}
        >
          {autoListen ? 'Convo: ON' : 'Convo: OFF'}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="p-2 rounded-lg bg-slate-900/70 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/15 transition"
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onShutdown}
          aria-label="Shutdown JARVIS"
          className="p-2 rounded-lg bg-slate-900/70 border border-orange-500/30 text-orange-300 hover:bg-orange-500/15 transition"
        >
          <Power className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
