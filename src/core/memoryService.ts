import { MemoryCategory, MemoryItem } from './types';

const MEMORY_STORAGE_KEY = 'ultron_smart_memory_v1';

const SENSITIVE_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  { regex: /\b(password|passcode|passphrase|pwd)\b/i, reason: 'Passwords cannot be stored in Smart Memory.' },
  { regex: /\b(otp|one[\s-]?time[\s-]?password|verification code)\b/i, reason: 'OTPs and verification codes are blocked from Smart Memory.' },
  { regex: /\b(pin|upi[\s-]?pin|atm[\s-]?pin|mpin|tpin)\b/i, reason: 'Banking and UPI PINs are strictly prohibited in Smart Memory.' },
  { regex: /\b(cvv|cvc|card number|debit card|credit card)\b/i, reason: 'Payment card credentials cannot be stored in Smart Memory.' },
  { regex: /\b(AIza[0-9A-Za-z_-]{16,}|sk-[0-9A-Za-z]{16,})\b/, reason: 'API keys and secret tokens are blocked from Smart Memory.' },
];

export function validateMemorySafety(label: string, value: string): { safe: boolean; reason?: string } {
  const combined = `${label} ${value}`;
  for (const rule of SENSITIVE_PATTERNS) {
    if (rule.regex.test(combined)) {
      return { safe: false, reason: rule.reason };
    }
  }
  return { safe: true };
}

export function loadMemories(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MemoryItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.label === 'string' && typeof item.value === 'string')
    );
  } catch {
    return [];
  }
}

export function saveMemories(items: MemoryItem[]): void {
  localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(items));
}

export function createMemoryEntry(
  category: MemoryCategory,
  label: string,
  value: string,
  approved = true
): { ok: true; item: MemoryItem } | { ok: false; error: string } {
  const cleanLabel = label.trim();
  const cleanValue = value.trim();
  if (!cleanLabel || !cleanValue) {
    return { ok: false, error: 'Both label and memory value are required.' };
  }
  const safety = validateMemorySafety(cleanLabel, cleanValue);
  if (!safety.safe) {
    return { ok: false, error: safety.reason ?? 'Blocked sensitive credential.' };
  }

  return {
    ok: true,
    item: {
      id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      category,
      label: cleanLabel,
      value: cleanValue,
      approved,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function exportMemoriesToJson(items: MemoryItem[]): string {
  return JSON.stringify(
    {
      assistant: 'ULTRON Voice Assistant',
      exportedAt: new Date().toISOString(),
      count: items.length,
      memories: items,
    },
    null,
    2
  );
}
