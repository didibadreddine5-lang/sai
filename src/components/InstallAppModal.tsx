import React from "react";
import { Check, Download, Laptop, MoreVertical, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { SiaMark } from "./SiaMark";

interface InstallAppModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallApp: () => Promise<boolean>;
  onOpenDesktopTab: () => void;
}

export function InstallAppModal({
  open,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallApp,
  onOpenDesktopTab,
}: InstallAppModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install SIA on your phone or desktop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[3px] sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <SiaMark size="md" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Install SIA on your device
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Runs as a fast standalone app — completely free
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <p className="mt-3.5 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
          Add <strong>SIA</strong> to your phone or desktop home screen to launch full-screen with chat, live voice, images, and games in one tap.
        </p>

        {isInstalled ? (
          <div className="mt-5 flex items-center gap-2.5 rounded-2xl bg-emerald-50 px-4 py-3.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            <Check className="h-5 w-5 shrink-0" />
            <span>SIA is installed and running as a standalone app.</span>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await onInstallApp();
                  if (ok) onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
              >
                <Download className="h-4.5 w-4.5" />
                <span>Install SIA in one tap</span>
              </button>
            )}

            <div
              className={`rounded-2xl border p-4 text-xs leading-relaxed ${
                isIOS
                  ? "border-indigo-300 bg-indigo-50/70 text-slate-800 dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-zinc-100"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-200"
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Smartphone className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>On iPhone & iPad (Safari):</span>
              </div>
              <ol className="mt-2.5 space-y-2">
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-slate-800 shadow-xs ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-700">
                    <Share className="h-3.5 w-3.5" />
                  </span>
                  <span>1. Tap the <strong>Share</strong> icon in Safari.</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-slate-800 shadow-xs ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-700">
                    <PlusSquare className="h-3.5 w-3.5" />
                  </span>
                  <span>2. Choose <strong>Add to Home Screen</strong>, then tap Add.</span>
                </li>
              </ol>
            </div>

            {!isInstallable && (
              <div
                className={`rounded-2xl border p-4 text-xs leading-relaxed ${
                  !isIOS
                    ? "border-emerald-300 bg-emerald-50/70 text-slate-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-zinc-100"
                    : "border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-200"
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Smartphone className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>On Android (Chrome / Samsung Internet):</span>
                </div>
                <ol className="mt-2.5 space-y-2">
                  <li className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-slate-800 shadow-xs ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-700">
                      <MoreVertical className="h-3.5 w-3.5" />
                    </span>
                    <span>1. Tap the browser menu <strong>⋮</strong> at the top.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-slate-800 shadow-xs ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-700">
                      <Download className="h-3.5 w-3.5" />
                    </span>
                    <span>2. Tap <strong>Install app</strong> or Add to Home Screen.</span>
                  </li>
                </ol>
              </div>
            )}
          </div>
        )}

        <div className="mt-4 border-t border-slate-200/80 pt-4 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenDesktopTab();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Laptop className="h-4 w-4" />
            <span>Device, PC Helper & Wake Word Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
}
