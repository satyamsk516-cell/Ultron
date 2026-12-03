import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, ExternalLink, Eye, EyeOff, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import {
  fetchGeminiStatus,
  GeminiStatusResponse,
  saveGeminiApiKey,
  testGeminiApiKey,
} from '../core/apiClient';
import { UltronCoreVisual } from './UltronCoreVisual';

interface OnboardingFlowProps {
  initialName: string;
  initialStep?: 1 | 2;
  onComplete: (userName: string) => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  initialName,
  initialStep = 1,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2>(initialStep);
  const [nameInput, setNameInput] = useState(initialName);
  const [nameError, setNameError] = useState('');

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [statusInfo, setStatusInfo] = useState<GeminiStatusResponse | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [verifiedReady, setVerifiedReady] = useState(false);

  useEffect(() => {
    fetchGeminiStatus()
      .then((info) => {
        setStatusInfo(info);
        if (info.hasUserKey) {
          setVerifiedReady(true);
        }
      })
      .catch(() => {
        // Ignore initial status failure; user can still input and test key
      });
  }, []);

  const handleNameContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameError('Please enter your name to personalize ULTRON Voice Assistant.');
      return;
    }
    setNameError('');
    setStep(2);
  };

  const handleSaveApiKey = async () => {
    setTestResult(null);
    setSaveMessage(null);
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setTestResult({ ok: false, message: 'Enter your Gemini API key before saving.' });
      return;
    }
    setSaving(true);
    try {
      const res = await saveGeminiApiKey(trimmed);
      if (res.saved) {
        setSaveMessage(res.message || 'API key saved securely for this session.');
        const updated = await fetchGeminiStatus();
        setStatusInfo(updated);
      } else {
        setTestResult({ ok: false, message: res.error || 'Could not save API key.' });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to store API key.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestApiKey = async (useEnvKey = false) => {
    setTesting(true);
    setTestResult(null);
    setSaveMessage(null);
    try {
      const trimmed = apiKeyInput.trim();
      const res = await testGeminiApiKey(
        useEnvKey ? { useEnvKey: true } : { apiKey: trimmed }
      );
      if (res.valid) {
        setTestResult({
          ok: true,
          message: res.message || 'Gemini API key verified.',
        });
        if (trimmed) {
          await saveGeminiApiKey(trimmed);
        }
        setVerifiedReady(true);
        const updated = await fetchGeminiStatus();
        setStatusInfo(updated);
      } else {
        setVerifiedReady(false);
        setTestResult({
          ok: false,
          message: res.error || 'Gemini API validation failed.',
        });
      }
    } catch (err) {
      setVerifiedReady(false);
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Network error while testing API key.',
      });
    } finally {
      setTesting(false);
    }
  };

  const canContinueToApp =
    verifiedReady || Boolean(statusInfo?.hasUserKey);

  return (
    <div className="min-h-screen bg-[#060A12] text-slate-100 flex items-center justify-center px-6 py-12 relative overflow-hidden">
      {/* Subtle atmospheric radial cyan/violet glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 25% 20%, rgba(34,211,238,0.08), transparent 45%), radial-gradient(circle at 80% 80%, rgba(139,92,246,0.08), transparent 45%)',
        }}
      />

      <div className="relative z-10 w-full max-w-2xl bg-[#0D1424] border border-slate-800/90 rounded-2xl p-8 md:p-10 shadow-2xl">
        {/* Progress Header */}
        <div className="flex items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-800/80">
          <div className="flex items-center gap-4">
            <UltronCoreVisual status={testing ? 'thinking' : 'idle'} size="sm" />
            <div>
              <p className="text-xs font-mono-tabular text-cyan-400">
                ULTRON Voice Assistant · Setup
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Step {step} of 2 · {step === 1 ? 'Profile Identity' : 'Gemini AI Connection'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono-tabular text-slate-400">
            <span className={step === 1 ? 'text-cyan-300 font-semibold' : 'text-emerald-400'}>
              01 Name
            </span>
            <span aria-hidden="true">/</span>
            <span className={step === 2 ? 'text-cyan-300 font-semibold' : 'text-slate-500'}>
              02 Gemini API
            </span>
          </div>
        </div>

        {step === 1 ? (
          <form onSubmit={handleNameContinue} className="space-y-6">
            <div>
              <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
                Welcome to ULTRON Voice Assistant
              </h1>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Enter your preferred profile name for personalized voice greetings, task notifications, and assistant memory context.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="ultron-user-name" className="block text-sm font-medium text-slate-200">
                Your Name
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="ultron-user-name"
                  type="text"
                  autoFocus
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (nameError) setNameError('');
                  }}
                  placeholder="e.g., Tony, Aarav, Priya"
                  className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>
              {nameError && (
                <p className="text-xs text-red-400 flex items-center gap-1.5 mt-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{nameError}</span>
                </p>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
                Connect Gemini AI
              </h1>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Connect a real Gemini API key for multilingual English, Hindi, and Hinglish intelligence, audio transcription, and voice synthesis. Keys are kept strictly inside the server session and never logged.
              </p>
            </div>

            {/* Required clickable blue link directly above input box */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300 underline underline-offset-4 transition-colors"
                >
                  <span>Create Free Gemini API Key</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {statusInfo?.hasServerEnvKey && (
                  <button
                    type="button"
                    onClick={() => handleTestApiKey(true)}
                    disabled={testing}
                    className="text-xs text-cyan-300 hover:text-cyan-200 underline underline-offset-4 cursor-pointer"
                  >
                    Verify Host Environment Key
                  </button>
                )}
              </div>

              <label htmlFor="gemini-api-key" className="block text-sm font-medium text-slate-200">
                Gemini API Key
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="gemini-api-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => {
                    setApiKeyInput(e.target.value);
                    setTestResult(null);
                    setSaveMessage(null);
                  }}
                  placeholder="Paste your Gemini API key (AIza...)"
                  autoComplete="off"
                  className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl pl-10 pr-11 py-3 text-sm font-mono-tabular text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {saveMessage && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/30 px-4 py-3 text-xs text-cyan-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>{saveMessage}</span>
              </div>
            )}

            {testResult && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2 ${
                  testResult.ok
                    ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                    : 'border-red-500/30 bg-red-950/30 text-red-200'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2.5 rounded-xl border border-slate-700 hover:border-slate-600 text-slate-300 text-sm transition-colors cursor-pointer"
              >
                Back
              </button>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveApiKey}
                  disabled={saving || testing}
                  className="px-4 py-2.5 rounded-xl border border-slate-700 hover:border-cyan-500/60 bg-slate-900 text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save API Key'}
                </button>

                <button
                  type="button"
                  onClick={() => handleTestApiKey(false)}
                  disabled={testing || saving}
                  className="px-4 py-2.5 rounded-xl border border-violet-500/50 bg-violet-950/40 hover:bg-violet-900/50 text-violet-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {testing ? 'Validating...' : 'Test API Key'}
                </button>

                <button
                  type="button"
                  disabled={!canContinueToApp}
                  onClick={() => onComplete(nameInput.trim())}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!canContinueToApp && (
              <p className="text-xs text-slate-500">
                Click <strong className="text-slate-300">Test API Key</strong> to verify a live Gemini connection before continuing.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
