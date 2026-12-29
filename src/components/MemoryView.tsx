import React, { useRef } from "react";
import { Download, Loader2, Minimize2, Save, Trash2, Upload } from "lucide-react";
import type { AppSettings, Conversation } from "../types/app";
import { estimateStorageBytes, formatBytesArabic } from "../lib/storage";

interface MemoryViewProps {
  conversations: Conversation[];
  activeConversation: Conversation | null;
  settings: AppSettings;
  isCompacting: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onCompactActive: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClearAllData: () => void;
}

export function MemoryView({
  conversations,
  activeConversation,
  settings,
  isCompacting,
  onUpdateSettings,
  onCompactActive,
  onExportBackup,
  onImportBackup,
  onClearAllData,
}: MemoryViewProps) {
  const importRef = useRef<HTMLInputElement | null>(null);

  const totalMessages = conversations.reduce((sum, c) => sum + c.messages.length, 0);
  const totalCompacted = conversations.reduce((sum, c) => sum + (c.compactedCount || 0), 0);
  const totalBytes = estimateStorageBytes(conversations, settings);
  const oldestDate =
    conversations.length > 0
      ? new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
          new Date(Math.min(...conversations.map((c) => c.createdAt))),
        )
      : "None yet";

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 dark:bg-slate-950 sm:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Long-Term Memory &amp; Continuity
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Conversations stay saved without expiring, and older turns are automatically compacted into a smart summary so SIA remembers context all year long.
          </p>
        </div>

        {/* Real Computed Storage Figures */}
        <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Total chats</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {conversations.length}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Saved messages</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {totalMessages}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Compacted into memory</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {totalCompacted}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Storage size</div>
            <div className="mt-1 text-lg font-semibold text-slate-900 tabular-nums dark:text-white">
              {formatBytesArabic(totalBytes)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Oldest chat: {oldestDate}
            </div>
          </div>
        </div>

        {/* Active Conversation Rolling Summary */}
        {activeConversation && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Current chat summary
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {activeConversation.title} · {activeConversation.messages.length} messages
                </p>
              </div>
              <button
                type="button"
                disabled={isCompacting || activeConversation.messages.length < 4}
                onClick={onCompactActive}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isCompacting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Minimize2 className="h-3.5 w-3.5" />
                )}
                <span>{isCompacting ? "Compacting..." : "Compact & update memory"}</span>
              </button>
            </div>

            <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:bg-slate-950 dark:text-slate-300">
              {activeConversation.memorySummary
                ? activeConversation.memorySummary
                : "This conversation has not been compacted yet. Older messages compact automatically after 18 messages, or you can click the button above anytime."}
            </div>
          </section>
        )}

        {/* Engine Continuity Settings */}
        <section className="grid grid-cols-1 gap-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2">
          <div>
            <label htmlFor="model-mode" className="block text-sm font-semibold text-slate-900 dark:text-white">
              Continuity &amp; auto-failover engine
            </label>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Auto mode starts with the fast primary engine and switches seamlessly to a backup engine if traffic spikes so your chat never stops.
            </p>
            <select
              id="model-mode"
              value={settings.modelMode}
              onChange={(e) =>
                onUpdateSettings({ modelMode: e.target.value as AppSettings["modelMode"] })
              }
              className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="auto">Ultra-fast Auto (Fast + smart failover)</option>
              <option value="gemini-3.5-flash-lite">Fastest possible (instant replies)</option>
              <option value="gemini-helium">Prefer deep reasoning (complex tasks)</option>
            </select>
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Automatic voice readout
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                SIA reads screen inspection summaries aloud during live watching so you can follow instructions hands-free.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.autoSpeak}
                onChange={(e) => onUpdateSettings({ autoSpeak: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>Read guidance aloud automatically</span>
            </label>
          </div>
        </section>

        {/* Global Memory & Custom Persona */}
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <label htmlFor="global-facts" className="block text-sm font-semibold text-slate-900 dark:text-white">
              Shared memory across all chats
            </label>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add details you want SIA to always remember (your device, favorite apps, or experience level).
            </p>
            <textarea
              id="global-facts"
              rows={3}
              value={settings.globalFacts}
              onChange={(e) => onUpdateSettings({ globalFacts: e.target.value })}
              placeholder="Example: I use Windows 11 with Chrome and prefer short, beginner-friendly steps..."
              className="mt-2.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
            <label htmlFor="custom-persona" className="block text-sm font-semibold text-slate-900 dark:text-white">
              Custom instructions
            </label>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Paste your preferred tone or instructions here and SIA will follow them in every reply and screen inspection.
            </p>
            <textarea
              id="custom-persona"
              rows={4}
              value={settings.customPersona}
              onChange={(e) => onUpdateSettings({ customPersona: e.target.value })}
              placeholder="Example: Keep responses concise and direct, with practical step-by-step examples..."
              className="mt-2.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <Save className="h-3.5 w-3.5" />
              <span>Changes save automatically</span>
            </div>
          </div>
        </section>

        {/* Backup & Restore */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Full backup of your conversations
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Export all your memories to a single file and import them on any browser or device anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>Export backup</span>
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>Import backup</span>
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackup(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={onClearAllData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear all</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
