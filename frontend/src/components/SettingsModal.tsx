import { useEffect, useState } from 'react';
import { X, ShieldAlert, Volume2, Brain, Trash2, Play, RotateCcw, Smile } from 'lucide-react';
import type { ConversationMode, JarvisSettings } from '../types/jarvis';

interface SettingsModalProps {
  open: boolean;
  settings: JarvisSettings;
  availableModels: string[];
  geminiConfigured: boolean;
  nvidiaConfigured: boolean;
  voices: SpeechSynthesisVoice[];
  onClose: () => void;
  onUpdate: (updates: Partial<Record<keyof JarvisSettings, string | boolean | number>>) => void;
  onResetDefaults: () => void;
  onPreviewVoice: () => void;
  onClearChat: () => void;
  onClearMemory: () => void;
}

export function SettingsModal({
  open,
  settings,
  availableModels,
  geminiConfigured,
  nvidiaConfigured,
  voices,
  onClose,
  onUpdate,
  onResetDefaults,
  onPreviewVoice,
  onClearChat,
  onClearMemory,
}: SettingsModalProps) {
  const [humourVal, setHumourVal] = useState(parseInt(settings.humour_level || '65', 10));
  const [empathyVal, setEmpathyVal] = useState(parseInt(settings.emotional_expression || '75', 10));

  useEffect(() => {
    setHumourVal(parseInt(settings.humour_level || '65', 10));
    setEmpathyVal(parseInt(settings.emotional_expression || '75', 10));
  }, [settings.humour_level, settings.emotional_expression]);

  if (!open) return null;

  const voiceEnabled = settings.voice_enabled === 'true';
  const muted = settings.muted === 'true';
  const autoListen = settings.auto_listen === 'true';
  const wakeWordEnabled = settings.wake_word_enabled === 'true';
  const startupGreeting = settings.startup_greeting !== 'false';
  const shutdownGreeting = settings.shutdown_greeting !== 'false';
  const laughterEnabled = settings.laughter_enabled !== 'false';
  const autoLangDetect = settings.auto_language_detect !== 'false';
  const saveChat = settings.save_chat_history === 'true';
  const voiceRate = parseFloat(settings.voice_rate || '1.0');
  const voiceVolume = parseFloat(settings.voice_volume || '1.0');

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="hud-panel w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
          <h2 className="font-hud text-sm tracking-[0.18em] text-cyan-300 uppercase">
            JARVIS System Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="text-slate-400 hover:text-cyan-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* API Setup Status */}
        <div
          className={`p-3 rounded-lg border text-xs font-mono space-y-1 ${
            geminiConfigured || nvidiaConfigured
              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
              : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="w-4 h-4" />
            AI Providers: Gemini ({geminiConfigured ? 'Configured' : 'Missing'}) • NVIDIA ({nvidiaConfigured ? 'Configured' : 'Missing'})
          </div>
          {!geminiConfigured && !nvidiaConfigured && (
            <p className="text-[11px] opacity-90">
              Add <code className="bg-black/40 px-1 rounded">GEMINI_API_KEY</code> or{' '}
              <code className="bg-black/40 px-1 rounded">NVIDIA_API_KEY</code> to your root{' '}
              <code className="bg-black/40 px-1 rounded">.env</code> file and restart the backend.
            </p>
          )}
        </div>

        {/* AI & Personality */}
        <div className="space-y-3">
          <label className="text-xs font-mono text-cyan-300 flex items-center gap-1.5">
            <Brain className="w-4 h-4" />
            AI Configuration & Persona
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <span className="block text-[11px] font-mono text-slate-400 mb-1">Gemini Model</span>
              <select
                value={settings.ai_model}
                onChange={(e) => onUpdate({ ai_model: e.target.value })}
                className="w-full bg-slate-900 border border-cyan-500/30 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-100"
              >
                {availableModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-[11px] font-mono text-slate-400 mb-1">Conversation Mode</span>
              <select
                value={settings.conversation_mode || 'normal'}
                onChange={(e) => onUpdate({ conversation_mode: e.target.value as ConversationMode })}
                className="w-full bg-slate-900 border border-cyan-500/30 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-100"
              >
                <option value="normal">Normal (Balanced)</option>
                <option value="study">Study (Academic & Viva)</option>
                <option value="deep_think">Deep Think (Detailed)</option>
                <option value="quick">Quick (Short & Fast)</option>
                <option value="companion">Companion (Casual & Witty)</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-[11px] font-mono text-slate-400 mb-1">Preferred Name (Optional)</span>
            <input
              type="text"
              value={settings.preferred_name || ''}
              onChange={(e) => onUpdate({ preferred_name: e.target.value })}
              placeholder="Default: Sir"
              className="w-full bg-slate-900 border border-cyan-500/30 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-100"
            />
          </div>
        </div>

        {/* Personality & Language Controls */}
        <div className="space-y-3 border-t border-cyan-500/15 pt-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-mono text-cyan-300">
              <Smile className="w-4 h-4" />
              Personality & Language
            </span>
            <button
              type="button"
              onClick={onResetDefaults}
              className="px-2.5 py-1 rounded bg-slate-900 border border-cyan-500/30 text-slate-300 hover:text-cyan-200 text-[11px] font-mono flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Defaults
            </button>
          </div>

          <div>
            <div className="flex justify-between text-xs font-mono text-slate-300 mb-1">
              <span>Humour Level</span>
              <span className="text-cyan-300">{humourVal}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={humourVal}
              onChange={(e) => setHumourVal(parseInt(e.target.value, 10))}
              onMouseUp={() => onUpdate({ humour_level: humourVal })}
              onTouchEnd={() => onUpdate({ humour_level: humourVal })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-mono text-slate-300 mb-1">
              <span>Emotional Expression</span>
              <span className="text-cyan-300">{empathyVal}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={empathyVal}
              onChange={(e) => setEmpathyVal(parseInt(e.target.value, 10))}
              onMouseUp={() => onUpdate({ emotional_expression: empathyVal })}
              onTouchEnd={() => onUpdate({ emotional_expression: empathyVal })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <span className="block text-[11px] font-mono text-slate-400 mb-1">Preferred Language</span>
            <select
              value={settings.preferred_language || 'auto_detect'}
              onChange={(e) => onUpdate({ preferred_language: e.target.value })}
              className="w-full bg-slate-900 border border-cyan-500/30 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-100"
            >
              <option value="auto_detect">Auto Detect (English / Hindi / Hinglish)</option>
              <option value="english">English</option>
              <option value="hindi">Hindi</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </div>

          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Enable Subtle Laughter</span>
            <input
              type="checkbox"
              checked={laughterEnabled}
              onChange={(e) => onUpdate({ laughter_enabled: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Automatic Language Detection</span>
            <input
              type="checkbox"
              checked={autoLangDetect}
              onChange={(e) => onUpdate({ auto_language_detect: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>
        </div>

        {/* Voice & Speech Settings */}
        <div className="space-y-3 border-t border-cyan-500/15 pt-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-mono text-cyan-300">
              <Volume2 className="w-4 h-4" />
              JARVIS Voice & Audio
            </span>
            <button
              type="button"
              onClick={onPreviewVoice}
              className="px-2.5 py-1 rounded bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[11px] font-mono flex items-center gap-1 hover:bg-cyan-500/25"
            >
              <Play className="w-3 h-3" />
              Preview Voice
            </button>
          </div>

          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Always Speak Responses (TTS)</span>
            <input
              type="checkbox"
              checked={voiceEnabled}
              onChange={(e) => onUpdate({ voice_enabled: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Mute Audio</span>
            <input
              type="checkbox"
              checked={muted}
              onChange={(e) => onUpdate({ muted: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Conversation Mode (Auto-Listen After Reply)</span>
            <input
              type="checkbox"
              checked={autoListen}
              onChange={(e) => onUpdate({ auto_listen: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Wake-Word Listener (“Hey Jarvis”) — Chrome/Edge</span>
            <input
              type="checkbox"
              checked={wakeWordEnabled}
              onChange={(e) => onUpdate({ wake_word_enabled: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Automatic Startup Greeting</span>
            <input
              type="checkbox"
              checked={startupGreeting}
              onChange={(e) => onUpdate({ startup_greeting: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Shutdown Farewell Greeting</span>
            <input
              type="checkbox"
              checked={shutdownGreeting}
              onChange={(e) => onUpdate({ shutdown_greeting: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-xs font-mono text-slate-300 mb-1">
                <span>Speed</span>
                <span className="text-cyan-300">{voiceRate.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.6"
                max="1.6"
                step="0.1"
                value={voiceRate}
                onChange={(e) => onUpdate({ voice_rate: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-mono text-slate-300 mb-1">
                <span>Volume</span>
                <span className="text-cyan-300">{Math.round(voiceVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={voiceVolume}
                onChange={(e) => onUpdate({ voice_volume: parseFloat(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          {voices.length > 0 && (
            <div>
              <label className="block text-xs font-mono text-slate-300 mb-1">Voice Selection</label>
              <select
                value={settings.voice_name}
                onChange={(e) => onUpdate({ voice_name: e.target.value })}
                className="w-full bg-slate-900 border border-cyan-500/30 rounded-lg px-3 py-2 text-xs font-mono text-slate-100"
              >
                <option value="">Auto-Select Best British Male / Natural Voice</option>
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Privacy & Data */}
        <div className="space-y-3 border-t border-cyan-500/15 pt-3">
          <label className="flex items-center justify-between text-xs font-mono text-slate-200">
            <span>Save Chat History Locally (SQLite)</span>
            <input
              type="checkbox"
              checked={saveChat}
              onChange={(e) => onUpdate({ save_chat_history: e.target.checked })}
              className="accent-cyan-400 w-4 h-4"
            />
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onClearChat}
              className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs font-mono flex items-center gap-1.5 hover:bg-red-500/25"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Chat History
            </button>
            <button
              type="button"
              onClick={onClearMemory}
              className="px-3 py-1.5 rounded-lg bg-orange-500/15 border border-orange-400/40 text-orange-200 text-xs font-mono flex items-center gap-1.5 hover:bg-orange-500/25"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All Memories
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
