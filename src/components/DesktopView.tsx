import React, { useEffect, useState } from "react";
import {
  Camera,
  Check,
  Download,
  ExternalLink,
  Laptop,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Terminal,
  Zap,
} from "lucide-react";
import {
  buildWindowsCompanionScript,
  buildWindowsLauncherBat,
  checkLocalHelperHealth,
  executeLocalHelperAction,
  type HelperActionPayload,
  type HelperLaunchResult,
} from "../lib/quickCommands";
import { SiaMark } from "./SiaMark";

interface DesktopViewProps {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallApp: () => Promise<boolean>;
  autoOpenEnabled: boolean;
  onToggleAutoOpen: () => void;
  onOpenPermissionsModal: () => void;
  pcHelperConnected: boolean;
  onRefreshHelperStatus: () => Promise<boolean>;
  onDownloadHelperBundle: () => void;
  wakeWordEnabled: boolean;
  wakeWordSupported: boolean;
  wakeWordListening: boolean;
  wakeWordLastHeard: string;
  wakeWordError: string;
  onToggleWakeWord: () => void;
  onTestWakeWord: () => void;
  onOpenVisionTab?: () => void;
  onOpenInstallModal?: () => void;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
}

interface QuickTestSpec {
  id: string;
  label: string;
  buttonLabel: string;
  payload: HelperActionPayload;
}

const INSTANT_TEST_APPS: QuickTestSpec[] = [
  { id: "open_chrome", label: "Chrome", buttonLabel: "Open Chrome", payload: { appId: "chrome", action: "open" } },
  { id: "close_chrome", label: "Chrome", buttonLabel: "Close Chrome", payload: { appId: "chrome", action: "close" } },
  {
    id: "search_edge",
    label: "Edge → Search",
    buttonLabel: "Edge → Search",
    payload: {
      appId: "edge",
      action: "search",
      browser: "edge",
      url: "https://www.google.com/search?q=Microsoft+Edge",
      query: "Microsoft Edge",
    },
  },
  {
    id: "search_firefox",
    label: "Firefox → Search",
    buttonLabel: "Firefox → Search",
    payload: {
      appId: "firefox",
      action: "search",
      browser: "firefox",
      url: "https://www.google.com/search?q=Firefox",
      query: "Firefox",
    },
  },
  {
    id: "search_yt",
    label: "Chrome → YouTube",
    buttonLabel: "Chrome → YouTube",
    payload: {
      appId: "chrome",
      action: "search",
      browser: "chrome",
      url: "https://www.youtube.com",
      query: "youtube",
    },
  },
  {
    id: "sys_mute",
    label: "Mute audio",
    buttonLabel: "Mute audio",
    payload: { appId: "volume_mute", action: "system", systemAction: "volume_mute" },
  },
  {
    id: "sys_shot",
    label: "Screenshot",
    buttonLabel: "Screenshot",
    payload: { appId: "screenshot", action: "system", systemAction: "screenshot" },
  },
  {
    id: "sys_uninstall",
    label: "Uninstall apps",
    buttonLabel: "Uninstall apps",
    payload: { appId: "apps", action: "uninstall" },
  },
];

const SAFE_WEB_SHORTCUTS = [
  { label: "Instagram", url: "https://www.instagram.com" },
  { label: "Discord", url: "https://discord.com/app" },
  { label: "YouTube", url: "https://www.youtube.com" },
  { label: "WhatsApp", url: "https://web.whatsapp.com" },
  { label: "TikTok", url: "https://www.tiktok.com" },
  { label: "Google Maps", url: "https://maps.google.com" },
  { label: "Telegram", url: "https://web.telegram.org" },
  { label: "Spotify", url: "https://open.spotify.com" },
  { label: "Google", url: "https://www.google.com" },
];

function triggerTextDownload(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DesktopView({
  isInstallable,
  isInstalled,
  isIOS,
  onInstallApp,
  autoOpenEnabled,
  onToggleAutoOpen,
  onOpenPermissionsModal,
  pcHelperConnected,
  onRefreshHelperStatus,
  onDownloadHelperBundle,
  wakeWordEnabled,
  wakeWordSupported,
  wakeWordListening,
  wakeWordLastHeard,
  wakeWordError,
  onToggleWakeWord,
  onTestWakeWord,
  onOpenVisionTab,
  onOpenInstallModal,
  onNotify,
}: DesktopViewProps) {
  const [isInIframe] = useState<boolean>(() => {
    try {
      return typeof window !== "undefined" && window.self !== window.top;
    } catch {
      return true;
    }
  });
  const [checkingHelper, setCheckingHelper] = useState(false);
  const [helperVersion, setHelperVersion] = useState<number | null>(null);
  const [testingAppId, setTestingAppId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    id: string;
    label: string;
    action: HelperActionPayload["action"];
    result: HelperLaunchResult;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void checkLocalHelperHealth().then((health) => {
      if (!active) return;
      setHelperVersion(health.ok ? health.version : null);
    });
    return () => {
      active = false;
    };
  }, [pcHelperConnected]);

  const handleDownloadPython = () => {
    const script = buildWindowsCompanionScript(window.location.origin);
    triggerTextDownload("sia_pc_assistant.py", script, "text/x-python;charset=utf-8");
    onNotify("Downloaded sia_pc_assistant.py (v4)", "success");
  };

  const handleDownloadBat = () => {
    const bat = buildWindowsLauncherBat(window.location.origin);
    triggerTextDownload("start_sia_pc.bat", bat, "application/x-bat;charset=utf-8");
    onNotify("Downloaded one-file launcher start_sia_pc.bat (v4)", "success");
  };

  const handleCheckHelper = async () => {
    setCheckingHelper(true);
    const [ok, health] = await Promise.all([
      onRefreshHelperStatus(),
      checkLocalHelperHealth(),
    ]);
    setHelperVersion(health.ok ? health.version : null);
    setCheckingHelper(false);
    if (ok && health.ok && health.version < 4) {
      onNotify(
        `Helper connected but outdated (v${health.version}) — download and run start_sia_pc.bat (v4)`,
        "info",
      );
    } else {
      onNotify(
        ok
          ? "PC Helper (v4) is connected and active automatically"
          : isInIframe
            ? "Helper did not respond — open SIA in a standalone tab and run start_sia_pc.bat"
            : "PC Helper is offline — run start_sia_pc.bat once",
        ok ? "success" : "info",
      );
    }
  };

  const handleTestAction = async (spec: QuickTestSpec) => {
    setTestingAppId(spec.id);
    const result = await executeLocalHelperAction(spec.payload);
    setTestingAppId(null);
    setTestResult({ id: spec.id, label: spec.label, action: spec.payload.action, result });

    if (result.status !== "offline" && !pcHelperConnected) {
      void onRefreshHelperStatus();
    }

    if (result.status === "needs_update") {
      setHelperVersion(1);
      onNotify("Update the helper to v4 to enable open, close, and browser search", "info");
    } else if (result.status === "forbidden" || result.status === "error") {
      onNotify("Update the PC Helper to v4 (the older version has a launch error)", "error");
    } else if (result.status === "closed") {
      onNotify(`Closed ${spec.label} (${result.latencyMs} ms)`, "success");
    } else if (result.status === "uninstall_opened") {
      onNotify("Opened the uninstall apps settings safely", "success");
    } else if (result.status === "system_done") {
      onNotify(`Executed ${spec.label} (${result.latencyMs} ms)`, "success");
    } else if (result.status === "desktop") {
      onNotify(`Opened ${spec.label} (${result.latencyMs} ms)`, "success");
    } else if (result.status === "web") {
      onNotify(`Opened ${spec.label} in your default browser (${result.latencyMs} ms)`, "success");
    } else if (result.status === "missing") {
      onNotify(
        spec.payload.action === "close"
          ? `Helper connected, but ${spec.label} is not currently open`
          : `Helper connected, but ${spec.label} was not found on this PC`,
        "error",
      );
    } else {
      onNotify("Local helper is not running — run start_sia_pc.bat once", "info");
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-white px-4 py-8 dark:bg-[#141416] sm:px-8">
      <div className="mx-auto max-w-3xl space-y-6 pb-8">
        {/* Page Heading */}
        <header className="flex items-start gap-3.5">
          <SiaMark size="md" className="mt-0.5" />
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              Phone, PC Helper &amp; Wake Word
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-zinc-400">
              Use every desktop capability right from your phone: share your screen or camera with SIA, launch apps quickly, and install SIA on your home screen.
            </p>
          </div>
        </header>

        {/* Card M: Mobile-Ready Quick Actions (PC Features Adapted for Phones) */}
        <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-5 dark:border-violet-900/60 dark:bg-violet-950/20">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                <Smartphone className="h-4.5 w-4.5 text-violet-600 dark:text-violet-400" />
                <span>Ready for mobile (Android &amp; iPhone)</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                No extra files needed on phones — send a screenshot or open your camera for instant guidance, open apps in one tap, or add SIA to your home screen.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenVisionTab && (
                <button
                  type="button"
                  onClick={onOpenVisionTab}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Share screen / camera</span>
                </button>
              )}
              {!isInstalled && (
                <button
                  type="button"
                  onClick={async () => {
                    if (isInstallable) {
                      const ok = await onInstallApp();
                      if (ok) {
                        onNotify("SIA installed on your device", "success");
                        return;
                      }
                    }
                    onOpenInstallModal?.();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-700 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Install on phone</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-violet-200/70 pt-3.5 dark:border-violet-900/50">
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
              Quick app launch:
            </span>
            {SAFE_WEB_SHORTCUTS.map((sc) => (
              <a
                key={`mob_${sc.url}`}
                href={sc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-violet-100/70 dark:border-violet-800/60 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-violet-950/50"
              >
                <span>{sc.label}</span>
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            ))}
          </div>
        </section>

        {/* Card 0: One-Time Auto-Open Permission & Live Helper Status */}
        <section
          className={`rounded-2xl border p-5 ${
            pcHelperConnected
              ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/25"
              : "border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/50"
          }`}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                <Zap className={`h-4.5 w-4.5 ${pcHelperConnected ? "text-emerald-600 dark:text-emerald-400" : "text-violet-600 dark:text-violet-400"}`} />
                <span>
                  {pcHelperConnected
                    ? "Helper connected — actions run automatically"
                    : "Auto-launch (PC Helper not connected yet)"}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                {pcHelperConnected && helperVersion !== null && helperVersion < 4
                  ? `Connected helper is outdated (v${helperVersion}) — download and run start_sia_pc.bat (v4) below to replace the old version automatically.`
                  : pcHelperConnected
                    ? 'Commands like "Open Chrome", "Open Microsoft Edge and search...", "Open Firefox", "Close Chrome", or "Mute audio" run immediately now.'
                    : "To open and close Windows apps and browsers automatically, download start_sia_pc.bat (v4 — single all-in-one file) and run it once."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCheckHelper}
                disabled={checkingHelper}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingHelper ? "animate-spin" : ""}`} />
                <span>Check connection</span>
              </button>

              <button
                type="button"
                onClick={onToggleAutoOpen}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  autoOpenEnabled
                    ? "bg-slate-900 text-white hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                    : "border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                }`}
              >
                <span>{autoOpenEnabled ? "Auto-open: On" : "Enable auto-open"}</span>
              </button>
            </div>
          </div>

          {/* 3-Step Live Diagnostics Bar */}
          <div className="mt-4 grid gap-2 rounded-xl border border-slate-200/80 bg-white/80 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950/60 sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-slate-800 dark:text-zinc-200">1. Window mode</span>
              {isInIframe ? (
                <a
                  href={typeof window !== "undefined" ? window.location.href : "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-amber-700 underline underline-offset-2 dark:text-amber-400"
                >
                  <span>Inside preview (may block local bridge) — open standalone tab</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ) : (
                <span className="text-emerald-700 dark:text-emerald-400">Standalone tab (ready)</span>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-slate-800 dark:text-zinc-200">2. Windows Helper</span>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={
                    pcHelperConnected && (helperVersion === null || helperVersion >= 4)
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-amber-700 dark:text-amber-400"
                  }
                >
                  {pcHelperConnected
                    ? `Connected${helperVersion ? ` (v${helperVersion})` : ""}`
                    : "Offline / blocked"}
                </span>
                <a
                  href="http://127.0.0.1:47291/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700 underline underline-offset-2 dark:text-violet-400"
                >
                  <span>Test directly</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-slate-800 dark:text-zinc-200">3. Auto-open</span>
              <span className={autoOpenEnabled ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}>
                {autoOpenEnabled ? "Enabled" : "Paused — click enable"}
              </span>
            </div>
          </div>

          {/* Instant Launch Speed Test Bar */}
          <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                Quick test for v4 features:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {INSTANT_TEST_APPS.map((item) => {
                  const isBusy = testingAppId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={testingAppId !== null}
                      onClick={() => void handleTestAction(item)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs ring-1 ring-slate-200 transition-colors hover:bg-violet-50 hover:text-violet-700 hover:ring-violet-200 disabled:opacity-60 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-700 dark:hover:bg-violet-950/40 dark:hover:text-violet-300 dark:hover:ring-violet-800 whitespace-nowrap"
                    >
                      <Play className={`h-3 w-3 ${isBusy ? "animate-pulse" : ""}`} />
                      <span>{isBusy ? "Running..." : item.buttonLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {testResult && (
              <p
                className={`mt-2.5 text-xs font-medium leading-relaxed ${
                  testResult.result.ok
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                }`}
              >
                {testResult.result.status === "needs_update"
                  ? "The connected helper is outdated and does not support this command — download v4 below and restart it."
                  : testResult.result.status === "forbidden" || testResult.result.status === "error"
                    ? `Helper returned an error (${testResult.result.status === "forbidden" ? "unauthorized URL" : "previous version bug"}) — download v4 below and run start_sia_pc.bat.`
                    : testResult.result.status === "closed"
                      ? `Closed ${testResult.label} — helper response: ${testResult.result.latencyMs} ms`
                      : testResult.result.status === "uninstall_opened"
                        ? `Opened uninstall apps settings safely — helper response: ${testResult.result.latencyMs} ms`
                        : testResult.result.status === "system_done"
                          ? `Executed "${testResult.label}" — helper response: ${testResult.result.latencyMs} ms`
                          : testResult.result.status === "desktop"
                            ? `Executed ${testResult.label} — helper response: ${testResult.result.latencyMs} ms`
                            : testResult.result.status === "web"
                              ? `Opened ${testResult.label} in default browser — helper response: ${testResult.result.latencyMs} ms`
                              : testResult.result.status === "missing"
                                ? testResult.action === "close"
                                  ? `Helper connected (${testResult.result.latencyMs} ms), but ${testResult.label} is not currently open.`
                                  : `Helper connected (${testResult.result.latencyMs} ms), but ${testResult.label} was not found on this PC.`
                                : `Local helper is not running (${testResult.result.latencyMs} ms) — download start_sia_pc.bat below and run it once.`}
              </p>
            )}
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-slate-200/70 pt-3 text-xs dark:border-zinc-800">
            <button
              type="button"
              onClick={onOpenPermissionsModal}
              className="inline-flex items-center gap-1.5 font-medium text-violet-700 hover:text-violet-800 dark:text-violet-300 dark:hover:text-violet-200"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Reopen quick permission prompt</span>
            </button>
          </div>
        </section>

        {/* Card 1: Standalone Desktop App Install (PWA) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                <Laptop className="h-4.5 w-4.5 text-slate-600 dark:text-zinc-300" />
                <span>Install SIA as a standalone app</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                Adds SIA as an icon on your phone home screen or desktop without the browser bar, with instant access to chat, voice, and games.
              </p>
            </div>

            {isInstalled ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                Installed as app
              </span>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={async () => {
                  const ok = await onInstallApp();
                  if (ok) onNotify("SIA installed on your device", "success");
                }}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>Install now</span>
              </button>
            ) : isIOS ? (
              <p className="shrink-0 text-xs font-medium text-slate-600 dark:text-zinc-300">
                In Safari: tap Share → Add to Home Screen.
              </p>
            ) : (
              <p className="shrink-0 text-xs text-slate-500 dark:text-zinc-400">
                In Chrome/Edge: click the install icon in the address bar.
              </p>
            )}
          </div>
        </section>

        {/* Card 2: In-App Always-Listening Wake Word */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                {wakeWordListening ? (
                  <Mic className="h-4.5 w-4.5 text-violet-600 dark:text-violet-400" />
                ) : (
                  <MicOff className="h-4.5 w-4.5 text-slate-500 dark:text-zinc-400" />
                )}
                <span>Hands-free wake word — "Hey SIA"</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                When enabled, say "Hey SIA" and SIA greets you aloud ("Hi, how can I help you today?") and listens for your next command.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onTestWakeWord}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Test wake word</span>
              </button>

              <button
                type="button"
                disabled={!wakeWordSupported}
                onClick={onToggleWakeWord}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                  wakeWordEnabled
                    ? "bg-violet-600 text-white hover:bg-violet-700"
                    : "bg-slate-900 text-white hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                }`}
              >
                {wakeWordEnabled ? "Stop listening" : 'Enable "Hey SIA"'}
              </button>
            </div>
          </div>

          <ol className="mt-4 grid gap-2 border-t border-slate-200/70 pt-4 text-xs text-slate-600 dark:border-zinc-800 dark:text-zinc-300 sm:grid-cols-3">
            <li className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-zinc-800/60">
              <span className="block font-semibold text-slate-900 dark:text-white">1. You say</span>
              <span className="mt-0.5 block">"Hey SIA"</span>
            </li>
            <li className="rounded-xl bg-violet-50 px-3 py-2.5 dark:bg-violet-950/35">
              <span className="block font-semibold text-violet-900 dark:text-violet-200">2. SIA greets you</span>
              <span className="mt-0.5 block">"Hi, how can I help you today?"</span>
            </li>
            <li className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-zinc-800/60">
              <span className="block font-semibold text-slate-900 dark:text-white">3. You ask</span>
              <span className="mt-0.5 block">"Open YouTube" or any question</span>
            </li>
          </ol>

          {!wakeWordSupported && (
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
              Continuous speech recognition is not supported in this browser. Use Chrome or Edge on desktop.
            </p>
          )}

          {wakeWordError && (
            <p className="mt-3 text-xs text-red-600 dark:text-red-400">
              {wakeWordError}
            </p>
          )}

          {wakeWordEnabled && wakeWordListening && (
            <div className="mt-3 border-t border-slate-200/70 pt-3 text-xs text-slate-600 dark:border-zinc-800 dark:text-zinc-400">
              <span>Status: Listening in the background for "Hey SIA"</span>
              {wakeWordLastHeard && (
                <>
                  <span className="mx-2 text-slate-300 dark:text-zinc-700" aria-hidden="true">·</span>
                  <span>Last heard: "{wakeWordLastHeard.slice(-60)}"</span>
                </>
              )}
            </div>
          )}

          {/* Quick Safe Web Destinations */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-4 dark:border-zinc-800">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Quick shortcuts:
            </span>
            {SAFE_WEB_SHORTCUTS.map((sc) => (
              <a
                key={sc.url}
                href={sc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <span>{sc.label}</span>
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            ))}
          </div>
        </section>

        {/* Card 3: Optional Open-Source Windows Companion Helper */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Terminal className="h-4.5 w-4.5 text-slate-600 dark:text-zinc-300" />
            <span>Windows PC Helper — v4 (single all-in-one launcher)</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
            Download and run <strong>start_sia_pc.bat</strong>: it automatically stops any older helper instance, writes the latest fixed script, and starts the local bridge (even without a microphone) with a live test page at <strong>http://127.0.0.1:47291/</strong>.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onDownloadHelperBundle}
              className="inline-flex items-center gap-2 rounded-full bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700"
            >
              <Download className="h-4 w-4" />
              <span>Download start_sia_pc.bat (v4)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPython}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download sia_pc_assistant.py</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadBat}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Re-download start_sia_pc.bat</span>
            </button>
          </div>

          <ol className="mt-5 space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
            <li>
              <strong>1.</strong> Click the button above to download <strong>start_sia_pc.bat</strong> (make sure Python 3 is installed with Add to PATH checked).
            </li>
            <li>
              <strong>2.</strong> Open <strong>start_sia_pc.bat</strong> and leave the terminal window open, then visit <strong>http://127.0.0.1:47291/</strong> or open SIA in a <strong>standalone browser tab</strong> (not inside the preview pane).
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
}
