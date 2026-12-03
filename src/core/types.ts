export const APP_IDENTITY = {
  NAME: 'ULTRON Voice Assistant',
  ANDROID_PACKAGE_ID: 'com.ultron.voiceassistant',
  VERSION_LABEL: '1.0.0',
} as const;

export type SupportedLanguage = 'en' | 'hi' | 'hinglish';

export type AssistantStatus =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'awaiting_approval'
  | 'error';

export type NavSection =
  | 'home'
  | 'chat'
  | 'voice'
  | 'tasks'
  | 'memory'
  | 'profile'
  | 'settings';

export type TaskPriority = 'low' | 'medium' | 'high';
export type RecurringSchedule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface TaskItem {
  id: string;
  title: string;
  notes: string;
  priority: TaskPriority;
  dueAt: string; // ISO string or empty
  recurring: RecurringSchedule;
  completed: boolean;
  notifyEnabled: boolean;
  createdAt: string;
  lastNotifiedAt?: string;
}

export type MemoryCategory = 'preference' | 'routine' | 'language' | 'context';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  label: string;
  value: string;
  approved: boolean;
  updatedAt: string;
}

export interface ContactEntry {
  id: string;
  name: string;
  phone: string;
  relation?: string;
  whatsappAvailable: boolean;
}

export type ActionType =
  | 'none'
  | 'create_task'
  | 'complete_task'
  | 'list_tasks'
  | 'open_app'
  | 'open_camera'
  | 'open_settings'
  | 'toggle_torch'
  | 'set_volume'
  | 'set_brightness'
  | 'set_alarm'
  | 'set_timer'
  | 'call_contact'
  | 'whatsapp_message'
  | 'payment_assist'
  | 'save_memory';

export interface ActionPayload {
  message?: string;
  amount?: string;
  paymentMethod?: string;
  priority?: TaskPriority;
  dueTime?: string;
  recurring?: RecurringSchedule;
  level?: number;
  durationSeconds?: number;
  alarmTime?: string;
  memoryCategory?: MemoryCategory;
  memoryLabel?: string;
  memoryValue?: string;
}

export interface ParsedAction {
  type: ActionType;
  target: string;
  needsClarification: boolean;
  clarificationQuestion: string;
  payload?: ActionPayload;
}

export type ExecutionStageName =
  | 'Understand'
  | 'Validate'
  | 'Check Permissions'
  | 'Clarify'
  | 'Execute'
  | 'Verify & Report';

export interface ExecutionStageResult {
  stage: ExecutionStageName;
  status: 'passed' | 'blocked' | 'pending_user' | 'skipped' | 'failed';
  detail: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  language?: SupportedLanguage;
  executionTrace?: ExecutionStageResult[];
  disambiguationOptions?: ContactEntry[];
  pendingAction?: ParsedAction;
  launchUrl?: string;
  launchLabel?: string;
  error?: boolean;
}

export interface ApprovalDetailRow {
  label: string;
  value: string;
}

export interface ApprovalRequest {
  id: string;
  category: 'call' | 'whatsapp' | 'payment' | 'data_deletion' | 'device_action';
  title: string;
  summary: string;
  details: ApprovalDetailRow[];
  warningNote?: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
  onCancel?: () => void;
}

export interface UserSettings {
  language: SupportedLanguage;
  voiceSpeed: number; // 0.75 - 1.5
  voiceVolume: number; // 0 - 1
  autoSpeakResponses: boolean;
  memoryEnabled: boolean;
  wakeWordEnabled: boolean;
  floatingRingEnabled: boolean;
  notificationsEnabled: boolean;
}

export interface PermissionSnapshot {
  microphone: 'granted' | 'denied' | 'prompt' | 'unsupported';
  camera: 'granted' | 'denied' | 'prompt' | 'unsupported';
  notifications: 'granted' | 'denied' | 'default' | 'unsupported';
  androidOverlay: 'requires_android_os';
  androidContacts: 'requires_android_os_or_picker';
  androidSystemWrite: 'requires_android_os';
}

export interface ActiveTimer {
  id: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
}
