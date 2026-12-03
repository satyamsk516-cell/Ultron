import React from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { AssistantStatus, SupportedLanguage } from '../core/types';
import { UltronCoreVisual } from './UltronCoreVisual';

interface VoiceAssistantViewProps {
  status: AssistantStatus;
  energyLevel: number;
  liveTranscript: string;
  lastReply: string;
  language: SupportedLanguage;
  voiceSpeed: number;
  voiceVolume: number;
  wakeWordEnabled: boolean;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onSpeedChange: (speed: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMic: () => void;
  onStopSpeaking: () => void;
}

export const VoiceAssistantView: React.FC<VoiceAssistantViewProps> = ({
  status,
  energyLevel,
  liveTranscript,
  lastReply,
  language,
  voiceSpeed,
  voiceVolume,
  wakeWordEnabled,
  onLanguageChange,
  onSpeedChange,
  onVolumeChange,
  onToggleMic,
  onStopSpeaking,
}) => {
  const statusHeadline =
    status === 'listening'
      ? 'Listening...'
      : status === 'thinking'
        ? 'Processing Intent...'
        : status === 'speaking'
          ? 'Speaking...'
          : status === 'awaiting_approval'
            ? 'Awaiting Confirmation'
            : 'Voice Core Ready';

  return (
    <div className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 md:p-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800/80">
        <div>
          <h2 className="text-xl font-semibold text-white">Voice Assistant</h2>
          <p className="text-xs text-slate-400 mt-1">
            Real-time STT + Neural TTS · {wakeWordEnabled ? 'Wake word "Hey ULTRON" active while tab open' : 'Manual tap-to-speak active'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#070B14] border border-slate-800">
          {(
            [
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'Hindi' },
              { id: 'hinglish', label: 'Hinglish' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onLanguageChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                language === opt.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Central Acoustic Core */}
      <div className="flex flex-col items-center justify-center py-6 space-y-6">
        <UltronCoreVisual
          status={status}
          energyLevel={energyLevel}
          size="lg"
          onClick={onToggleMic}
          ariaLabel="Toggle ULTRON voice recording"
        />

        <div className="text-center space-y-2 max-w-xl">
          <p className="text-lg font-display font-semibold text-cyan-300">{statusHeadline}</p>
          {liveTranscript ? (
            <p className="text-sm text-white bg-[#070B14] border border-slate-800 rounded-xl px-4 py-2.5">
              “{liveTranscript}”
            </p>
          ) : (
            <p className="text-sm text-slate-400">
              Tap the central ring or Start Listening below to speak in English, Hindi, or Hinglish.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onToggleMic}
            className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm transition-colors cursor-pointer ${
              status === 'listening'
                ? 'bg-red-500 hover:bg-red-400 text-white'
                : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
            }`}
          >
            {status === 'listening' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{status === 'listening' ? 'Stop Listening' : 'Start Listening'}</span>
          </button>

          <button
            type="button"
            onClick={onStopSpeaking}
            disabled={status !== 'speaking'}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-700 hover:border-amber-400 text-slate-200 disabled:opacity-40 text-sm font-medium transition-colors cursor-pointer"
          >
            <VolumeX className="w-4 h-4" />
            <span>Stop Speaking</span>
          </button>
        </div>
      </div>

      {lastReply && (
        <div className="rounded-xl bg-[#070B14] border border-slate-800 p-4">
          <p className="text-xs font-mono-tabular text-violet-300 mb-1.5">Last ULTRON Response</p>
          <p className="text-sm text-slate-200 leading-relaxed">{lastReply}</p>
        </div>
      )}

      {/* Voice Speed & Volume Controls (Voice ID strictly hidden server-side) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-800/80">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium">Speech Speed</span>
            <span className="font-mono-tabular text-cyan-300">{voiceSpeed.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min={0.75}
            max={1.5}
            step={0.05}
            value={voiceSpeed}
            onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Voice Volume</span>
            </span>
            <span className="font-mono-tabular text-cyan-300">
              {Math.round(voiceVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={voiceVolume}
            onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};
