import React, { useState } from 'react';
import { Phone, Plus, Trash2, Upload, User } from 'lucide-react';
import { APP_IDENTITY, ContactEntry, SupportedLanguage } from '../core/types';
import { createContact, parseVCardText } from '../platform/contactsStore';
import { PLAY_STORE_DATA_SAFETY } from '../platform/PlatformBridge';

interface ProfileViewProps {
  userName: string;
  language: SupportedLanguage;
  contacts: ContactEntry[];
  onSaveProfileName: (name: string) => void;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onAddContacts: (entries: ContactEntry[]) => void;
  onDeleteContact: (contact: ContactEntry) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  userName,
  language,
  contacts,
  onSaveProfileName,
  onLanguageChange,
  onAddContacts,
  onDeleteContact,
}) => {
  const [nameDraft, setNameDraft] = useState(userName);
  const [savedNotice, setSavedNotice] = useState(false);

  const [ctName, setCtName] = useState('');
  const [ctPhone, setCtPhone] = useState('');
  const [ctRelation, setCtRelation] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (!trimmed) return;
    onSaveProfileName(trimmed);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctName.trim() || !ctPhone.trim()) return;
    onAddContacts([
      createContact({
        name: ctName,
        phone: ctPhone,
        relation: ctRelation,
        whatsappAvailable: true,
      }),
    ]);
    setCtName('');
    setCtPhone('');
    setCtRelation('');
  };

  const handleVCardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseVCardText(text);
    if (parsed.length === 0) {
      setImportStatus('No valid contacts found in that .vcf file.');
    } else {
      onAddContacts(parsed);
      setImportStatus(`Imported ${parsed.length} contact(s) from ${file.name}.`);
    }
    e.target.value = '';
  };

  const handleBrowserContactPicker = async () => {
    const navWithContacts = navigator as Navigator & {
      contacts?: {
        select: (props: string[], opts?: { multiple?: boolean }) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
      };
    };
    if (!navWithContacts.contacts?.select) {
      setImportStatus('Browser Contact Picker API is only available on supported Android Chrome browsers. Use Add Contact or .vcf import here.');
      return;
    }
    try {
      const picked = await navWithContacts.contacts.select(['name', 'tel'], { multiple: true });
      const entries: ContactEntry[] = picked
        .filter((p) => p.name?.[0] && p.tel?.[0])
        .map((p) =>
          createContact({
            name: p.name![0],
            phone: p.tel![0],
            relation: 'Device Contact',
            whatsappAvailable: true,
          })
        );
      if (entries.length > 0) {
        onAddContacts(entries);
        setImportStatus(`Imported ${entries.length} contact(s) from device.`);
      }
    } catch {
      setImportStatus('Contact selection was cancelled.');
    }
  };

  return (
    <div className="space-y-6">
      {/* User Identity */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-800/80">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">User Profile</h2>
            <p className="text-xs text-slate-400">
              Personalize greetings and primary assistant language
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveName} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5 space-y-1.5">
            <label htmlFor="profile-name" className="text-xs font-medium text-slate-300">
              Profile Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label htmlFor="profile-lang" className="text-xs font-medium text-slate-300">
              Default Language
            </label>
            <select
              id="profile-lang"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)}
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-3">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              Save Profile
            </button>
            {savedNotice && <span className="text-xs text-emerald-400">Saved</span>}
          </div>
        </form>
      </section>

      {/* Contacts Directory for Calling & WhatsApp */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-white">Contacts Directory</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Used by ULTRON for calling &amp; WhatsApp disambiguation. On Android, maps to ContactsContract.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleBrowserContactPicker}
              className="px-3.5 py-2 rounded-xl border border-slate-700 hover:border-cyan-500/50 text-xs font-medium text-slate-200 cursor-pointer"
            >
              Pick Device Contacts
            </button>

            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-700 hover:border-cyan-500/50 text-xs font-medium text-slate-200 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import .vcf</span>
              <input
                type="file"
                accept=".vcf,text/vcard"
                onChange={handleVCardUpload}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {importStatus && (
          <p className="text-xs text-cyan-300 bg-cyan-950/25 border border-cyan-500/30 rounded-xl px-4 py-2.5">
            {importStatus}
          </p>
        )}

        <form onSubmit={handleAddContact} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={ctName}
            onChange={(e) => setCtName(e.target.value)}
            placeholder="Full Name (e.g., Rahul Sharma)"
            className="md:col-span-4 bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <input
            type="tel"
            required
            value={ctPhone}
            onChange={(e) => setCtPhone(e.target.value)}
            placeholder="Phone (+919876543210)"
            className="md:col-span-4 bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-white placeholder:text-slate-500 focus:outline-none"
          />
          <input
            type="text"
            value={ctRelation}
            onChange={(e) => setCtRelation(e.target.value)}
            placeholder="Label (Work / Family)"
            className="md:col-span-2 bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </form>

        {contacts.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">
            No contacts added yet. Add contacts manually or import a .vcf file to enable voice calling and WhatsApp drafting.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {contacts.map((c) => (
              <li key={c.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-white">{c.name}</p>
                    <p className="text-xs text-slate-400 font-mono-tabular">
                      {c.phone}
                      {c.relation ? ` · ${c.relation}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteContact(c)}
                  aria-label={`Delete ${c.name}`}
                  className="p-2 rounded-lg border border-slate-800 hover:border-red-500/50 text-slate-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Play Store & Data Safety Compliance */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6 space-y-4">
        <div className="pb-3 border-b border-slate-800/80">
          <h2 className="text-base font-semibold text-white">
            Architecture &amp; Play Store Data Safety
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
            Package ID: {APP_IDENTITY.ANDROID_PACKAGE_ID} · Shared Core + Platform Bridge
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Data Category</th>
                <th className="py-2.5 pr-4 font-medium">Collection &amp; Use</th>
                <th className="py-2.5 font-medium">User Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {PLAY_STORE_DATA_SAFETY.map((row) => (
                <tr key={row.category}>
                  <td className="py-3 pr-4 font-medium text-slate-200">{row.category}</td>
                  <td className="py-3 pr-4 text-slate-400">{row.collected}</td>
                  <td className="py-3 text-slate-300">{row.userControl}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
