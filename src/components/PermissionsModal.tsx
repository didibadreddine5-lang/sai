import React, { useState } from "react";
import { Check, Download, Mic, X, Zap } from "lucide-react";
import { SiaMark } from "./SiaMark";

interface PermissionsModalProps {
  open: boolean;
  pcHelperConnected: boolean;
  initialAutoOpen: boolean;
  initialWakeWord: boolean;
  onApprove: (choices: { autoOpen: boolean; wakeWord: boolean }) => void;
  onDismiss: () => void;
  onDownloadHelperBundle: () => void;
}

export function PermissionsModal({
  open,
  pcHelperConnected,
  initialAutoOpen,
  initialWakeWord,
  onApprove,
  onDismiss,
  onDownloadHelperBundle,
}: PermissionsModalProps) {
  const [autoOpen, setAutoOpen] = useState(initialAutoOpen);
  const [wakeWord, setWakeWord] = useState(initialWakeWord);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick setup permissions for SIA"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-auto -mt-2 flex justify-center">
          <SiaMark size="lg" />
        </div>

        <h2 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
          Enable automatic SIA actions?
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
          Approve once to let SIA open apps automatically and respond to the wake word.
        </p>

        <div className="mt-5 space-y-2 text-left">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-800/60">
            <input
              type="checkbox"
              checked={autoOpen}
              onChange={(e) => setAutoOpen(e.target.checked)}
              className="h-4 w-4 accent-slate-900 dark:accent-zinc-100"
            />
            <Zap className="h-4 w-4 shrink-0 text-slate-600 dark:text-zinc-300" />
            <span>Open apps and websites automatically</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-800/60">
            <input
              type="checkbox"
              checked={wakeWord}
              onChange={(e) => setWakeWord(e.target.checked)}
              className="h-4 w-4 accent-slate-900 dark:accent-zinc-100"
            />
            <Mic className="h-4 w-4 shrink-0 text-slate-600 dark:text-zinc-300" />
            <span>Wake automatically with "Hey SIA"</span>
          </label>
        </div>

        <button
          type="button"
          onClick={() => onApprove({ autoOpen, wakeWord })}
          className="mt-5 w-full rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Yes, enable both
        </button>

        {pcHelperConnected ? (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <Check className="h-3.5 w-3.5" />
            <span>Windows PC Helper is connected</span>
          </p>
        ) : (
          <button
            type="button"
            onClick={onDownloadHelperBundle}
            className="mt-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Windows app launcher</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDismiss}
          className="mt-2 block w-full text-center text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
