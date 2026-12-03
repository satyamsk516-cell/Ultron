import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Home,
  ListTodo,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Settings,
  User,
  VolumeX,
  X,
} from 'lucide-react';
import { sendAiChat } from './core/apiClient';
import { loadMemories, saveMemories } from './core/memoryService';
import { runTaskExecutionEngine } from './core/taskExecutionEngine';
import { computeNextOccurrence, loadTasks, saveTasks } from './core/taskStore';
import {
  ActiveTimer,
  APP_IDENTITY,
  ApprovalRequest,
  AssistantStatus,
  ChatMessage,
  ContactEntry,
  ExecutionStageResult,
  MemoryItem,
  NavSection,
  SupportedLanguage,
  TaskItem,
  UserSettings,
} from './core/types';
import { useVoiceController } from './hooks/useVoiceController';
import { loadContacts, saveContacts } from './platform/contactsStore';
import { WebPlatformAdapter } from './platform/WebPlatformAdapter';
import { CameraPreviewModal } from './components/CameraPreviewModal';
import { ChatView } from './components/ChatView';
import { FloatingUltronRing } from './components/FloatingUltronRing';
import { HomeView } from './components/HomeView';
import { MemoryView } from './components/MemoryView';
import { OnboardingFlow } from './components/OnboardingFlow';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { TasksView } from './components/TasksView';
import { UltronCoreVisual } from './components/UltronCoreVisual';
import { UniversalApprovalModal } from './components/UniversalApprovalModal';
import { VoiceAssistantView } from './components/VoiceAssistantView';

const PROFILE_STORAGE_KEY = 'ultron_profile_v1';
const SETTINGS_STORAGE_KEY = 'ultron_settings_v1';
const CHAT_STORAGE_KEY = 'ultron_chat_history_v1';

const DEFAULT_SETTINGS: UserSettings = {
  language: 'en',
  voiceSpeed: 1.0,
  voiceVolume: 0.9,
  autoSpeakResponses: true,
  memoryEnabled: true,
  wakeWordEnabled: false,
  floatingRingEnabled: true,
  notificationsEnabled: true,
};

function loadProfile(): { name: string; onboarded: boolean } {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { name: '', onboarded: false };
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      onboarded: Boolean(parsed.onboarded && parsed.name),
    };
  } catch {
    return { name: '', onboarded: false };
  }
}

function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadChatHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chat', label: 'AI Chat', icon: MessageSquare },
  { id: 'voice', label: 'Voice Assistant', icon: Mic },
  { id: 'tasks', label: 'My Tasks', icon: ListTodo },
  { id: 'memory', label: 'Smart Memory', icon: Brain },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const initialProfile = useMemo(() => loadProfile(), []);
  const [onboarded, setOnboarded] = useState(initialProfile.onboarded);
  const [userName, setUserName] = useState(initialProfile.name);
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [tasks, setTasks] = useState<TaskItem[]>(() => loadTasks());
  const [memories, setMemories] = useState<MemoryItem[]>(() => loadMemories());
  const [contacts, setContacts] = useState<ContactEntry[]>(() => loadContacts());
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadChatHistory());
  const [timers, setTimers] = useState<ActiveTimer[]>([]);

  const [status, setStatus] = useState<AssistantStatus>('idle');
  const [approvalRequest, setApprovalRequest] = useState<ApprovalRequest | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [toastError, setToastError] = useState<string | null>(null);

  const platform = useMemo(() => new WebPlatformAdapter(), []);

  // Persist user data locally (API keys are NEVER stored in localStorage)
  useEffect(() => {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ name: userName, onboarded }));
  }, [userName, onboarded]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    saveMemories(memories);
  }, [memories]);

  useEffect(() => {
    saveContacts(contacts);
  }, [contacts]);

  useEffect(() => {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-60)));
  }, [messages]);

  // Countdown timer tick
  useEffect(() => {
    if (timers.length === 0) return;
    const interval = window.setInterval(() => {
      setTimers((prev) =>
        prev
          .map((t) =>
            t.running ? { ...t, remainingSeconds: Math.max(0, t.remainingSeconds - 1) } : t
          )
          .filter((t) => {
            if (t.remainingSeconds === 0) {
              if ('Notification' in window && Notification.permission === 'granted') {
                new Notification(`${APP_IDENTITY.NAME} Timer`, {
                  body: `${t.label} completed.`,
                });
              }
              return false;
            }
            return true;
          })
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timers.length]);

  // Task reminder notification scheduler
  useEffect(() => {
    const checkDue = () => {
      if (!settings.notificationsEnabled) return;
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;

      const now = Date.now();
      let changed = false;
      const updated = tasks.map((task) => {
        if (task.completed || !task.notifyEnabled || !task.dueAt) return task;
        const dueMs = new Date(task.dueAt).getTime();
        if (Number.isNaN(dueMs)) return task;
        if (dueMs <= now && (!task.lastNotifiedAt || new Date(task.lastNotifiedAt).getTime() < dueMs)) {
          new Notification(`${APP_IDENTITY.NAME} Reminder`, {
            body: task.title,
          });
          changed = true;
          return { ...task, lastNotifiedAt: new Date().toISOString() };
        }
        return task;
      });
      if (changed) setTasks(updated);
    };

    const interval = window.setInterval(checkDue, 15000);
    return () => window.clearInterval(interval);
  }, [tasks, settings.notificationsEnabled]);

  const updateSettings = useCallback((partial: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const handleToggleTask = useCallback((id: string) => {
    setTasks((prev) => {
      const nextList: TaskItem[] = [];
      for (const task of prev) {
        if (task.id !== id) {
          nextList.push(task);
          continue;
        }
        const nowCompleted = !task.completed;
        nextList.push({ ...task, completed: nowCompleted });
        if (nowCompleted && task.recurring !== 'none') {
          const nextDue = computeNextOccurrence(task.dueAt, task.recurring);
          nextList.push({
            ...task,
            id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            completed: false,
            dueAt: nextDue,
            lastNotifiedAt: undefined,
            createdAt: new Date().toISOString(),
          });
        }
      }
      return nextList;
    });
  }, []);

  const appendExecutionFollowup = useCallback(
    (text: string, trace: ExecutionStageResult[], launchUrl?: string, launchLabel?: string) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text,
          timestamp: new Date().toISOString(),
          executionTrace: trace,
          launchUrl,
          launchLabel,
        },
      ]);
      setStatus('idle');
    },
    []
  );

  // Ref to resolve circular callback dependency between voice controller & chat dispatch
  const voiceSpeakRef = useRef<(text: string, lang?: SupportedLanguage) => Promise<void>>(
    async () => {}
  );

  const handleSendUserMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      const userMsg: ChatMessage = {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        text,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setStatus('thinking');
      setToastError(null);

      try {
        const historyPayload = messages.slice(-10).map((m) => ({
          role: m.role === 'user' ? ('user' as const) : ('model' as const),
          text: m.text,
        }));

        const aiResult = await sendAiChat({
          message: text,
          history: historyPayload,
          userName: userName || 'User',
          language: settings.language,
          memoryItems: settings.memoryEnabled ? memories.filter((m) => m.approved) : [],
          tasksSummary: tasks.slice(0, 20).map((t) => ({
            id: t.id,
            title: t.title,
            priority: t.priority,
            dueAt: t.dueAt,
            completed: t.completed,
            recurring: t.recurring,
          })),
          contactsSummary: contacts.slice(0, 30),
        });

        const engineOutcome = await runTaskExecutionEngine({
          action: aiResult.action,
          contacts,
          tasks,
          memoryEnabled: settings.memoryEnabled,
          platform,
          onAddTask: (task) => setTasks((prev) => [task, ...prev]),
          onCompleteTaskByTitle: (query) => {
            const q = query.trim().toLowerCase();
            const match = tasks.find((t) => !t.completed && t.title.toLowerCase().includes(q));
            if (match) handleToggleTask(match.id);
            return match ?? null;
          },
          onAddMemory: (item) => setMemories((prev) => [item, ...prev]),
          onStartTimer: (label, durationSeconds) => {
            setTimers((prev) => [
              ...prev,
              {
                id: `tm_${Date.now()}`,
                label,
                totalSeconds: durationSeconds,
                remainingSeconds: durationSeconds,
                running: true,
              },
            ]);
          },
          onSetVolume: (percent) => updateSettings({ voiceVolume: percent / 100 }),
          onOpenCameraPreview: () => setCameraOpen(true),
          onRequestApproval: (req) => {
            setStatus('awaiting_approval');
            setApprovalRequest(req);
          },
          onAppendExecutionFollowup: appendExecutionFollowup,
        });

        const combinedReply = engineOutcome.followupNote
          ? `${aiResult.reply}\n\n${engineOutcome.followupNote}`
          : aiResult.reply;

        const assistantMsg: ChatMessage = {
          id: `msg_${Date.now()}_a`,
          role: 'assistant',
          text: combinedReply,
          timestamp: new Date().toISOString(),
          language: aiResult.detectedLanguage || settings.language,
          executionTrace: engineOutcome.trace,
          disambiguationOptions: engineOutcome.disambiguationContacts,
          pendingAction: engineOutcome.disambiguationContacts ? aiResult.action : undefined,
          launchUrl: engineOutcome.launchUrl,
          launchLabel: engineOutcome.launchLabel,
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (settings.autoSpeakResponses) {
          await voiceSpeakRef.current(aiResult.reply, aiResult.detectedLanguage || settings.language);
        } else {
          setStatus('idle');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach Gemini AI.';
        setStatus('error');
        setToastError(msg);
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_${Date.now()}_err`,
            role: 'assistant',
            text: msg,
            timestamp: new Date().toISOString(),
            error: true,
          },
        ]);
      }
    },
    [
      appendExecutionFollowup,
      contacts,
      handleToggleTask,
      memories,
      messages,
      platform,
      settings.autoSpeakResponses,
      settings.language,
      settings.memoryEnabled,
      tasks,
      updateSettings,
      userName,
    ]
  );

  const voice = useVoiceController({
    language: settings.language,
    speed: settings.voiceSpeed,
    volume: settings.voiceVolume,
    wakeWordEnabled: settings.wakeWordEnabled,
    onStatusChange: setStatus,
    onTranscriptReady: (transcript) => {
      handleSendUserMessage(transcript);
    },
    onError: (msg) => {
      setToastError(msg);
      window.setTimeout(() => setToastError(null), 5000);
    },
  });

  voiceSpeakRef.current = voice.speakText;

  const handleResolveContactChoice = (contact: ContactEntry, originalMsg: ChatMessage) => {
    const actionType = originalMsg.pendingAction?.type;
    if (actionType === 'whatsapp_message') {
      const draft = originalMsg.pendingAction?.payload?.message?.trim() || 'Hello!';
      setApprovalRequest({
        id: `apr_${Date.now()}`,
        category: 'whatsapp',
        title: 'Confirm WhatsApp Draft',
        summary: `Open WhatsApp with a prefilled message for ${contact.name}.`,
        details: [
          { label: 'Recipient', value: `${contact.name} (${contact.phone})` },
          { label: 'Draft Message', value: draft },
          { label: 'Delivery', value: 'Prefills WhatsApp only; you tap Send inside WhatsApp' },
        ],
        warningNote: 'ULTRON will never claim a message is sent unless verified inside WhatsApp.',
        onConfirm: async () => {
          const outcome = await platform.prepareWhatsApp(contact, draft);
          appendExecutionFollowup(
            outcome.message,
            [{ stage: 'Execute', status: 'pending_user', detail: outcome.message }],
            outcome.launchUrl,
            outcome.launchLabel
          );
        },
      });
      return;
    }

    setApprovalRequest({
      id: `apr_${Date.now()}`,
      category: 'call',
      title: 'Confirm Phone Call',
      summary: `Prepare to call ${contact.name}.`,
      details: [
        { label: 'Recipient', value: contact.name },
        { label: 'Phone Number', value: contact.phone },
        { label: 'Handler', value: 'Device Dialer (tel:)' },
      ],
      warningNote: 'Calling requires explicit confirmation.',
      onConfirm: async () => {
        const outcome = await platform.prepareCall(contact);
        appendExecutionFollowup(
          outcome.message,
          [{ stage: 'Execute', status: 'pending_user', detail: outcome.message }],
          outcome.launchUrl,
          outcome.launchLabel
        );
      },
    });
  };

  if (!onboarded) {
    return (
      <OnboardingFlow
        initialName={userName}
        initialStep={userName ? 2 : 1}
        onComplete={(confirmedName) => {
          setUserName(confirmedName);
          setOnboarded(true);
        }}
      />
    );
  }

  const lastAssistantReply =
    [...messages].reverse().find((m) => m.role === 'assistant' && !m.error)?.text || '';

  return (
    <div className="min-h-screen bg-[#060A12] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-800/80 bg-[#080D18] shrink-0">
        <div className="px-6 py-5 border-b border-slate-800/80 flex items-center gap-3">
          <UltronCoreVisual status={status} energyLevel={voice.energyLevel} size="sm" />
          <div className="min-w-0">
            <p className="text-sm font-display font-semibold text-white truncate">
              ULTRON
            </p>
            <p className="text-[11px] text-slate-400 truncate">Voice Assistant</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/40 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400">
          <p className="font-medium text-slate-200 truncate">{userName}</p>
          <p className="font-mono-tabular mt-0.5 text-[11px]">
            Language: {settings.language.toUpperCase()}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-[#080D18] border-r border-slate-800 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-display font-semibold text-white">ULTRON Voice Assistant</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 clean zones */}
        <header className="h-16 px-6 border-b border-slate-800/80 bg-[#080D18]/80 backdrop-blur-md flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden text-slate-300 hover:text-white p-1.5 rounded-lg border border-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-semibold text-base text-white whitespace-nowrap shrink-0">
              {NAV_ITEMS.find((n) => n.id === activeSection)?.label || APP_IDENTITY.NAME}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-6 text-xs text-slate-400">
            <span className="whitespace-nowrap shrink-0">{APP_IDENTITY.NAME}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular whitespace-nowrap shrink-0 capitalize">
              Status: {status.replace('_', ' ')}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {status === 'speaking' && (
              <button
                type="button"
                onClick={voice.stopSpeaking}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-950/30 text-amber-200 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <VolumeX className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            )}
            <button
              type="button"
              onClick={voice.startListening}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                voice.isRecording
                  ? 'bg-red-500 text-white'
                  : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
              }`}
            >
              {voice.isRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{voice.isRecording ? 'Stop Mic' : 'Voice Mic'}</span>
            </button>
          </div>
        </header>

        {toastError && (
          <div className="mx-6 mt-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-2.5 text-xs text-red-200 flex items-center justify-between gap-4">
            <span>{toastError}</span>
            <button
              type="button"
              onClick={() => setToastError(null)}
              className="text-red-300 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-6 max-w-6xl w-full mx-auto">
          {activeSection === 'home' && (
            <HomeView
              userName={userName}
              status={status}
              energyLevel={voice.energyLevel}
              tasks={tasks}
              timers={timers}
              memoryCount={memories.length}
              memoryEnabled={settings.memoryEnabled}
              onNavigate={setActiveSection}
              onSendCommand={handleSendUserMessage}
              onToggleMic={voice.startListening}
              onStopSpeaking={voice.stopSpeaking}
              onToggleTask={handleToggleTask}
              onOpenCamera={() => setCameraOpen(true)}
              onCancelTimer={(id) => setTimers((prev) => prev.filter((t) => t.id !== id))}
            />
          )}

          {activeSection === 'chat' && (
            <ChatView
              messages={messages}
              status={status}
              language={settings.language}
              onLanguageChange={(language) => updateSettings({ language })}
              onSendMessage={handleSendUserMessage}
              onToggleMic={voice.startListening}
              onStopSpeaking={voice.stopSpeaking}
              onReplaySpeech={(txt, lang) => voice.speakText(txt, lang)}
              onClearChat={() => {
                setApprovalRequest({
                  id: `apr_${Date.now()}`,
                  category: 'data_deletion',
                  title: 'Clear Chat History',
                  summary: 'Permanently delete all conversation history in AI Chat?',
                  details: [
                    { label: 'Messages to remove', value: `${messages.length} message(s)` },
                  ],
                  confirmLabel: 'Continue',
                  onConfirm: () => setMessages([]),
                });
              }}
              onResolveContactChoice={handleResolveContactChoice}
            />
          )}

          {activeSection === 'voice' && (
            <VoiceAssistantView
              status={status}
              energyLevel={voice.energyLevel}
              liveTranscript={voice.liveTranscript}
              lastReply={lastAssistantReply}
              language={settings.language}
              voiceSpeed={settings.voiceSpeed}
              voiceVolume={settings.voiceVolume}
              wakeWordEnabled={settings.wakeWordEnabled}
              onLanguageChange={(language) => updateSettings({ language })}
              onSpeedChange={(voiceSpeed) => updateSettings({ voiceSpeed })}
              onVolumeChange={(voiceVolume) => updateSettings({ voiceVolume })}
              onToggleMic={voice.startListening}
              onStopSpeaking={voice.stopSpeaking}
            />
          )}

          {activeSection === 'tasks' && (
            <TasksView
              tasks={tasks}
              onAddTask={(task) => setTasks((prev) => [task, ...prev])}
              onUpdateTask={(updated) =>
                setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
              }
              onToggleTask={handleToggleTask}
              onDeleteTask={(task) => {
                setApprovalRequest({
                  id: `apr_${Date.now()}`,
                  category: 'data_deletion',
                  title: 'Delete Task',
                  summary: `Delete "${task.title}" from My Tasks?`,
                  details: [
                    { label: 'Task', value: task.title },
                    { label: 'Priority', value: task.priority },
                  ],
                  confirmLabel: 'Continue',
                  onConfirm: () => setTasks((prev) => prev.filter((t) => t.id !== task.id)),
                });
              }}
            />
          )}

          {activeSection === 'memory' && (
            <MemoryView
              memories={memories}
              memoryEnabled={settings.memoryEnabled}
              onToggleMemoryEnabled={(memoryEnabled) => updateSettings({ memoryEnabled })}
              onAddMemory={(item) => setMemories((prev) => [item, ...prev])}
              onUpdateMemory={(updated) =>
                setMemories((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
              }
              onDeleteMemory={(item) => {
                setApprovalRequest({
                  id: `apr_${Date.now()}`,
                  category: 'data_deletion',
                  title: 'Delete Smart Memory',
                  summary: `Remove "${item.label}" from ULTRON Smart Memory?`,
                  details: [
                    { label: 'Category', value: item.category },
                    { label: 'Value', value: item.value },
                  ],
                  confirmLabel: 'Continue',
                  onConfirm: () => setMemories((prev) => prev.filter((m) => m.id !== item.id)),
                });
              }}
              onClearAllMemories={() => {
                setApprovalRequest({
                  id: `apr_${Date.now()}`,
                  category: 'data_deletion',
                  title: 'Clear All Smart Memory',
                  summary: 'Delete every stored preference and routine from Smart Memory?',
                  details: [{ label: 'Entries', value: `${memories.length} memory item(s)` }],
                  confirmLabel: 'Continue',
                  onConfirm: () => setMemories([]),
                });
              }}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileView
              userName={userName}
              language={settings.language}
              contacts={contacts}
              onSaveProfileName={setUserName}
              onLanguageChange={(language) => updateSettings({ language })}
              onAddContacts={(entries) => setContacts((prev) => [...entries, ...prev])}
              onDeleteContact={(contact) => {
                setApprovalRequest({
                  id: `apr_${Date.now()}`,
                  category: 'data_deletion',
                  title: 'Delete Contact',
                  summary: `Remove ${contact.name} from your Contacts Directory?`,
                  details: [
                    { label: 'Name', value: contact.name },
                    { label: 'Phone', value: contact.phone },
                  ],
                  confirmLabel: 'Continue',
                  onConfirm: () =>
                    setContacts((prev) => prev.filter((c) => c.id !== contact.id)),
                });
              }}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={settings}
              platform={platform}
              onUpdateSettings={updateSettings}
              onRequestClearKeyConfirmation={(onConfirmed) => {
                setApprovalRequest({
                  id: `apr_${Date.now()}`,
                  category: 'data_deletion',
                  title: 'Remove Gemini API Key',
                  summary: 'Clear your session Gemini API key from the server?',
                  details: [{ label: 'Scope', value: 'Current active session' }],
                  confirmLabel: 'Continue',
                  onConfirm: onConfirmed,
                });
              }}
            />
          )}
        </main>
      </div>

      {/* Draggable Floating ULTRON Ring */}
      <FloatingUltronRing
        enabled={settings.floatingRingEnabled}
        status={status}
        energyLevel={voice.energyLevel}
        onToggleMic={voice.startListening}
        onStopAll={() => {
          voice.stopListening();
          voice.stopSpeaking();
        }}
        onSendQuickText={(txt) => {
          handleSendUserMessage(txt);
          setActiveSection('chat');
        }}
      />

      {/* Universal Approval Modal (Continue / Cancel) */}
      <UniversalApprovalModal
        request={approvalRequest}
        onClose={() => {
          setApprovalRequest(null);
          if (status === 'awaiting_approval') setStatus('idle');
        }}
      />

      {/* Live Camera Viewfinder Modal */}
      <CameraPreviewModal open={cameraOpen} onClose={() => setCameraOpen(false)} />
    </div>
  );
}
