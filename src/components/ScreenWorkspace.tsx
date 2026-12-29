import React, { useRef, useState } from "react";
import {
  Camera,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  Monitor,
  MonitorOff,
  MessageSquarePlus,
  ScanEye,
  Upload,
  Volume2,
  AlertTriangle,
  CheckCircle2,
  Info,
  Trash2,
  X,
  SwitchCamera,
  Smartphone,
} from "lucide-react";
import type { CapturedFrame, ScreenAnnotation, ScreenInspection } from "../types/app";
import { canUseDisplayMedia, isMobileDevice } from "../lib/screenCapture";

interface ScreenWorkspaceProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isLiveActive: boolean;
  liveSource: "screen" | "camera" | null;
  lastFrame: CapturedFrame | null;
  inspection: ScreenInspection | null;
  isInspecting: boolean;
  autoWatchEnabled: boolean;
  autoWatchIntervalSec: 8 | 15 | 30;
  goalText: string;
  screenShareError?: { code: string; message: string } | null;
  onDismissScreenShareError?: () => void;
  onGoalTextChange: (val: string) => void;
  onStartScreenShare: () => void;
  onStartCamera: () => void;
  onFlipCamera?: () => void;
  cameraFacing?: "environment" | "user";
  onStopLive: () => void;
  onInspectNow: () => void;
  onToggleAutoWatch: () => void;
  onChangeInterval: (sec: 8 | 15 | 30) => void;
  onUploadFile: (file: File) => void;
  onClearFrame: () => void;
  onSendInspectionToChat: () => void;
  onQuickHelpWithoutScreen: (prompt: string) => void;
  onSpeakText: (text: string) => void;
  compact?: boolean;
}

const GUIDE_IMAGE_SRC = "/src/assets/images/screen_vision_guide_1797769183965.jpg";

function getAnnotationStyle(severity: ScreenAnnotation["severity"], active: boolean) {
  if (severity === "error") {
    return active
      ? "border-red-600 bg-red-500/20 text-red-950"
      : "border-red-500/90 bg-red-500/10 text-red-900";
  }
  if (severity === "warning") {
    return active
      ? "border-amber-500 bg-amber-400/25 text-amber-950"
      : "border-amber-500/90 bg-amber-400/10 text-amber-900";
  }
  if (severity === "info") {
    return active
      ? "border-slate-700 bg-slate-500/20 text-slate-900"
      : "border-slate-500/80 bg-slate-500/10 text-slate-800";
  }
  return active
    ? "border-blue-600 bg-blue-600/25 text-blue-950"
    : "border-blue-600/90 bg-blue-600/10 text-blue-900";
}

function getBadgeBg(severity: ScreenAnnotation["severity"]) {
  if (severity === "error") return "bg-red-600 text-white";
  if (severity === "warning") return "bg-amber-600 text-white";
  if (severity === "info") return "bg-slate-700 text-white";
  return "bg-blue-600 text-white";
}

export function ScreenWorkspace({
  videoRef,
  isLiveActive,
  liveSource,
  lastFrame,
  inspection,
  isInspecting,
  autoWatchEnabled,
  autoWatchIntervalSec,
  goalText,
  screenShareError,
  onDismissScreenShareError,
  onGoalTextChange,
  onStartScreenShare,
  onStartCamera,
  onFlipCamera,
  cameraFacing = "environment",
  onStopLive,
  onInspectNow,
  onToggleAutoWatch,
  onChangeInterval,
  onUploadFile,
  onClearFrame,
  onSendInspectionToChat,
  onSpeakText,
  compact = false,
}: ScreenWorkspaceProps) {
  const preferMobileFlow = isMobileDevice() || !canUseDisplayMedia();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedStepId, setSelectedStepId] = useState<number | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);
  const [showOverlays, setShowOverlays] = useState(true);
  const [preferSnapshotWhileLive, setPreferSnapshotWhileLive] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onUploadFile(file);
    }
  };

  const handlePasteZone = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          onUploadFile(file);
          return;
        }
      }
    }
  };

  const showingLiveVideo = isLiveActive && !(preferSnapshotWhileLive && lastFrame && inspection);
  const showingSnapshot = Boolean(lastFrame) && !showingLiveVideo;
  const statusLabel =
    inspection?.status === "error"
      ? "Error detected — needs fixing"
      : inspection?.status === "needs_attention"
        ? "Step needs your attention"
        : "Screen looks clear — no obvious errors";

  const standaloneUrl = typeof window !== "undefined" ? window.location.href : "#";

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      onPaste={handlePasteZone}
      className="flex h-full flex-col overflow-y-auto bg-slate-50 dark:bg-slate-950"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          {!isLiveActive ? (
            preferMobileFlow ? (
              <>
                <button
                  type="button"
                  onClick={onStartCamera}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <Camera className="h-4 w-4" />
                  <span>Open camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-zinc-100 dark:text-zinc-900 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload screenshot</span>
                </button>
                {canUseDisplayMedia() && (
                  <button
                    type="button"
                    onClick={onStartScreenShare}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    <Monitor className="h-4 w-4" />
                    <span>Share</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onStartScreenShare}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <Monitor className="h-4 w-4" />
                  <span>Share screen</span>
                </button>
                <button
                  type="button"
                  onClick={onStartCamera}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  <Camera className="h-4 w-4" />
                  <span>Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload screenshot</span>
                </button>
              </>
            )
          ) : (
            <>
              <button
                type="button"
                onClick={onStopLive}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
              >
                <MonitorOff className="h-4 w-4" />
                <span>Stop {liveSource === "camera" ? "camera" : "screen"}</span>
              </button>
              {liveSource === "camera" && onFlipCamera && (
                <button
                  type="button"
                  onClick={onFlipCamera}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <SwitchCamera className="h-4 w-4" />
                  <span>{cameraFacing === "environment" ? "Front" : "Rear"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4" />
                <span>Upload screenshot</span>
              </button>
            </>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadFile(f);
              e.target.value = "";
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(isLiveActive || lastFrame) && (
            <button
              type="button"
              onClick={() => {
                setPreferSnapshotWhileLive(true);
                onInspectNow();
              }}
              disabled={isInspecting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isInspecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ScanEye className="h-4 w-4" />
              )}
              <span>{isInspecting ? "Inspecting..." : "Inspect & fix now"}</span>
            </button>
          )}

          {isLiveActive && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={onToggleAutoWatch}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  autoWatchEnabled
                    ? "bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{autoWatchEnabled ? "Auto-watch on" : "Auto-watch"}</span>
              </button>
              <select
                aria-label="Auto inspection interval"
                value={autoWatchIntervalSec}
                onChange={(e) => onChangeInterval(Number(e.target.value) as 8 | 15 | 30)}
                className="rounded-md bg-transparent px-1.5 py-1 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value={8}>8s</option>
                <option value={15}>15s</option>
                <option value={30}>30s</option>
              </select>
            </div>
          )}

          {!isLiveActive && lastFrame && (
            <button
              type="button"
              onClick={onClearFrame}
              title="Clear snapshot"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className={`mx-auto w-full space-y-5 p-4 sm:p-6 ${compact ? "max-w-none" : "max-w-5xl"}`}>
        {/* Clear actionable diagnostic banner if screen sharing failed */}
        {screenShareError && !isLiveActive && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold">Screen sharing didn't work here — quick fix</h3>
                  <p className="mt-1 text-sm leading-relaxed">{screenShareError.message}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a
                      href={standaloneUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open in a standalone tab to enable sharing</span>
                    </a>
                    <button
                      type="button"
                      onClick={onStartScreenShare}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 whitespace-nowrap shrink-0"
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      <span>Try sharing again</span>
                    </button>
                  </div>
                </div>
              </div>
              {onDismissScreenShareError && (
                <button
                  type="button"
                  onClick={onDismissScreenShareError}
                  aria-label="Dismiss alert"
                  className="rounded p-1 text-amber-700 hover:bg-amber-200/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {(isLiveActive || lastFrame) && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label htmlFor="vision-goal-input" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
              What should I look for? (optional)
            </label>
            <input
              id="vision-goal-input"
              type="text"
              value={goalText}
              onChange={(e) => onGoalTextChange(e.target.value)}
              placeholder="Example: figure out why Instagram won't post and where to click..."
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        )}

        {/* Viewport / Stage */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {isLiveActive && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />
                <span>
                  {liveSource === "camera" ? "Live camera feed active" : "Live screen sharing active"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{autoWatchEnabled ? `Auto-check every ${autoWatchIntervalSec}s on change` : "On-demand inspection only"}</span>
              </div>
              <div className="flex items-center gap-3">
                {lastFrame && inspection && (
                  <button
                    type="button"
                    onClick={() => setPreferSnapshotWhileLive((v) => !v)}
                    className="font-medium text-blue-600 hover:underline dark:text-blue-400 whitespace-nowrap shrink-0"
                  >
                    {showingLiveVideo ? "Show annotated snapshot" : "Back to live feed"}
                  </button>
                )}
                {inspection?.annotations?.length ? (
                  <button
                    type="button"
                    onClick={() => setShowOverlays((v) => !v)}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white whitespace-nowrap shrink-0"
                  >
                    {showOverlays ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showOverlays ? "Hide highlights" : "Show highlights"}</span>
                  </button>
                ) : null}
              </div>
            </div>
          )}

          <div className={`relative w-full bg-slate-950 ${showingLiveVideo ? "block" : "hidden"}`}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="max-h-[520px] w-full object-contain"
            />
          </div>

          {showingSnapshot && lastFrame && (
            <div className="relative w-full bg-slate-100 dark:bg-slate-950">
              <div className="relative mx-auto w-fit max-w-full">
                <img
                  src={lastFrame.dataUrl}
                  alt="Screen snapshot inspected by SIA"
                  referrerPolicy="no-referrer"
                  className="block max-h-[520px] w-auto max-w-full select-none object-contain"
                />
                {showOverlays &&
                  inspection?.annotations?.map((ann) => {
                    const isActive = selectedStepId === ann.id;
                    return (
                      <button
                        key={ann.id}
                        type="button"
                        onClick={() => setSelectedStepId(isActive ? null : ann.id)}
                        style={{
                          left: `${ann.x}%`,
                          top: `${ann.y}%`,
                          width: `${ann.w}%`,
                          height: `${ann.h}%`,
                        }}
                        className={`absolute rounded-md border-2 transition-all duration-150 ${getAnnotationStyle(
                          ann.severity,
                          isActive,
                        )} ${isActive ? "z-20 shadow-lg" : "z-10 hover:bg-blue-600/20"}`}
                        title={ann.label}
                      >
                        <span
                          className={`absolute -top-3 -left-2 inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 font-mono text-xs font-semibold shadow-sm tabular-nums ${getBadgeBg(
                            ann.severity,
                          )}`}
                        >
                          {ann.id}
                        </span>
                      </button>
                    );
                  })}
              </div>

              {inspection?.annotations?.length ? (
                <div className="flex items-center justify-between border-t border-slate-200 bg-white px-4 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  <span>Click any numbered box on the image to highlight that step</span>
                  <button
                    type="button"
                    onClick={() => setShowOverlays((v) => !v)}
                    className="inline-flex items-center gap-1 text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 whitespace-nowrap shrink-0"
                  >
                    {showOverlays ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showOverlays ? "Hide boxes" : "Show boxes"}</span>
                  </button>
                </div>
              ) : null}
            </div>
          )}

          {/* Empty State Hero */}
          {!showingLiveVideo && !showingSnapshot && (
            <div className="grid grid-cols-1 items-stretch md:grid-cols-12">
              <div className="flex flex-col justify-center p-5 sm:p-8 md:col-span-6">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {preferMobileFlow ? <Smartphone className="h-3.5 w-3.5" /> : <Monitor className="h-3.5 w-3.5" />}
                  <span>{preferMobileFlow ? "Ready for mobile (camera & screenshots)" : "Desktop or mobile screen sharing"}</span>
                </p>
                <h2 className="mt-2 text-xl font-bold leading-tight text-slate-900 dark:text-white sm:text-2xl">
                  {preferMobileFlow
                    ? "Show SIA your screen or camera to fix issues fast"
                    : "Share your screen live so SIA sees the issue and points where to click"}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {preferMobileFlow
                    ? "Mobile browsers restrict live screen streaming, so upload a screenshot or point your camera and SIA will walk you through every step."
                    : "Pick an app window or your full screen. If the embedded preview blocks sharing, open SIA in a standalone tab and it will work right away."}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  {preferMobileFlow ? (
                    <>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 sm:flex-none whitespace-nowrap"
                      >
                        <Upload className="h-4 w-4" />
                        <span>Send screenshot</span>
                      </button>
                      <button
                        type="button"
                        onClick={onStartCamera}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:flex-none whitespace-nowrap"
                      >
                        <Camera className="h-4 w-4" />
                        <span>Open camera</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onStartScreenShare}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                      >
                        <Monitor className="h-4 w-4" />
                        <span>Share screen now</span>
                      </button>
                      <a
                        href={standaloneUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="h-4 w-4" />
                        <span>Open in standalone tab</span>
                      </a>
                    </>
                  )}
                </div>

                {preferMobileFlow && (
                  <ol className="mt-5 grid gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                    <li><strong>1.</strong> Take a screenshot of the problem or app on your phone.</li>
                    <li><strong>2.</strong> Tap "Send screenshot" above and pick the latest image.</li>
                    <li><strong>3.</strong> Or open the camera and point it at another screen, notebook, or item.</li>
                  </ol>
                )}
              </div>
              <div className="relative min-h-[200px] bg-slate-100 dark:bg-slate-800 md:col-span-6">
                {!heroImgError ? (
                  <img
                    src={GUIDE_IMAGE_SRC}
                    alt="Screen with visual focus indicator"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 p-8 dark:from-slate-900 dark:to-slate-800">
                    <ScanEye className="h-16 w-16 text-blue-600/70" />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Loading Skeleton */}
        {isInspecting && !inspection && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-medium text-blue-600 dark:text-blue-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Reading your screen and finding the fix...</span>
            </div>
            <div className="mt-4 space-y-3">
              <div className="h-4 w-2/5 rounded bg-slate-100 dark:bg-slate-800" />
              <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800" />
              <div className="h-3.5 w-4/5 rounded bg-slate-100 dark:bg-slate-800" />
            </div>
          </div>
        )}

        {/* Structured Inspection Report */}
        {inspection && (
          <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{inspection.detectedApp}</span>
                  <span aria-hidden="true">·</span>
                  <span>{inspection.pageTitle}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                    {inspection.status === "error" ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                    ) : inspection.status === "needs_attention" ? (
                      <Info className="h-3.5 w-3.5 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    {statusLabel}
                  </span>
                </div>
                <h3 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                  {inspection.quickAnswer || inspection.pageTitle}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSpeakText(inspection.quickAnswer || inspection.whatISee)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Read aloud</span>
                </button>
                <button
                  type="button"
                  onClick={onSendInspectionToChat}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>Continue in chat</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 p-5 md:grid-cols-12">
              <div className="space-y-4 md:col-span-5">
                <div>
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    What I see
                  </h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {inspection.whatISee}
                  </p>
                </div>

                {inspection.problemFound && (
                  <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                    <h4 className="text-xs font-semibold text-red-700 dark:text-red-400">
                      Issue found
                    </h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      {inspection.problemFound}
                    </p>
                  </div>
                )}

                <div className="border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>
                    Inspected by {inspection.engineUsed === "gemini-3.5-flash-lite" ? "Fast engine" : "Deep reasoning engine"}
                  </span>
                  {inspection.failoverApplied && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>Auto-switched to keep going seamlessly</span>
                    </>
                  )}
                </div>
              </div>

              <div className="md:col-span-7">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Steps to fix
                </h4>
                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {inspection.steps.map((step) => {
                    const active = selectedStepId === step.order;
                    return (
                      <button
                        key={step.order}
                        type="button"
                        onClick={() => setSelectedStepId(active ? null : step.order)}
                        className={`flex w-full items-start gap-3 rounded-lg px-2 py-3 text-left transition-colors ${
                          active
                            ? "bg-blue-50 dark:bg-blue-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <span
                          className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold tabular-nums ${
                            active
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          }`}
                        >
                          {step.order}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {step.title}
                          </div>
                          <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                            {step.detail}
                          </p>
                          {step.targetHint && (
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              Location: {step.targetHint}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
