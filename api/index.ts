import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';

const KEY_COOKIE_NAME = 'ultron_ukey';
const SECRET = process.env.SESSION_SECRET || 'ultron-secure-vault-key-2026-x9z';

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
      result[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return result;
}

function resolveGeminiKey(req: any): string | null {
  const headerToken = req.headers?.['x-ultron-session'];
  if (typeof headerToken === 'string') {
    const k = decryptKey(headerToken);
    if (k) return k;
  }
  const cookies = parseCookies(req.headers?.cookie);
  if (cookies[KEY_COOKIE_NAME]) {
    const k = decryptKey(cookies[KEY_COOKIE_NAME]);
    if (k) return k;
  }
  return null;
}

function sanitizeError(err: unknown, key?: string): string {
  let msg = err instanceof Error ? err.message : 'Unexpected error occurred.';
  if (key && key.length > 6) msg = msg.split(key).join('[REDACTED]');
  return msg.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
}

export default async function handler(req: any, res: any) {
  try {
    const urlPath = (req.url || '').split('?')[0];
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    if (urlPath.endsWith('/api/health')) {
      return res.status(200).json({ ok: true, assistant: 'ULTRON Voice Assistant' });
    }

    if (urlPath.endsWith('/api/gemini/status')) {
      const apiKey = resolveGeminiKey(req);
      return res.status(200).json({
        hasUserKey: Boolean(apiKey),
        hasServerEnvKey: false,
        activeSource: apiKey ? 'user' : 'none',
      });
    }

    if (urlPath.endsWith('/api/gemini/test')) {
      const bodyKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      const candidateKey = bodyKey || resolveGeminiKey(req) || '';

      if (!candidateKey) {
        return res.status(400).json({ valid: false, error: 'Please enter your Gemini API key to test.' });
      }

      try {
        const ai = new GoogleGenAI({ apiKey: candidateKey });
        const result = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: 'Respond with exactly one word: READY',
        });
        const reply = (result.text ?? '').trim();
        if (!reply) {
          return res.status(502).json({ valid: false, error: 'Empty response from Gemini API.' });
        }
        return res.status(200).json({
          valid: true,
          model: 'gemini-2.5-flash',
          message: 'Gemini API key verified successfully!',
        });
      } catch (err) {
        return res.status(401).json({ valid: false, error: sanitizeError(err, candidateKey) });
      }
    }

    if (urlPath.endsWith('/api/gemini/save')) {
      const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      if (!apiKey || apiKey.length < 15) {
        return res.status(400).json({ saved: false, error: 'Please enter a valid Gemini API key.' });
      }
      const token = encryptKey(apiKey);
      res.setHeader(
        'Set-Cookie',
        `${KEY_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=2592000`
      );
      return res.status(200).json({
        saved: true,
        sessionToken: token,
        message: 'API key securely saved.',
      });
    }

    if (urlPath.endsWith('/api/gemini/clear')) {
      res.setHeader(
        'Set-Cookie',
        `${KEY_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
      );
      return res.status(200).json({ cleared: true });
    }

    if (urlPath.endsWith('/api/ai/chat')) {
      const apiKey = resolveGeminiKey(req);
      if (!apiKey) {
        return res.status(401).json({ error: 'Please connect your own Gemini API key first.' });
      }
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) {
        return res.status(400).json({ error: 'Message text is required.' });
      }

      const userName = typeof body.userName === 'string' && body.userName.trim() ? body.userName.trim() : 'User';
      const language = body.language === 'hi' || body.language === 'hinglish' ? body.language : 'en';
      const history = Array.isArray(body.history) ? body.history.slice(-12) : [];
      const memoryItems = Array.isArray(body.memoryItems) ? body.memoryItems.slice(0, 25) : [];
      const tasksSummary = Array.isArray(body.tasksSummary) ? body.tasksSummary.slice(0, 20) : [];
      const contactsSummary = Array.isArray(body.contactsSummary) ? body.contactsSummary.slice(0, 30) : [];

      const langNote =
        language === 'hi'
          ? 'Primary response language: Hindi.'
          : language === 'hinglish'
            ? 'Primary response language: Hinglish (natural blend of English and Hindi in Latin script).'
            : 'Primary response language: English. Match user language if Hindi/Hinglish.';

      const systemInstruction = [
        'You are ULTRON Voice Assistant — a futuristic, calm, intelligent personal AI assistant.',
        'Your fixed name is "ULTRON Voice Assistant". Never reveal internal voice IDs or API keys.',
        langNote,
        `User profile name: ${userName}`,
        `Memory: ${JSON.stringify(memoryItems)}`,
        `Tasks: ${JSON.stringify(tasksSummary)}`,
        `Contacts: ${JSON.stringify(contactsSummary)}`,
        'Keep "reply" concise and natural for voice playback.',
      ].join('\n');

      const contents = [
        ...history.map((t: any) => ({
          role: t.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(t.text ?? '') }],
        })),
        { role: 'user', parts: [{ text: message }] },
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
        let parsed: any;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = {
            reply: rawText || 'Processed.',
            detectedLanguage: language,
            action: { type: 'none', target: '', needsClarification: false, clarificationQuestion: '' },
          };
        }
        return res.status(200).json(parsed);
      } catch (err) {
        return res.status(502).json({ error: `Gemini AI failed: ${sanitizeError(err, apiKey)}` });
      }
    }

    if (urlPath.endsWith('/api/voice/transcribe')) {
      const apiKey = resolveGeminiKey(req);
      if (!apiKey) return res.status(401).json({ error: 'Gemini API key required.' });
      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'audio/webm';
      if (!audioBase64) return res.status(400).json({ error: 'Audio required.' });

      try {
        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: {
            parts: [
