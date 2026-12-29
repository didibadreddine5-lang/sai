import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Captions,
  CaptionsOff,
  Check,
  Download,
  ExternalLink,
  Gamepad2,
  Laptop,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Sparkles,
  VolumeX,
} from "lucide-react";
import type {
  AppSettings,
  AppTab,
  ImageStyleId,
  QuickActionPayload,
  SavedGameItem,
  SavedImageItem,
  VoiceName,
} from "../types/app";
import { captureFrameFromVideo } from "../lib/screenCapture";
import { cleanImagePrompt, detectCreativeIntent } from "../lib/creativeIntents";
import {
  DEFAULT_WAKE_GREETING,
  buildSearchDestination,
  checkLocalHelperStatus,
  executeLocalHelperAction,
  getShortAppName,
  matchQuickCommand,
  type QuickActionResult,
  type SystemActionId,
} from "../lib/quickCommands";
import {
  PERSONA_MOODS,
  PersonaAvatar,
  type PersonaMood,
} from "./PersonaAvatar";
import { SiaMotionOrb } from "./SiaMotionOrb";
import type { VoiceOrbState } from "./VoiceOrbCanvas";

export interface VoiceTranscriptTurn {
  role: "user" | "assistant";
  content: string;
}

interface LiveVoiceModalProps {
  open: boolean;
  onClose: (turns: VoiceTranscriptTurn[]) => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  memoryContext: string;
  liveStream: MediaStream | null;
  captureVideoRef: React.RefObject<HTMLVideoElement | null>;
  onRequestScreenShare: () => Promise<void>;
  onStopScreenShare: () => void;
  wakeTriggered?: boolean;
  initialUserCommand?: string;
  autoOpenEnabled?: boolean;
  pcHelperConnected?: boolean;
  onHelperStatusChange?: (connected: boolean) => void;
  onDownloadHelperBundle?: () => void;
  onOpenDesktopTab?: () => void;
  onCreateGame?: (prompt: string) => Promise<SavedGameItem | null>;
  onCreateImage?: (prompt: string, style: ImageStyleId) => Promise<SavedImageItem | null>;
  onNavigateTab?: (tab: AppTab) => void;
  onCreateNewChat?: () => void;
}

interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const VOICE_OPTIONS: Array<{ id: VoiceName; label: string }> = [
  { id: "Zephyr", label: "Zephyr · Calm" },
  { id: "Kore", label: "Kore · Soft" },
  { id: "Puck", label: "Puck · Lively" },
  { id: "Charon", label: "Charon · Deep" },
];

const EQ_BAR_COUNT = 18;

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    float32[i] = pcm16[i] / 0x8000;
  }
  return float32;
}

export function LiveVoiceModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  memoryContext,
  liveStream,
  captureVideoRef,
  onRequestScreenShare,
  onStopScreenShare,
  wakeTriggered = false,
  initialUserCommand = "",
  autoOpenEnabled = true,
  pcHelperConnected = false,
  onHelperStatusChange,
  onDownloadHelperBundle,
  onOpenDesktopTab,
  onCreateGame,
  onCreateImage,
  onNavigateTab,
  onCreateNewChat,
}: LiveVoiceModalProps) {
  const [engineMode, setEngineMode] = useState<"connecting" | "live" | "handsfree">("connecting");
  const [callState, setCallState] = useState<"connecting" | "listening" | "thinking" | "speaking">("connecting");
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [userSubtitle, setUserSubtitle] = useState("");
  const [aiSubtitle, setAiSubtitle] = useState("");
  const [errorNote, setErrorNote] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [quickAction, setQuickAction] = useState<QuickActionPayload | null>(null);
  const [voiceTask, setVoiceTask] = useState<{
    status: "running" | "done" | "error";
    kind: "game" | "image" | "tab" | "chat";
    label: string;
    game?: SavedGameItem;
    image?: SavedImageItem;
  } | null>(null);
  const lastHelperKeyRef = useRef("");
  const onCreateGameRef = useRef(onCreateGame);
  const onCreateImageRef = useRef(onCreateImage);
  const onNavigateTabRef = useRef(onNavigateTab);
  const onCreateNewChatRef = useRef(onCreateNewChat);
  useEffect(() => {
    onCreateGameRef.current = onCreateGame;
    onCreateImageRef.current = onCreateImage;
    onNavigateTabRef.current = onNavigateTab;
    onCreateNewChatRef.current = onCreateNewChat;
  }, [onCreateGame, onCreateImage, onNavigateTab, onCreateNewChat]);

  // Zero-re-render mutable refs read directly by the 60fps orb canvas & equalizer bars
  const audioEnergyRef = useRef(0);
  const frequencyBinsRef = useRef<Uint8Array | null>(null);
  const eqBarRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const voicePortraitRef = useRef<HTMLDivElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);

  const mountedRef = useRef(false);
  const mutedRef = useRef(false);
  const engineModeRef = useRef<"connecting" | "live" | "handsfree">("connecting");
  const callStateRef = useRef<"connecting" | "listening" | "thinking" | "speaking">("connecting");
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const videoTimerRef = useRef<number | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecInstance | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const turnsRef = useRef<VoiceTranscriptTurn[]>([]);
  const currentUserBufRef = useRef("");
  const currentAiBufRef = useRef("");
  const turnToolExecutedRef = useRef(false);
  const callActiveRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
    if (muted) audioEnergyRef.current = 0;
  }, [muted]);

  useEffect(() => {
    liveStreamRef.current = liveStream;
    if (pipVideoRef.current) {
      pipVideoRef.current.srcObject = liveStream;
      if (liveStream) {
        pipVideoRef.current.play().catch(() => {});
      }
    }
  }, [liveStream, open]);

  useEffect(() => {
    engineModeRef.current = engineMode;
  }, [engineMode]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  // Live call duration timer
  useEffect(() => {
    if (!open) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  // 60fps Audio Analyser + Equalizer bar loop (zero React state updates)
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let phase = 0;
    const freqBuffer = new Uint8Array(64);

    const tick = () => {
      phase += 0.09;
      const isMuted = mutedRef.current;
      const st = callStateRef.current;

      const activeAnalyser =
        activeSourcesRef.current.size > 0
          ? outputAnalyserRef.current
          : !isMuted
            ? inputAnalyserRef.current
            : null;

      if (activeAnalyser) {
        activeAnalyser.getByteFrequencyData(freqBuffer);
        frequencyBinsRef.current = freqBuffer;
        let sum = 0;
        const binCount = 32;
        for (let i = 0; i < binCount; i++) sum += freqBuffer[i];
        const normalized = Math.min(1, (sum / (binCount * 255)) * 2.15);
        audioEnergyRef.current = normalized;
      } else if (st === "speaking" || st === "thinking") {
        // Gentle organic cadence for handsfree speechSynthesis fallback / thinking state
        frequencyBinsRef.current = null;
        const synthetic =
          st === "speaking"
            ? 0.36 + Math.abs(Math.sin(phase * 1.45)) * 0.42
            : 0.14 + Math.abs(Math.sin(phase * 0.7)) * 0.12;
        audioEnergyRef.current = synthetic;
      } else {
        frequencyBinsRef.current = null;
        audioEnergyRef.current *= 0.88;
      }

      const energy = audioEnergyRef.current;
      if (voicePortraitRef.current) {
        const speakBoost = isMuted ? 0 : energy * 0.085;
        const breathe = Math.sin(phase * 0.55) * 0.015;
        const scale = 1 + speakBoost + breathe;
        const glow = isMuted ? 10 : Math.round(28 + energy * 46);
        voicePortraitRef.current.style.transform = `scale(${scale.toFixed(3)})`;
        voicePortraitRef.current.style.boxShadow =
          st === "speaking"
            ? `0 0 ${glow}px rgba(67,97,238,0.72), 0 0 ${Math.round(glow * 1.7)}px rgba(99,102,241,0.34)`
            : st === "thinking"
              ? `0 0 ${glow}px rgba(59,130,246,0.58)`
              : `0 0 ${glow}px rgba(59,130,246,0.36)`;
      }
      for (let i = 0; i < EQ_BAR_COUNT; i++) {
        const el = eqBarRefs.current[i];
        if (!el) continue;
        const centerDist = Math.abs(i - (EQ_BAR_COUNT - 1) / 2) / ((EQ_BAR_COUNT - 1) / 2);
        const envelope = 1 - centerDist * 0.62;
        const binVal = activeAnalyser ? freqBuffer[Math.min(i * 2, freqBuffer.length - 1)] / 255 : 0;
        const wave = 0.5 + 0.5 * Math.sin(phase * 1.8 + i * 0.58);
        const scale = isMuted
          ? 0.16
          : Math.max(
              0.16,
              Math.min(1, (0.14 + (binVal * 0.78 + energy * wave * 0.68) * envelope)),
            );
        el.style.transform = `scaleY(${scale.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

  const stopQueuedAudio = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    if (typeof speechSynthesis !== "undefined") {
      speechSynthesis.cancel();
    }
  }, []);

  const cleanupAll = useCallback(() => {
    callActiveRef.current = false;
    audioEnergyRef.current = 0;
    frequencyBinsRef.current = null;
    if (videoTimerRef.current !== null) {
      window.clearInterval(videoTimerRef.current);
      videoTimerRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }

    stopQueuedAudio();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }

    inputAnalyserRef.current = null;
    outputAnalyserRef.current = null;

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
  }, [stopQueuedAudio]);

  const flushPendingBuffers = useCallback(() => {
    const u = currentUserBufRef.current.trim();
    const a = currentAiBufRef.current.trim();
    if (u) {
      turnsRef.current.push({ role: "user", content: u });
      currentUserBufRef.current = "";
    }
    if (a) {
      turnsRef.current.push({ role: "assistant", content: a });
      currentAiBufRef.current = "";
    }
  }, []);

  const executeQuickActionObject = useCallback(
    async (matched: QuickActionResult) => {
      const shortName = getShortAppName(matched);
      const basePayload: QuickActionPayload = {
        id: matched.id,
        label: matched.label,
        action: matched.action,
        type: matched.type,
        helperId: matched.helperId,
        url: matched.url,
        appScheme: matched.appScheme,
        appSchemeLabel: matched.appSchemeLabel,
        tab: matched.tab,
        searchQuery: matched.searchQuery,
        browserId: matched.browserId,
        systemAction: matched.systemAction,
        launchedViaHelper: false,
      };
      setQuickAction(basePayload);

      let launchedViaHelper = false;
      let status = "offline";
      let needsUpdate = false;

      if (autoOpenEnabled && (matched.helperId || matched.systemAction || matched.action === "uninstall")) {
        const dedupeKey = `${matched.action}:${matched.helperId || matched.systemAction || ""}:${matched.searchQuery || ""}:${Math.floor(Date.now() / 3500)}`;
        if (lastHelperKeyRef.current !== dedupeKey) {
          lastHelperKeyRef.current = dedupeKey;
          const res = await executeLocalHelperAction({
            appId: matched.helperId,
            action: matched.action,
            url: matched.url,
            browser: matched.browserId,
            query: matched.searchQuery,
            systemAction: matched.systemAction,
          });
          status = res.status;
          launchedViaHelper = res.ok;
          needsUpdate = res.status === "needs_update";
          onHelperStatusChange?.(res.status !== "offline");

          const browserLabels: Record<string, string> = {
            chrome: "Chrome",
            firefox: "Firefox",
            edge: "Edge",
            brave: "Brave",
            opera: "Opera",
            vivaldi: "Vivaldi",
          };
          const chosenBrowserName =
            matched.browserId && browserLabels[matched.browserId] ? browserLabels[matched.browserId] : "";

          const statusBadge =
            res.status === "closed"
              ? `Closed ${shortName} on your PC`
              : res.status === "uninstall_opened"
                ? "Opened uninstall apps settings safely"
                : res.status === "system_done"
                  ? `Executed "${matched.label}"`
                  : res.status === "desktop"
                    ? matched.action === "search"
                      ? chosenBrowserName
                        ? `Opened search directly in ${chosenBrowserName}`
                        : "Opened search directly on your PC"
                      : "Opened directly on your PC"
                    : res.status === "web"
                      ? matched.action === "search"
                        ? chosenBrowserName
                          ? "Opened search in your default browser"
                          : "Opened search in browser"
                        : "Opened web version automatically"
                      : res.status === "needs_update"
                        ? "Update PC Helper to v4"
                        : res.status === "error" || res.status === "forbidden"
                          ? "Update PC Helper to v4"
                          : undefined;

          if (callActiveRef.current) {
            setQuickAction((prev) =>
              prev && prev.id === matched.id
                ? { ...prev, launchedViaHelper, statusBadge }
                : prev,
            );
          }
        }
      }

      return { matched, launchedViaHelper, shortName, status, needsUpdate };
    },
    [autoOpenEnabled, onHelperStatusChange],
  );

  const triggerQuickActionFromText = useCallback(
    async (text: string, allowBare = true) => {
      const matched = matchQuickCommand(text, { allowBareAppName: allowBare });
      if (!matched) {
        return { matched: null, launchedViaHelper: false, shortName: "", status: "none", needsUpdate: false };
      }
      return executeQuickActionObject(matched);
    },
    [executeQuickActionObject],
  );

  const executeVoiceToolCall = useCallback(
    async (
      name: string,
      args: Record<string, unknown>,
    ): Promise<Record<string, unknown>> => {
      if (name === "open_app_or_site") {
        const target = typeof args.target === "string" ? args.target.trim() : "";
        if (!target) return { ok: false, message: "No target provided." };
        const res = await triggerQuickActionFromText(`افتح ${target}`, true);
        if (!res.matched) {
          return { ok: false, message: `Could not identify app or site: ${target}` };
        }
        return {
          ok: true,
          app: res.shortName,
          type: res.matched.type,
          launched: res.launchedViaHelper,
          status: res.status,
          hasButton: true,
        };
      }

      if (name === "close_app") {
        const target = typeof args.target === "string" ? args.target.trim() : "";
        if (!target) return { ok: false, message: "No app specified to close." };
        const res = await triggerQuickActionFromText(`اغلق ${target}`, false);
        if (!res.matched || res.matched.action !== "close") {
          return { ok: false, message: `App not supported or unrecognized: ${target}` };
        }
        return {
          ok: res.launchedViaHelper,
          app: res.shortName,
          status: res.status,
          needsUpdate: res.needsUpdate,
          hasButton: true,
        };
      }

      if (name === "uninstall_app") {
        const target = typeof args.target === "string" ? args.target.trim() : "";
        const res = await triggerQuickActionFromText(target ? `ازل تطبيق ${target}` : "ازل هذا التطبيق", false);
        if (!res.matched) {
          return { ok: false, message: "Could not prepare uninstall screen." };
        }
        return {
          ok: res.launchedViaHelper,
          app: res.shortName,
          status: res.status,
          needsUpdate: res.needsUpdate,
          safeConfirmationRequired: true,
          hasButton: true,
        };
      }

      if (name === "open_and_search") {
        const query = typeof args.query === "string" ? args.query.trim() : "";
        if (!query) return { ok: false, message: "No search query provided." };
        const browserRaw = typeof args.browser === "string" ? args.browser.trim().toLowerCase() : "";
        const browserAliases: Record<string, string> = {
          chrome: "chrome",
          "google chrome": "chrome",
          "كروم": "chrome",
          firefox: "firefox",
          fox: "firefox",
          mozilla: "firefox",
          "فايرفوكس": "firefox",
          "فوكس": "firefox",
          edge: "edge",
          msedge: "edge",
          "microsoft edge": "edge",
          "إيدج": "edge",
          "ايدج": "edge",
          brave: "brave",
          "بريف": "brave",
          opera: "opera",
          "أوبرا": "opera",
          "اوبرا": "opera",
          vivaldi: "vivaldi",
          "فيفالدي": "vivaldi",
        };
        const browser = browserAliases[browserRaw] ?? "default";
        const engineRaw = typeof args.engine === "string" ? args.engine.trim().toLowerCase() : "";
        const allowedEngines = ["google", "youtube", "maps", "wikipedia", "github", "tiktok"];
        const engine = allowedEngines.includes(engineRaw) ? engineRaw : undefined;

        const dest = buildSearchDestination(query, engine);
        const browserNames: Record<string, string> = {
          chrome: "Chrome",
          firefox: "Firefox",
          edge: "Edge",
          brave: "Brave",
          opera: "Opera",
          vivaldi: "Vivaldi",
        };
        const browserSuffix = browser !== "default" ? ` via ${browserNames[browser] || browser}` : "";
        const cmd: QuickActionResult = {
          id: `search_${dest.engine}_${browser}`,
          action: "search",
          helperId: browser,
          browserId: browser,
          searchQuery: query,
          searchEngine: dest.engine,
          label: `${dest.label}${browserSuffix}`,
          reply: `Sure, searching for "${query}"${browserSuffix} now.`,
          type: "url",
          url: dest.url,
        };
        const res = await executeQuickActionObject(cmd);
        return {
          ok: true,
          query,
          engine: dest.engine,
          browser,
          browserName: browserNames[browser] ?? "default browser",
          usedFallbackBrowser: browser !== "default" && res.status === "web",
          url: dest.url,
          launched: res.launchedViaHelper,
          status: res.status,
          hasButton: true,
        };
      }

      if (name === "system_action") {
        const actionRaw = typeof args.action === "string" ? args.action.trim().toLowerCase() : "";
        const sysLabels: Record<SystemActionId, string> = {
          volume_up: "Volume up",
          volume_down: "Volume down",
          volume_mute: "Mute / unmute audio",
          media_play_pause: "Play / pause media",
          media_next: "Next track",
          media_prev: "Previous track",
          lock_screen: "Lock screen",
          screenshot: "Take screenshot",
          task_manager: "Open Task Manager",
          open_downloads: "Open Downloads folder",
          open_documents: "Open Documents folder",
          open_desktop: "Open Desktop folder",
          open_uninstall_settings: "Open Uninstall Apps settings",
          empty_recycle_bin: "Empty Recycle Bin",
        };
        if (!(actionRaw in sysLabels)) {
          return { ok: false, message: `Unsupported system action: ${actionRaw}` };
        }
        const sysId = actionRaw as SystemActionId;
        const cmd: QuickActionResult = {
          id: `sys_${sysId}`,
          action: "system",
          systemAction: sysId,
          helperId: sysId,
          label: sysLabels[sysId],
          reply: `Executed ${sysLabels[sysId]}.`,
          type: "desktop_only",
          tab: "desktop",
        };
        const res = await executeQuickActionObject(cmd);
        return {
          ok: res.launchedViaHelper,
          action: sysId,
          label: sysLabels[sysId],
          status: res.status,
          needsUpdate: res.needsUpdate,
          hasButton: true,
        };
      }

      if (name === "create_game") {
        const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
        const creator = onCreateGameRef.current;
        if (!prompt || !creator) {
          return { ok: false, message: "Game builder unavailable." };
        }
        setVoiceTask({ status: "running", kind: "game", label: "Building your game now..." });
        const game = await creator(prompt);
        if (!game) {
          setVoiceTask({ status: "error", kind: "game", label: "Couldn't create the game right now" });
          return { ok: false, message: "Failed to generate game." };
        }
        setVoiceTask({
          status: "done",
          kind: "game",
          label: `Your game "${game.title}" is ready`,
          game,
        });
        return { ok: true, title: game.title, savedToArcade: true };
      }

      if (name === "generate_image") {
        const rawPrompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
        const styleRaw = typeof args.style === "string" ? args.style.trim() : "realistic";
        const allowedStyles: ImageStyleId[] = [
          "realistic",
          "cartoon",
          "pixel",
          "minimal",
          "neon",
          "watercolor",
        ];
        const style: ImageStyleId = allowedStyles.includes(styleRaw as ImageStyleId)
          ? (styleRaw as ImageStyleId)
          : "realistic";
        const creator = onCreateImageRef.current;
        if (!rawPrompt || !creator) {
          return { ok: false, message: "Image generator unavailable." };
        }
        const cleanPrompt = cleanImagePrompt(rawPrompt);
        setVoiceTask({ status: "running", kind: "image", label: "Generating your image now..." });
        const img = await creator(cleanPrompt, style);
        if (!img) {
          setVoiceTask({ status: "error", kind: "image", label: "Couldn't generate the image right now" });
          return { ok: false, message: "Failed to generate image." };
        }
        setVoiceTask({
          status: "done",
          kind: "image",
          label: `Your image "${img.title}" is ready`,
          image: img,
        });
        return { ok: true, title: img.title, savedToGallery: true };
      }

      if (name === "navigate_tab") {
        const tabRaw = typeof args.tab === "string" ? args.tab.trim().toLowerCase() : "";
        const validTabs: Record<string, { tab: AppTab; label: string }> = {
          chat: { tab: "chat", label: "Chat" },
          arcade: { tab: "arcade", label: "Games & Art" },
          games: { tab: "arcade", label: "Games & Art" },
          vision: { tab: "vision", label: "Live Vision" },
          memory: { tab: "memory", label: "Memory" },
          desktop: { tab: "desktop", label: "PC Helper" },
        };
        const hit = validTabs[tabRaw];
        if (!hit || !onNavigateTabRef.current) {
          return { ok: false, message: "Unknown tab." };
        }
        onNavigateTabRef.current(hit.tab);
        setVoiceTask({ status: "done", kind: "tab", label: `Opened ${hit.label}` });
        return { ok: true, tab: hit.tab, label: hit.label };
      }

      if (name === "create_new_chat") {
        onCreateNewChatRef.current?.();
        setVoiceTask({ status: "done", kind: "chat", label: "Started a new chat" });
        return { ok: true };
      }

      return { ok: false, message: `Unknown tool: ${name}` };
    },
    [executeQuickActionObject, triggerQuickActionFromText],
  );

  // Automatic hands-free continuous fallback (SpeechRecognition -> ultra-fast gemini-3.5-flash-lite -> SpeechSynthesis)
  const startHandsFreeLoop = useCallback(() => {
    if (!callActiveRef.current) return;
    setEngineMode("handsfree");
    engineModeRef.current = "handsfree";

    const win = window as unknown as Record<string, unknown>;
    const SpeechRecCtor = (win.SpeechRecognition || win.webkitSpeechRecognition) as
      | (new () => SpeechRecInstance)
      | undefined;

    if (!SpeechRecCtor) {
      setErrorNote("Automatic speech recognition is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    const listenOnce = () => {
      if (!callActiveRef.current || engineModeRef.current !== "handsfree") return;
      if (mutedRef.current) {
        setCallState("listening");
        setTimeout(listenOnce, 500);
        return;
      }

      try {
        const rec = new SpeechRecCtor();
        rec.lang = "en-US";
        rec.interimResults = true;
        rec.continuous = false;
        let finalTranscript = "";

        rec.onresult = (event) => {
          let txt = "";
          for (let i = 0; i < event.results.length; i++) {
            txt += event.results[i]?.[0]?.transcript ?? "";
          }
          finalTranscript = txt.trim();
          if (finalTranscript) {
            setUserSubtitle(finalTranscript);
            audioEnergyRef.current = 0.58;
          }
        };

        rec.onerror = (e) => {
          if (e.error === "not-allowed") {
            setErrorNote("Please allow microphone access to continue talking.");
          }
        };

        rec.onend = () => {
          if (!callActiveRef.current || engineModeRef.current !== "handsfree") return;
          if (!finalTranscript) {
            setTimeout(listenOnce, 180);
            return;
          }

          void (async () => {
            const speakAndResume = (text: string) => {
              turnsRef.current.push({ role: "user", content: finalTranscript });
              turnsRef.current.push({ role: "assistant", content: text });
              setAiSubtitle(text);
              setCallState("speaking");
              if (typeof speechSynthesis !== "undefined") {
                speechSynthesis.cancel();
                const utter = new SpeechSynthesisUtterance(text);
                utter.lang = "en-US";
                utter.rate = 1.07;
                utter.onend = () => {
                  if (callActiveRef.current && engineModeRef.current === "handsfree") {
                    setCallState("listening");
                    listenOnce();
                  }
                };
                utter.onerror = () => {
                  if (callActiveRef.current && engineModeRef.current === "handsfree") {
                    setCallState("listening");
                    listenOnce();
                  }
                };
                speechSynthesis.speak(utter);
              } else {
                setCallState("listening");
                setTimeout(listenOnce, 300);
              }
            };

            const actionRes = await triggerQuickActionFromText(finalTranscript, true);
            if (actionRes.matched) {
              const fastReply = actionRes.launchedViaHelper
                ? `Done — ${actionRes.shortName} is open.`
                : actionRes.matched.type === "desktop_only"
                  ? `PC Helper is offline right now. Download the auto-launcher once to open ${actionRes.shortName} instantly.`
                  : `Here is the button to open ${actionRes.shortName}.`;
              speakAndResume(fastReply);
              return;
            }

            // Hands-free voice task execution (games, images, tabs)
            const creative = detectCreativeIntent(finalTranscript);
            if (creative === "game" && onCreateGameRef.current) {
              setCallState("thinking");
              const res = await executeVoiceToolCall("create_game", { prompt: finalTranscript });
              speakAndResume(
                res.ok
                  ? `Your game ${String(res.title || "")} is ready and saved to the gallery. Tap Play now.`
                  : "I couldn't build the game right now. Please try again in a moment.",
              );
              return;
            }
            if (creative === "image" && onCreateImageRef.current) {
              setCallState("thinking");
              const res = await executeVoiceToolCall("generate_image", {
                prompt: finalTranscript,
                style: "realistic",
              });
              speakAndResume(
                res.ok
                  ? "Your image is ready and saved to the gallery."
                  : "I couldn't generate the image right now. Please try again in a moment.",
              );
              return;
            }
            if (/(معرض|الالعاب|الألعاب|arcade|gallery|games)/i.test(finalTranscript) && /(افتح|روح|اذهب|open|go to|show)/i.test(finalTranscript)) {
              await executeVoiceToolCall("navigate_tab", { tab: "arcade" });
              speakAndResume("Opened the Games & Art gallery.");
              return;
            }

            await askHandsFree(finalTranscript);
          })();
        };

        recognitionRef.current = rec;
        setCallState("listening");
        rec.start();
      } catch {
        setTimeout(listenOnce, 400);
      }
    };

    const askHandsFree = async (promptText: string) => {
      setCallState("thinking");
      turnsRef.current.push({ role: "user", content: promptText });

      let attachedImage: { data: string; mimeType: string } | null = null;
      if (liveStreamRef.current && captureVideoRef.current && captureVideoRef.current.videoWidth > 0) {
        const frame = captureFrameFromVideo(captureVideoRef.current, "screen", 768, 0.65);
        if (frame) attachedImage = { data: frame.base64, mimeType: frame.mimeType };
      }

      const controller = new AbortController();
      abortRef.current = controller;
      let reply = "";

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            message: promptText,
            history: turnsRef.current.slice(-8),
            memorySummary: memoryContext,
            customPersona: settings.customPersona,
            globalFacts: settings.globalFacts,
            image: attachedImage,
            reasoningDepth: "fast",
            voiceReplyMode: true,
            pcHelperConnected,
          }),
        });

        if (!res.ok || !res.body) throw new Error("fetch failed");
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const parts = buf.split("\n\n");
          buf = parts.pop() ?? "";
          for (const chunk of parts) {
            let evt = "message";
            let data = "";
            for (const line of chunk.split("\n")) {
              if (line.startsWith("event:")) evt = line.slice(6).trim();
              else if (line.startsWith("data:")) data += line.slice(5).trim();
            }
            if (evt === "delta" && data) {
              try {
                const parsed = JSON.parse(data) as { text?: string };
                if (parsed.text) {
                  reply += parsed.text;
                  setAiSubtitle(reply);
                }
              } catch {
                // Ignore
              }
            }
          }
        }
      } catch {
        reply = "";
      }

      if (!callActiveRef.current) return;
      const cleanReply = reply.replace(/[#*`]/g, "").trim();
      if (!cleanReply) {
        setCallState("listening");
        setTimeout(listenOnce, 250);
        return;
      }

      turnsRef.current.push({ role: "assistant", content: cleanReply });
      setAiSubtitle(cleanReply);
      setCallState("speaking");

      if (typeof speechSynthesis !== "undefined") {
        speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cleanReply);
        utter.lang = "en-US";
        utter.rate = 1.06;
        utter.onend = () => {
          if (callActiveRef.current && engineModeRef.current === "handsfree") {
            setCallState("listening");
            listenOnce();
          }
        };
        utter.onerror = () => {
          if (callActiveRef.current && engineModeRef.current === "handsfree") {
            setCallState("listening");
            listenOnce();
          }
        };
        speechSynthesis.speak(utter);
      } else {
        setCallState("listening");
        setTimeout(listenOnce, 300);
      }
    };

    const trimmedInit = initialUserCommand.trim();
    if (trimmedInit) {
      setUserSubtitle(trimmedInit);
      void triggerQuickActionFromText(trimmedInit, true);
      void askHandsFree(trimmedInit);
    } else if (wakeTriggered) {
      setAiSubtitle(DEFAULT_WAKE_GREETING);
      turnsRef.current.push({ role: "assistant", content: DEFAULT_WAKE_GREETING });
      setCallState("speaking");
      if (typeof speechSynthesis !== "undefined") {
        speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(DEFAULT_WAKE_GREETING);
        utter.lang = "en-US";
        utter.rate = 1.04;
        utter.onend = () => {
          if (callActiveRef.current && engineModeRef.current === "handsfree") {
            listenOnce();
          }
        };
        utter.onerror = () => {
          if (callActiveRef.current && engineModeRef.current === "handsfree") {
            listenOnce();
          }
        };
        speechSynthesis.speak(utter);
      } else {
        listenOnce();
      }
    } else {
      listenOnce();
    }
  }, [captureVideoRef, initialUserCommand, memoryContext, settings.customPersona, settings.globalFacts, triggerQuickActionFromText, wakeTriggered]);

  // Gapless 24kHz PCM playback routed through live AnalyserNode
  const schedulePcmPlayback = useCallback((base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;

    if (outCtx.state === "suspended") {
      outCtx.resume().catch(() => {});
    }

    const float32 = base64Pcm16ToFloat32(base64Audio);
    if (float32.length === 0) return;

    setCallState("speaking");

    const buffer = outCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const src = outCtx.createBufferSource();
    src.buffer = buffer;

    if (outputAnalyserRef.current) {
      src.connect(outputAnalyserRef.current);
      outputAnalyserRef.current.connect(outCtx.destination);
    } else {
      src.connect(outCtx.destination);
    }

    const now = outCtx.currentTime;
    const startAt = Math.max(now, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.add(src);

    src.onended = () => {
      activeSourcesRef.current.delete(src);
      if (activeSourcesRef.current.size === 0 && callActiveRef.current) {
        setCallState("listening");
      }
    };
  }, []);

  // Main live voice session launcher
  useEffect(() => {
    if (!open) return;
    mountedRef.current = true;
    callActiveRef.current = true;
    turnsRef.current = [];
    currentUserBufRef.current = "";
    currentAiBufRef.current = "";
    setUserSubtitle("");
    setAiSubtitle("");
    setQuickAction(null);
    setVoiceTask(null);
    lastHelperKeyRef.current = "";
    setErrorNote("");
    setMuted(false);
    setEngineMode("connecting");
    setCallState("connecting");

    let fallbackTriggered = false;
    const switchToHandsFree = () => {
      if (fallbackTriggered || !callActiveRef.current) return;
      fallbackTriggered = true;
      cleanupAll();
      callActiveRef.current = true;
      startHandsFreeLoop();
    };

    const startLive = async () => {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (!callActiveRef.current) {
          micStream.getTracks().forEach((t) => t.stop());
          return;
        }
        micStreamRef.current = micStream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const inputCtx = new AudioCtx({ sampleRate: 16000 });
        const outputCtx = new AudioCtx({ sampleRate: 24000 });
        const inputAnalyser = inputCtx.createAnalyser();
        inputAnalyser.fftSize = 128;
        inputAnalyser.smoothingTimeConstant = 0.72;
        const outputAnalyser = outputCtx.createAnalyser();
        outputAnalyser.fftSize = 128;
        outputAnalyser.smoothingTimeConstant = 0.68;

        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        inputAnalyserRef.current = inputAnalyser;
        outputAnalyserRef.current = outputAnalyser;
        nextStartTimeRef.current = outputCtx.currentTime;

        const helperNow = await checkLocalHelperStatus();
        onHelperStatusChange?.(helperNow);

        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(
          `${protocol}//${window.location.host}/live?voice=${encodeURIComponent(settings.voiceName || "Zephyr")}&helper=${helperNow ? "1" : "0"}`,
        );
        wsRef.current = ws;

        const connectTimeout = window.setTimeout(() => {
          if (engineModeRef.current === "connecting") {
            switchToHandsFree();
          }
        }, 5500);

        ws.onopen = () => {
          const contextCombined = [
            settings.customPersona ? `Custom instructions: ${settings.customPersona}` : "",
            settings.globalFacts ? `About the user: ${settings.globalFacts}` : "",
            memoryContext ? `Previous summary: ${memoryContext}` : "",
          ]
            .filter(Boolean)
            .join("\n");

          ws.send(JSON.stringify({ type: "init", context: contextCombined }));
        };

        ws.onmessage = (event) => {
          if (!callActiveRef.current) return;
          let msg: Record<string, unknown> = {};
          try {
            msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          } catch {
            return;
          }

          if (msg.type === "ready") {
            window.clearTimeout(connectTimeout);
            setEngineMode("live");
            engineModeRef.current = "live";
            setCallState("listening");

            const source = inputCtx.createMediaStreamSource(micStream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            source.connect(inputAnalyser);
            inputAnalyser.connect(processor);
            processor.connect(inputCtx.destination);

            processor.onaudioprocess = (e) => {
              if (!callActiveRef.current || mutedRef.current) return;
              if (ws.readyState !== WebSocket.OPEN) return;
              const channel = e.inputBuffer.getChannelData(0);
              const base64 = float32ToPcm16Base64(channel);
              ws.send(JSON.stringify({ type: "audio", audio: base64 }));
            };

            videoTimerRef.current = window.setInterval(() => {
              if (!callActiveRef.current || ws.readyState !== WebSocket.OPEN) return;
              const vid = captureVideoRef.current;
              if (liveStreamRef.current && vid && vid.videoWidth > 0) {
                const frame = captureFrameFromVideo(vid, "screen", 768, 0.62);
                if (frame) {
                  ws.send(JSON.stringify({ type: "video", video: frame.base64 }));
                }
              }
            }, 1000);

            const trimmedInit = initialUserCommand.trim();
            if (trimmedInit) {
              setUserSubtitle(trimmedInit);
              void triggerQuickActionFromText(trimmedInit, true);
              setCallState("thinking");
              ws.send(JSON.stringify({ type: "text", text: trimmedInit }));
            } else if (wakeTriggered) {
              setCallState("thinking");
              ws.send(
                JSON.stringify({
                  type: "text",
                  text: `The user just woke you by saying "Hey SIA". Greet them immediately in your natural voice with this exact phrase and nothing else: ${DEFAULT_WAKE_GREETING}`,
                }),
              );
            }
          } else if (msg.type === "audio" && typeof msg.data === "string") {
            schedulePcmPlayback(msg.data);
          } else if (msg.type === "input_transcript" && typeof msg.text === "string") {
            currentUserBufRef.current += msg.text;
            const latestUser = currentUserBufRef.current.trim();
            setUserSubtitle(latestUser);
          } else if (msg.type === "output_transcript" && typeof msg.text === "string") {
            currentAiBufRef.current += msg.text;
            setAiSubtitle(currentAiBufRef.current.trim());
          } else if (msg.type === "tool_call" && Array.isArray(msg.calls)) {
            turnToolExecutedRef.current = true;
            const calls = msg.calls as Array<{
              id?: string;
              name?: string;
              args?: Record<string, unknown>;
            }>;
            setCallState("thinking");
            void (async () => {
              const responses = await Promise.all(
                calls.map(async (c) => ({
                  id: c.id,
                  name: c.name || "",
                  response: await executeVoiceToolCall(c.name || "", c.args ?? {}),
                })),
              );
              if (ws.readyState === WebSocket.OPEN && callActiveRef.current) {
                ws.send(JSON.stringify({ type: "tool_response", responses }));
              }
            })();
          } else if (msg.type === "interrupted") {
            stopQueuedAudio();
            flushPendingBuffers();
            turnToolExecutedRef.current = false;
            setCallState("listening");
          } else if (msg.type === "turn_complete") {
            const finalUserText = currentUserBufRef.current.trim();
            const ranTool = turnToolExecutedRef.current;
            turnToolExecutedRef.current = false;
            if (finalUserText && !ranTool) {
              void triggerQuickActionFromText(finalUserText, false);
            }
            flushPendingBuffers();
          } else if (msg.type === "error") {
            window.clearTimeout(connectTimeout);
            if (msg.fallback) {
              switchToHandsFree();
            } else {
              setErrorNote(String(msg.message ?? "An error occurred during the voice call."));
            }
          }
        };

        ws.onerror = () => {
          window.clearTimeout(connectTimeout);
          switchToHandsFree();
        };

        ws.onclose = () => {
          window.clearTimeout(connectTimeout);
          if (callActiveRef.current && engineModeRef.current === "connecting") {
            switchToHandsFree();
          }
        };
      } catch {
        setErrorNote("Please allow microphone access to start the voice call.");
        switchToHandsFree();
      }
    };

    void startLive();

    return () => {
      mountedRef.current = false;
      flushPendingBuffers();
      cleanupAll();
    };
    // Reconnect only when modal opens/closes or voice changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, settings.voiceName]);

  if (!open) return null;

  const handleEndCall = () => {
    flushPendingBuffers();
    const collected = [...turnsRef.current];
    cleanupAll();
    onClose(collected);
  };

  const voiceMood: PersonaMood = errorNote
    ? "error"
    : voiceTask?.status === "error"
      ? "error"
      : voiceTask?.status === "running"
        ? "working"
        : voiceTask?.status === "done"
          ? "celebrating"
          : callState === "speaking"
            ? "speaking"
            : callState === "thinking"
              ? "thinking"
              : callState === "connecting"
                ? "waiting"
                : muted
                  ? "idle"
                  : userSubtitle
                    ? "understanding"
                    : "waiting";

  const orbState: VoiceOrbState = muted ? "muted" : callState;

  const stateLabel =
    callState === "connecting"
      ? "Connecting voice..."
      : muted
        ? "Microphone muted"
        : errorNote
          ? "Something went wrong"
          : voiceTask?.status === "running"
            ? "Working on your request"
            : callState === "speaking"
              ? "SIA is speaking"
              : callState === "thinking"
                ? "Thinking..."
                : "Listening";

  const auroraColors =
    orbState === "speaking"
      ? { a: "bg-blue-600/24", b: "bg-indigo-600/20" }
      : orbState === "thinking"
        ? { a: "bg-indigo-600/22", b: "bg-blue-500/18" }
        : orbState === "muted"
          ? { a: "bg-slate-600/10", b: "bg-zinc-700/10" }
          : { a: "bg-blue-600/16", b: "bg-indigo-500/12" };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live voice call with SIA"
      className="fixed inset-0 z-50 flex h-[100dvh] flex-col justify-between overflow-hidden bg-black text-white"
    >
      {/* Atmospheric Layered Ambient Aurora Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className={`sia-aurora-1 absolute -top-24 left-1/2 h-[540px] w-[540px] -translate-x-1/2 rounded-full blur-[120px] transition-colors duration-700 ${auroraColors.a}`}
        />
        <div
          className={`sia-aurora-2 absolute bottom-[-120px] left-1/2 h-[460px] w-[640px] -translate-x-1/2 rounded-full blur-[130px] transition-colors duration-700 ${auroraColors.b}`}
        />
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.9) 1px, transparent 0)",
            backgroundSize: "34px 34px",
          }}
        />
      </div>

      {/* Minimal Floating Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))] sm:gap-4 sm:px-8 sm:py-5">
        <div className="flex items-center gap-3">
          <PersonaAvatar
            persona="voice"
            size="sm"
            mood="idle"
            className="ring-white/20"
          />
          <div className="flex items-center gap-2 text-sm">
            <span className="font-display font-bold tracking-tight text-white">SIA</span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span className="text-xs text-white/65 whitespace-nowrap">
              {PERSONA_MOODS[voiceMood].label}
            </span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span className="font-mono text-xs tabular-nums text-white/60">
              {formatDuration(elapsedSec)}
            </span>
          </div>
        </div>

        <select
          aria-label="Select voice"
          value={settings.voiceName}
          onChange={(e) => onUpdateSettings({ voiceName: e.target.value as VoiceName })}
          className="rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md transition-colors hover:bg-white/[0.12] focus:border-sky-400 focus:outline-none"
        >
          {VOICE_OPTIONS.map((v) => (
            <option key={v.id} value={v.id} className="bg-slate-900 text-white">
              {v.label}
            </option>
          ))}
        </select>
      </header>

      {/* Center Stage: Living Acoustic Fluid Orb + Reactive Equalizer + Floating Captions */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 text-center sm:px-6">
        <div className="relative flex items-center justify-center">
          {/* Subtle rotating orbital ring behind the official SIA motion video */}
          <div
            aria-hidden="true"
            className="sia-spin-slow pointer-events-none absolute h-[290px] w-[290px] rounded-full border border-dashed border-white/[0.1] sm:h-[340px] sm:w-[340px]"
          />
          {/* Live Audio-Reactive Official SIA Motion Orb Video */}
          <div
            ref={voicePortraitRef}
            className="relative flex items-center justify-center rounded-full transition-[filter] duration-300"
          >
            <SiaMotionOrb
              size="hero"
              active={!muted}
              paused={muted}
              playbackRate={
                orbState === "speaking"
                  ? 1.15
                  : orbState === "thinking"
                    ? 1.0
                    : orbState === "connecting"
                      ? 0.85
                      : 0.72
              }
              className="border border-white/15"
            />
          </div>
        </div>

        {/* Live 60fps Frequency Equalizer Ribbon */}
        <div
          aria-hidden="true"
          className="mt-6 flex h-9 items-center justify-center gap-1"
        >
          {Array.from({ length: EQ_BAR_COUNT }).map((_, i) => (
            <span
              key={i}
              ref={(el) => {
                eqBarRefs.current[i] = el;
              }}
              className={`h-7 w-[3px] origin-center rounded-full transition-colors duration-500 ${
                orbState === "speaking"
                  ? "bg-blue-400/95"
                  : orbState === "thinking"
                    ? "bg-indigo-300/90"
                    : orbState === "muted"
                      ? "bg-slate-600/50"
                      : "bg-white/75"
              }`}
              style={{ transform: "scaleY(0.18)" }}
            />
          ))}
        </div>

        {/* State Title */}
        <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {stateLabel}
        </h2>
        <p className="mt-1.5 max-w-sm text-xs text-white/55">
          {liveStream
            ? "SIA can see your screen now — ask aloud about what's on screen."
            : "Speak naturally, and interrupt SIA anytime."}
        </p>

        {errorNote && (
          <p className="mt-4 max-w-md rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200 backdrop-blur-md">
            {errorNote}
          </p>
        )}

        {/* Cinematic Floating Captions */}
        {showCaptions && (userSubtitle || aiSubtitle) && (
          <div className="mt-7 w-full max-w-2xl space-y-2.5 text-center">
            {userSubtitle && (
              <p
                key={`u-${userSubtitle.slice(-18)}`}
                className="sia-caption-in text-sm text-white/60"
              >
                <span className="mr-1.5 text-xs text-white/40">You:</span>
                {userSubtitle.length > 140 ? `…${userSubtitle.slice(-140)}` : userSubtitle}
              </p>
            )}
            {aiSubtitle && (
              <p
                key={`a-${aiSubtitle.slice(-18)}`}
                className="sia-caption-in text-base font-medium leading-relaxed text-white sm:text-lg"
              >
                {aiSubtitle.length > 220 ? `…${aiSubtitle.slice(-220)}` : aiSubtitle}
              </p>
            )}
          </div>
        )}

        {/* Live Voice-Executed Task Card (games, images, navigation) */}
        {voiceTask && (
          <div className="sia-caption-in mt-5 flex max-w-md flex-wrap items-center justify-center gap-3 rounded-2xl border border-white/15 bg-white/[0.08] px-4 py-3 text-left backdrop-blur-md">
            {voiceTask.status === "running" ? (
              <SiaMotionOrb size="sm" active playbackRate={1.1} />
            ) : (
              <PersonaAvatar
                persona={voiceTask.kind === "game" ? "mick" : voiceTask.kind === "image" ? "artist" : "voice"}
                size="sm"
                mood={voiceTask.status === "error" ? "error" : "celebrating"}
                showMoodBadge={voiceTask.status === "error"}
              />
            )}

            {voiceTask.image && (
              <img
                src={voiceTask.image.dataUrl}
                alt={voiceTask.image.title}
                referrerPolicy="no-referrer"
                className="h-14 w-14 shrink-0 rounded-xl border border-white/20 object-cover"
              />
            )}

            <span className="text-xs font-semibold text-white">{voiceTask.label}</span>

            {voiceTask.status === "done" && (voiceTask.game || voiceTask.image) && (
              <button
                type="button"
                onClick={() => {
                  onNavigateTabRef.current?.("arcade");
                  handleEndCall();
                }}
                className="rounded-full bg-emerald-500 px-3.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
              >
                {voiceTask.game ? "Play now" : "View in gallery"}
              </button>
            )}
          </div>
        )}

        {/* Safe One-Tap Quick Action Link when the user asks to open a site or PC app */}
        {quickAction && (
          <div className="sia-caption-in mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {quickAction.launchedViaHelper && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-100 backdrop-blur-md">
                <Check className="h-3.5 w-3.5" />
                <span>{quickAction.statusBadge || "Executed directly on your PC"}</span>
              </span>
            )}
            {!quickAction.launchedViaHelper && quickAction.statusBadge && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-100 backdrop-blur-md">
                <span>{quickAction.statusBadge}</span>
              </span>
            )}

            {quickAction.type === "url" && quickAction.url && (
              <a
                href={quickAction.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-blue-400/50 bg-blue-600/85 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-950/40 backdrop-blur-md transition-colors hover:bg-blue-500"
              >
                <span>{quickAction.label}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            {quickAction.appScheme && quickAction.appSchemeLabel && (
              <a
                href={quickAction.appScheme}
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                <Laptop className="h-3.5 w-3.5" />
                <span>{quickAction.appSchemeLabel}</span>
              </a>
            )}

            {quickAction.type === "desktop_only" && !quickAction.launchedViaHelper && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {onDownloadHelperBundle && (
                  <button
                    type="button"
                    onClick={onDownloadHelperBundle}
                    className="inline-flex items-center gap-2 rounded-full bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-violet-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download auto-launcher</span>
                  </button>
                )}
                {onOpenDesktopTab && (
                  <button
                    type="button"
                    onClick={() => {
                      handleEndCall();
                      onOpenDesktopTab();
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
                  >
                    <Laptop className="h-3.5 w-3.5" />
                    <span>Set up PC Helper</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Picture-in-Picture Live Screen Preview when sharing screen */}
      {liveStream && (
        <div className="fixed bottom-28 right-5 z-20 hidden overflow-hidden rounded-2xl border border-white/15 bg-black/70 shadow-2xl backdrop-blur-md sm:block">
          <video
            ref={pipVideoRef}
            autoPlay
            playsInline
            muted
            className="h-28 w-44 object-cover"
          />
          <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-white/80">
            <span>Your live screen</span>
            <button
              type="button"
              onClick={onStopScreenShare}
              className="text-sky-300 hover:text-sky-200"
            >
              Stop
            </button>
          </div>
        </div>
      )}

      {/* Sleek Floating Glass Control Dock */}
      <footer className="relative z-10 flex items-center justify-center px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 sm:px-5 sm:pb-8 sm:pt-3">
        <div className="flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] p-1.5 shadow-2xl backdrop-blur-xl sm:gap-3 sm:p-2">
          <button
            type="button"
            onClick={() => setMuted((v) => !v)}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition-all duration-150 sm:h-13 sm:w-13 ${
              muted
                ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                : "bg-white/[0.08] text-white hover:bg-white/[0.16]"
            }`}
            aria-label={muted ? "Unmute microphone" : "Mute microphone"}
            title={muted ? "Unmute" : "Mute microphone"}
          >
            {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              if (liveStream) onStopScreenShare();
              else void onRequestScreenShare();
            }}
            className={`inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap sm:h-13 sm:gap-2 sm:px-5 ${
              liveStream
                ? "bg-sky-500 text-slate-950 hover:bg-sky-400"
                : "bg-white/[0.08] text-white/90 hover:bg-white/[0.16]"
            }`}
          >
            {liveStream ? <MonitorOff className="h-4.5 w-4.5" /> : <Monitor className="h-4.5 w-4.5" />}
            <span>{liveStream ? "Stop" : "Screen"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            className={`inline-flex h-13 w-13 items-center justify-center rounded-full transition-all duration-150 ${
              showCaptions
                ? "bg-white/[0.12] text-white hover:bg-white/[0.2]"
                : "bg-white/[0.05] text-white/45 hover:bg-white/[0.12] hover:text-white/80"
            }`}
            aria-label={showCaptions ? "Hide live captions" : "Show live captions"}
            title={showCaptions ? "Hide captions" : "Show captions"}
          >
            {showCaptions ? <Captions className="h-5 w-5" /> : <CaptionsOff className="h-5 w-5" />}
          </button>

          {callState === "speaking" && (
            <button
              type="button"
              onClick={() => {
                stopQueuedAudio();
                setCallState("listening");
              }}
              className="inline-flex h-13 w-13 items-center justify-center rounded-full bg-white/[0.12] text-white transition-all duration-150 hover:bg-white/[0.22]"
              aria-label="Interrupt"
              title="Interrupt"
            >
              <VolumeX className="h-5 w-5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleEndCall}
            className="inline-flex h-13 w-13 items-center justify-center rounded-full bg-red-600 text-white shadow-lg shadow-red-600/30 transition-all duration-150 hover:bg-red-500"
            aria-label="End call"
            title="End call and save transcript"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>
      </footer>
    </div>
  );
}
