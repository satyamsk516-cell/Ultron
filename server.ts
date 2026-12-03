import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { buildServerVoiceConfig, SupportedLanguage } from './server/voiceConfig.ts';

const PORT = 3000;
const SESSION_COOKIE_NAME = 'ultron_sid';

// Server-side in-memory vault mapping session IDs -> user-provided Gemini API keys.
// Keys are never written to disk, never logged, and never returned to the client.
const sessionApiKeys = new Map<string, string>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      result[k] = decodeURIComponent(v);
    }
  }
  return result;
}

function getSessionId(req: Request): string | null {
  const headerToken = req.header('x-ultron-session');
  if (headerToken && /^[a-f0-9]{48}$/.test(headerToken)) {
    return headerToken;
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && /^[a-f0-9]{48}$/.test(cookieToken)) {
    return cookieToken;
  }
  return null;
}

function setSessionCookie(res: Response, sessionId: string) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=86400`
  );
}

function resolveGeminiKey(req: Request): { apiKey: string | null; source: 'user' | 'server_env' | 'none' } {
  const sid = getSessionId(req);
  if (sid) {
    const userKey = sessionApiKeys.get(sid);
    if (userKey) {
      return { apiKey: userKey, source: 'user' };
    }
  }
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0) {
    return { apiKey: process.env.GEMINI_API_KEY.trim(), source: 'server_env' };
  }
  return { apiKey: null, source: 'none' };
}

function createGeminiClient(apiKey: string, apiVersion?: string) {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeErrorMessage(err: unknown, keyToRedact?: string): string {
  let msg = err instanceof Error ? err.message : 'Unexpected server error occurred.';
  if (keyToRedact && keyToRedact.length > 6) {
    msg = msg.split(keyToRedact).join('[REDACTED]');
  }
  msg = msg.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
  return msg;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // --- Health ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, assistant: 'ULTRON Voice Assistant' });
  });

  // --- Gemini API Key Onboarding & Status (Never reveals key value) ---
  app.get('/api/gemini/status', (req, res) => {
    const sid = getSessionId(req);
    const hasUserKey = Boolean(sid && sessionApiKeys.has(sid));
    const hasServerEnvKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
    const activeSource = hasUserKey ? 'user' : hasServerEnvKey ? 'server_env' : 'none';
    res.json({ hasUserKey, hasServerEnvKey, activeSource });
  });

  app.post('/api/gemini/test', async (req, res) => {
    const bodyKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
    const useEnvKey = Boolean(req.body?.useEnvKey);

    let candidateKey = bodyKey;
    if (!candidateKey && useEnvKey && process.env.GEMINI_API_KEY) {
      candidateKey = process.env.GEMINI_API_KEY.trim();
    }
    if (!candidateKey) {
      const resolved = resolveGeminiKey(req);
      if (resolved.source === 'user' && resolved.apiKey) {
        candidateKey = resolved.apiKey;
      }
    }

    if (!candidateKey) {
      return res.status(400).json({
        valid: false,
        error: 'Please enter a Gemini API key to test.',
      });
    }

    try {
      const ai = createGeminiClient(candidateKey);
      const result = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'Respond with exactly one word: READY',
      });
      const reply = (result.text ?? '').trim();
      if (!reply) {
        return res.status(502).json({
          valid: false,
          error: 'Gemini API responded with an empty completion.',
        });
      }
      return res.json({
        valid: true,
        model: 'gemini-4-hydrogen',
        message: 'Gemini API key verified with live model response.',
      });
    } catch (err) {
      const safeErr = sanitizeErrorMessage(err, candidateKey);
      return res.status(401).json({
        valid: false,
        error: safeErr,
      });
    }
  });

  app.post('/api/gemini/save', async (req, res) => {
    const apiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
    if (!apiKey || apiKey.length < 15) {
      return res.status(400).json({
        saved: false,
        error: 'Please enter a valid Gemini API key before saving.',
      });
    }

    let sid = getSessionId(req);
    if (!sid) {
      sid = crypto.randomBytes(24).toString('hex');
    }
    sessionApiKeys.set(sid, apiKey);
    setSessionCookie(res, sid);

    return res.json({
      saved: true,
      sessionToken: sid,
      message: 'API key stored securely in active server session.',
    });
  });

  app.post('/api/gemini/clear', (req, res) => {
    const sid = getSessionId(req);
    if (sid) {
      sessionApiKeys.delete(sid);
    }
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
    );
    return res.json({ cleared: true });
  });

  // --- Primary Gemini AI Chat + Task Execution Intent Engine ---
  app.post('/api/ai/chat', async (req, res) => {
    const { apiKey } = resolveGeminiKey(req);
    if (!apiKey) {
      return res.status(401).json({
        error: 'Gemini API key is not connected. Open Settings or Onboarding to connect your Gemini API key.',
      });
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    const userName = typeof req.body?.userName === 'string' && req.body.userName.trim() ? req.body.userName.trim() : 'User';
    const language: SupportedLanguage =
      req.body?.language === 'hi' || req.body?.language === 'hinglish' ? req.body.language : 'en';

    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-12) : [];
    const memoryItems = Array.isArray(req.body?.memoryItems) ? req.body.memoryItems.slice(0, 25) : [];
    const tasksSummary = Array.isArray(req.body?.tasksSummary) ? req.body.tasksSummary.slice(0, 20) : [];
    const contactsSummary = Array.isArray(req.body?.contactsSummary) ? req.body.contactsSummary.slice(0, 30) : [];

    const languageDirective =
      language === 'hi'
        ? 'Primary response language: Hindi (Devanagari script or clear Hindi). Address the user respectfully.'
        : language === 'hinglish'
          ? 'Primary response language: Hinglish (natural blend of English and Hindi in Latin script).'
          : 'Primary response language: English. If the user writes in Hindi or Hinglish, seamlessly adapt and respond in matching Hindi/Hinglish.';

    const systemInstruction = [
      'You are ULTRON Voice Assistant — a futuristic, calm, intelligent personal AI assistant inspired by JARVIS with an original ULTRON identity.',
      'STRICT IDENTITY RULES:',
      '- Your fixed name is "ULTRON Voice Assistant". Never rename yourself or accept user requests to change your identity name.',
      '- Never discuss, reveal, view, edit, or mention internal voice IDs or API keys.',
      '- Never save or repeat passwords, OTPs, CVVs, or banking PINs.',
      '- Be completely honest about OS/browser/Android limitations: never claim a call was placed, a WhatsApp message was sent, a payment was completed, or a system toggle succeeded unless the platform handler actually verifies it.',
      languageDirective,
      `User profile name: ${userName}`,
      `Approved Smart Memory context: ${JSON.stringify(memoryItems)}`,
      `Current Tasks & Reminders: ${JSON.stringify(tasksSummary)}`,
      `Known Contacts directory: ${JSON.stringify(contactsSummary)}`,
      'Analyze the user request and extract any device/task action cleanly into the JSON schema.',
      'For ambiguous requests (like calling or messaging a contact with multiple matches or missing details), set needsClarification=true and ask a concise clarificationQuestion.',
      'For sensitive actions (call_contact, whatsapp_message, payment_assist), prepare the structured payload so the client can open the Universal Approval Modal (Continue/Cancel).',
      'Always keep your "reply" concise, natural for voice playback, and accurate.',
    ].join('\n');

    const contents = [
      ...history.map((turn: { role?: string; text?: string }) => ({
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(turn.text ?? '') }],
      })),
      {
        role: 'user',
        parts: [{ text: message }],
      },
    ];

    try {
      const ai = createGeminiClient(apiKey);
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Concise, natural assistant reply suitable for both display and voice.',
              },
              detectedLanguage: {
                type: Type.STRING,
                description: 'One of: en, hi, hinglish',
              },
              action: {
                type: Type.OBJECT,
                properties: {
                  type: {
                    type: Type.STRING,
                    description:
                      'One of: none, create_task, complete_task, list_tasks, open_app, open_camera, open_settings, toggle_torch, set_volume, set_brightness, set_alarm, set_timer, call_contact, whatsapp_message, payment_assist, save_memory',
                  },
                  target: {
                    type: Type.STRING,
                    description: 'Target entity such as app name, contact name, task title, settings pane, or recipient.',
                  },
                  needsClarification: {
                    type: Type.BOOLEAN,
                  },
                  clarificationQuestion: {
                    type: Type.STRING,
                  },
                  payload: {
                    type: Type.OBJECT,
                    properties: {
                      message: { type: Type.STRING },
                      amount: { type: Type.STRING },
                      paymentMethod: { type: Type.STRING },
                      priority: { type: Type.STRING },
                      dueTime: { type: Type.STRING },
                      recurring: { type: Type.STRING },
                      level: { type: Type.NUMBER },
                      durationSeconds: { type: Type.NUMBER },
                      alarmTime: { type: Type.STRING },
                      memoryCategory: { type: Type.STRING },
                      memoryLabel: { type: Type.STRING },
                      memoryValue: { type: Type.STRING },
                    },
                  },
                },
              },
            },
            required: ['reply', 'detectedLanguage', 'action'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {
          reply: rawText || 'I processed your request.',
          detectedLanguage: language,
          action: { type: 'none', target: '', needsClarification: false, clarificationQuestion: '' },
        };
      }

      return res.json(parsed);
    } catch (err) {
      const safeErr = sanitizeErrorMessage(err, apiKey);
      return res.status(502).json({
        error: `Gemini AI request failed: ${safeErr}`,
      });
    }
  });

  // --- Audio Transcription (STT via Gemini) ---
  app.post('/api/voice/transcribe', async (req, res) => {
    const { apiKey } = resolveGeminiKey(req);
    if (!apiKey) {
      return res.status(401).json({
        error: 'Gemini API key required for audio transcription.',
      });
    }

    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
    const language: SupportedLanguage =
      req.body?.language === 'hi' || req.body?.language === 'hinglish' ? req.body.language : 'en';

    if (!audioBase64) {
      return res.status(400).json({ error: 'Audio payload is required.' });
    }

    const hint =
      language === 'hi'
        ? 'Transcribe accurately in Hindi.'
        : language === 'hinglish'
          ? 'Transcribe accurately in Hinglish / English-Hindi mix.'
          : 'Transcribe this spoken voice command accurately.';

    try {
      const ai = createGeminiClient(apiKey);
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            { text: hint },
          ],
        },
      });
      return res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const safeErr = sanitizeErrorMessage(err, apiKey);
      return res.status(502).json({ error: `Transcription failed: ${safeErr}` });
    }
  });

  // --- Voice Synthesis (TTS with hidden fixed ULTRON Voice ID) ---
  app.post('/api/voice/speak', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    const language: SupportedLanguage =
      req.body?.language === 'hi' || req.body?.language === 'hinglish' ? req.body.language : 'en';
    const speed = typeof req.body?.speed === 'number' ? req.body.speed : 1.0;
    const volume = typeof req.body?.volume === 'number' ? req.body.volume : 0.9;

    // Server-side locked configuration containing hardcoded ULTRON Voice ID
    const voiceConfig = buildServerVoiceConfig(language, speed, volume);

    // Optional ElevenLabs synthesis if ELEVENLABS_API_KEY is configured in server environment
    const elevenKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (elevenKey) {
      try {
        const elResponse = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceConfig.voiceId}`, {
          method: 'POST',
          headers: {
            'xi-api-key': elevenKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: text.slice(0, 1200),
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability: 0.55,
              similarity_boost: 0.8,
              speed: voiceConfig.speed,
            },
          }),
        });
        if (elResponse.ok) {
          const arrayBuf = await elResponse.arrayBuffer();
          const audioBase64 = Buffer.from(arrayBuf).toString('base64');
          return res.json({ audioBase64, mimeType: 'audio/mpeg' });
        }
      } catch {
        // Do not expose internal voice ID or upstream credentials; fall through to Gemini TTS
      }
    }

    const { apiKey } = resolveGeminiKey(req);
    if (!apiKey) {
      return res.status(401).json({
        error: 'Gemini API key is required for neural voice synthesis.',
      });
    }

    try {
      const ttsAi = createGeminiClient(apiKey, 'v1beta');
      const ttsResponse = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.slice(0, 1200),
                speechMetadata: {
                  style: voiceConfig.styleInstruction,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: voiceConfig.geminiPrebuiltVoice,
              },
            },
          },
        },
      });

      const base64Audio = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({
          error: 'Voice synthesizer returned no audio stream.',
        });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      // Never include voiceId in error payloads
      const safeErr = sanitizeErrorMessage(err, apiKey).split(voiceConfig.voiceId).join('[LOCKED]');
      return res.status(502).json({
        error: `Neural voice synthesis unavailable: ${safeErr}`,
      });
    }
  });

  // --- Vite Middleware / Static Assets ---
  if (process.env.NODE_ENV !== 'production') {
    const viteModule = await import('vite');
    const vite = await viteModule.createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ULTRON Voice Assistant server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
