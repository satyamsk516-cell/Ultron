import crypto from 'node:crypto';
import express, { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';

type SupportedLanguage = 'en' | 'hi' | 'hinglish';

const KEY_COOKIE_NAME = 'ultron_ukey';
const SECRET = process.env.SESSION_SECRET || 'ultron-secure-vault-key-2026-x9z';

function buildServerVoiceConfig(language: SupportedLanguage, speed: number, volume: number) {
  return {
    voiceId: 'pNInz6obpgDQGcFmaJgB',
    geminiPrebuiltVoice: language === 'hi' ? 'Charon' : 'Fenrir',
    speed: Math.min(1.5, Math.max(0.7, speed || 1.0)),
    volume: Math.min(1.0, Math.max(0.1, volume || 0.9)),
  };
}

function encryptKey(rawKey: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(SECRET).digest(), iv);
  const encrypted = Buffer.concat([cipher.update(rawKey, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

function decryptKey(token: string): string | null {
  try {
    const [ivHex, tagHex, encHex] = token.split('.');
    if (!ivHex || !tagHex || !encHex) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      crypto.createHash('sha256').update(SECRET).digest(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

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

function resolveGeminiKey(req: Request): { apiKey: string | null; source: 'user' | 'none' } {
  const headerToken = req.header('x-ultron-session');
  if (headerToken) {
    const k = decryptKey(headerToken);
    if (k) return { apiKey: k, source: 'user' };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[KEY_COOKIE_NAME];
  if (cookieToken) {
    const k = decryptKey(cookieToken);
    if (k) return { apiKey: k, source: 'user' };
  }
  return { apiKey: null, source: 'none' };
}

function sanitizeErrorMessage(err: unknown, keyToRedact?: string): string {
  let msg = err instanceof Error ? err.message : 'Unexpected server error occurred.';
  if (keyToRedact && keyToRedact.length > 6) {
    msg = msg.split(keyToRedact).join('[REDACTED]');
  }
  msg = msg.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
  return msg;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, assistant: 'ULTRON Voice Assistant' });
});

app.get('/api/gemini/status', (req, res) => {
  const { apiKey } = resolveGeminiKey(req);
  const hasUserKey = Boolean(apiKey);
  res.json({
    hasUserKey,
    hasServerEnvKey: false,
    activeSource: hasUserKey ? 'user' : 'none',
  });
});

app.post('/api/gemini/test', async (req, res) => {
  const bodyKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
  const candidateKey = bodyKey || resolveGeminiKey(req).apiKey || '';

  if (!candidateKey) {
    return res.status(400).json({
      valid: false,
      error: 'Please enter your Gemini API key to test.',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: candidateKey });
    const result = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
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
      model: 'gemini-2.5-flash',
      message: 'Gemini API key verified successfully!',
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

  const encryptedToken = encryptKey(apiKey);
  res.setHeader(
    'Set-Cookie',
    `${KEY_COOKIE_NAME}=${encodeURIComponent(encryptedToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=2592000`
  );

  return res.json({
    saved: true,
    sessionToken: encryptedToken,
    message: 'Your personal API key is securely saved.',
  });
});

app.post('/api/gemini/clear', (_req, res) => {
  res.setHeader(
    'Set-Cookie',
    `${KEY_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
  return res.json({ cleared: true });
});

app.post('/api/ai/chat', async (req, res) => {
  const { apiKey } = resolveGeminiKey(req);
  if (!apiKey) {
    return res.status(401).json({
      error: 'Please connect your own Gemini API key first.',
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
    '- Be completely honest about OS/browser/Android limitations.',
    languageDirective,
    `User profile name: ${userName}`,
    `Approved Smart Memory context: ${JSON.stringify(memoryItems)}`,
    `Current Tasks & Reminders: ${JSON.stringify(tasksSummary)}`,
    `Known Contacts directory: ${JSON.stringify(contactsSummary)}`,
    'Analyze the user request and extract any device/task action cleanly into the JSON schema.',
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
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            detectedLanguage: { type: Type.STRING },
            action: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                target: { type: Type.STRING },
                needsClarification: { type: Type.BOOLEAN },
                clarificationQuestion: { type: Type.STRING },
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
