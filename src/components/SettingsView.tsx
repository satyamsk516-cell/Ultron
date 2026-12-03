import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Shield,
  Sliders,
} from 'lucide-react';
import {
  clearGeminiApiKey,
  fetchGeminiStatus,
  GeminiStatusResponse,
  saveGeminiApiKey,
  testGeminiApiKey,
} from '../core/apiClient';
import {
  APP_IDENTITY,
  PermissionSnapshot,
  SupportedLanguage,
  UserSettings,
} from '../core/types';
import { ANDROID_WORKFLOW_SPECS, PlatformBridge } from '../platform/PlatformBridge';

interface SettingsViewProps {
  settings: UserSettings;
  platform: PlatformBridge;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
  onRequestClearKeyConfirmation: (onConfirmed: () => Promise<void>) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  platform,
  onUpdateSettings,
  onRequestClearKeyConfirmation,
}) => {
  const [geminiStatus, setGeminiStatus] = useState<GeminiStatusResponse | null>(null);
  const [newKey, setNewKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [keyNotice, setKeyNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [permissions, setPermissions] = useState<PermissionSnapshot | null>(null);
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);

  const refreshStatusAndPerms = async () => {
    try {
      const [st, pm] = await Promise.all([
        fetchGeminiStatus(),
        platform.checkPermissions(),
      ]);
      setGeminiStatus(st);
      setPermissions(pm);
    } catch {
      // Ignore refresh error
    }
  };

  useEffect(() => {
    refreshStatusAndPerms();
  }, []);

  const handleTestAndSaveKey = async () => {
    const trimmed = newKey.trim();
    if (!trimmed) {
      setKeyNotice({ ok: false, text: 'Enter a Gemini API key to test and update.' });
      return;
    }
    setTesting(true);
    setKeyNotice(null);
    try {
      const testRes = await testGeminiApiKey({ apiKey: trimmed });
      if (!testRes.valid) {
        setKeyNotice({ ok: false, text: testRes.error || 'Validation failed.' });
        return;
      }
      await saveGeminiApiKey(trimmed);
      setNewKey('');
      setKeyNotice({ ok: true, text: 'New Gemini API key verified and saved for this session.' });
      await refreshStatusAndPerms();
    } catch (err) {
      setKeyNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to verify key.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleClearKey = () => {
    onRequestClearKeyConfirmation(async () => {
      await clearGeminiApiKey();
      setKeyNotice({ ok: true, text: 'Session Gemini API key cleared.' });
      await refreshStatusAndPerms();
    });
  };

  const handleRequestMic = async () => {
    await platform.requestMicrophonePermission();
    await refreshStatusAndPerms();
  };

  const handleRequestNotifications = async () => {
    await platform.requestNotificationPermission();
    await refreshStatusAndPerms();
  };

  return (
    <div className="space-y-6">
      {/* Core Fixed Identity */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-white">{APP_IDENTITY.NAME}</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Core assistant identity and voice profile are locked for consistency.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono-tabular text-slate-400">
            {APP_IDENTITY.ANDROID_PACKAGE_ID}
          </span>
        </div>
      </section>

      {/* Gemini API Key Connection */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">Gemini AI Connection</h2>
          </div>
          <span className="text-xs font-mono-tabular text-cyan-300">
            Active Source:{' '}
            {geminiStatus?.activeSource === 'user'
              ? 'Session User Key'
              : geminiStatus?.activeSource === 'server_env'
                ? 'Host Environment Key'
                : 'Not Connected'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 underline underline-offset-4"
          >
            <span>Create Free Gemini API Key</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          {geminiStatus?.hasUserKey && (
            <button
              type="button"
              onClick={handleClearKey}
              className="text-xs text-red-300 hover:text-red-200 underline underline-offset-4 cursor-pointer"
            >
              Remove Session Key
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <input
              type={showKey ? 'text' : 'password'}
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="Update Gemini API key..."
              autoComplete="off"
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl pl-3.5 pr-10 py-2.5 text-sm font-mono-tabular text-white placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Hide key' : 'Show key'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="button"
            onClick={handleTestAndSaveKey}
            disabled={testing}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {testing ? 'Validating...' : 'Test & Save Key'}
          </button>
        </div>

        {keyNotice && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs flex items-center gap-2 ${
              keyNotice.ok
                ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                : 'border-red-500/30 bg-red-950/30 text-red-200'
            }`}
          >
            {keyNotice.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{keyNotice.text}</span>
          </div>
        )}
      </section>

      {/* Voice Controls & Assistant Behavior */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-800/80">
          <Sliders className="w-4 h-4 text-cyan-400" />
          <h2 className="text-base font-semibold text-white">Voice, Ring &amp; Wake Word</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="settings-lang" className="text-xs font-medium text-slate-300">
              Assistant Language
            </label>
            <select
              id="settings-lang"
              value={settings.language}
              onChange={(e) =>
                onUpdateSettings({ language: e.target.value as SupportedLanguage })
              }
              className="w-full bg-[#070B14] border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300 font-medium">Speech Speed</span>
              <span className="font-mono-tabular text-cyan-300">
                {settings.voiceSpeed.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.5}
              step={0.05}
              value={settings.voiceSpeed}
              onChange={(e) => onUpdateSettings({ voiceSpeed: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer mt-2"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300 font-medium">Voice Volume</span>
              <span className="font-mono-tabular text-cyan-300">
                {Math.round(settings.voiceVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.voiceVolume}
              onChange={(e) => onUpdateSettings({ voiceVolume: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer mt-2"
            />
          </div>
        </div>

        <div className="space-y-4 pt-2 border-t border-slate-800/80">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Auto-Speak AI Replies</p>
              <p className="text-xs text-slate-400">
                Automatically synthesize spoken audio responses after Gemini completes a reply.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoSpeakResponses}
              onChange={(e) => onUpdateSettings({ autoSpeakResponses: e.target.checked })}
              className="accent-cyan-400 w-4 h-4 mt-1 shrink-0"
            />
          </label>

          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Floating ULTRON Ring (In-App)</p>
              <p className="text-xs text-slate-400">
                Draggable cyan-blue quick-control ring inside this workspace. System-wide floating overlay outside the app requires Android Overlay permission (<span className="font-mono-tabular">SYSTEM_ALERT_WINDOW</span>).
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.floatingRingEnabled}
              onChange={(e) => onUpdateSettings({ floatingRingEnabled: e.target.checked })}
              className="accent-cyan-400 w-4 h-4 mt-1 shrink-0"
            />
          </label>

          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Wake Word (&ldquo;Hey ULTRON&rdquo;)</p>
              <p className="text-xs text-slate-400">
                Disclosure: Continuous wake-word listening keeps the microphone active and increases battery usage. Browsers suspend background listening when minimized; Android uses a visible Foreground Service respecting OS battery limits.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.wakeWordEnabled}
              onChange={(e) => onUpdateSettings({ wakeWordEnabled: e.target.checked })}
              className="accent-cyan-400 w-4 h-4 mt-1 shrink-0"
            />
          </label>
        </div>
      </section>

      {/* Runtime Permissions & Android Workflow Matrix */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">
              Permissions &amp; Android Native Workflows
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowPrivacyPolicy((v) => !v)}
            className="text-xs text-cyan-400 hover:text-cyan-300 underline underline-offset-4 cursor-pointer"
          >
            {showPrivacyPolicy ? 'Hide Privacy Policy' : 'View Privacy Policy'}
          </button>
        </div>

        {showPrivacyPolicy && (
          <div className="rounded-xl bg-[#070B14] border border-slate-800 p-4 text-xs text-slate-300 space-y-2 leading-relaxed">
            <p className="font-semibold text-white">ULTRON Voice Assistant Privacy Policy Summary</p>
            <p>
              1. Voice audio is captured only when you press the microphone button or explicitly enable Wake Word listening.
            </p>
            <p>
              2. Gemini API keys are stored solely in the active server session and are never logged or shared with third parties.
            </p>
            <p>
              3. Smart Memory stores only user-approved preferences and automatically blocks passwords, OTPs, CVVs, and banking PINs.
            </p>
            <p>
              4. Every phone call, WhatsApp draft, data deletion, or payment summary requires explicit Continue / Cancel confirmation.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#070B14] border border-slate-800 p-4 space-y-2">
            <p className="text-xs text-slate-400">Microphone</p>
            <p className="text-sm font-mono-tabular text-white capitalize">
              {permissions?.microphone ?? 'Checking...'}
            </p>
            <button
              type="button"
              onClick={handleRequestMic}
              className="text-xs text-cyan-400 hover:text-cyan-300 underline underline-offset-4 cursor-pointer"
            >
              Request Microphone Access
            </button>
          </div>

          <div className="rounded-xl bg-[#070B14] border border-slate-800 p-4 space-y-2">
            <p className="text-xs text-slate-400">Notifications</p>
            <p className="text-sm font-mono-tabular text-white capitalize">
              {permissions?.notifications ?? 'Checking...'}
            </p>
            <button
              type="button"
              onClick={handleRequestNotifications}
              className="text-xs text-cyan-400 hover:text-cyan-300 underline underline-offset-4 cursor-pointer"
            >
              Enable Task Alerts
            </button>
          </div>

          <div className="rounded-xl bg-[#070B14] border border-slate-800 p-4 space-y-2">
            <p className="text-xs text-slate-400">System Overlay &amp; OS Toggles</p>
            <p className="text-sm font-mono-tabular text-amber-300">Android OS Required</p>
            <p className="text-[11px] text-slate-400">
              Web browsers sandbox OS settings &amp; cross-app overlays.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto pt-2">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Workflow</th>
                <th className="py-2.5 pr-4 font-medium">Official Android API</th>
                <th className="py-2.5 font-medium">Browser Sandbox Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {ANDROID_WORKFLOW_SPECS.map((spec) => (
                <tr key={spec.id}>
                  <td className="py-3 pr-4 font-medium text-slate-200">{spec.feature}</td>
                  <td className="py-3 pr-4 font-mono-tabular text-cyan-300/90">
                    {spec.officialAndroidApi}
                  </td>
                  <td className="py-3 text-slate-400">{spec.webBehavior}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
