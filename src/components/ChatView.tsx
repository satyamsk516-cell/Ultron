import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Mic,
  MicOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AssistantStatus,
  ChatMessage,
  ContactEntry,
  SupportedLanguage,
} from '../core/types';

interface ChatViewProps {
  messages: ChatMessage[];
  status: AssistantStatus;
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onSendMessage: (text: string) => void;
  onToggleMic: () => void;
  onStopSpeaking: () => void;
  onReplaySpeech: (text: string, lang?: SupportedLanguage) => void;
  onClearChat: () => void;
  onResolveContactChoice: (contact: ContactEntry, originalMessage: ChatMessage) => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  status,
  language,
  onLanguageChange,
  onSendMessage,
  onToggleMic,
  onStopSpeaking,
  onReplaySpeech,
  onClearChat,
  onResolveContactChoice,
}) => {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, status]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || status === 'thinking') return;
    onSendMessage(trimmed);
    setInput('');
  };

  return (
    <div className="flex flex-col h-[calc(100vh-9.5rem)] bg-[#0D1424] border border-slate-800/90 rounded-2xl overflow-hidden">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800/80 bg-[#0A101E]">
        <div>
          <h2 className="text-base font-semibold text-white">AI Chat</h2>
          <p className="text-xs text-slate-400">
            Multilingual Gemini AI · Task Execution Pipeline
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Language Segmented Control */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#060A12] border border-slate-800">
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
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  language === opt.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {status === 'speaking' && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 text-amber-200 text-xs font-medium cursor-pointer"
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span>Stop Speaking</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClearChat}
            disabled={messages.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700 hover:border-red-500/50 text-slate-300 hover:text-red-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Chat</span>
          </button>
        </div>
      </div>

      {/* Messages Viewport */}
      <div className="flex-1 overflow-y-auto px-5 py-6 space-y-5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
            <p className="text-base font-medium text-white">Start a conversation with ULTRON</p>
            <p className="text-sm text-slate-400 leading-relaxed">
              Ask questions in English, Hindi, or Hinglish, create recurring tasks, draft a WhatsApp message, prepare a UPI payment summary, or manage device timers.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-cyan-500/15 border border-cyan-500/35 text-slate-100'
                    : msg.error
                      ? 'bg-red-950/30 border border-red-500/40 text-red-200'
                      : 'bg-[#070B14] border border-slate-800 text-slate-100'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {/* Disambiguation options if duplicate contact matched */}
                {msg.disambiguationOptions && msg.disambiguationOptions.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-800 space-y-2">
                    <p className="text-xs text-cyan-300 font-medium">Select recipient:</p>
                    <div className="flex flex-wrap gap-2">
                      {msg.disambiguationOptions.map((contact) => (
                        <button
                          key={contact.id}
                          type="button"
                          onClick={() => onResolveContactChoice(contact, msg)}
                          className="px-3 py-1.5 rounded-xl bg-[#0D1424] border border-cyan-500/40 hover:bg-cyan-500/15 text-xs text-slate-100 cursor-pointer"
                        >
                          {contact.name} ({contact.phone})
                          {contact.relation ? ` · ${contact.relation}` : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Verified External Launch Link (Call dialer / WhatsApp prefilled draft) */}
                {msg.launchUrl && (
                  <div className="mt-3 pt-3 border-t border-slate-800">
                    <a
                      href={msg.launchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors"
                    >
                      <span>{msg.launchLabel || 'Open External App'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                {/* Execution Trace */}
                {msg.executionTrace && msg.executionTrace.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-1.5">
                    {msg.executionTrace.map((step, idx) => (
                      <div key={`${step.stage}-${idx}`} className="flex items-start gap-2 text-xs">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                            step.status === 'passed'
                              ? 'text-emerald-400'
                              : step.status === 'pending_user'
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }`}
                        />
                        <span className="text-slate-400">
                          <strong className="text-slate-200">{step.stage}:</strong> {step.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 mt-1.5 px-1 text-[11px] text-slate-500 font-mono-tabular">
                <span>
                  {new Date(msg.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                {msg.role === 'assistant' && !msg.error && (
                  <button
                    type="button"
                    onClick={() => onReplaySpeech(msg.text, msg.language)}
                    className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Speak</span>
                  </button>
                )}
              </div>
            </div>
          ))
        )}

        {status === 'thinking' && (
          <div className="flex items-start">
            <div className="rounded-2xl bg-[#070B14] border border-violet-500/35 px-4 py-3 text-xs text-violet-200 font-mono-tabular">
              ULTRON is thinking...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-slate-800/80 bg-[#0A101E] flex items-center gap-3"
      >
        <button
          type="button"
          onClick={onToggleMic}
          aria-label={status === 'listening' ? 'Stop microphone' : 'Start voice input'}
          className={`p-3 rounded-xl border transition-colors cursor-pointer shrink-0 ${
            status === 'listening'
              ? 'bg-red-500/20 border-red-500/50 text-red-200'
              : 'bg-[#070B14] border-slate-700 hover:border-cyan-400 text-cyan-300'
          }`}
        >
          {status === 'listening' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            language === 'hi'
              ? 'Hindi mein poochein ya command dein...'
              : language === 'hinglish'
                ? 'Hinglish mein type karein...'
                : 'Message ULTRON Voice Assistant...'
          }
          className="flex-1 bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
        />

        <button
          type="submit"
          disabled={!input.trim() || status === 'thinking'}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm transition-colors cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
};
