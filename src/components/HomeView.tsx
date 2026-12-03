import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  ListTodo,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  VolumeX,
} from 'lucide-react';
import { ActiveTimer, AssistantStatus, NavSection, TaskItem } from '../core/types';
import { formatDueTime, isTaskDueToday } from '../core/taskStore';
import { UltronCoreVisual } from './UltronCoreVisual';

interface HomeViewProps {
  userName: string;
  status: AssistantStatus;
  energyLevel: number;
  tasks: TaskItem[];
  timers: ActiveTimer[];
  memoryCount: number;
  memoryEnabled: boolean;
  onNavigate: (section: NavSection) => void;
  onSendCommand: (text: string) => void;
  onToggleMic: () => void;
  onStopSpeaking: () => void;
  onToggleTask: (id: string) => void;
  onOpenCamera: () => void;
  onCancelTimer: (id: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  userName,
  status,
  energyLevel,
  tasks,
  timers,
  memoryCount,
  memoryEnabled,
  onNavigate,
  onSendCommand,
  onToggleMic,
  onStopSpeaking,
  onToggleTask,
  onOpenCamera,
  onCancelTimer,
}) => {
  const [commandInput, setCommandInput] = useState('');

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const todaysTasks = tasks.filter((t) => !t.completed && isTaskDueToday(t)).slice(0, 5);
  const openTasksCount = tasks.filter((t) => !t.completed).length;

  const statusText =
    status === 'listening'
      ? 'Listening for your voice command'
      : status === 'thinking'
        ? 'Reasoning with Gemini AI'
        : status === 'speaking'
          ? 'Speaking response'
          : status === 'awaiting_approval'
            ? 'Waiting for action confirmation'
            : status === 'error'
              ? 'Attention needed'
              : 'Ready for voice or text commands';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commandInput.trim();
    if (!trimmed) return;
    onSendCommand(trimmed);
    setCommandInput('');
    onNavigate('chat');
  };

  return (
    <div className="space-y-8">
      {/* Hero Core + Command Center */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 md:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-5">
            <div>
              <p className="text-xs font-mono-tabular text-cyan-400">
                ULTRON Voice Assistant · {statusText}
              </p>
              <h1 className="text-2xl md:text-4xl font-semibold text-white mt-2">
                {greeting}, {userName}
              </h1>
              <p className="text-sm text-slate-400 mt-2 max-w-2xl leading-relaxed">
                Speak or type naturally in English, Hindi, or Hinglish. Every sensitive device, messaging, or payment action passes through validation and explicit confirmation.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  placeholder="Try: Remind me to call Mom at 6 PM, or Draft WhatsApp to Rahul..."
                  className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onToggleMic}
                  className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    status === 'listening'
                      ? 'bg-red-500/20 border border-red-500/50 text-red-200'
                      : 'border border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-900/40 text-cyan-200'
                  }`}
                >
                  {status === 'listening' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span>{status === 'listening' ? 'Stop' : 'Speak'}</span>
                </button>

                {status === 'speaking' && (
                  <button
                    type="button"
                    onClick={onStopSpeaking}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-amber-500/40 bg-amber-950/30 text-amber-200 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <VolumeX className="w-4 h-4" />
                    <span>Mute</span>
                  </button>
                )}

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Send</span>
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400 pt-1">
              <span className="font-mono-tabular">Open tasks: {openTasksCount}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                Smart Memory: {memoryEnabled ? `${memoryCount} saved` : 'Paused'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Approval required for calls, WhatsApp &amp; payments</span>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col items-center justify-center">
            <UltronCoreVisual
              status={status}
              energyLevel={energyLevel}
              size="md"
              onClick={onToggleMic}
              ariaLabel="Activate ULTRON Voice Input"
            />
            <span className="text-xs text-slate-400 mt-3 font-mono-tabular">
              Tap core to {status === 'listening' ? 'stop listening' : 'speak'}
            </span>
          </div>
        </div>
      </section>

      {/* Active Timers (when running) */}
      {timers.length > 0 && (
        <section className="rounded-2xl bg-[#0D1424] border border-cyan-500/30 p-5">
          <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <span>Active Timers</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {timers.map((timer) => {
              const mins = Math.floor(timer.remainingSeconds / 60);
              const secs = timer.remainingSeconds % 60;
              return (
                <div
                  key={timer.id}
                  className="flex items-center justify-between rounded-xl bg-[#070B14] border border-slate-800 px-4 py-3"
                >
                  <div>
                    <p className="text-xs text-slate-400">{timer.label}</p>
                    <p className="text-lg font-mono-tabular font-semibold text-cyan-300 mt-0.5">
                      {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCancelTimer(timer.id)}
                    className="text-xs text-slate-400 hover:text-red-300 px-2.5 py-1 rounded-lg border border-slate-800 cursor-pointer"
                  >
                    Stop
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Two-Column Split: Today's Tasks + Quick Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
              <h2 className="text-base font-semibold text-white">Today&apos;s Tasks</h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
              >
                Manage All Tasks
              </button>
            </div>

            {todaysTasks.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-slate-400">
                  No open tasks scheduled for today.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-700 hover:border-cyan-500/50 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  <ListTodo className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Create a Task</span>
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/80 mt-2">
                {todaysTasks.map((task) => (
                  <li key={task.id} className="py-3.5 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex items-start gap-3 text-left group cursor-pointer"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <p className="text-sm font-medium text-slate-100">{task.title}</p>
                        <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                          {task.priority} priority · {formatDueTime(task.dueAt)}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6">
          <div className="pb-4 border-b border-slate-800/80">
            <h2 className="text-base font-semibold text-white">Quick Shortcuts</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="flex items-center gap-3 p-3.5 rounded-xl bg-[#070B14] border border-slate-800 hover:border-cyan-500/50 text-left transition-colors cursor-pointer"
            >
              <Mic className="w-4 h-4 text-cyan-400 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">Voice Console</p>
                <p className="text-xs text-slate-400">Live audio &amp; TTS</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="flex items-center gap-3 p-3.5 rounded-xl bg-[#070B14] border border-slate-800 hover:border-violet-500/50 text-left transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-violet-400 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">AI Chat</p>
                <p className="text-xs text-slate-400">EN / HI / Hinglish</p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenCamera}
              className="flex items-center gap-3 p-3.5 rounded-xl bg-[#070B14] border border-slate-800 hover:border-cyan-500/50 text-left transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4 text-cyan-400 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">Open Camera</p>
                <p className="text-xs text-slate-400">Hardware viewfinder</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('memory')}
              className="flex items-center gap-3 p-3.5 rounded-xl bg-[#070B14] border border-slate-800 hover:border-violet-500/50 text-left transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-violet-400 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">Smart Memory</p>
                <p className="text-xs text-slate-400">Edit &amp; export</p>
              </div>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
