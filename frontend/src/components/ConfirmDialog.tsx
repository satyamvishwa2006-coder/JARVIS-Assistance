import { AlertTriangle } from 'lucide-react';
import type { PendingConfirmation } from '../types/jarvis';

interface ConfirmDialogProps {
  pending: PendingConfirmation | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ pending, onConfirm, onCancel }: ConfirmDialogProps) {
  if (!pending) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="hud-panel w-full max-w-md p-5 space-y-4 border-orange-400/40">
        <div className="flex items-center gap-2 text-orange-300">
          <AlertTriangle className="w-5 h-5" />
          <h3 className="font-hud text-sm tracking-wider uppercase">Permission Required</h3>
        </div>
        <p className="text-sm text-slate-200">{pending.message}</p>
        <p className="text-xs font-mono text-slate-400">
          Target: <span className="text-cyan-300">{pending.target}</span>
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-mono text-slate-300 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-xs font-mono text-cyan-200 hover:bg-cyan-500/30"
          >
            Confirm & Execute
          </button>
        </div>
      </div>
    </div>
  );
}

