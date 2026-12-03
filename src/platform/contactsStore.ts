import { ContactEntry } from '../core/types';

const CONTACTS_STORAGE_KEY = 'ultron_contacts_v1';

export function loadContacts(): ContactEntry[] {
  try {
    const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is ContactEntry => Boolean(c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.phone === 'string')
    );
  } catch {
    return [];
  }
}

export function saveContacts(contacts: ContactEntry[]): void {
  localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
}

export function createContact(input: {
  name: string;
  phone: string;
  relation?: string;
  whatsappAvailable?: boolean;
}): ContactEntry {
  return {
    id: `ct_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim(),
    phone: input.phone.trim(),
    relation: (input.relation ?? '').trim(),
    whatsappAvailable: input.whatsappAvailable ?? true,
  };
}

export function findMatchingContacts(contacts: ContactEntry[], query: string): ContactEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return contacts.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.relation && c.relation.toLowerCase().includes(q)) ||
      c.phone.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
  );
}

export function normalizePhoneForDial(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export function normalizePhoneForWhatsApp(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function parseVCardText(vcfContent: string): ContactEntry[] {
  const cards = vcfContent.split(/BEGIN:VCARD/i).slice(1);
  const imported: ContactEntry[] = [];
  for (const card of cards) {
    const fnMatch = card.match(/^FN(?:;[^:]*)?:(.+)$/im);
    const telMatch = card.match(/^TEL(?:;[^:]*)?:(.+)$/im);
    if (fnMatch && telMatch) {
      const name = fnMatch[1].trim();
      const phone = telMatch[1].trim();
      if (name && phone) {
        imported.push(createContact({ name, phone, relation: 'Imported vCard', whatsappAvailable: true }));
      }
    }
  }
  return imported;
}
