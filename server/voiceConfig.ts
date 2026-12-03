/**
 * Server-only voice generation configuration for ULTRON Voice Assistant.
 * The fixed Voice ID is intentionally isolated server-side so users, AI prompts,
 * Smart Memory, and client error handlers cannot view, edit, or replace it.
 */

const ULTRON_VOICE_ID = 'zT03pEAEi0VHKciJODfn' as const;

export type SupportedLanguage = 'en' | 'hi' | 'hinglish';

export interface ServerVoiceGenerationConfig {
  readonly voiceId: typeof ULTRON_VOICE_ID;
  readonly geminiPrebuiltVoice: 'Charon';
  readonly styleInstruction: string;
  readonly language: SupportedLanguage;
  readonly speed: number;
  readonly volume: number;
}

export function buildServerVoiceConfig(
  language: SupportedLanguage = 'en',
  speed = 1.0,
  volume = 0.9
): ServerVoiceGenerationConfig {
  const clampedSpeed = Math.min(1.5, Math.max(0.75, Number.isFinite(speed) ? speed : 1.0));
  const clampedVolume = Math.min(1.0, Math.max(0.0, Number.isFinite(volume) ? volume : 0.9));

  const languageGuidance =
    language === 'hi'
      ? 'Speak clearly in natural, calm, authoritative Hindi.'
      : language === 'hinglish'
        ? 'Speak naturally in crisp conversational Hinglish (blend of English and Hindi).'
        : 'Speak clearly in a calm, composed, intelligent, futuristic personal assistant English voice.';

  return {
    voiceId: ULTRON_VOICE_ID,
    geminiPrebuiltVoice: 'Charon',
    styleInstruction: `${languageGuidance} Keep pacing measured and articulate.`,
    language,
    speed: clampedSpeed,
    volume: clampedVolume,
  };
}
