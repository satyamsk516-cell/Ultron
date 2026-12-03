import { ContactEntry, MemoryItem, ParsedAction, SupportedLanguage, TaskItem } from './types';

// Ephemeral in-memory session token fallback for sandboxed iframes where third-party cookies may be restricted.
// Never persisted in localStorage or sessionStorage.
let inMemorySessionToken: string | null = null;

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (inMemorySessionToken) {
    headers['x-ultron-session'] = inMemorySessionToken;
  }
  return headers;
}

export interface GeminiStatusResponse {
  hasUserKey: boolean;
  hasServerEnvKey: boolean;
  activeSource: 'user' | 'server_env' | 'none';
}

export async function fetchGeminiStatus(): Promise<GeminiStatusResponse> {
  const res = await fetch('/api/gemini/status', {
    credentials: 'include',
    headers: buildHeaders(),
  });
  if (!res.ok) {
    throw new Error('Failed to check Gemini connection status.');
  }
  return res.json();
}

export async function testGeminiApiKey(params: {
  apiKey?: string;
  useEnvKey?: boolean;
}): Promise<{ valid: boolean; model?: string; message?: string; error?: string }> {
  const res = await fetch('/api/gemini/test', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  return res.json();
}

export async function saveGeminiApiKey(apiKey: string): Promise<{
  saved: boolean;
  message?: string;
  error?: string;
}> {
  const res = await fetch('/api/gemini/save', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify({ apiKey }),
  });
  const data = await res.json();
  if (data.saved && typeof data.sessionToken === 'string') {
    inMemorySessionToken = data.sessionToken;
  }
  return data;
}

export async function clearGeminiApiKey(): Promise<void> {
  await fetch('/api/gemini/clear', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
  });
  inMemorySessionToken = null;
}

export interface AiChatResponse {
  reply: string;
  detectedLanguage: SupportedLanguage;
  action: ParsedAction;
}

export async function sendAiChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  userName: string;
  language: SupportedLanguage;
  memoryItems: MemoryItem[];
  tasksSummary: Array<Pick<TaskItem, 'id' | 'title' | 'priority' | 'dueAt' | 'completed' | 'recurring'>>;
  contactsSummary: Array<Pick<ContactEntry, 'id' | 'name' | 'phone' | 'relation' | 'whatsappAvailable'>>;
}): Promise<AiChatResponse> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gemini AI request failed.');
  }
  return data;
}

export async function transcribeAudio(params: {
  audioBase64: string;
  mimeType: string;
  language: SupportedLanguage;
}): Promise<string> {
  const res = await fetch('/api/voice/transcribe', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Audio transcription failed.');
  }
  return data.transcript || '';
}

export async function synthesizeUltronSpeech(params: {
  text: string;
  language: SupportedLanguage;
  speed: number;
  volume: number;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch('/api/voice/speak', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Voice synthesis failed.');
  }
  return data;
}
