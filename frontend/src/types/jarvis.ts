export type ConnectionState =
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RATE_LIMITED'
  | 'CONFIGURATION_ERROR'
  | 'OFFLINE';

export type CoreState =
  | 'IDLE'
  | 'LISTENING'
  | 'PROCESSING'
  | 'SPEAKING'
  | 'INTERRUPTED'
  | 'ERROR'
  | 'OFFLINE';

export type ConversationMode = 'normal' | 'study' | 'deep_think' | 'quick' | 'companion';

export interface ChatMessage {
  id: string | number;
  role: 'user' | 'assistant';
  content: string;
  ai_source?: string;
  mode?: string;
  created_at?: string;
}

export interface TaskItem {
  id: number;
  title: string;
  completed: boolean;
  priority: 'low' | 'normal' | 'high';
  created_at: string;
}

export interface NoteItem {
  id: number;
  title: string;
  content: string;
  created_at: string;
}

export interface MemoryItem {
  id: number;
  category: string;
  content: string;
  created_at: string;
}

export interface ActivityLogItem {
  id: number;
  action: string;
  details: string;
  status: string;
  created_at: string;
}

export interface SystemInfo {
  os: string;
  os_release: string;
  machine: string;
  hostname: string;
  cpu_percent: number;
  cpu_cores: number;
  ram_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  battery: {
    available: boolean;
    percent: number | null;
    power_plugged: boolean | null;
    label: string;
  };
  internet_connected: boolean;
  uptime_seconds: number;
}

export interface WeatherData {
  ok: boolean;
  city?: string;
  country?: string;
  temperature_c?: number;
  feels_like_c?: number;
  humidity_percent?: number;
  wind_speed_kmh?: number;
  condition?: string;
  source?: string;
  error?: string;
}

export interface JarvisSettings {
  voice_enabled: string;
  voice_rate: string;
  voice_volume: string;
  voice_name: string;
  muted: string;
  auto_listen: string;
  wake_word_enabled: string;
  startup_greeting: string;
  shutdown_greeting: string;
  preferred_name: string;
  save_chat_history: string;
  student_mode: string;
  conversation_mode: ConversationMode;
  humour_level: string;
  emotional_expression: string;
  preferred_language: 'auto_detect' | 'english' | 'hindi' | 'hinglish';
  laughter_enabled: string;
  auto_language_detect: string;
  ai_model: string;
  theme: string;
  default_city: string;
}

export interface PendingConfirmation {
  action_type: 'open_app' | 'open_folder' | 'pc_action';
  target: string;
  message: string;
  pcAction?: string;
  pcParams?: Record<string, unknown>;
}

export interface ToastItem {
  id: string;
  title: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface PerformanceMetrics {
  sttMs: number | null;
  firstTokenMs: number | null;
  firstAudioMs: number | null;
  aiTotalMs: number | null;
  totalDurationMs: number | null;
  model: string;
  aiSource: string;
  error: string | null;
}
