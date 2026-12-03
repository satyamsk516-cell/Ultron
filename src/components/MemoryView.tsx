import React, { useState } from 'react';
import { AlertCircle, Download, Edit3, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { createMemoryEntry, exportMemoriesToJson } from '../core/memoryService';
import { MemoryCategory, MemoryItem } from '../core/types';

interface MemoryViewProps {
  memories: MemoryItem[];
  memoryEnabled: boolean;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  onAddMemory: (item: MemoryItem) => void;
  onUpdateMemory: (item: MemoryItem) => void;
  onDeleteMemory: (item: MemoryItem) => void;
  onClearAllMemories: () => void;
}

export const MemoryView: React.FC<MemoryViewProps> = ({
  memories,
  memoryEnabled,
  onToggleMemoryEnabled,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAllMemories,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<MemoryCategory>('preference');
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setCategory('preference');
    setLabel('');
    setValue('');
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (editingId) {
      const check = createMemoryEntry(category, label, value);
      if (!check.ok) {
        setError(check.error);
        return;
      }
      onUpdateMemory({
        ...check.item,
        id: editingId,
      });
      resetForm();
      return;
    }

    const res = createMemoryEntry(category, label, value);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onAddMemory(res.item);
    resetForm();
  };

  const handleEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setCategory(item.category);
    setLabel(item.label);
    setValue(item.value);
    setError(null);
  };

  const handleExport = () => {
    const json = exportMemoriesToJson(memories);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ultron-smart-memory-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">ULTRON Smart Memory</h2>
            <p className="text-xs text-slate-400 mt-1">
              Store user-approved preferences, routines, and language style. Passwords, OTPs, and banking PINs are blocked automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#070B14] border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={memoryEnabled}
                onChange={(e) => onToggleMemoryEnabled(e.target.checked)}
                className="accent-cyan-400 w-4 h-4"
              />
              <span>Smart Memory {memoryEnabled ? 'On' : 'Off'}</span>
            </label>

            <button
              type="button"
              onClick={handleExport}
              disabled={memories.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-700 hover:border-cyan-500/50 text-xs font-medium text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={onClearAllMemories}
              disabled={memories.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-700 hover:border-red-500/50 text-xs font-medium text-red-300 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-[#070B14] border border-violet-500/25 px-4 py-3 text-xs text-slate-300 flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-violet-400 shrink-0" />
          <span>
            Privacy guardrail active: any attempt to store passwords, OTP codes, CVVs, API keys, or banking/UPI PINs is automatically rejected.
          </span>
        </div>
      </section>

      {/* Add / Edit Memory Form */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800/80">
          <h3 className="text-sm font-semibold text-white">
            {editingId ? 'Edit Memory Entry' : 'Add Approved Memory'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-4 mt-4">
          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="mem-cat" className="text-xs font-medium text-slate-300">
              Category
            </label>
            <select
              id="mem-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
            >
              <option value="preference">Preference</option>
              <option value="routine">Routine</option>
              <option value="language">Language</option>
              <option value="context">Context</option>
            </select>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label htmlFor="mem-label" className="text-xs font-medium text-slate-300">
              Memory Label
            </label>
            <input
              id="mem-label"
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Morning Briefing Time"
              className="w-full bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-5 space-y-1.5">
            <label htmlFor="mem-val" className="text-xs font-medium text-slate-300">
              Value
            </label>
            <div className="flex gap-2.5">
              <input
                id="mem-val"
                type="text"
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="e.g., 7:30 AM concise bullet summary"
                className="flex-1 bg-[#070B14] border border-slate-700/80 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{editingId ? 'Save' : 'Save'}</span>
              </button>
            </div>
          </div>
        </form>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Memory Items Table/List */}
      <section className="rounded-2xl bg-[#0D1424] border border-slate-800/90 p-6">
        {memories.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No memories stored yet. Add preferences or routines above to personalize ULTRON.
          </div>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {memories.map((item) => (
              <li
                key={item.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                    <span className="text-violet-300 capitalize">{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-sm font-semibold text-white mt-1">{item.label}</p>
                  <p className="text-sm text-slate-300 mt-0.5">{item.value}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEdit(item)}
                    aria-label="Edit memory"
                    className="p-2 rounded-lg border border-slate-800 hover:border-cyan-500/50 text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(item)}
                    aria-label="Delete memory"
                    className="p-2 rounded-lg border border-slate-800 hover:border-red-500/50 text-slate-400 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
