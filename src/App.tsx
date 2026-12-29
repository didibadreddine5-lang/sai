import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  Database,
  Download,
  EyeOff,
  Gamepad2,
  Laptop,
  LogIn,
  Menu,
  Monitor,
  MonitorOff,
  Moon,
  PanelRightClose,
  Pencil,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  SquarePen,
  Sun,
  Trash2,
  User as UserIcon,
  WifiOff,
  X,
} from "lucide-react";
import { onAuthStateChanged, type User } from "firebase/auth";
import type {
  AppSettings,
  AppTab,
  CapturedFrame,
  ChatMessage,
  CitationItem,
  ComposerMode,
  Conversation,
  GeneratedGamePayload,
  GeneratedImagePayload,
  ImageStyleId,
  ModelMode,
  QuickActionPayload,
  ReplyActionMode,
  SavedGameItem,
  SavedImageItem,
  ScreenInspection,
} from "./types/app";
import {
  DEFAULT_SETTINGS,
  createNewConversation,
  deriveConversationTitle,
} from "./lib/storage";
import { auth } from "./lib/firebase";
import {
  clearAllUserCloudConversations,
  clearGuestSession,
  deleteUserCloudConversation,
  deleteUserCloudGame,
  deleteUserCloudImage,
  ensureUserProfile,
  loadGuestSession,
  loadUserCloudConversations,
  loadUserCloudGames,
  loadUserCloudImages,
  loadUserCloudSettings,
  saveGuestConversations,
  saveGuestGames,
  saveGuestImages,
  saveGuestSettings,
  saveUserCloudConversation,
  saveUserCloudGame,
  saveUserCloudImage,
  saveUserCloudSettings,
} from "./lib/userSync";
import {
  ScreenShareError,
  captureFrameFromVideo,
  compressImageFile,
  computeFrameSignature,
  createThumbnailDataUrl,
  frameDifferenceRatio,
  startCameraStream,
  startScreenShareStream,
} from "./lib/screenCapture";
import { ChatPanel } from "./components/ChatPanel";
import { ScreenWorkspace } from "./components/ScreenWorkspace";
import { MemoryView } from "./components/MemoryView";
import { GuidesView } from "./components/GuidesView";
import { DesktopView } from "./components/DesktopView";
import { ArcadeView } from "./components/ArcadeView";
import { InstallAppModal } from "./components/InstallAppModal";
import { AuthModal } from "./components/AuthModal";
import { PermissionsModal } from "./components/PermissionsModal";
import { LiveVoiceModal } from "./components/LiveVoiceModal";
import type { VoiceTranscriptTurn } from "./components/LiveVoiceModal";
import { SiaMark } from "./components/SiaMark";
import { usePWAInstall } from "./hooks/usePWAInstall";
import { speakWakeReply, useWakeWord } from "./hooks/useWakeWord";
import {
  DEFAULT_WAKE_GREETING,
  buildWindowsCompanionScript,
  buildWindowsLauncherBat,
  checkLocalHelperStatus,
  executeLocalHelperAction,
  getShortAppName,
  matchQuickCommand,
} from "./lib/quickCommands";
import { cleanImagePrompt, detectCreativeIntent } from "./lib/creativeIntents";
import { generateOpenSourceImage } from "./lib/openSourceImage";
import { matchStarterGameByPrompt } from "./lib/starterGames";
import { speakAsPersona, stopPersonaSpeech } from "./lib/personaVoice";
import type { PersonaId } from "./components/PersonaAvatar";

const AUTO_COMPACT_THRESHOLD = 18;
const KEEP_VERBATIM_COUNT = 10;

interface ToastMessage {
  id: string;
  text: string;
  tone: "info" | "success" | "error";
}

interface GroupedConversations {
  label: string;
  items: Conversation[];
}

function groupConversationsByDate(list: Conversation[]): GroupedConversations[] {
  const pinned: Conversation[] = [];
  const today: Conversation[] = [];
  const yesterday: Conversation[] = [];
  const week: Conversation[] = [];
  const older: Conversation[] = [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfWeek = startOfToday - 7 * 24 * 60 * 60 * 1000;

  for (const conv of list) {
    if (conv.pinned) {
      pinned.push(conv);
    } else if (conv.updatedAt >= startOfToday) {
      today.push(conv);
    } else if (conv.updatedAt >= startOfYesterday) {
      yesterday.push(conv);
    } else if (conv.updatedAt >= startOfWeek) {
      week.push(conv);
    } else {
      older.push(conv);
    }
  }

  return [
    { label: "Pinned", items: pinned },
    { label: "Today", items: today },
    { label: "Yesterday", items: yesterday },
    { label: "Last 7 days", items: week },
    { label: "Older", items: older },
  ].filter((g) => g.items.length > 0);
}

const MODEL_MODES: Array<{ id: ModelMode; label: string; desc: string }> = [
  { id: "auto", label: "SIA Smart Auto", desc: "Balances speed and deep reasoning automatically" },
  { id: "gemini-helium", label: "SIA Deep Think", desc: "Best for coding, math, and complex reasoning" },
  { id: "gemini-3.5-flash-lite", label: "SIA Ultra Fast", desc: "Instant lightweight replies for everyday chat" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("chat");
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [voiceWakeTriggered, setVoiceWakeTriggered] = useState(false);
  const [voiceInitialCommand, setVoiceInitialCommand] = useState("");
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [permissionsModalOpen, setPermissionsModalOpen] = useState(false);
  const [autoOpenEnabled, setAutoOpenEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("sia_permissions_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as { autoOpen?: boolean };
        return parsed.autoOpen !== false;
      }
      return true;
    } catch {
      return true;
    }
  });
  const [pcHelperConnected, setPcHelperConnected] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [wakeWordEnabled, setWakeWordEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem("sia_wake_word") === "1";
    } catch {
      return false;
    }
  });

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [savedGames, setSavedGames] = useState<SavedGameItem[]>([]);
  const [savedImages, setSavedImages] = useState<SavedImageItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>("");
  const [settings, setSettings] = useState<AppSettings>({
    ...DEFAULT_SETTINGS,
    reasoningDepth: "balanced",
  });
  const [hydrated, setHydrated] = useState(false);
  const cloudUidRef = useRef<string | null>(null);
  const conversationsRef = useRef<Conversation[]>([]);
  const savedGamesRef = useRef<SavedGameItem[]>([]);
  const savedImagesRef = useRef<SavedImageItem[]>([]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);
  useEffect(() => {
    savedGamesRef.current = savedGames;
  }, [savedGames]);
  useEffect(() => {
    savedImagesRef.current = savedImages;
  }, [savedImages]);

  // Streaming state
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [streamingThought, setStreamingThought] = useState("");
  const [streamingEngine, setStreamingEngine] = useState("");
  const [streamingRouteReason, setStreamingRouteReason] = useState("");
  const [streamingFailover, setStreamingFailover] = useState(false);
  const [streamingStatusLabel, setStreamingStatusLabel] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);

  // Vision & screen share state
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const [liveSource, setLiveSource] = useState<"screen" | "camera" | null>(null);
  const [lastFrame, setLastFrame] = useState<CapturedFrame | null>(null);
  const [pendingImage, setPendingImage] = useState<CapturedFrame | null>(null);
  const [inspection, setInspection] = useState<ScreenInspection | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [autoWatchEnabled, setAutoWatchEnabled] = useState(false);
  const [visionGoalText, setVisionGoalText] = useState("");
  const [isCompacting, setIsCompacting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [screenShareError, setScreenShareError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const displayVideoRef = useRef<HTMLVideoElement | null>(null);
  const hiddenCaptureVideoRef = useRef<HTMLVideoElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const lastSignatureRef = useRef<Uint8Array | null>(null);
  const isInspectingRef = useRef(false);
  const inspectionRef = useRef<ScreenInspection | null>(null);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const visionGoalRef = useRef("");

  useEffect(() => {
    isInspectingRef.current = isInspecting;
  }, [isInspecting]);
  useEffect(() => {
    inspectionRef.current = inspection;
  }, [inspection]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    visionGoalRef.current = visionGoalText;
  }, [visionGoalText]);

  useEffect(() => {
    if (!modelMenuOpen) return;
    const close = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [modelMenuOpen]);

  const showToast = useCallback((text: string, tone: ToastMessage["tone"] = "info") => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Support native installed-app shortcut deep links (?voice=1, ?tab=vision, ?tab=desktop)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (tabParam === "arcade" || tabParam === "vision" || tabParam === "desktop" || tabParam === "memory" || tabParam === "guides") {
        setActiveTab(tabParam);
      }
      if (params.get("voice") === "1") {
        setVoiceWakeTriggered(true);
        setVoiceInitialCommand("");
        setVoiceCallOpen(true);
      }
    } catch {
      // Ignore safely
    }
  }, []);

  const pwa = usePWAInstall();

  const refreshHelperStatus = useCallback(async () => {
    const ok = await checkLocalHelperStatus();
    setPcHelperConnected(ok);
    return ok;
  }, []);

  // Show one-time permissions modal on first visit after hydration
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (!localStorage.getItem("sia_permissions_v1")) {
        setPermissionsModalOpen(true);
      }
    } catch {
      // Ignore safely
    }
  }, [hydrated]);

  // Monitor local PC helper connection (on mount, window focus, and active tabs)
  useEffect(() => {
    void refreshHelperStatus();
    const onFocus = () => {
      void refreshHelperStatus();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshHelperStatus]);

  useEffect(() => {
    if (activeTab !== "desktop" && !permissionsModalOpen && !voiceCallOpen) return;
    void refreshHelperStatus();
    const timer = window.setInterval(() => {
      void refreshHelperStatus();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeTab, permissionsModalOpen, refreshHelperStatus, voiceCallOpen]);

  const handleDownloadHelperBundle = useCallback(() => {
    const saveFile = (filename: string, content: string, mime: string) => {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    };
    const batScript = buildWindowsLauncherBat(window.location.origin);
    saveFile("start_sia_pc.bat", batScript, "application/x-bat;charset=utf-8");
    showToast(
      "Downloaded start_sia_pc.bat (v4) — run it once to update and connect automatically.",
      "success",
    );
  }, [showToast]);

  const handleApprovePermissions = useCallback(
    (choices: { autoOpen: boolean; wakeWord: boolean }) => {
      setAutoOpenEnabled(choices.autoOpen);
      setWakeWordEnabled(choices.wakeWord);
      try {
        localStorage.setItem(
          "sia_permissions_v1",
          JSON.stringify({ answered: true, autoOpen: choices.autoOpen }),
        );
        localStorage.setItem("sia_wake_word", choices.wakeWord ? "1" : "0");
      } catch {
        // Ignore safely
      }
      setPermissionsModalOpen(false);
      showToast(
        choices.autoOpen
          ? "Automatic permissions enabled"
          : "Preferences saved",
        "success",
      );
    },
    [showToast],
  );

  const handleDismissPermissions = useCallback(() => {
    try {
      localStorage.setItem(
        "sia_permissions_v1",
        JSON.stringify({ answered: true, autoOpen: autoOpenEnabled }),
      );
    } catch {
      // Ignore safely
    }
    setPermissionsModalOpen(false);
  }, [autoOpenEnabled]);

  const handleToggleAutoOpen = useCallback(() => {
    setAutoOpenEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(
          "sia_permissions_v1",
          JSON.stringify({ answered: true, autoOpen: next }),
        );
      } catch {
        // Ignore safely
      }
      showToast(
        next ? "Auto-open apps enabled" : "Auto-open apps paused",
        "info",
      );
      return next;
    });
  }, [showToast]);

  const handleToggleWakeWord = useCallback(() => {
    setWakeWordEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("sia_wake_word", next ? "1" : "0");
      } catch {
        // Ignore safely
      }
      showToast(
        next
          ? '"Hey SIA" hands-free wake word enabled'
          : "Wake word listening paused",
        "info",
      );
      return next;
    });
  }, [showToast]);

  const handleWakeTriggered = useCallback(
    (trailingText: string) => {
      if (trailingText) {
        const cmd = matchQuickCommand(trailingText, { allowBareAppName: true });
        if (cmd) {
          if (cmd.type === "tab" && cmd.tab) {
            setActiveTab(cmd.tab);
            speakWakeReply(cmd.reply);
            showToast(cmd.reply, "success");
            return;
          }
          if (cmd.type === "desktop_only" || (cmd.type === "url" && cmd.url)) {
            setVoiceWakeTriggered(true);
            setVoiceInitialCommand(trailingText);
            setVoiceCallOpen(true);
            return;
          }
        }
      }
      setVoiceWakeTriggered(true);
      setVoiceInitialCommand(trailingText);
      setVoiceCallOpen(true);
    },
    [showToast],
  );

  const wakeWord = useWakeWord({
    enabled: wakeWordEnabled && hydrated,
    paused: voiceCallOpen,
    onWakeTriggered: handleWakeTriggered,
  });

  const loadUserWorkspace = useCallback(
    async (user: User | null) => {
      if (user && user.emailVerified) {
        cloudUidRef.current = user.uid;
        try {
          await ensureUserProfile(user);
          const [loadedConvs, loadedSettings, loadedGames, loadedImages] = await Promise.all([
            loadUserCloudConversations(user.uid),
            loadUserCloudSettings(user.uid),
            loadUserCloudGames(user.uid),
            loadUserCloudImages(user.uid),
          ]);
          clearGuestSession();
          setSettings(loadedSettings);
          setSavedGames(loadedGames);
          setSavedImages(loadedImages);
          if (loadedConvs.length > 0) {
            setConversations(loadedConvs);
            setActiveConvId(loadedConvs[0].id);
          } else {
            const fresh = createNewConversation("New chat");
            setConversations([fresh]);
            setActiveConvId(fresh.id);
            saveUserCloudConversation(user.uid, fresh).catch(() => {});
          }
        } catch (err) {
          console.error("Failed to hydrate private user workspace:", err);
          showToast("Could not sync your account right now — try reloading.", "error");
        }
        setHydrated(true);
        return;
      }

      // Guest Mode OR unverified email: strict ephemeral session (auto-forgotten on exit)
      cloudUidRef.current = null;
      const guest = loadGuestSession();
      setSettings(guest.settings);
      setSavedGames(guest.games);
      setSavedImages(guest.images);
      if (guest.conversations.length > 0) {
        setConversations(guest.conversations);
        setActiveConvId(guest.conversations[0].id);
      } else {
        const fresh = createNewConversation("Temporary chat");
        saveGuestConversations([fresh]);
        setConversations([fresh]);
        setActiveConvId(fresh.id);
      }
      setHydrated(true);
    },
    [showToast],
  );

  useEffect(() => {
    let mounted = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!mounted) return;
      setAuthUser(user);
      void loadUserWorkspace(user);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [loadUserWorkspace]);

  const handleClearGuestSession = useCallback(() => {
    clearGuestSession();
    const fresh = createNewConversation("Temporary chat");
    saveGuestConversations([fresh]);
    setConversations([fresh]);
    setActiveConvId(fresh.id);
    setSavedGames([]);
    setSavedImages([]);
    setInspection(null);
    setLastFrame(null);
    showToast("Guest session wiped — SIA forgot everything", "success");
  }, [showToast]);

  const handleEmailVerifiedRefresh = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setAuthUser(refreshed);
      if (refreshed.emailVerified) {
        await loadUserWorkspace(refreshed);
        showToast("Email verified — private cloud saving is now active!", "success");
        setAuthModalOpen(false);
      } else {
        showToast("Email not verified yet — click the link in your inbox first.", "info");
      }
    } catch {
      showToast("Could not check email verification status right now.", "error");
    }
  }, [loadUserWorkspace, showToast]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkMode) root.classList.add("dark");
    else root.classList.remove("dark");
  }, [settings.darkMode]);

  useEffect(() => {
    const attach = (el: HTMLVideoElement | null) => {
      if (!el) return;
      if (el.srcObject !== liveStream) {
        el.srcObject = liveStream;
      }
      if (liveStream) {
        el.onloadedmetadata = () => {
          el.play().catch(() => {});
        };
        el.play().catch(() => {});
      } else {
        el.onloadedmetadata = null;
      }
    };
    attach(hiddenCaptureVideoRef.current);
    attach(displayVideoRef.current);
  }, [liveStream, activeTab]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      stopPersonaSpeech();
    };
  }, []);

  const stopLiveStream = useCallback(() => {
    setLiveStream((prev) => {
      if (prev) prev.getTracks().forEach((track) => track.stop());
      return null;
    });
    setLiveSource(null);
    setAutoWatchEnabled(false);
    lastSignatureRef.current = null;
  }, []);

  const activeConversation = useMemo(() => {
    return conversations.find((c) => c.id === activeConvId) ?? conversations[0] ?? null;
  }, [conversations, activeConvId]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.memorySummary.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [conversations, searchQuery]);

  const groupedConversations = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations],
  );

  const persistSettings = useCallback((next: AppSettings) => {
    const uid = cloudUidRef.current;
    if (uid) {
      saveUserCloudSettings(uid, next).catch(() => {});
    } else {
      saveGuestSettings(next);
    }
  }, []);

  const persistConversation = useCallback((conv: Conversation, fullList?: Conversation[]) => {
    const uid = cloudUidRef.current;
    if (uid) {
      saveUserCloudConversation(uid, conv).catch(() => {});
    } else {
      const list = fullList ?? [
        conv,
        ...conversationsRef.current.filter((c) => c.id !== conv.id),
      ];
      saveGuestConversations(list);
    }
  }, []);

  const persistGame = useCallback((game: SavedGameItem, fullList?: SavedGameItem[]) => {
    const uid = cloudUidRef.current;
    if (uid) {
      return saveUserCloudGame(uid, game).catch(() => {});
    }
    const list = fullList ?? [
      game,
      ...savedGamesRef.current.filter((g) => g.id !== game.id),
    ];
    saveGuestGames(list);
    return Promise.resolve();
  }, []);

  const persistImage = useCallback((img: SavedImageItem, fullList?: SavedImageItem[]) => {
    const uid = cloudUidRef.current;
    if (uid) {
      return saveUserCloudImage(uid, img).catch(() => {});
    }
    const list = fullList ?? [
      img,
      ...savedImagesRef.current.filter((item) => item.id !== img.id),
    ];
    saveGuestImages(list);
    return Promise.resolve();
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        persistSettings(next);
        return next;
      });
    },
    [persistSettings],
  );

  const upsertConversation = useCallback(
    (updated: Conversation) => {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === updated.id);
        const nextList = exists
          ? prev.map((c) => (c.id === updated.id ? updated : c))
          : [updated, ...prev];
        nextList.sort((a, b) => b.updatedAt - a.updatedAt);
        if (!cloudUidRef.current) saveGuestConversations(nextList);
        return nextList;
      });
      if (cloudUidRef.current) {
        saveUserCloudConversation(cloudUidRef.current, updated).catch(() => {});
      }
    },
    [],
  );

  const handleSpeakText = useCallback(
    (rawText: string, persona: PersonaId = "voice", msgId?: string) => {
      if (persona === "chat") {
        // Chat (SIA) is intentionally silent (text-only)
        return;
      }
      void speakAsPersona({
        persona,
        text: rawText,
        onStart: () => {
          setIsSpeaking(true);
          setSpeakingMsgId(msgId ?? null);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setSpeakingMsgId(null);
        },
      });
    },
    [],
  );

  const handleStopSpeaking = useCallback(() => {
    stopPersonaSpeech();
    setIsSpeaking(false);
    setSpeakingMsgId(null);
  }, []);

  const runMemoryCompaction = useCallback(
    async (conv: Conversation, force = false) => {
      const uncompactedCount = conv.messages.length - (conv.compactedCount || 0);
      if (!force && uncompactedCount < AUTO_COMPACT_THRESHOLD) return;

      const sliceEnd = force
        ? Math.max(2, conv.messages.length - 4)
        : Math.max(0, conv.messages.length - KEEP_VERBATIM_COUNT);
      const startIdx = force ? 0 : Math.min(conv.compactedCount || 0, sliceEnd);
      const toCompact = conv.messages.slice(startIdx, sliceEnd);
      if (toCompact.length < 2) return;

      setIsCompacting(true);
      try {
        const res = await fetch("/api/memory/compact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            existingSummary: force ? "" : conv.memorySummary,
            messagesToCompact: toCompact.map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { summary?: string };
        if (data.summary) {
          const updatedConv: Conversation = {
            ...conv,
            memorySummary: data.summary,
            compactedCount: sliceEnd,
            lastCompactedAt: Date.now(),
          };
          upsertConversation(updatedConv);
          if (force) showToast("Memory summary updated", "success");
        }
      } catch {
        if (force) showToast("Could not compact memory right now.", "error");
      } finally {
        setIsCompacting(false);
      }
    },
    [showToast, upsertConversation],
  );

  const handleStartScreenShare = useCallback(async () => {
    setScreenShareError(null);
    try {
      const stream = await startScreenShareStream();
      setLiveStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return stream;
      });
      setLiveSource("screen");
      lastSignatureRef.current = null;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          setLiveStream(null);
          setLiveSource(null);
          setAutoWatchEnabled(false);
          lastSignatureRef.current = null;
        };
      }
      setActiveTab("vision");
      showToast("Screen sharing enabled", "success");
    } catch (err) {
      const code = err instanceof ScreenShareError ? err.code : "unknown";
      const msg =
        err instanceof Error
          ? err.message
          : "Could not start screen sharing here. Try opening the app in a new tab.";
      setScreenShareError({ code, message: msg });
      setActiveTab("vision");
      showToast(msg, "error");
    }
  }, [showToast]);

  const handleStartCamera = useCallback(
    async (requestedFacing?: "environment" | "user") => {
      const facing = requestedFacing ?? cameraFacing;
      try {
        const stream = await startCameraStream(facing);
        setCameraFacing(facing);
        setLiveStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });
        setLiveSource("camera");
        lastSignatureRef.current = null;
        const track = stream.getVideoTracks()[0];
        if (track) {
          track.onended = () => {
            setLiveStream(null);
            setLiveSource(null);
            setAutoWatchEnabled(false);
          };
        }
        setActiveTab("vision");
        showToast(facing === "environment" ? "Rear camera opened" : "Front camera opened", "success");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not access the camera.", "error");
      }
    },
    [cameraFacing, showToast],
  );

  const handleFlipCamera = useCallback(() => {
    const nextFacing = cameraFacing === "environment" ? "user" : "environment";
    void handleStartCamera(nextFacing);
  }, [cameraFacing, handleStartCamera]);

  const runVisionInspection = useCallback(
    async (frameToInspect: CapturedFrame, isAutoWatch = false) => {
      if (isInspectingRef.current) return;
      setIsInspecting(true);
      try {
        const res = await fetch("/api/vision/inspect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: frameToInspect.base64,
            mimeType: frameToInspect.mimeType,
            userGoal: visionGoalRef.current || undefined,
            previousSummary: inspectionRef.current?.whatISee || undefined,
            customPersona: settingsRef.current.customPersona || undefined,
            modelMode: settingsRef.current.modelMode,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (!isAutoWatch) showToast(data?.error || "Could not analyze the image.", "error");
          return;
        }
        const parsed = data as ScreenInspection;
        setInspection(parsed);
        if (!isAutoWatch) showToast(`Inspected ${parsed.detectedApp}`, "success");
        if (settingsRef.current.autoSpeak && parsed.quickAnswer) {
          handleSpeakText(parsed.quickAnswer);
        }
      } catch {
        if (!isAutoWatch) showToast("An error occurred while inspecting the frame.", "error");
      } finally {
        setIsInspecting(false);
      }
    },
    [handleSpeakText, showToast],
  );

  const handleInspectNow = useCallback(async () => {
    let frame = lastFrame;
    const captureEl = hiddenCaptureVideoRef.current || displayVideoRef.current;
    if (liveStream && captureEl && captureEl.videoWidth > 0) {
      const fresh = captureFrameFromVideo(captureEl, liveSource ?? "screen", 960, 0.68);
      if (fresh) {
        frame = fresh;
        setLastFrame(fresh);
        lastSignatureRef.current = computeFrameSignature(captureEl);
      }
    }
    if (!frame) {
      showToast("Share your screen or upload a screenshot first.", "info");
      return;
    }
    await runVisionInspection(frame, false);
  }, [lastFrame, liveSource, liveStream, runVisionInspection, showToast]);

  useEffect(() => {
    if (!liveStream || !autoWatchEnabled) return;
    const timer = window.setInterval(() => {
      if (isInspectingRef.current) return;
      const el = hiddenCaptureVideoRef.current || displayVideoRef.current;
      if (!el || el.videoWidth === 0) return;

      const sig = computeFrameSignature(el);
      const diff = frameDifferenceRatio(lastSignatureRef.current, sig);
      if (diff < 0.045 && inspectionRef.current !== null) return;
      lastSignatureRef.current = sig;
      const frame = captureFrameFromVideo(el, liveSource ?? "screen", 960, 0.66);
      if (frame) {
        setLastFrame(frame);
        void runVisionInspection(frame, true);
      }
    }, settings.autoWatchIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [autoWatchEnabled, liveSource, liveStream, runVisionInspection, settings.autoWatchIntervalSec]);

  const handleUploadFrameFile = useCallback(
    async (file: File, target: "vision" | "chat") => {
      try {
        const frame = await compressImageFile(file);
        if (target === "vision") {
          setLastFrame(frame);
          setInspection(null);
          setActiveTab("vision");
          void runVisionInspection(frame, false);
        } else {
          setPendingImage(frame);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not read the image.", "error");
      }
    },
    [runVisionInspection, showToast],
  );

  const handleAttachChatFile = useCallback(
    (file: File) => {
      void handleUploadFrameFile(file, "chat");
    },
    [handleUploadFrameFile],
  );

  const handleClearPendingImage = useCallback(() => {
    setPendingImage(null);
  }, []);

  const handleOpenVisionTab = useCallback(() => {
    setActiveTab("vision");
  }, []);

  const handleOpenDesktopTab = useCallback(() => {
    setActiveTab("desktop");
  }, []);

  const handleOpenVoiceCall = useCallback(() => {
    setVoiceCallOpen(true);
  }, []);

  const handleCaptureToChat = useCallback(async () => {
    const el = hiddenCaptureVideoRef.current || displayVideoRef.current;
    if (liveStream && el && el.videoWidth > 0) {
      const frame = captureFrameFromVideo(el, liveSource ?? "screen", 960, 0.68);
      if (frame) {
        setPendingImage(frame);
        setLastFrame(frame);
        showToast("Screenshot attached to chat", "success");
        return;
      }
    }
    await handleStartScreenShare();
  }, [handleStartScreenShare, liveSource, liveStream, showToast]);

  const handleSendMessage = useCallback(
    async (
      rawText: string,
      options?: {
        isContinuation?: boolean;
        actionMode?: ReplyActionMode;
        composerMode?: ComposerMode;
        imageStyle?: ImageStyleId;
        overrideHistory?: ChatMessage[];
        overrideImage?: CapturedFrame | null;
      },
    ) => {
      if (!activeConversation || isStreaming) return;

      const text = rawText.trim();
      const actionMode: ReplyActionMode =
        options?.actionMode ?? (options?.isContinuation ? "continue" : "normal");
      const imageToSend =
        options?.overrideImage !== undefined ? options.overrideImage : pendingImage;

      if (!text && !imageToSend && actionMode === "normal") return;

      const baseMessages = options?.overrideHistory ?? activeConversation.messages;
      const thumbUrl = imageToSend ? await createThumbnailDataUrl(imageToSend.dataUrl) : undefined;

      const displayPrompt =
        text ||
        (actionMode === "improve"
          ? "Improve your previous answer to be smarter and more thorough."
          : actionMode === "simplify"
            ? "Simplify your previous answer with a clear example."
            : actionMode === "continue"
              ? "Continue your previous answer."
              : "Look at this image, find any issue, and give me step-by-step help.");

      const userMsg: ChatMessage = {
        id: `m_u_${Date.now()}`,
        role: "user",
        content: displayPrompt,
        createdAt: Date.now(),
        imagePreview: thumbUrl,
      };

      const nextMessages = [...baseMessages, userMsg];
      const nextTitle =
        activeConversation.messages.length === 0 && actionMode === "normal"
          ? deriveConversationTitle(displayPrompt)
          : activeConversation.title;

      const updatedConv: Conversation = {
        ...activeConversation,
        title: nextTitle,
        updatedAt: Date.now(),
        messages: nextMessages,
      };
      upsertConversation(updatedConv);
      setPendingImage(null);

      // Instant zero-wait path for open, close, uninstall, compound open+search, and system actions
      const matchedCmd =
        actionMode === "normal" && !imageToSend
          ? matchQuickCommand(displayPrompt)
          : null;
      if (matchedCmd && matchedCmd.helperId) {
        const shortName = getShortAppName(matchedCmd);
        const launchRes = autoOpenEnabled
          ? await executeLocalHelperAction({
              appId: matchedCmd.helperId,
              action: matchedCmd.action,
              url: matchedCmd.url,
              browser: matchedCmd.browserId,
              query: matchedCmd.searchQuery,
              systemAction: matchedCmd.systemAction,
            })
          : { ok: false, status: "offline" as const, latencyMs: 0 };
        const succeeded = launchRes.ok;
        if (autoOpenEnabled) {
          setPcHelperConnected(launchRes.status !== "offline");
        }

        const browserLabels: Record<string, string> = {
          chrome: "Chrome",
          firefox: "Firefox",
          edge: "Edge",
          brave: "Brave",
          opera: "Opera",
          vivaldi: "Vivaldi",
        };
        const requestedBrowserName =
          matchedCmd.browserId && browserLabels[matchedCmd.browserId]
            ? browserLabels[matchedCmd.browserId]
            : "";

        const statusBadge =
          launchRes.status === "closed"
            ? `Closed ${shortName} on your PC`
            : launchRes.status === "uninstall_opened"
              ? "Opened Installed Apps safely"
              : launchRes.status === "system_done"
                ? `Completed "${matchedCmd.label}"`
                : launchRes.status === "desktop"
                  ? matchedCmd.action === "search"
                    ? requestedBrowserName
                      ? `Opened search in ${requestedBrowserName}`
                      : "Opened search on your PC"
                    : "Opened on your PC"
                  : launchRes.status === "web"
                    ? matchedCmd.action === "search"
                      ? requestedBrowserName
                        ? "Opened search in your default browser"
                        : "Opened search in browser"
                      : "Opened web version automatically"
                    : undefined;

        const quickActionPayload: QuickActionPayload = {
          id: matchedCmd.id,
          label: matchedCmd.label,
          action: matchedCmd.action,
          type: matchedCmd.type,
          helperId: matchedCmd.helperId,
          url: matchedCmd.url,
          appScheme: matchedCmd.appScheme,
          appSchemeLabel: matchedCmd.appSchemeLabel,
          tab: matchedCmd.tab,
          searchQuery: matchedCmd.searchQuery,
          browserId: matchedCmd.browserId,
          systemAction: matchedCmd.systemAction,
          statusBadge,
          launchedViaHelper: succeeded,
        };

        let instantReply = "";
        if (launchRes.status === "needs_update") {
          instantReply = `Your connected PC helper is an older version that doesn't support **closing apps**. Download **v4** from "Phone & PC", run \`start_sia_pc.bat\` once, and I'll be able to close **${shortName}** and run every command immediately.`;
          showToast("Update PC helper to v4", "info");
        } else if (launchRes.status === "forbidden" || launchRes.status === "error") {
          instantReply = `The local helper is connected, but execution failed (${launchRes.status === "forbidden" ? "this page origin isn't allowed in the old helper" : "the old helper hit a runtime error"}). Re-download **v4** from "Phone & PC" and run \`start_sia_pc.bat\`.`;
          showToast("Re-download start_sia_pc.bat v4", "error");
        } else if (launchRes.status === "closed") {
          instantReply = `Closed **${shortName}** on your PC (${launchRes.latencyMs}ms).`;
          showToast(`Closed ${shortName}`, "success");
        } else if (launchRes.status === "uninstall_opened") {
          instantReply = `For safety, I opened **Windows Installed Apps** — pick **${shortName}** and click **Uninstall** to confirm removal.`;
          showToast("Opened Installed Apps settings", "success");
        } else if (launchRes.status === "system_done") {
          instantReply = `${matchedCmd.reply} (${launchRes.latencyMs}ms).`;
          showToast(matchedCmd.label, "success");
        } else if (launchRes.status === "desktop") {
          instantReply =
            matchedCmd.action === "search"
              ? `${matchedCmd.reply} (${launchRes.latencyMs}ms).`
              : `Opened **${shortName}** on your PC (${launchRes.latencyMs}ms).`;
          showToast(
            matchedCmd.action === "search" ? matchedCmd.label : `Opened ${shortName}`,
            "success",
          );
        } else if (launchRes.status === "web") {
          instantReply =
            matchedCmd.action === "search"
              ? requestedBrowserName
                ? `Couldn't find **${requestedBrowserName}** at the usual path, so I opened the search in your **default browser** (${launchRes.latencyMs}ms).`
                : `${matchedCmd.reply} (${launchRes.latencyMs}ms).`
              : `Opened the web version of **${shortName}** (${launchRes.latencyMs}ms).`;
          showToast(matchedCmd.label, "success");
        } else if (launchRes.status === "missing") {
          instantReply =
            matchedCmd.action === "close"
              ? `The local helper is connected, but **${shortName}** isn't currently running.`
              : `The local helper responded (${launchRes.latencyMs}ms), but **${shortName}** wasn't found or available for this command.`;
          showToast(
            matchedCmd.action === "close"
              ? `${shortName} is not running`
              : `${shortName} is unavailable`,
            "error",
          );
        } else {
          const inIframe = typeof window !== "undefined" && window.self !== window.top;
          const iframeHint = inIframe
            ? "\n\n> **Note:** You're inside the embedded preview, which often blocks requests to `127.0.0.1:47291`. Open SIA in a **standalone tab** after starting `start_sia_pc.bat`."
            : "";
          if (matchedCmd.action === "search" && matchedCmd.url) {
            instantReply = `Ready: **${matchedCmd.label}** — click the button below to open it now (or run **start_sia_pc.bat v4** to launch and search automatically).${iframeHint}`;
          } else if (matchedCmd.action === "close") {
            instantReply = `To close **${shortName}** automatically, download and run **start_sia_pc.bat (v4)** from "Phone & PC".${iframeHint}`;
          } else if (matchedCmd.action === "uninstall") {
            instantReply = `To open **Installed Apps** safely, download and run **start_sia_pc.bat (v4)** from "Phone & PC".${iframeHint}`;
          } else if (matchedCmd.action === "system") {
            instantReply = `To run **${matchedCmd.label}** directly on your PC, download and run **start_sia_pc.bat (v4)** from "Phone & PC".${iframeHint}`;
          } else if (matchedCmd.type === "desktop_only") {
            instantReply = `Couldn't reach the PC helper right now, so **${shortName}** wasn't opened automatically. Tap below to open diagnostics and download **start_sia_pc.bat (v4)**.${iframeHint}`;
          } else {
            instantReply = `Here's a quick button to open **${shortName}**.${iframeHint}`;
          }
        }

        const aiMsg: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: instantReply,
          createdAt: Date.now(),
          engineUsed: "instant-action",
          routeReason: "fast",
          quickAction: quickActionPayload,
        };
        upsertConversation({
          ...updatedConv,
          updatedAt: Date.now(),
          messages: [...updatedConv.messages, aiMsg],
        });
        return;
      }

      // Detect creative intents: lightweight playable mini-game or simple vector illustration
      const requestedMode: ComposerMode =
        options?.composerMode && options.composerMode !== "chat"
          ? options.composerMode
          : actionMode === "normal" && !imageToSend
            ? detectCreativeIntent(displayPrompt) ?? "chat"
            : "chat";

      if (requestedMode === "game" || requestedMode === "image") {
        setIsStreaming(true);
        setStreamingText("");
        setStreamingThought("");
        setStreamingFailover(false);
        setStreamingEngine(requestedMode === "game" ? "game-builder" : "image-studio");
        setStreamingRouteReason("smart");
        setStreamingStatusLabel(
          requestedMode === "game"
            ? "SIA is building your game..."
            : "SIA is generating your image...",
        );

        const controller = new AbortController();
        abortControllerRef.current = controller;

        try {
          if (requestedMode === "game") {
            const starter = matchStarterGameByPrompt(displayPrompt);
            let gameTitle = starter?.title ?? "";
            let gameDesc = starter?.description ?? "";
            let gameHtml = starter?.html ?? "";

            if (!starter) {
              const res = await fetch("/api/game/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: controller.signal,
                body: JSON.stringify({ prompt: displayPrompt }),
              });
              const data = (await res.json().catch(() => null)) as {
                title?: string;
                description?: string;
                html?: string;
                error?: string;
              } | null;
              if (!res.ok || !data?.html) {
                throw new Error(data?.error || "Could not create the game right now.");
              }
              gameTitle = data.title || "SIA Game";
              gameDesc = data.description || "Ready to play right away.";
              gameHtml = data.html;
            }
            const gameId = `game_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const nowTs = Date.now();
            const savedItem: SavedGameItem = {
              id: gameId,
              title: gameTitle,
              description: gameDesc,
              html: gameHtml,
              prompt: displayPrompt,
              createdAt: nowTs,
              updatedAt: nowTs,
              editCount: 0,
            };
            setSavedGames((prev) => {
              const next = [savedItem, ...prev];
              if (!cloudUidRef.current) saveGuestGames(next);
              return next;
            });
            if (cloudUidRef.current) {
              void persistGame(savedItem);
            }

            const gamePayload: GeneratedGamePayload = {
              id: gameId,
              title: savedItem.title,
              description: savedItem.description,
              html: savedItem.html,
              prompt: displayPrompt,
              updatedAt: nowTs,
            };
            const aiMsg: ChatMessage = {
              id: `m_game_${nowTs}`,
              role: "assistant",
              content: `Built **${gamePayload.title}** and saved it to your Games & Art gallery — press Start game or ask to tweak anything.`,
              createdAt: nowTs,
              engineUsed: "game-builder",
              routeReason: "smart",
              generatedGame: gamePayload,
            };
            upsertConversation({
              ...updatedConv,
              updatedAt: nowTs,
              messages: [...updatedConv.messages, aiMsg],
            });
          } else {
            const subjectPrompt = cleanImagePrompt(displayPrompt);
            const requestedStyle: ImageStyleId = options?.imageStyle ?? "realistic";
            const generated = await generateOpenSourceImage(
              subjectPrompt,
              requestedStyle,
              controller.signal,
            );
            const imgId = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const nowTs = Date.now();
            const savedImg: SavedImageItem = {
              id: imgId,
              title: generated.title,
              description: generated.description,
              svg: generated.svg,
              dataUrl: generated.dataUrl,
              mimeType: generated.mimeType,
              sourceModel: generated.sourceModel,
              enhancedPrompt: generated.enhancedPrompt,
              prompt: subjectPrompt,
              style: generated.style,
              createdAt: nowTs,
            };
            setSavedImages((prev) => {
              const next = [savedImg, ...prev];
              if (!cloudUidRef.current) saveGuestImages(next);
              return next;
            });
            if (cloudUidRef.current) {
              void persistImage(savedImg);
            }

            const imagePayload: GeneratedImagePayload = {
              id: imgId,
              title: savedImg.title,
              description: savedImg.description,
              svg: savedImg.svg,
              dataUrl: savedImg.dataUrl,
              mimeType: savedImg.mimeType,
              sourceModel: savedImg.sourceModel,
              enhancedPrompt: savedImg.enhancedPrompt,
              prompt: subjectPrompt,
              style: generated.style,
              createdAt: nowTs,
            };
            const aiMsg: ChatMessage = {
              id: `m_img_${nowTs}`,
              role: "assistant",
              content: imagePayload.description
                ? `${imagePayload.description}`
                : `Here is **${imagePayload.title}**.`,
              createdAt: nowTs,
              engineUsed: "image-studio",
              routeReason: "smart",
              generatedImage: imagePayload,
            };
            upsertConversation({
              ...updatedConv,
              updatedAt: nowTs,
              messages: [...updatedConv.messages, aiMsg],
            });
          }
        } catch (err) {
          if ((err as Error)?.name !== "AbortError") {
            const errMsg: ChatMessage = {
              id: `m_e_${Date.now()}`,
              role: "assistant",
              content:
                err instanceof Error ? err.message : "An unexpected error occurred while generating.",
              createdAt: Date.now(),
              isError: true,
            };
            upsertConversation({
              ...updatedConv,
              updatedAt: Date.now(),
              messages: [...updatedConv.messages, errMsg],
            });
          }
        } finally {
          setIsStreaming(false);
          setStreamingStatusLabel("");
          setStreamingText("");
          setStreamingThought("");
          abortControllerRef.current = null;
        }
        return;
      }

      setIsStreaming(true);
      setStreamingText("");
      setStreamingThought("");
      setStreamingEngine("");
      setStreamingRouteReason("");
      setStreamingFailover(false);
      setStreamingStatusLabel("");

      const controller = new AbortController();
      abortControllerRef.current = controller;

      let accText = "";
      let accThought = "";
      let engineUsed = "";
      let routeReason: ChatMessage["routeReason"] = "fast";
      let failoverApplied = false;
      let citations: CitationItem[] = [];
      let receivedError = "";

      const screenContext = inspectionRef.current
        ? `${inspectionRef.current.detectedApp} - ${inspectionRef.current.pageTitle}\nSeen: ${inspectionRef.current.whatISee}\nIssue: ${inspectionRef.current.problemFound}`
        : undefined;

      // Throttle streamed text updates (~45ms) so React never re-renders 60x/sec during fast streams
      let textFlushTimer: number | null = null;
      const scheduleTextFlush = () => {
        if (textFlushTimer !== null) return;
        textFlushTimer = window.setTimeout(() => {
          textFlushTimer = null;
          setStreamingText(accText);
        }, 45);
      };

      let thoughtFlushTimer: number | null = null;
      const scheduleThoughtFlush = () => {
        if (thoughtFlushTimer !== null) return;
        thoughtFlushTimer = window.setTimeout(() => {
          thoughtFlushTimer = null;
          setStreamingThought(accThought);
        }, 80);
      };

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            message: displayPrompt,
            history: baseMessages
              .filter((m) => !m.isError)
              .slice(-10)
              .map((m) => ({
                role: m.role,
                content: m.generatedGame
                  ? `[Created game: ${m.generatedGame.title}] ${m.content}`
                  : m.generatedImage
                    ? `[Generated image: ${m.generatedImage.title}] ${m.content}`
                    : m.content,
              })),
            memorySummary: updatedConv.memorySummary,
            globalFacts: settings.globalFacts,
            customPersona: settings.customPersona,
            screenContext,
            modelMode: settings.modelMode,
            enableSearch: settings.enableSearch,
            reasoningDepth: settings.reasoningDepth,
            pcHelperConnected,
            actionMode,
            isContinuation: actionMode === "continue",
            image: imageToSend
              ? { data: imageToSend.base64, mimeType: imageToSend.mimeType }
              : null,
          }),
        });

        if (!res.ok || !res.body) {
          const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(errBody?.error || "Could not connect to SIA right now.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";

          for (const chunk of parts) {
            const lines = chunk.split("\n");
            let eventName = "message";
            let dataLine = "";
            for (const line of lines) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
            }
            if (!dataLine) continue;
            let payload: Record<string, unknown> = {};
            try {
              payload = JSON.parse(dataLine) as Record<string, unknown>;
            } catch {
              continue;
            }

            if (eventName === "meta") {
              engineUsed = typeof payload.engineUsed === "string" ? payload.engineUsed : "";
              routeReason =
                (payload.routeReason as ChatMessage["routeReason"]) || "fast";
              failoverApplied = Boolean(payload.failoverApplied);
              setStreamingEngine(engineUsed);
              setStreamingRouteReason(routeReason ?? "");
              setStreamingFailover(failoverApplied);
            } else if (eventName === "thought") {
              const t = typeof payload.text === "string" ? payload.text : "";
              if (t) {
                accThought += t;
                scheduleThoughtFlush();
              }
            } else if (eventName === "delta") {
              const deltaText = typeof payload.text === "string" ? payload.text : "";
              if (deltaText) {
                accText += deltaText;
                scheduleTextFlush();
              }
            } else if (eventName === "citations" && Array.isArray(payload.items)) {
              citations = payload.items as CitationItem[];
            } else if (eventName === "error") {
              receivedError =
                typeof payload.message === "string"
                  ? payload.message
                  : "An unexpected error occurred.";
            } else if (eventName === "done") {
              engineUsed =
                typeof payload.engineUsed === "string" ? payload.engineUsed : engineUsed;
              routeReason =
                (payload.routeReason as ChatMessage["routeReason"]) || routeReason;
              failoverApplied = Boolean(payload.failoverApplied);
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          receivedError =
            err instanceof Error ? err.message : "Connection interrupted temporarily.";
        }
      } finally {
        if (textFlushTimer !== null) window.clearTimeout(textFlushTimer);
        if (thoughtFlushTimer !== null) window.clearTimeout(thoughtFlushTimer);
        setIsStreaming(false);
        setStreamingStatusLabel("");
        setStreamingText("");
        setStreamingThought("");
        abortControllerRef.current = null;
      }

      if (accText.trim()) {
        const aiMsg: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: accText.trim(),
          thinkingSummary: accThought.trim() || undefined,
          createdAt: Date.now(),
          engineUsed: engineUsed || "gemini-3.5-flash-lite",
          routeReason,
          failoverApplied,
          citations: citations.length > 0 ? citations : undefined,
        };
        const finalConv: Conversation = {
          ...updatedConv,
          updatedAt: Date.now(),
          messages: [...updatedConv.messages, aiMsg],
        };
        upsertConversation(finalConv);
        void runMemoryCompaction(finalConv, false);
      } else if (receivedError) {
        const errMsg: ChatMessage = {
          id: `m_e_${Date.now()}`,
          role: "assistant",
          content: receivedError,
          createdAt: Date.now(),
          isError: true,
        };
        const finalConv: Conversation = {
          ...updatedConv,
          updatedAt: Date.now(),
          messages: [...updatedConv.messages, errMsg],
        };
        upsertConversation(finalConv);
      }
    },
    [activeConversation, autoOpenEnabled, isStreaming, pcHelperConnected, pendingImage, runMemoryCompaction, settings, showToast, upsertConversation],
  );

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleRegenerate = useCallback(() => {
    if (!activeConversation || isStreaming || activeConversation.messages.length < 2) return;
    const msgs = [...activeConversation.messages];
    if (msgs[msgs.length - 1].role === "assistant") msgs.pop();
    const lastUser = msgs[msgs.length - 1];
    if (lastUser && lastUser.role === "user") {
      msgs.pop();
      void handleSendMessage(lastUser.content, { overrideHistory: msgs, overrideImage: null });
    }
  }, [activeConversation, handleSendMessage, isStreaming]);

  const handleSendInspectionToChat = useCallback(() => {
    if (!inspection || !activeConversation) return;
    const stepsText = inspection.steps
      .map((s) => `${s.order}. **${s.title}** — ${s.detail}`)
      .join("\n");
    const summaryText = [
      `**Screen inspection: ${inspection.detectedApp} (${inspection.pageTitle})**`,
      inspection.whatISee,
      inspection.problemFound ? `**Issue:** ${inspection.problemFound}` : "",
      stepsText ? `**Steps to fix:**\n${stepsText}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const aiMsg: ChatMessage = {
      id: `m_vis_${Date.now()}`,
      role: "assistant",
      content: summaryText,
      createdAt: Date.now(),
      engineUsed: inspection.engineUsed,
      routeReason: "smart",
      failoverApplied: inspection.failoverApplied,
      inspection,
    };

    const nextConv: Conversation = {
      ...activeConversation,
      title:
        activeConversation.messages.length === 0
          ? `Inspect ${inspection.detectedApp}`
          : activeConversation.title,
      updatedAt: Date.now(),
      messages: [...activeConversation.messages, aiMsg],
    };
    upsertConversation(nextConv);
    setActiveTab("chat");
    showToast("Inspection result added to chat", "success");
  }, [activeConversation, inspection, showToast, upsertConversation]);

  const handleNewConversation = useCallback(() => {
    const fresh = createNewConversation("New chat");
    upsertConversation(fresh);
    setActiveConvId(fresh.id);
    setActiveTab("chat");
    setMobileSidebarOpen(false);
  }, [upsertConversation]);

  const handleTogglePin = useCallback(
    (conv: Conversation, e: React.MouseEvent) => {
      e.stopPropagation();
      upsertConversation({ ...conv, pinned: !conv.pinned });
    },
    [upsertConversation],
  );

  const handleCommitRename = useCallback(
    (conv: Conversation) => {
      const next = renameValue.trim();
      if (next) upsertConversation({ ...conv, title: next.slice(0, 60) });
      setRenamingId(null);
    },
    [renameValue, upsertConversation],
  );

  const handleDeleteConversation = useCallback(
    async (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const uid = cloudUidRef.current;
      if (uid) {
        await deleteUserCloudConversation(uid, id).catch(() => {});
      }
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createNewConversation(uid ? "New chat" : "Temporary chat");
          persistConversation(fresh, [fresh]);
          setActiveConvId(fresh.id);
          return [fresh];
        }
        if (!uid) saveGuestConversations(remaining);
        if (activeConvId === id) setActiveConvId(remaining[0].id);
        return remaining;
      });
    },
    [activeConvId, persistConversation],
  );

  const handleExportBackup = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: "SIA",
      settings,
      conversations,
      savedGames,
      savedImages,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SIA-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Exported full backup (chats, games, and artwork)", "success");
  }, [conversations, savedGames, savedImages, settings, showToast]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const raw = await file.text();
        const parsed = JSON.parse(raw) as {
          settings?: Partial<AppSettings>;
          conversations?: Conversation[];
          savedGames?: SavedGameItem[];
          savedImages?: SavedImageItem[];
        };
        if (parsed.settings) {
          const nextSettings = { ...DEFAULT_SETTINGS, ...parsed.settings };
          setSettings(nextSettings);
          persistSettings(nextSettings);
        }
        if (Array.isArray(parsed.savedGames)) {
          const validGames = parsed.savedGames.filter(
            (g) => g && typeof g.id === "string" && typeof g.html === "string",
          );
          for (const g of validGames) {
            await persistGame(g, validGames);
          }
          setSavedGames(validGames);
        }
        if (Array.isArray(parsed.savedImages)) {
          const validImages = parsed.savedImages.filter(
            (img) => img && typeof img.id === "string" && typeof img.dataUrl === "string",
          );
          for (const img of validImages) {
            await persistImage(img, validImages);
          }
          setSavedImages(validImages);
        }
        if (Array.isArray(parsed.conversations) && parsed.conversations.length > 0) {
          const validConvs = parsed.conversations.filter(
            (conv) => conv && typeof conv.id === "string" && Array.isArray(conv.messages),
          );
          for (const conv of validConvs) {
            persistConversation(conv, validConvs);
          }
          setConversations(validConvs);
          if (validConvs[0]) setActiveConvId(validConvs[0].id);
          showToast("Backup imported successfully", "success");
        } else if (Array.isArray(parsed.savedGames) || Array.isArray(parsed.savedImages)) {
          showToast("Games and artwork imported", "success");
        } else {
          showToast("This file does not contain valid backup data.", "error");
        }
      } catch {
        showToast("Could not read the backup file.", "error");
      }
    },
    [persistConversation, persistGame, persistImage, persistSettings, showToast],
  );

  const handleCreateSavedGame = useCallback(
    async (prompt: string): Promise<SavedGameItem | null> => {
      try {
        const starter = matchStarterGameByPrompt(prompt);
        let gameTitle = starter?.title ?? "";
        let gameDesc = starter?.description ?? "";
        let gameHtml = starter?.html ?? "";

        if (!starter) {
          const res = await fetch("/api/game/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt }),
          });
          const data = (await res.json().catch(() => null)) as {
            title?: string;
            description?: string;
            html?: string;
            error?: string;
          } | null;
          if (!res.ok || !data?.html) {
            showToast(data?.error || "Could not create the game right now.", "error");
            return null;
          }
          gameTitle = data.title || "SIA Game";
          gameDesc = data.description || "Ready to play right away.";
          gameHtml = data.html;
        }
        const nowTs = Date.now();
        const item: SavedGameItem = {
          id: `game_${nowTs}_${Math.random().toString(36).slice(2, 6)}`,
          title: gameTitle,
          description: gameDesc,
          html: gameHtml,
          prompt,
          createdAt: nowTs,
          updatedAt: nowTs,
          editCount: 0,
        };
        setSavedGames((prev) => {
          const next = [item, ...prev];
          if (!cloudUidRef.current) saveGuestGames(next);
          return next;
        });
        if (cloudUidRef.current) {
          await persistGame(item);
        }
        showToast(`Created and saved "${item.title}"`, "success");
        return item;
      } catch {
        showToast("Could not reach the server to build the game.", "error");
        return null;
      }
    },
    [persistGame, showToast],
  );

  const handleEditSavedGame = useCallback(
    async (game: SavedGameItem, instruction: string): Promise<SavedGameItem | null> => {
      try {
        const res = await fetch("/api/game/edit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: game.title,
            html: game.html,
            instruction,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          title?: string;
          description?: string;
          html?: string;
          error?: string;
        } | null;
        if (!res.ok || !data?.html) {
          showToast(data?.error || "Could not edit the game right now.", "error");
          return null;
        }
        const updated: SavedGameItem = {
          ...game,
          title: data.title || game.title,
          description: data.description || game.description,
          html: data.html,
          updatedAt: Date.now(),
          editCount: (game.editCount || 0) + 1,
        };
        setSavedGames((prev) => {
          const exists = prev.some((g) => g.id === updated.id);
          const list = exists
            ? prev.map((g) => (g.id === updated.id ? updated : g))
            : [updated, ...prev];
          const sorted = list.sort((a, b) => b.updatedAt - a.updatedAt);
          if (!cloudUidRef.current) saveGuestGames(sorted);
          return sorted;
        });
        if (cloudUidRef.current) {
          await persistGame(updated);
        }
        return updated;
      } catch {
        showToast("Could not reach the server to edit the game.", "error");
        return null;
      }
    },
    [persistGame, showToast],
  );

  const handleEditChatGame = useCallback(
    async (msgId: string, game: GeneratedGamePayload, instruction: string) => {
      const targetId = game.id || `game_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const existing = savedGames.find((g) => g.id === targetId);
      const base: SavedGameItem = existing ?? {
        id: targetId,
        title: game.title,
        description: game.description,
        html: game.html,
        prompt: game.prompt,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        editCount: 0,
      };
      const updated = await handleEditSavedGame(base, instruction);
      if (!updated || !activeConversation) return;

      const updatedMsgs = activeConversation.messages.map((m) =>
        m.id === msgId
          ? {
              ...m,
              generatedGame: {
                id: updated.id,
                title: updated.title,
                description: updated.description,
                html: updated.html,
                prompt: updated.prompt,
                updatedAt: updated.updatedAt,
              },
            }
          : m,
      );
      upsertConversation({
        ...activeConversation,
        updatedAt: Date.now(),
        messages: updatedMsgs,
      });
      showToast(`Updated "${updated.title}" and saved to gallery`, "success");
    },
    [activeConversation, handleEditSavedGame, savedGames, showToast, upsertConversation],
  );

  const handleDeleteSavedGame = useCallback(
    (id: string) => {
      setSavedGames((prev) => {
        const next = prev.filter((g) => g.id !== id);
        if (!cloudUidRef.current) saveGuestGames(next);
        return next;
      });
      if (cloudUidRef.current) {
        deleteUserCloudGame(cloudUidRef.current, id).catch(() => {});
      }
      showToast("Game removed from gallery", "info");
    },
    [showToast],
  );

  const handleCreateSavedImage = useCallback(
    async (prompt: string, style: ImageStyleId): Promise<SavedImageItem | null> => {
      try {
        const generated = await generateOpenSourceImage(prompt, style);
        const item: SavedImageItem = {
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: generated.title,
          description: generated.description,
          svg: generated.svg,
          dataUrl: generated.dataUrl,
          mimeType: generated.mimeType,
          sourceModel: generated.sourceModel,
          enhancedPrompt: generated.enhancedPrompt,
          prompt,
          style: generated.style,
          createdAt: Date.now(),
        };
        setSavedImages((prev) => {
          const next = [item, ...prev];
          if (!cloudUidRef.current) saveGuestImages(next);
          return next;
        });
        if (cloudUidRef.current) {
          await persistImage(item);
        }
        showToast(`Created and saved "${item.title}"`, "success");
        return item;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not connect to generate the image.";
        showToast(msg, "error");
        return null;
      }
    },
    [persistImage, showToast],
  );

  const handleDeleteSavedImage = useCallback(
    (id: string) => {
      setSavedImages((prev) => {
        const next = prev.filter((img) => img.id !== id);
        if (!cloudUidRef.current) saveGuestImages(next);
        return next;
      });
      if (cloudUidRef.current) {
        deleteUserCloudImage(cloudUidRef.current, id).catch(() => {});
      }
      showToast("Artwork removed from gallery", "info");
    },
    [showToast],
  );

  const handleConfirmClearAll = useCallback(async () => {
    const uid = cloudUidRef.current;
    if (uid) {
      await clearAllUserCloudConversations(uid).catch(() => {});
    } else {
      clearGuestSession();
    }
    const fresh = createNewConversation(uid ? "New chat" : "Temporary chat");
    persistConversation(fresh, [fresh]);
    setConversations([fresh]);
    setActiveConvId(fresh.id);
    setInspection(null);
    setLastFrame(null);
    setConfirmClearOpen(false);
    showToast("All chats cleared", "info");
  }, [persistConversation, showToast]);

  const handleLaunchGuide = useCallback(
    (template: { mode: "vision" | "chat"; goal: string }) => {
      if (template.mode === "vision") {
        setVisionGoalText(template.goal);
        setActiveTab("vision");
      } else {
        setActiveTab("chat");
        void handleSendMessage(template.goal);
      }
    },
    [handleSendMessage],
  );

  const handleCloseVoiceCall = useCallback(
    (turns: VoiceTranscriptTurn[]) => {
      setVoiceCallOpen(false);
      setVoiceWakeTriggered(false);
      setVoiceInitialCommand("");
      if (!activeConversation || turns.length === 0) return;

      const baseTime = Date.now();
      const appended: ChatMessage[] = turns.map((turn, idx) => ({
        id: `m_voice_${baseTime}_${idx}`,
        role: turn.role,
        content: turn.content,
        createdAt: baseTime + idx,
        engineUsed: turn.role === "assistant" ? "gemini-4-live" : undefined,
        routeReason: turn.role === "assistant" ? "live" : undefined,
      }));

      const firstUserTurn = turns.find((t) => t.role === "user");
      const nextTitle =
        activeConversation.messages.length === 0 && firstUserTurn
          ? deriveConversationTitle(firstUserTurn.content)
          : activeConversation.title;

      upsertConversation({
        ...activeConversation,
        title: nextTitle,
        updatedAt: baseTime + turns.length,
        messages: [...activeConversation.messages, ...appended],
      });
      showToast("Voice call transcript saved to memory", "success");
    },
    [activeConversation, showToast, upsertConversation],
  );

  const handleRequestScreenFromVoice = useCallback(async () => {
    try {
      const stream = await startScreenShareStream();
      setLiveStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return stream;
      });
      setLiveSource("screen");
      lastSignatureRef.current = null;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          setLiveStream(null);
          setLiveSource(null);
          setAutoWatchEnabled(false);
          lastSignatureRef.current = null;
        };
      }
      showToast("Your screen is now visible in the call", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not share screen.", "error");
    }
  }, [showToast]);

  const currentModelInfo =
    MODEL_MODES.find((m) => m.id === settings.modelMode) ?? MODEL_MODES[0];

  if (!hydrated) {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-white text-slate-500 dark:bg-[#141416] dark:text-zinc-400">
        <div className="flex items-center gap-3">
          <SiaMark size="md" />
          <span className="text-sm font-medium">Starting SIA...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-white text-slate-900 dark:bg-[#141416] dark:text-zinc-100">
      {/* Persistent hidden video element so screen capture works across all tabs */}
      <video
        ref={hiddenCaptureVideoRef}
        autoPlay
        playsInline
        muted
        className="pointer-events-none fixed -top-[9999px] h-1 w-1 opacity-0"
        aria-hidden="true"
      />

      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* ChatGPT-Style Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[276px] max-w-[84vw] shrink-0 flex-col border-r border-slate-200/80 bg-[#f9f9f9] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-all duration-200 dark:border-zinc-800/80 dark:bg-[#171719] lg:static lg:max-w-none lg:pb-0 lg:pt-0 ${
          mobileSidebarOpen ? "translate-x-0 shadow-2xl lg:shadow-none" : "-translate-x-full lg:translate-x-0"
        } ${desktopSidebarOpen ? "lg:w-[264px]" : "lg:w-0 lg:overflow-hidden lg:border-r-0"}`}
      >
        {/* Sidebar Header */}
        <div className="flex h-14 shrink-0 items-center justify-between px-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab("chat");
              setMobileSidebarOpen(false);
            }}
            className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-200/60 dark:hover:bg-zinc-800"
          >
            <SiaMark size="sm" />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
              SIA
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDesktopSidebarOpen(false);
              setMobileSidebarOpen(false);
            }}
            aria-label="Hide sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <PanelRightClose className="h-4.5 w-4.5 rotate-180" />
          </button>
        </div>

        {/* New Chat + Search */}
        <div className="space-y-1.5 px-2.5 pb-2">
          <button
            type="button"
            onClick={handleNewConversation}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-200/70 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <SquarePen className="h-4 w-4 shrink-0" />
            <span>New chat</span>
          </button>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats"
              className="w-full rounded-xl bg-transparent py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-500 hover:bg-slate-200/50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-300 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:hover:bg-zinc-800/60 dark:focus:bg-zinc-900 dark:focus:ring-zinc-700"
            />
          </div>
        </div>

        {/* Time-Grouped Conversation List */}
        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
          {groupedConversations.map((group) => (
            <div key={group.label} className="mb-4">
              <div className="mb-1 px-2.5 text-[11px] font-medium text-slate-500 dark:text-zinc-500">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((conv) => {
                  const isSelected = activeTab === "chat" && activeConversation?.id === conv.id;
                  const isRenaming = renamingId === conv.id;
                  return (
                    <div
                      key={conv.id}
                      onClick={() => {
                        if (isRenaming) return;
                        setActiveConvId(conv.id);
                        setActiveTab("chat");
                        setMobileSidebarOpen(false);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (!isRenaming && (e.key === "Enter" || e.key === " ")) {
                          setActiveConvId(conv.id);
                          setActiveTab("chat");
                        }
                      }}
                      className={`group flex cursor-pointer items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-sm transition-colors ${
                        isSelected
                          ? "bg-slate-200/80 font-medium text-slate-950 dark:bg-zinc-800 dark:text-white"
                          : "text-slate-700 hover:bg-slate-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      {isRenaming ? (
                        <div className="flex flex-1 items-center gap-1">
                          <input
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleCommitRename(conv);
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full rounded bg-white px-2 py-0.5 text-xs text-slate-900 focus:outline-none dark:bg-zinc-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCommitRename(conv);
                            }}
                            className="p-0.5 text-slate-600 dark:text-zinc-300"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="truncate text-[13px]">{conv.title}</span>
                          <div className="flex shrink-0 items-center gap-0.5 opacity-90 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={(e) => handleTogglePin(conv, e)}
                              aria-label={conv.pinned ? "Unpin" : "Pin"}
                              className={`rounded p-1 hover:bg-slate-300/60 dark:hover:bg-zinc-700 ${
                                conv.pinned ? "text-slate-900 dark:text-white opacity-100" : "text-slate-500 dark:text-zinc-400"
                              }`}
                            >
                              <Pin className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRenamingId(conv.id);
                                setRenameValue(conv.title);
                              }}
                              aria-label="Rename"
                              className="rounded p-1 text-slate-500 hover:bg-slate-300/60 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteConversation(conv.id, e)}
                              aria-label="Delete"
                              className="rounded p-1 text-slate-500 hover:bg-slate-300/60 hover:text-red-600 dark:text-zinc-400 dark:hover:bg-zinc-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Sidebar Footer Tools */}
        <div className="shrink-0 space-y-0.5 border-t border-slate-200/80 p-2 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => {
              setActiveTab("arcade");
              setMobileSidebarOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "arcade"
                ? "bg-slate-200/80 text-slate-950 dark:bg-zinc-800 dark:text-white"
                : "text-slate-600 hover:bg-slate-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Gamepad2 className="h-4 w-4 shrink-0" />
              <span>Games & Art</span>
            </span>
            {savedGames.length + savedImages.length > 0 && (
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                {savedGames.length + savedImages.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("vision");
              setMobileSidebarOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "vision"
                ? "bg-slate-200/80 text-slate-950 dark:bg-zinc-800 dark:text-white"
                : "text-slate-600 hover:bg-slate-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
            }`}
          >
            <Monitor className="h-4 w-4 shrink-0" />
            <span>Screen & Vision</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("memory");
              setMobileSidebarOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "memory"
                ? "bg-slate-200/80 text-slate-950 dark:bg-zinc-800 dark:text-white"
                : "text-slate-600 hover:bg-slate-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
            }`}
          >
            <Database className="h-4 w-4 shrink-0" />
            <span>Memory & Settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("guides");
              setMobileSidebarOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "guides"
                ? "bg-slate-200/80 text-slate-950 dark:bg-zinc-800 dark:text-white"
                : "text-slate-600 hover:bg-slate-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>Quick Helpers</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("desktop");
              setMobileSidebarOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "desktop"
                ? "bg-slate-200/80 text-slate-950 dark:bg-zinc-800 dark:text-white"
                : "text-slate-600 hover:bg-slate-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
            }`}
          >
            <Laptop className="h-4 w-4 shrink-0" />
            <span>Phone, PC & Wake</span>
          </button>

          {!pwa.isInstalled && (
            <button
              type="button"
              onClick={async () => {
                setMobileSidebarOpen(false);
                if (pwa.isInstallable) {
                  const ok = await pwa.install();
                  if (ok) {
                    showToast("SIA installed on your device", "success");
                    return;
                  }
                }
                setInstallModalOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-950/40"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>Install SIA on device</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleUpdateSettings({ darkMode: !settings.darkMode })}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
          >
            {settings.darkMode ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
            <span>{settings.darkMode ? "Light mode" : "Dark mode"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileSidebarOpen(false);
              setAuthModalOpen(true);
            }}
            className="mt-1 flex w-full items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            {authUser?.photoURL ? (
              <img
                src={authUser.photoURL}
                alt={authUser.displayName || "Your account"}
                referrerPolicy="no-referrer"
                className="h-5 w-5 rounded-full object-cover"
              />
            ) : authUser ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <LogIn className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
            )}
            <span className="truncate">
              {authUser
                ? authUser.displayName || authUser.email || "My account"
                : "Sign in / Privacy"}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Minimal Slim ChatGPT-Style Top Header */}
        <header className="z-20 flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/50 bg-white px-2.5 pt-[env(safe-area-inset-top)] dark:border-zinc-800/50 dark:bg-[#141416] sm:px-5 lg:border-transparent">
          <div className="flex h-13 shrink-0 items-center gap-1.5 sm:h-14 sm:gap-2">
            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(true)}
                aria-label="Show sidebar"
                className="hidden h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800 lg:inline-flex"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={handleNewConversation}
                aria-label="New chat"
                className="hidden h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800 lg:inline-flex"
              >
                <Plus className="h-5 w-5" />
              </button>
            )}

            {/* ChatGPT-Style Model Selector */}
            <div className="relative" ref={modelMenuRef}>
              <button
                type="button"
                onClick={() => setModelMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <span>{currentModelInfo.label}</span>
                <ChevronDown className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
              </button>

              {modelMenuOpen && (
                <div className="absolute top-11 left-0 z-30 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
                  {MODEL_MODES.map((m) => {
                    const active = settings.modelMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          handleUpdateSettings({
                            modelMode: m.id,
                            reasoningDepth: m.id === "gemini-helium" ? "deep" : m.id === "gemini-3.5-flash-lite" ? "fast" : "balanced",
                          });
                          setModelMenuOpen(false);
                        }}
                        className="flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-zinc-800"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {m.label}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                            {m.desc}
                          </div>
                        </div>
                        {active && <Check className="mt-1 h-4 w-4 shrink-0 text-slate-900 dark:text-white" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {liveStream && (
              <button
                type="button"
                onClick={stopLiveStream}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
              >
                <MonitorOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Stop screen</span>
              </button>
            )}

            {!pwa.isInstalled && (
              <button
                type="button"
                onClick={async () => {
                  if (pwa.isInstallable) {
                    const ok = await pwa.install();
                    if (ok) {
                      showToast("SIA installed on your device", "success");
                      return;
                    }
                  }
                  setInstallModalOpen(true);
                }}
                aria-label="Install SIA on phone or desktop"
                className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-violet-700 transition-colors hover:bg-violet-100 dark:border-violet-800/70 dark:bg-violet-950/40 dark:text-violet-300 whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-3 sm:text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              aria-label={authUser ? "My account and privacy" : "Sign in"}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                authUser && authUser.emailVerified
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              }`}
            >
              {authUser?.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || "Your account"}
                  referrerPolicy="no-referrer"
                  className="h-4.5 w-4.5 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {authUser ? (authUser.displayName?.split(" ")[0] || "Account") : "Sign in"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab(activeTab === "vision" ? "chat" : "vision")}
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:inline-flex ${
                activeTab === "vision"
                  ? "border-slate-900 bg-slate-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                  : "border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Screen</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setVoiceWakeTriggered(false);
                setVoiceInitialCommand("");
                setVoiceCallOpen(true);
              }}
              title={wakeWord.listening ? `"Hey SIA" wake word is active — ${DEFAULT_WAKE_GREETING}` : "Start live voice call"}
              className="relative inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 whitespace-nowrap shrink-0 sm:px-3.5"
            >
              <AudioLines className="h-3.5 w-3.5" />
              <span className="hidden min-[380px]:inline">Talk</span>
              {wakeWord.listening && (
                <span
                  aria-label="Hey SIA listening active"
                  className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-violet-500 ring-2 ring-white dark:ring-[#141416]"
                />
              )}
            </button>
          </div>
        </header>

        {/* Guest Ephemeral Privacy Banner */}
        {!authUser?.emailVerified && !guestBannerDismissed && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 bg-amber-50/90 px-3 py-2 text-[11px] text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/35 dark:text-amber-100 sm:px-5 sm:text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <EyeOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="leading-snug">
                {authUser && !authUser.emailVerified
                  ? "Verify your email link to start saving your data privately."
                  : "Guest mode — SIA will forget your chats and memory when you leave."}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-full bg-amber-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950"
              >
                {authUser && !authUser.emailVerified ? "Verify email" : "Save privately"}
              </button>
              <button
                type="button"
                onClick={() => setGuestBannerDismissed(true)}
                aria-label="Dismiss notice"
                className="rounded-full p-1 text-amber-700 hover:bg-amber-200/60 dark:text-amber-300 dark:hover:bg-amber-900/50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active View */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {activeTab === "chat" && (
            <div className={`grid h-full min-h-0 ${liveStream ? "lg:grid-cols-12" : "grid-cols-1"}`}>
              <div className={`min-h-0 ${liveStream ? "lg:col-span-7" : ""}`}>
                <ChatPanel
                  messages={activeConversation?.messages ?? []}
                  isStreaming={isStreaming}
                  streamingText={streamingText}
                  streamingThought={streamingThought}
                  streamingEngine={streamingEngine}
                  streamingRouteReason={streamingRouteReason}
                  streamingFailover={streamingFailover}
                  streamingStatusLabel={streamingStatusLabel}
                  pendingImage={pendingImage}
                  hasLiveScreen={Boolean(liveStream)}
                  settings={settings}
                  onUpdateSettings={handleUpdateSettings}
                  onSendMessage={handleSendMessage}
                  onEditChatGame={handleEditChatGame}
                  onStopStreaming={handleStopStreaming}
                  onRegenerate={handleRegenerate}
                  onAttachFile={handleAttachChatFile}
                  onCaptureCurrentScreen={handleCaptureToChat}
                  onClearPendingImage={handleClearPendingImage}
                  onOpenVisionTab={handleOpenVisionTab}
                  onOpenDesktopTab={handleOpenDesktopTab}
                  onOpenVoiceCall={handleOpenVoiceCall}
                  onSpeakText={handleSpeakText}
                  isSpeaking={isSpeaking}
                  speakingMsgId={speakingMsgId}
                  onStopSpeaking={handleStopSpeaking}
                  onNotify={showToast}
                />
              </div>

              {liveStream && (
                <div className="hidden min-h-0 border-l border-slate-200 dark:border-zinc-800 lg:col-span-5 lg:block">
                  <ScreenWorkspace
                    videoRef={displayVideoRef}
                    isLiveActive={Boolean(liveStream)}
                    liveSource={liveSource}
                    lastFrame={lastFrame}
                    inspection={inspection}
                    isInspecting={isInspecting}
                    autoWatchEnabled={autoWatchEnabled}
                    autoWatchIntervalSec={settings.autoWatchIntervalSec}
                    goalText={visionGoalText}
                    screenShareError={screenShareError}
                    onDismissScreenShareError={() => setScreenShareError(null)}
                    onGoalTextChange={setVisionGoalText}
                    onStartScreenShare={handleStartScreenShare}
                    onStartCamera={() => void handleStartCamera()}
                    onFlipCamera={handleFlipCamera}
                    cameraFacing={cameraFacing}
                    onStopLive={stopLiveStream}
                    onInspectNow={handleInspectNow}
                    onToggleAutoWatch={() => setAutoWatchEnabled((v) => !v)}
                    onChangeInterval={(sec) => handleUpdateSettings({ autoWatchIntervalSec: sec })}
                    onUploadFile={(f) => handleUploadFrameFile(f, "vision")}
                    onClearFrame={() => {
                      setLastFrame(null);
                      setInspection(null);
                    }}
                    onSendInspectionToChat={handleSendInspectionToChat}
                    onQuickHelpWithoutScreen={(prompt) => {
                      setActiveTab("chat");
                      void handleSendMessage(prompt);
                    }}
                    onSpeakText={handleSpeakText}
                    compact
                  />
                </div>
              )}
            </div>
          )}

          {activeTab === "arcade" && (
            <ArcadeView
              games={savedGames}
              images={savedImages}
              onCreateGame={handleCreateSavedGame}
              onEditGame={handleEditSavedGame}
              onDeleteGame={handleDeleteSavedGame}
              onCreateImage={handleCreateSavedImage}
              onDeleteImage={handleDeleteSavedImage}
              onExportBackup={handleExportBackup}
              onNotify={showToast}
            />
          )}

          {activeTab === "vision" && (
            <ScreenWorkspace
              videoRef={displayVideoRef}
              isLiveActive={Boolean(liveStream)}
              liveSource={liveSource}
              lastFrame={lastFrame}
              inspection={inspection}
              isInspecting={isInspecting}
              autoWatchEnabled={autoWatchEnabled}
              autoWatchIntervalSec={settings.autoWatchIntervalSec}
              goalText={visionGoalText}
              screenShareError={screenShareError}
              onDismissScreenShareError={() => setScreenShareError(null)}
              onGoalTextChange={setVisionGoalText}
              onStartScreenShare={handleStartScreenShare}
              onStartCamera={() => void handleStartCamera()}
              onFlipCamera={handleFlipCamera}
              cameraFacing={cameraFacing}
              onStopLive={stopLiveStream}
              onInspectNow={handleInspectNow}
              onToggleAutoWatch={() => setAutoWatchEnabled((v) => !v)}
              onChangeInterval={(sec) => handleUpdateSettings({ autoWatchIntervalSec: sec })}
              onUploadFile={(f) => handleUploadFrameFile(f, "vision")}
              onClearFrame={() => {
                setLastFrame(null);
                setInspection(null);
              }}
              onSendInspectionToChat={handleSendInspectionToChat}
              onQuickHelpWithoutScreen={(prompt) => {
                setActiveTab("chat");
                void handleSendMessage(prompt);
              }}
              onSpeakText={handleSpeakText}
            />
          )}

          {activeTab === "memory" && (
            <MemoryView
              conversations={conversations}
              activeConversation={activeConversation}
              settings={settings}
              isCompacting={isCompacting}
              onUpdateSettings={handleUpdateSettings}
              onCompactActive={() => {
                if (activeConversation) {
                  void runMemoryCompaction(activeConversation, true);
                }
              }}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onClearAllData={() => setConfirmClearOpen(true)}
            />
          )}

          {activeTab === "guides" && <GuidesView onLaunchGuide={handleLaunchGuide} />}

          {activeTab === "desktop" && (
            <DesktopView
              isInstallable={pwa.isInstallable}
              isInstalled={pwa.isInstalled}
              isIOS={pwa.isIOS}
              onInstallApp={pwa.install}
              autoOpenEnabled={autoOpenEnabled}
              onToggleAutoOpen={handleToggleAutoOpen}
              onOpenPermissionsModal={() => setPermissionsModalOpen(true)}
              pcHelperConnected={pcHelperConnected}
              onRefreshHelperStatus={refreshHelperStatus}
              onDownloadHelperBundle={handleDownloadHelperBundle}
              wakeWordEnabled={wakeWordEnabled}
              wakeWordSupported={wakeWord.supported}
              wakeWordListening={wakeWord.listening}
              wakeWordLastHeard={wakeWord.lastHeard}
              wakeWordError={wakeWord.error}
              onToggleWakeWord={handleToggleWakeWord}
              onTestWakeWord={wakeWord.triggerManually}
              onOpenVisionTab={() => setActiveTab("vision")}
              onOpenInstallModal={() => setInstallModalOpen(true)}
              onNotify={showToast}
            />
          )}
        </main>

        {/* Thumb-Friendly Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="z-20 flex shrink-0 items-center justify-around border-t border-slate-200/80 bg-white/95 px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#141416]/95 lg:hidden"
        >
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-semibold transition-colors ${
              activeTab === "chat"
                ? "text-slate-950 dark:text-white"
                : "text-slate-500 dark:text-zinc-400"
            }`}
          >
            <SquarePen className="h-5 w-5" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("arcade")}
            className={`flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-semibold transition-colors ${
              activeTab === "arcade"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-500 dark:text-zinc-400"
            }`}
          >
            <Gamepad2 className="h-5 w-5" />
            <span>Games</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setVoiceWakeTriggered(false);
              setVoiceInitialCommand("");
              setVoiceCallOpen(true);
            }}
            aria-label="Live voice call"
            className="flex min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-0.5"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-violet-600 text-white shadow-md shadow-violet-600/30 active:scale-95">
              <AudioLines className="h-5 w-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("vision")}
            className={`flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-semibold transition-colors ${
              activeTab === "vision"
                ? "text-blue-600 dark:text-blue-400"
                : "text-slate-500 dark:text-zinc-400"
            }`}
          >
            <Monitor className="h-5 w-5" />
            <span>Screen</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("memory")}
            className={`flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-semibold transition-colors ${
              activeTab === "memory"
                ? "text-slate-950 dark:text-white"
                : "text-slate-500 dark:text-zinc-400"
            }`}
          >
            <Database className="h-5 w-5" />
            <span>Memory</span>
          </button>
        </nav>
      </div>

      {!isOnline && (
        <div className="fixed bottom-20 left-3 z-50 flex items-center gap-2 rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg lg:bottom-4 lg:left-4">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Offline — saved chats remain available</span>
        </div>
      )}

      {/* Confirm Clear Modal */}
      {confirmClearOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Clear all conversations?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
              All saved conversations and summaries on this account or session will be permanently deleted. Exporting a backup first is recommended.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete all
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Voice Call Overlay */}
      <LiveVoiceModal
        open={voiceCallOpen}
        onClose={handleCloseVoiceCall}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        memoryContext={activeConversation?.memorySummary ?? ""}
        liveStream={liveStream}
        captureVideoRef={hiddenCaptureVideoRef}
        onRequestScreenShare={handleRequestScreenFromVoice}
        onStopScreenShare={stopLiveStream}
        wakeTriggered={voiceWakeTriggered}
        initialUserCommand={voiceInitialCommand}
        autoOpenEnabled={autoOpenEnabled}
        pcHelperConnected={pcHelperConnected}
        onHelperStatusChange={setPcHelperConnected}
        onDownloadHelperBundle={handleDownloadHelperBundle}
        onOpenDesktopTab={() => setActiveTab("desktop")}
        onCreateGame={handleCreateSavedGame}
        onCreateImage={handleCreateSavedImage}
        onNavigateTab={setActiveTab}
        onCreateNewChat={handleNewConversation}
      />

      {/* One-Time Automatic Permissions Onboarding Modal */}
      <PermissionsModal
        open={permissionsModalOpen}
        pcHelperConnected={pcHelperConnected}
        initialAutoOpen={autoOpenEnabled}
        initialWakeWord={wakeWordEnabled}
        onApprove={handleApprovePermissions}
        onDismiss={handleDismissPermissions}
        onDownloadHelperBundle={handleDownloadHelperBundle}
      />

      {/* Install SIA App Modal */}
      <InstallAppModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        isInstallable={pwa.isInstallable}
        isInstalled={pwa.isInstalled}
        isIOS={pwa.isIOS}
        onInstallApp={pwa.install}
        onOpenDesktopTab={() => setActiveTab("desktop")}
      />

      {/* Private Account & Guest Privacy Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        user={authUser}
        isGuestMode={!authUser?.emailVerified}
        onClearGuestSession={handleClearGuestSession}
        onEmailVerifiedRefresh={handleEmailVerifiedRefresh}
        onNotify={showToast}
      />

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed bottom-20 left-3 right-3 z-50 flex flex-col gap-2 lg:bottom-4 lg:left-auto lg:right-4">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-xl border px-4 py-2.5 text-xs font-medium shadow-lg ${
                t.tone === "error"
                  ? "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
                  : t.tone === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
                    : "border-slate-200 bg-white text-slate-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
