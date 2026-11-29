import type {
  ActivityLogItem,
  ChatMessage,
  ConversationMode,
  JarvisSettings,
  MemoryItem,
  NoteItem,
  SystemInfo,
  TaskItem,
  WeatherData,
} from '../types/jarvis';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export interface StreamDoneMeta {
  ai_source: string;
  model: string;
  conversation_mode: string;
  action?: Record<string, unknown> | null;
  error?: string | null;
}

export const jarvisApi = {
  health: (live = false) =>
    request<{
      status: string;
      connection_state: 'CONNECTED' | 'RATE_LIMITED' | 'CONFIGURATION_ERROR' | 'OFFLINE';
      gemini_configured: boolean;
      nvidia_configured?: boolean;
      default_model: string;
      ai_mode: string;
      message?: string;
    }>(`/health${live ? '?live=true' : ''}`),

  chat: (message: string, student_mode: boolean, model?: string, conversation_mode: ConversationMode = 'normal') =>
    request<{
      reply: string;
      ai_source: string;
      model: string;
      student_mode: boolean;
      conversation_mode: string;
      action?: Record<string, unknown> | null;
    }>('/chat', {
      method: 'POST',
      body: JSON.stringify({ message, student_mode, model, conversation_mode }),
    }),

  chatStream: async (
    params: {
      message: string;
      student_mode: boolean;
      conversation_mode: ConversationMode;
      model?: string;
    },
    onChunk: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<StreamDoneMeta> => {
    const res = await fetch(`${API_BASE}/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(`Stream error: HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let doneMeta: StreamDoneMeta = {
      ai_source: 'gemini',
      model: params.model || 'gemini-4-hydrogen',
      conversation_mode: params.conversation_mode,
      action: null,
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const evt of events) {
        const line = evt
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (!line) continue;
        try {
          const parsed = JSON.parse(line.slice(5).trim()) as {
            type: string;
            text?: string;
            ai_source?: string;
            model?: string;
            conversation_mode?: string;
            action?: Record<string, unknown> | null;
            error?: string | null;
          };
          if (parsed.type === 'chunk' && parsed.text) {
            onChunk(parsed.text);
          } else if (parsed.type === 'done') {
            doneMeta = {
              ai_source: parsed.ai_source || 'gemini',
              model: parsed.model || doneMeta.model,
              conversation_mode: parsed.conversation_mode || doneMeta.conversation_mode,
              action: parsed.action ?? null,
              error: parsed.error ?? null,
            };
          }
        } catch {
          // ignore malformed partial SSE line
        }
      }
    }
    return doneMeta;
  },

  getChatHistory: () => request<{ messages: ChatMessage[] }>('/chat/history'),
  clearChatHistory: () => request<{ cleared: number }>('/chat/history', { method: 'DELETE' }),

  systemInfo: () => request<SystemInfo>('/system-info'),
  desktopAction: (action_type: 'open_app' | 'open_folder', target: string, confirmed: boolean) =>
    request<{
      success: boolean;
      requires_confirmation?: boolean;
      action_type?: 'open_app' | 'open_folder';
      target?: string;
      message: string;
    }>('/desktop-action', {
      method: 'POST',
      body: JSON.stringify({ action_type, target, confirmed }),
    }),
  pcAction: (action: string, params: Record<string, unknown> = {}, confirmed = false) =>
    request<{
      success: boolean;
      requires_confirmation?: boolean;
      message: string;
    }>('/pc-action', {
      method: 'POST',
      body: JSON.stringify({ action, params, confirmed }),
    }),

  getTasks: () => request<{ tasks: TaskItem[] }>('/tasks'),
  createTask: (title: string, priority: 'low' | 'normal' | 'high' = 'normal') =>
    request<{ task: TaskItem }>('/tasks', { method: 'POST', body: JSON.stringify({ title, priority }) }),
  updateTask: (id: number, updates: { completed?: boolean; title?: string }) =>
    request<{ task: TaskItem }>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  deleteTask: (id: number) => request<{ deleted: boolean }>(`/tasks/${id}`, { method: 'DELETE' }),

  getNotes: () => request<{ notes: NoteItem[] }>('/notes'),
  createNote: (title: string, content: string) =>
    request<{ note: NoteItem }>('/notes', { method: 'POST', body: JSON.stringify({ title, content }) }),
  deleteNote: (id: number) => request<{ deleted: boolean }>(`/notes/${id}`, { method: 'DELETE' }),

  getMemories: () => request<{ memories: MemoryItem[] }>('/memory'),
  createMemory: (content: string, category = 'user') =>
    request<{ memory: MemoryItem }>('/memory', { method: 'POST', body: JSON.stringify({ content, category }) }),
  deleteMemory: (id: number) => request<{ deleted: boolean }>(`/memory/${id}`, { method: 'DELETE' }),
  clearMemories: () => request<{ cleared: number }>('/memory', { method: 'DELETE' }),

  getSettings: () =>
    request<{
      settings: JarvisSettings;
      available_models: string[];
      gemini_configured: boolean;
      nvidia_configured?: boolean;
    }>('/settings'),
  saveSettings: (updates: Partial<Record<keyof JarvisSettings, string | boolean | number>>) =>
    request<{
      settings: JarvisSettings;
      available_models: string[];
      gemini_configured: boolean;
      nvidia_configured?: boolean;
    }>('/settings', {
      method: 'POST',
      body: JSON.stringify(updates),
    }),
  resetSettings: () =>
    request<{
      settings: JarvisSettings;
      available_models: string[];
      gemini_configured: boolean;
      nvidia_configured?: boolean;
    }>('/settings/reset', {
      method: 'POST',
    }),

  getWeather: (city: string) => request<WeatherData>(`/weather?city=${encodeURIComponent(city)}`),
  getActivityLogs: () => request<{ logs: ActivityLogItem[] }>('/activity-logs'),
};
