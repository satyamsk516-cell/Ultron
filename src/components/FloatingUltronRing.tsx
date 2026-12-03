import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Mic, MicOff, Send, Square, VolumeX, X } from 'lucide-react';
import { AssistantStatus } from '../core/types';
import { UltronCoreVisual } from './UltronCoreVisual';

interface FloatingUltronRingProps {
  enabled: boolean;
  status: AssistantStatus;
  energyLevel: number;
  onToggleMic: () => void;
  onStopAll: () => void;
  onSendQuickText: (text: string) => void;
}

export const FloatingUltronRing: React.FC<FloatingUltronRingProps> = ({
  enabled,
  status,
  energyLevel,
  onToggleMic,
  onStopAll,
  onSendQuickText,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [quickInput, setQuickInput] = useState('');
  const draggedRef = useRef(false);

  if (!enabled) return null;

  const statusLabel =
    status === 'listening'
      ? 'Listening'
      : status === 'thinking'
        ? 'Thinking'
        : status === 'speaking'
          ? 'Speaking'
          : status === 'awaiting_approval'
            ? 'Awaiting Approval'
            : status === 'error'
              ? 'Attention Needed'
              : 'Ready';

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    onSendQuickText(trimmed);
    setQuickInput('');
  };

  return (
    <motion.div
      drag
      dragMomentum={false}
      onDragStart={() => {
        draggedRef.current = true;
      }}
      onDragEnd={() => {
        window.setTimeout(() => {
          draggedRef.current = false;
        }, 120);
      }}
      className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3 touch-none"
    >
      {expanded && (
        <div className="w-80 bg-[#0D1424]/95 backdrop-blur-md border border-cyan-500/35 rounded-2xl p-4 shadow-2xl">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <p className="text-xs font-semibold text-white">ULTRON Floating Ring</p>
              <p className="text-xs font-mono-tabular text-cyan-300 mt-0.5">{statusLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Close ring controls"
              className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="py-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMic}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                status === 'listening'
                  ? 'bg-red-500/20 border border-red-500/50 text-red-200'
                  : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
              }`}
            >
              {status === 'listening' ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{status === 'listening' ? 'Stop Mic' : 'Voice Input'}</span>
            </button>

            <button
              type="button"
              onClick={onStopAll}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-medium cursor-pointer"
            >
              {status === 'speaking' ? <VolumeX className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
              <span>Stop</span>
            </button>
          </div>

          <form onSubmit={handleQuickSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Ask or command ULTRON..."
              className="flex-1 bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send quick command"
              className="p-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          <p className="text-[11px] text-slate-400 mt-3 leading-snug">
            Active inside web workspace. System-wide overlay outside the app requires Android Overlay permission (<span className="font-mono-tabular text-slate-300">SYSTEM_ALERT_WINDOW</span>).
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          if (!draggedRef.current) {
            setExpanded((v) => !v);
          }
        }}
        aria-label="Toggle ULTRON Floating Ring controls"
        className="rounded-full bg-[#09101F]/90 border border-cyan-400/40 p-1.5 shadow-xl hover:border-cyan-300 transition-colors cursor-grab active:cursor-grabbing"
      >
        <UltronCoreVisual status={status} energyLevel={energyLevel} size="sm" />
      </button>
    </motion.div>
  );
};
