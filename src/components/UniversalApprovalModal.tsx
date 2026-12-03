import React, { useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { ApprovalRequest } from '../core/types';

interface UniversalApprovalModalProps {
  request: ApprovalRequest | null;
  onClose: () => void;
}

export const UniversalApprovalModal: React.FC<UniversalApprovalModalProps> = ({
  request,
  onClose,
}) => {
  const [submitting, setSubmitting] = useState(false);

  if (!request) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await request.onConfirm();
    } finally {
      setSubmitting(false);
      onClose();
    }
  };

  const handleCancel = () => {
    request.onCancel?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-modal-title"
    >
      <div className="w-full max-w-lg bg-[#0D1424] border border-slate-700/90 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 id="approval-modal-title" className="text-lg font-semibold text-white">
                {request.title}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{request.summary}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cancel action"
            className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-5 space-y-4">
          <div className="rounded-xl bg-[#070B14] border border-slate-800 divide-y divide-slate-800/80">
            {request.details.map((row) => (
              <div
                key={row.label}
                className="flex items-start justify-between gap-4 px-4 py-2.5 text-sm"
              >
                <span className="text-slate-400 shrink-0">{row.label}</span>
                <span className="text-slate-100 text-right font-medium break-words">
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          {request.warningNote && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-950/25 px-4 py-3 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{request.warningNote}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleCancel}
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl border border-slate-700 hover:border-slate-600 text-slate-200 text-sm font-medium transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Processing...' : request.confirmLabel || 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
};
