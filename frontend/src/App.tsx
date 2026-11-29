import { useCallback, useEffect, useRef, useState } from 'react';
import { jarvisApi } from './services/api';
import { useSpeechRecognition } from './hooks/useSpeechRecognition';
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis';
import { useTimers } from './hooks/useTimers';
import { extractSpeakableSentences } from './utils/speechText';
import { StartupOverlay } from './components/StartupOverlay';
import { ShutdownOverlay } from './components/ShutdownOverlay';
import { StatusBar } from './components/StatusBar';
import { JarvisCore } from './components/JarvisCore';
import { ChatPanel } from './components/ChatPanel';
import { SystemMonitor } from './components/SystemMonitor';
import { QuickActions } from './components/QuickActions';
import { TaskManager } from './components/TaskManager';
import { NotesPanel } from './components/NotesPanel';
import { MemoryPanel } from './components/MemoryPanel';
import { WeatherPanel } from './components/WeatherPanel';
import { TimerStopwatch } from './components/TimerStopwatch';
import { ActivityLog } from './components/ActivityLog';
import { PerformancePanel } from './components/PerformancePanel';
import { SettingsModal } from './components/SettingsModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import type {
  ActivityLogItem,
  ChatMessage,
  ConnectionState,
  ConversationMode,
  CoreState,
  JarvisSettings,
  MemoryItem,
  NoteItem,
  PendingConfirmation,
  PerformanceMetrics,
  SystemInfo,
  TaskItem,
  ToastItem,
  WeatherData,
} from './types/jarvis';

const DEFAULT_SETTINGS: JarvisSettings = {
  voice_enabled: 'true',
  voice_rate: '1.0',
  voice_volume: '1.0',
  voice_name: '',
  muted: 'false',
  auto_listen: 'false',
  wake_word_enabled: 'false',
  startup_greeting: 'true',
  shutdown_greeting: 'true',
  preferred_name: '',
  save_chat_history: 'true',
  student_mode: 'false',
  conversation_mode: 'normal',
  humour_level: '65',
  emotional_expression: '75',
  preferred_language: 'auto_detect',
  laughter_enabled: 'true',
  auto_language_detect: 'true',
  ai_model: 'gemini-4-hydrogen',
  theme: 'cyan-hud',
  default_city: '',
};

function buildTimeGreeting(preferredName: string, aiMode: string): string {
  const hour = new Date().getHours();
  const who = preferredName.trim() || 'Sir';
  const period =
    hour < 12 ? `Good morning, ${who}.` : hour < 17 ? `Good afternoon, ${who}.` : `Good evening, ${who}.`;
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const aiStatus = aiMode === 'demo' ? 'Local systems are active.' : 'All primary systems are operational.';
  return `${period} It is ${timeStr}. JARVIS systems are online. ${aiStatus} How may I assist you?`;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [shuttingDown, setShuttingDown] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('CONNECTING');
  const [connectionMessage, setConnectionMessage] = useState('Checking Gemini API...');
  const [aiMode, setAiMode] = useState('gemini');
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [nvidiaConfigured, setNvidiaConfigured] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>(['gemini-4-hydrogen']);
  const [settings, setSettings] = useState<JarvisSettings>(DEFAULT_SETTINGS);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [interruptedPulse, setInterruptedPulse] = useState(false);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
  const [sysLoading, setSysLoading] = useState(false);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [perfMetrics, setPerfMetrics] = useState<PerformanceMetrics | null>(null);

  const weatherInputRef = useRef<HTMLDivElement | null>(null);
  const notesRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const greetingPlayedRef = useRef(false);

  const addToast = useCallback((title: string, type: ToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const tts = useSpeechSynthesis();
  const muted = settings.muted === 'true';
  const voiceEnabled = settings.voice_enabled !== 'false';
  const autoListen = settings.auto_listen === 'true';
  const wakeWordEnabled = settings.wake_word_enabled === 'true';
  const conversationMode: ConversationMode = settings.conversation_mode || 'normal';

  const onTimerFinish = useCallback(
    (label: string) => {
      addToast(`Timer complete: ${label}`, 'success');
      if (voiceEnabled && !muted && tts.supported) {
        tts.speakFull(`Sir, your ${label} has finished.`, {
          voiceName: settings.voice_name,
          rate: parseFloat(settings.voice_rate || '1.0'),
          volume: parseFloat(settings.voice_volume || '1.0'),
          muted,
        });
      }
    },
    [addToast, voiceEnabled, muted, tts, settings.voice_name, settings.voice_rate, settings.voice_volume]
  );

  const timerHook = useTimers(onTimerFinish);

  const refreshData = useCallback(async () => {
    try {
      const [tRes, nRes, mRes, lRes] = await Promise.all([
        jarvisApi.getTasks(),
        jarvisApi.getNotes(),
        jarvisApi.getMemories(),
        jarvisApi.getActivityLogs(),
      ]);
      setTasks(tRes.tasks);
      setNotes(nRes.notes);
      setMemories(mRes.memories);
      setLogs(lRes.logs);
    } catch {
      // handled by health check
    }
  }, []);

  const refreshSystemInfo = useCallback(async () => {
    setSysLoading(true);
    try {
      const info = await jarvisApi.systemInfo();
      setSysInfo(info);
    } catch {
      setSysInfo(null);
    } finally {
      setSysLoading(false);
    }
  }, []);

  // Boot load
  useEffect(() => {
    const boot = async () => {
      setConnectionState('CONNECTING');
      try {
        const health = await jarvisApi.health();
        setBackendOnline(health.status === 'online');
        setConnectionState(health.connection_state || 'OFFLINE');
        setConnectionMessage(health.message || '');
        setAiMode(health.ai_mode);
        setGeminiConfigured(health.gemini_configured);
        setNvidiaConfigured(Boolean(health.nvidia_configured));

        const [sRes, hRes] = await Promise.all([jarvisApi.getSettings(), jarvisApi.getChatHistory()]);
        setSettings(sRes.settings);
        setAvailableModels(sRes.available_models);
        setMessages(hRes.messages);
        await Promise.all([refreshData(), refreshSystemInfo()]);
      } catch {
        setBackendOnline(false);
        setConnectionState('OFFLINE');
        setConnectionMessage('Cannot reach JARVIS backend.');
        addToast('Cannot reach JARVIS backend on port 8000.', 'error');
      }
    };
    boot();
  }, [addToast, refreshData, refreshSystemInfo]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (backendOnline && !shuttingDown) refreshSystemInfo();
    }, 10000);
    return () => clearInterval(timer);
  }, [backendOnline, shuttingDown, refreshSystemInfo]);

  const handleSendRef = useRef<(text: string, sttMs?: number | null) => void>(() => {});

  const speech = useSpeechRecognition(
    (transcript, sttMs) => {
      handleSendRef.current(transcript, sttMs);
    },
    {
      wakeWordEnabled,
      isSpeaking: tts.isSpeaking,
      preferredLanguage: settings.preferred_language || 'auto_detect',
    }
  );

  // Automatic spoken greeting once startup sequence completes
  const handleBootComplete = useCallback(() => {
    setBooting(false);
    if (greetingPlayedRef.current) return;
    greetingPlayedRef.current = true;

    if (settings.startup_greeting !== 'false' && voiceEnabled && !muted && tts.supported) {
      const greeting = buildTimeGreeting(settings.preferred_name || '', aiMode);
      tts.speakGreeting(greeting, {
        voiceName: settings.voice_name,
        rate: parseFloat(settings.voice_rate || '1.0'),
        volume: parseFloat(settings.voice_volume || '1.0'),
        muted,
      });
    }
  }, [aiMode, muted, settings.preferred_name, settings.startup_greeting, settings.voice_name, settings.voice_rate, settings.voice_volume, tts, voiceEnabled]);

  // Immediate Interrupt / Barge-in handler
  const handleInterrupt = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    tts.stopSpeaking();
    setIsProcessing(false);
    setInterruptedPulse(true);
    setTimeout(() => {
      setInterruptedPulse(false);
      if (speech.supported) {
        speech.startListening();
      }
    }, 280);
  }, [speech, tts]);

  const handleSend = useCallback(
    async (text: string, sttMs: number | null = null) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      tts.stopSpeaking();

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqStart = performance.now();
      let firstTokenMs: number | null = null;
      let firstAudioMs: number | null = null;

      const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', content: text };
      const assistantId = `a-${Date.now()}`;
      setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }]);
      setIsProcessing(true);
      setPerfMetrics({
        sttMs,
        firstTokenMs: null,
        firstAudioMs: null,
        aiTotalMs: null,
        totalDurationMs: null,
        model: settings.ai_model,
        aiSource: 'streaming',
        error: null,
      });

      let accumulated = '';
      let speechBuffer = '';
      const speakEnabledNow = voiceEnabled && !muted && tts.supported;

      const speakOpts = {
        voiceName: settings.voice_name,
        rate: parseFloat(settings.voice_rate || '1.0'),
        volume: parseFloat(settings.voice_volume || '1.0'),
        muted,
        laughterEnabled: settings.laughter_enabled !== 'false',
        onFirstAudioStart: () => {
          firstAudioMs = Math.round(performance.now() - reqStart);
          setPerfMetrics((prev) => (prev ? { ...prev, firstAudioMs } : prev));
        },
        onAllDone: () => {
          const totalDurationMs = Math.round(performance.now() - reqStart);
          setPerfMetrics((prev) => (prev ? { ...prev, totalDurationMs } : prev));
          if (autoListen && speech.supported && !controller.signal.aborted) {
            speech.startListening();
          }
        },
      };

      if (speakEnabledNow) {
        tts.beginTurnSpeech(speakOpts);
      }

      try {
        const meta = await jarvisApi.chatStream(
          {
            message: text,
            student_mode: conversationMode === 'study',
            conversation_mode: conversationMode,
            model: settings.ai_model,
          },
          (chunk) => {
            if (controller.signal.aborted) return;
            if (firstTokenMs === null) {
              firstTokenMs = Math.round(performance.now() - reqStart);
              setPerfMetrics((prev) => (prev ? { ...prev, firstTokenMs } : prev));
            }
            accumulated += chunk;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: accumulated } : m))
            );

            if (speakEnabledNow) {
              speechBuffer += chunk;
              const { ready, remainder } = extractSpeakableSentences(speechBuffer);
              speechBuffer = remainder;
              for (const sentence of ready) {
                tts.enqueueChunk(sentence, speakOpts);
              }
            }
          },
          controller.signal
        );

        if (controller.signal.aborted) return;

        const aiTotalMs = Math.round(performance.now() - reqStart);
        setBackendOnline(true);
        if (meta.ai_source === 'gemini') {
          setConnectionState('CONNECTED');
          setAiMode('gemini');
        } else if (meta.ai_source === 'nvidia') {
          setAiMode('nvidia');
        } else if (meta.ai_source === 'demo') {
          setAiMode('demo');
        }
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, ai_source: meta.ai_source } : m))
        );
        tts.setLastSpokenText(accumulated);

        setPerfMetrics((prev) => ({
          sttMs,
          firstTokenMs: firstTokenMs ?? aiTotalMs,
          firstAudioMs: prev?.firstAudioMs ?? firstAudioMs,
          aiTotalMs,
          totalDurationMs: speakEnabledNow ? prev?.totalDurationMs ?? null : aiTotalMs,
          model: meta.model,
          aiSource: meta.ai_source,
          error: meta.error ?? null,
        }));

        if (speakEnabledNow && speechBuffer.trim()) {
          tts.enqueueChunk(speechBuffer.trim(), speakOpts);
        } else if (!speakEnabledNow && autoListen && speech.supported) {
          speech.startListening();
        }

        const act = meta.action;
        if (act) {
          if (act.type === 'open_url' && typeof act.url === 'string') {
            window.open(act.url, '_blank', 'noopener,noreferrer');
            addToast(`Opened ${String(act.label || act.url)}`, 'info');
          } else if (act.type === 'start_timer' && typeof act.seconds === 'number') {
            timerHook.startTimer(act.seconds, String(act.label || 'Timer'));
            addToast(`Started ${String(act.label || 'Timer')}`, 'success');
          } else if (act.type === 'start_stopwatch') {
            timerHook.startStopwatch();
            addToast('Stopwatch started', 'info');
          } else if (act.type === 'weather_data' && act.weather) {
            setWeather(act.weather as WeatherData);
          } else if (act.type === 'stop_all') {
            tts.stopSpeaking();
            timerHook.pauseStopwatch();
          } else if (act.type === 'confirm_desktop_action') {
            setPendingConfirm({
              action_type: act.action_type as 'open_app' | 'open_folder',
              target: String(act.target),
              message: String(act.message),
            });
          } else if (act.type === 'confirm_pc_action') {
            setPendingConfirm({
              action_type: 'pc_action',
              target: String(act.action || 'pc_action'),
              message: String(act.message),
              pcAction: String(act.action),
              pcParams: (act.params as Record<string, unknown>) || {},
            });
          }
        }

        await refreshData();
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          return;
        }
        const msg = err instanceof Error ? err.message : 'Request failed';
        addToast(`Error: ${msg}`, 'error');
        setPerfMetrics((prev) => (prev ? { ...prev, error: msg, aiSource: 'error' } : prev));
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: `Unable to reach the JARVIS backend (${msg}). Please ensure the Python server is running.`,
                  ai_source: 'error',
                }
              : m
          )
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsProcessing(false);
      }
    },
    [
      addToast,
      autoListen,
      conversationMode,
      muted,
      refreshData,
      settings.ai_model,
      settings.voice_name,
      settings.voice_rate,
      settings.voice_volume,
      speech,
      timerHook,
      tts,
      voiceEnabled,
    ]
  );

  handleSendRef.current = handleSend;

  const coreState: CoreState = !backendOnline
    ? 'OFFLINE'
    : interruptedPulse
    ? 'INTERRUPTED'
    : speech.error
    ? 'ERROR'
    : isProcessing
    ? 'PROCESSING'
    : speech.isListening
    ? 'LISTENING'
    : tts.isSpeaking
    ? 'SPEAKING'
    : 'IDLE';

  const handleUpdateSettings = async (
    updates: Partial<Record<keyof JarvisSettings, string | boolean | number>>
  ) => {
    try {
      const res = await jarvisApi.saveSettings(updates);
      setSettings(res.settings);
      setGeminiConfigured(res.gemini_configured);
      setNvidiaConfigured(Boolean(res.nvidia_configured));
      if (updates.muted === true) {
        tts.stopSpeaking();
      }
      addToast('Settings saved', 'success');
    } catch {
      addToast('Failed to save settings', 'error');
    }
  };

  const handleConfirmDesktop = async () => {
    if (!pendingConfirm) return;
    const { action_type, target, pcAction, pcParams } = pendingConfirm;
    setPendingConfirm(null);
    try {
      const res =
        action_type === 'pc_action' && pcAction
          ? await jarvisApi.pcAction(pcAction, pcParams || {}, true)
          : await jarvisApi.desktopAction(action_type as 'open_app' | 'open_folder', target, true);
      addToast(res.message, res.success ? 'success' : 'error');
      await refreshData();
    } catch {
      addToast('Desktop action failed', 'error');
    }
  };

  const handleWeatherLookup = async (city: string) => {
    setWeatherLoading(true);
    try {
      const data = await jarvisApi.getWeather(city);
      setWeather(data);
      await refreshData();
    } catch {
      setWeather({ ok: false, error: 'Failed to contact weather endpoint.' });
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleShutdown = () => {
    tts.stopSpeaking();
    speech.abortListening();
    if (abortControllerRef.current) abortControllerRef.current.abort();
    setShuttingDown(true);
    if (settings.shutdown_greeting !== 'false' && voiceEnabled && !muted && tts.supported) {
      tts.speakFull('Shutting down, Sir. Until next time.', {
        voiceName: settings.voice_name,
        rate: parseFloat(settings.voice_rate || '1.0'),
        volume: parseFloat(settings.voice_volume || '1.0'),
        muted,
      });
    }
  };

  return (
    <div className="min-h-screen hud-grid-bg relative">
      <div className="scanline-overlay fixed inset-0 z-40 pointer-events-none" />

      <StartupOverlay visible={booting} onComplete={handleBootComplete} />
      <ShutdownOverlay
        visible={shuttingDown}
        onRestart={() => {
          setShuttingDown(false);
          greetingPlayedRef.current = false;
          setBooting(true);
        }}
      />

      <div className="max-w-[1440px] mx-auto p-3 sm:p-5 space-y-4 relative z-10">
        {aiMode === 'demo' && backendOnline && (
          <div className="px-4 py-2 rounded-lg border border-amber-500/40 bg-amber-950/40 text-amber-200 font-mono text-xs flex items-center justify-between gap-2">
            <span>Demo / Fallback Mode active: {connectionMessage || 'Live AI providers unavailable.'}</span>
          </div>
        )}
        <StatusBar
          connectionState={connectionState}
          connectionMessage={connectionMessage}
          aiMode={aiMode}
          aiModel={settings.ai_model}
          internetConnected={sysInfo?.internet_connected ?? null}
          micSupported={speech.supported}
          isListening={speech.isListening}
          wakeActive={speech.wakeActive}
          conversationMode={conversationMode}
          autoListen={autoListen}
          onChangeMode={(mode) =>
            handleUpdateSettings({ conversation_mode: mode, student_mode: mode === 'study' })
          }
          onToggleAutoListen={() => handleUpdateSettings({ auto_listen: !autoListen })}
          onOpenSettings={() => setSettingsOpen(true)}
          onShutdown={handleShutdown}
        />

        {/* Main 3-Column Futuristic HUD */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: System Diagnostics + Latency + Timers + Activity */}
          <div className="lg:col-span-3 space-y-4 order-2 lg:order-1">
            <SystemMonitor info={sysInfo} loading={sysLoading} onRefresh={refreshSystemInfo} />
            <PerformancePanel metrics={perfMetrics} />
            <TimerStopwatch
              timers={timerHook.timers}
              onRemoveTimer={timerHook.removeTimer}
              stopwatchRunning={timerHook.stopwatchRunning}
              stopwatchSeconds={timerHook.stopwatchSeconds}
              onStartStopwatch={timerHook.startStopwatch}
              onPauseStopwatch={timerHook.pauseStopwatch}
              onResetStopwatch={timerHook.resetStopwatch}
            />
            <ActivityLog logs={logs} />
          </div>

          {/* Center Column: Central AI Core + Neural Chat */}
          <div className="lg:col-span-6 space-y-4 order-1 lg:order-2">
            <JarvisCore
              coreState={coreState}
              isListening={speech.isListening}
              isSpeaking={tts.isSpeaking}
              isProcessing={isProcessing}
              speechSupported={speech.supported}
              interimText={speech.interimText}
              speechError={speech.error}
              muted={muted}
              wakeActive={speech.wakeActive}
              autoplayBlocked={tts.autoplayBlocked}
              hasLastReply={Boolean(tts.lastSpokenText)}
              onToggleListen={() =>
                speech.isListening ? speech.stopListening() : speech.startListening()
              }
              onInterrupt={handleInterrupt}
              onToggleMute={() => handleUpdateSettings({ muted: !muted })}
              onReplayLast={() =>
                tts.speakFull(tts.lastSpokenText, {
                  voiceName: settings.voice_name,
                  rate: parseFloat(settings.voice_rate || '1.0'),
                  volume: parseFloat(settings.voice_volume || '1.0'),
                  muted: false,
                })
              }
              onUnlockAudio={tts.unlockAndPlayGreeting}
              onRetryListen={() => {
                speech.clearError();
                speech.startListening();
              }}
            />

            <ChatPanel
              messages={messages}
              isThinking={isProcessing}
              conversationMode={conversationMode}
              onSend={handleSend}
              onClearChat={async () => {
                tts.stopSpeaking();
                if (abortControllerRef.current) abortControllerRef.current.abort();
                await jarvisApi.clearChatHistory();
                setMessages([]);
                addToast('Chat history cleared', 'info');
                await refreshData();
              }}
            />
          </div>

          {/* Right Column: Quick Commands + Weather + Tasks + Notes + Memory */}
          <div className="lg:col-span-3 space-y-4 order-3">
            <QuickActions
              studentMode={conversationMode === 'study'}
              onGoogleSearch={() => {
                const q = window.prompt('Search Google for:');
                if (q?.trim()) handleSend(`Search Google for ${q.trim()}`);
              }}
              onOpenYouTube={() => handleSend('Open YouTube')}
              onOpenCalculator={() => handleSend('Open calculator')}
              onToggleStudentMode={() =>
                handleUpdateSettings({
                  conversation_mode: conversationMode === 'study' ? 'normal' : 'study',
                  student_mode: conversationMode !== 'study',
                })
              }
              onFocusNotes={() => notesRef.current?.scrollIntoView({ behavior: 'smooth' })}
              onQuickTimer={() => {
                timerHook.startTimer(300, '5m Study Timer');
                addToast('Started 5-minute timer', 'success');
              }}
              onFocusWeather={() => weatherInputRef.current?.scrollIntoView({ behavior: 'smooth' })}
              onOpenFolder={() => {
                const folder = window.prompt('Enter full folder path to open (e.g. C:\\Users):');
                if (folder?.trim()) {
                  setPendingConfirm({
                    action_type: 'open_folder',
                    target: folder.trim(),
                    message: `Allow JARVIS to open folder "${folder.trim()}"?`,
                  });
                }
              }}
            />

            <div ref={weatherInputRef}>
              <WeatherPanel weather={weather} loading={weatherLoading} onLookup={handleWeatherLookup} />
            </div>

            <TaskManager
              tasks={tasks}
              onAdd={async (title) => {
                await jarvisApi.createTask(title);
                await refreshData();
              }}
              onToggle={async (id, completed) => {
                await jarvisApi.updateTask(id, { completed });
                await refreshData();
              }}
              onDelete={async (id) => {
                await jarvisApi.deleteTask(id);
                await refreshData();
              }}
            />

            <div ref={notesRef}>
              <NotesPanel
                notes={notes}
                onAdd={async (title, content) => {
                  await jarvisApi.createNote(title, content);
                  await refreshData();
                }}
                onDelete={async (id) => {
                  await jarvisApi.deleteNote(id);
                  await refreshData();
                }}
              />
            </div>

            <MemoryPanel
              memories={memories}
              onAdd={async (content) => {
                try {
                  await jarvisApi.createMemory(content);
                  await refreshData();
                } catch (err) {
                  addToast(err instanceof Error ? err.message : 'Cannot save memory', 'error');
                }
              }}
              onDelete={async (id) => {
                await jarvisApi.deleteMemory(id);
                await refreshData();
              }}
              onClearAll={async () => {
                await jarvisApi.clearMemories();
                await refreshData();
                addToast('All memories cleared', 'info');
              }}
            />
          </div>
        </div>
      </div>

      {/* Modals & Toasts */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        availableModels={availableModels}
        geminiConfigured={geminiConfigured}
        nvidiaConfigured={nvidiaConfigured}
        voices={tts.voices}
        onClose={() => setSettingsOpen(false)}
        onUpdate={handleUpdateSettings}
        onResetDefaults={async () => {
          try {
            const res = await jarvisApi.resetSettings();
            setSettings(res.settings);
            addToast('Settings reset to defaults (65% Humour, 75% Empathy, Auto Detect)', 'success');
          } catch {
            addToast('Failed to reset settings', 'error');
          }
        }}
        onPreviewVoice={() =>
          tts.speakFull('All systems are operational, Sir. How may I assist you?', {
            voiceName: settings.voice_name,
            rate: parseFloat(settings.voice_rate || '1.0'),
            volume: parseFloat(settings.voice_volume || '1.0'),
            muted: false,
          })
        }
        onClearChat={async () => {
          tts.stopSpeaking();
          await jarvisApi.clearChatHistory();
          setMessages([]);
          await refreshData();
          addToast('Chat history cleared', 'info');
        }}
        onClearMemory={async () => {
          await jarvisApi.clearMemories();
          await refreshData();
          addToast('All memories cleared', 'info');
        }}
      />

      <ConfirmDialog
        pending={pendingConfirm}
        onConfirm={handleConfirmDesktop}
        onCancel={() => setPendingConfirm(null)}
      />

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2.5 rounded-lg border font-mono text-xs shadow-lg backdrop-blur-md ${
              t.type === 'error'
                ? 'bg-red-950/90 border-red-400/50 text-red-200'
                : t.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-400/50 text-emerald-200'
                : 'bg-slate-900/90 border-cyan-400/50 text-cyan-200'
            }`}
          >
            {t.title}
          </div>
        ))}
      </div>
    </div>
  );
}
