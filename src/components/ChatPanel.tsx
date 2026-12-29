import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  AudioLines,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Gamepad2,
  Globe,
  ImagePlus,
  Laptop,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  TrendingUp,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import {
  IMAGE_STYLES,
  type AppSettings,
  type CapturedFrame,
  type ChatMessage,
  type ComposerMode,
  type GeneratedGamePayload,
  type ImageStyleId,
  type ReplyActionMode,
} from "../types/app";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { GameEmbedCard } from "./GameEmbedCard";
import { GeneratedImageCard } from "./GeneratedImageCard";
import {
  PERSONAS,
  PersonaAvatar,
  PersonaStage,
  type PersonaId,
  type PersonaMood,
} from "./PersonaAvatar";
import { SiaMark } from "./SiaMark";
import { SiaMotionOrb } from "./SiaMotionOrb";

interface ChatPanelProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  streamingText: string;
  streamingThought: string;
  streamingEngine: string;
  streamingRouteReason: string;
  streamingFailover: boolean;
  streamingStatusLabel?: string;
  pendingImage: CapturedFrame | null;
  hasLiveScreen: boolean;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSendMessage: (
    text: string,
    options?: {
      isContinuation?: boolean;
      actionMode?: ReplyActionMode;
      composerMode?: ComposerMode;
      imageStyle?: ImageStyleId;
    },
  ) => void;
  onEditChatGame?: (
    msgId: string,
    game: GeneratedGamePayload,
    instruction: string,
  ) => Promise<void>;
  onStopStreaming: () => void;
  onRegenerate: () => void;
  onAttachFile: (file: File) => void;
  onCaptureCurrentScreen: () => void;
  onClearPendingImage: () => void;
  onOpenVisionTab: () => void;
  onOpenDesktopTab: () => void;
  onOpenVoiceCall: () => void;
  onSpeakText: (text: string, persona?: PersonaId, msgId?: string) => void;
  isSpeaking: boolean;
  speakingMsgId?: string | null;
  onStopSpeaking: () => void;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
}

const QUICK_STARTERS: Array<{
  title: string;
  prompt?: string;
  mode?: ComposerMode;
  action?: "voice";
}> = [
  {
    title: "Build a fast Snake game",
    prompt: "Create a fast, modern HTML5 Snake game with smooth controls",
    mode: "game",
  },
  {
    title: "Draw a cat in space",
    prompt: "A cute cat floating in space wearing an astronaut suit among stars and planets",
    mode: "image",
  },
  {
    title: "Draw a funny potato",
    prompt: "A funny smiling cartoon potato with soft shadows and a warm background",
    mode: "image",
  },
  {
    title: "Start a live voice call",
    action: "voice",
  },
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const ThinkingAccordion = memo(function ThinkingAccordion({
  thought,
  live = false,
}: {
  thought: string;
  live?: boolean;
}) {
  const [open, setOpen] = useState(live);

  useEffect(() => {
    if (live) setOpen(true);
  }, [live]);

  if (!thought.trim()) return null;

  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-zinc-800 dark:bg-zinc-900/60">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
      >
        <span className="inline-flex items-center gap-1.5">
          <Brain className={`h-3.5 w-3.5 ${live ? "text-blue-600 dark:text-blue-400" : ""}`} />
          <span>{live ? "SIA is thinking..." : "Thought summary"}</span>
        </span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="whitespace-pre-wrap border-t border-slate-200/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:border-zinc-800 dark:text-zinc-400">
          {thought}
        </div>
      )}
    </div>
  );
});

function getRouteLabel(routeReason?: string, engineUsed?: string): string {
  if (engineUsed === "game-builder") return "Instant game";
  if (engineUsed === "image-studio") return "Generated image";
  if (engineUsed === "instant-action") return "Quick action";
  if (routeReason === "failover") return "Auto failover";
  if (routeReason === "live" || engineUsed === "gemini-4-live") return "Live voice";
  if (routeReason === "deep") return "Deep reasoning";
  if (routeReason === "smart") return "Smart analysis";
  return "Instant reply";
}

function resolveMessagePersona(msg: ChatMessage): PersonaId {
  if (msg.generatedGame || msg.engineUsed === "game-builder") return "mick";
  if (msg.generatedImage || msg.engineUsed === "image-studio") return "artist";
  if (msg.routeReason === "live" || msg.engineUsed === "gemini-4-live") return "voice";
  return "chat";
}

function resolveStreamingPersona(statusLabel?: string): PersonaId {
  const s = (statusLabel ?? "").toLowerCase();
  if (/(game|build|لعبة|لعبتك|ألعاب)/.test(s)) return "mick";
  if (/(image|draw|paint|generat|صورة|رسم|يرسم|توليد)/.test(s)) return "artist";
  return "chat";
}

interface MessageItemProps {
  msg: ChatMessage;
  isLastAssistant: boolean;
  isStreaming: boolean;
  copiedId: string | null;
  isSpeaking: boolean;
  speakingMsgId?: string | null;
  onCopy: (id: string, text: string) => void;
  onSpeakText: (text: string, persona?: PersonaId, msgId?: string) => void;
  onStopSpeaking: () => void;
  onRegenerate: () => void;
  onSendMessage: ChatPanelProps["onSendMessage"];
  onEditChatGame?: ChatPanelProps["onEditChatGame"];
  onOpenDesktopTab: () => void;
}

const MessageItem = memo(function MessageItem({
  msg,
  isLastAssistant,
  isStreaming,
  copiedId,
  isSpeaking,
  speakingMsgId,
  onCopy,
  onSpeakText,
  onStopSpeaking,
  onRegenerate,
  onSendMessage,
  onEditChatGame,
  onOpenDesktopTab,
}: MessageItemProps) {
  if (msg.role === "user") {
    return (
      <div className="flex flex-col items-start [content-visibility:auto] [contain-intrinsic-size:auto_72px]">
        <div className="max-w-[92%] rounded-3xl bg-[#f4f4f4] px-4 py-2.5 text-[15px] leading-[1.7] text-slate-900 dark:bg-[#2a2a2d] dark:text-zinc-100 sm:max-w-[85%] sm:px-5 sm:py-3">
          {msg.imagePreview && (
            <img
              src={msg.imagePreview}
              alt="Attached image"
              referrerPolicy="no-referrer"
              className="mb-2.5 max-h-60 w-auto rounded-xl object-contain"
            />
          )}
          <p className="whitespace-pre-wrap">{msg.content}</p>
        </div>
      </div>
    );
  }

  const personaId = resolveMessagePersona(msg);
  const personaMeta = PERSONAS[personaId];
  const isThisSpeaking = isSpeaking && speakingMsgId === msg.id && personaMeta.hasVoice;
  const avatarMood: PersonaMood = msg.isError
    ? "error"
    : isThisSpeaking
      ? "speaking"
      : isLastAssistant && (msg.generatedGame || msg.generatedImage)
        ? "celebrating"
        : "idle";

  return (
    <article className="flex items-start gap-2.5 [content-visibility:auto] [contain-intrinsic-size:auto_140px] sm:gap-3.5">
      <PersonaAvatar
        persona={personaId}
        size="sm"
        mood={avatarMood}
        showMoodBadge={msg.isError || isThisSpeaking}
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-900 dark:text-zinc-100">SIA</span>
          {msg.isError && (
            <>
              <span className="text-slate-300 dark:text-zinc-600" aria-hidden="true">·</span>
              <span className="font-medium text-rose-600 dark:text-rose-400">Error</span>
            </>
          )}
        </div>
        {msg.thinkingSummary && <ThinkingAccordion thought={msg.thinkingSummary} />}

        {msg.content && (
          <div
            className={
              msg.isError
                ? "rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
                : "text-[15px] leading-[1.8]"
            }
          >
            <MarkdownRenderer content={msg.content} />
          </div>
        )}

        {/* Playable Lightweight Game Embed */}
        {msg.generatedGame && (
          <GameEmbedCard
            game={msg.generatedGame}
            defaultExpanded={isLastAssistant}
            onRegenerate={
              !isStreaming
                ? () =>
                    onSendMessage(msg.generatedGame!.prompt, {
                      composerMode: "game",
                    })
                : undefined
            }
            onEditGame={
              onEditChatGame && !isStreaming
                ? (game, instruction) => onEditChatGame(msg.id, game, instruction)
                : undefined
            }
          />
        )}

        {/* Generated Simple Illustration Card */}
        {msg.generatedImage && (
          <GeneratedImageCard
            image={msg.generatedImage}
            onRegenerate={
              !isStreaming
                ? () =>
                    onSendMessage(msg.generatedImage!.prompt, {
                      composerMode: "image",
                      imageStyle: msg.generatedImage!.style,
                    })
                : undefined
            }
          />
        )}

        {/* Direct App/Site Launch Action */}
        {msg.quickAction && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {msg.quickAction.launchedViaHelper && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                <span>{msg.quickAction.statusBadge || "Executed directly on your PC"}</span>
              </span>
            )}
            {!msg.quickAction.launchedViaHelper && msg.quickAction.statusBadge && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                <span>{msg.quickAction.statusBadge}</span>
              </span>
            )}

            {msg.quickAction.type === "url" && msg.quickAction.url && (
              <a
                href={msg.quickAction.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
              >
                <span>{msg.quickAction.label}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            {msg.quickAction.appScheme && msg.quickAction.appSchemeLabel && (
              <a
                href={msg.quickAction.appScheme}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Laptop className="h-3.5 w-3.5" />
                <span>{msg.quickAction.appSchemeLabel}</span>
              </a>
            )}

            {msg.quickAction.type === "desktop_only" && !msg.quickAction.launchedViaHelper && (
              <button
                type="button"
                onClick={onOpenDesktopTab}
                className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-700"
              >
                <Laptop className="h-3.5 w-3.5" />
                <span>{msg.quickAction.label}</span>
              </button>
            )}
          </div>
        )}

        {/* Web Search Grounding Sources */}
        {msg.citations && msg.citations.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <span className="font-medium text-slate-500 dark:text-zinc-400">Sources:</span>
            {msg.citations.map((cite) => (
              <a
                key={cite.url}
                href={cite.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-950 dark:text-zinc-300 dark:decoration-zinc-700 dark:hover:text-white"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="max-w-[210px] truncate">{cite.title || cite.url}</span>
              </a>
            ))}
          </div>
        )}

        {/* Minimal Action Row */}
        {!msg.isError && msg.content && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => onCopy(msg.id, msg.content)}
              title="Copy"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              {copiedId === msg.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
            </button>

            {personaMeta.hasVoice ? (
              <button
                type="button"
                onClick={() =>
                  isThisSpeaking
                    ? onStopSpeaking()
                    : onSpeakText(msg.content, personaId, msg.id)
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors ${
                  isThisSpeaking
                    ? "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                    : "hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{isThisSpeaking ? "Stop" : "Read aloud"}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-400 dark:text-zinc-500">
                <VolumeX className="h-3 w-3" />
                <span>Text only</span>
              </span>
            )}

            {isLastAssistant && !isStreaming && !msg.generatedGame && !msg.generatedImage && (
              <>
                <button
                  type="button"
                  onClick={onRegenerate}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Regenerate</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSendMessage("", { actionMode: "improve" })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>Improve</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSendMessage("", { actionMode: "simplify" })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Simplify</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSendMessage("", { actionMode: "continue", isContinuation: true })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <Play className="h-3 w-3" />
                  <span>Continue</span>
                </button>
              </>
            )}

            <span className="ml-auto text-[11px] text-slate-400 dark:text-zinc-500">
              {getRouteLabel(msg.routeReason, msg.engineUsed)}
              {msg.failoverApplied ? " · Auto failover" : ""}
            </span>
          </div>
        )}
      </div>
    </article>
  );
});

interface ChatComposerProps {
  isStreaming: boolean;
  pendingImage: CapturedFrame | null;
  hasLiveScreen: boolean;
  enableSearch: boolean;
  deepModeActive: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSendMessage: ChatPanelProps["onSendMessage"];
  onStopStreaming: () => void;
  onAttachFile: (file: File) => void;
  onCaptureCurrentScreen: () => void;
  onClearPendingImage: () => void;
  onOpenVisionTab: () => void;
  onOpenVoiceCall: () => void;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
}

// Isolated memoized composer so typing EVERY character never re-renders the message history!
const ChatComposer = memo(function ChatComposer({
  isStreaming,
  pendingImage,
  hasLiveScreen,
  enableSearch,
  deepModeActive,
  onUpdateSettings,
  onSendMessage,
  onStopStreaming,
  onAttachFile,
  onCaptureCurrentScreen,
  onClearPendingImage,
  onOpenVisionTab,
  onOpenVoiceCall,
  onNotify,
}: ChatComposerProps) {
  const [input, setInput] = useState("");
  const [composerMode, setComposerMode] = useState<ComposerMode>("chat");
  const [imageStyle, setImageStyle] = useState<ImageStyleId>("realistic");
  const [isListening, setIsListening] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!attachMenuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [attachMenuOpen]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isStreaming) return;
    const trimmed = input.trim();
    if (!trimmed && !pendingImage) return;
    onSendMessage(trimmed, {
      composerMode,
      imageStyle: composerMode === "image" ? imageStyle : undefined,
    });
    setInput("");
    setComposerMode("chat");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          onAttachFile(file);
          return;
        }
      }
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as Record<string, unknown>;
    const SpeechRecCtor = (win.SpeechRecognition || win.webkitSpeechRecognition) as
      | (new () => SpeechRecognitionInstance)
      | undefined;
    if (!SpeechRecCtor) {
      onNotify("Voice dictation isn't available in this browser. Try the live voice call button or type instead.", "info");
      return;
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = "en-US";
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const transcript = event.results[lastIdx]?.[0]?.transcript ?? "";
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const hasComposerContent = Boolean(input.trim() || pendingImage);
  const placeholder =
    composerMode === "game"
      ? "Describe your game... e.g., Snake, Pong, platformer..."
      : composerMode === "image"
        ? "Describe your image... e.g., a cat in space, sunset landscape..."
        : "Message SIA — ask anything, or say \"draw...\" or \"create a game...\"";

  return (
    <div className="shrink-0 bg-white px-2.5 pb-2 pt-1.5 dark:bg-[#141416] sm:px-6 sm:pb-4 sm:pt-2">
      <form onSubmit={handleSubmit} className="mx-auto w-full max-w-[760px]">
        {pendingImage && (
          <div className="mb-2 flex w-fit items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 pr-3 dark:border-zinc-700 dark:bg-zinc-900">
            <img
              src={pendingImage.dataUrl}
              alt="Attached image preview"
              referrerPolicy="no-referrer"
              className="h-11 w-14 rounded-xl object-cover"
            />
            <span className="text-xs font-medium text-slate-700 dark:text-zinc-200">
              Image ready to analyze
            </span>
            <button
              type="button"
              onClick={onClearPendingImage}
              aria-label="Remove image"
              className="rounded-full p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-zinc-700 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="relative flex flex-col rounded-[28px] border border-slate-200 bg-[#f4f4f4] px-3 py-2 shadow-sm transition-colors focus-within:border-slate-300 focus-within:bg-white dark:border-zinc-700/80 dark:bg-[#242426] dark:focus-within:border-zinc-600 dark:focus-within:bg-[#28282b]">
          {composerMode === "image" && (
            <div className="flex flex-wrap items-center gap-1.5 px-2 pb-1 pt-0.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Style:
              </span>
              {IMAGE_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setImageStyle(st.id)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    imageStyle === st.id
                      ? "bg-violet-600 text-white"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          )}
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholder}
            className="w-full resize-none bg-transparent px-3 pt-2 pb-1.5 text-base leading-relaxed text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-400 sm:text-[15px]"
          />

          <div className="flex items-center justify-between gap-1.5 pt-1 sm:gap-2">
            {/* Attach button kept outside horizontal scroll container so its popover never clips */}
            <div className="relative shrink-0" ref={menuRef}>
              <button
                type="button"
                onClick={() => setAttachMenuOpen((v) => !v)}
                aria-label="Add image or screen"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-200/80 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                <Plus className="h-5 w-5" />
              </button>

              {attachMenuOpen && (
                <div className="absolute bottom-11 left-0 z-30 w-52 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
                  <button
                    type="button"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <ImagePlus className="h-4 w-4 shrink-0" />
                    <span>Upload image</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      onCaptureCurrentScreen();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Monitor className="h-4 w-4 shrink-0" />
                    <span>{hasLiveScreen ? "Capture active screen" : "Share screen"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      onOpenVisionTab();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Globe className="h-4 w-4 shrink-0" />
                    <span>Open Screen Vision</span>
                  </button>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onAttachFile(f);
                e.target.value = "";
              }}
            />

            {/* Utility Controls — single swipeable horizontal strip on phones */}
            <div className="no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto">

              <button
                type="button"
                onClick={() => {
                  setComposerMode((m) => (m === "game" ? "chat" : "game"));
                  textareaRef.current?.focus();
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  composerMode === "game"
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-slate-600 hover:bg-slate-200/80 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                <Gamepad2 className="h-3.5 w-3.5" />
                <span>Game</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setComposerMode((m) => (m === "image" ? "chat" : "image"));
                  textareaRef.current?.focus();
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  composerMode === "image"
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-slate-600 hover:bg-slate-200/80 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Draw</span>
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ enableSearch: !enableSearch })}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  enableSearch
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-slate-600 hover:bg-slate-200/80 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Search</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    reasoningDepth: deepModeActive ? "balanced" : "deep",
                  })
                }
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  deepModeActive
                    ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-slate-600 hover:bg-slate-200/80 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }`}
              >
                <Brain className="h-3.5 w-3.5" />
                <span>Deep think</span>
              </button>
            </div>

            {/* Voice + Send Controls */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleVoiceInput}
                title={isListening ? "Stop dictation" : "Voice dictation"}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                  isListening
                    ? "bg-red-600 text-white"
                    : "text-slate-700 hover:bg-slate-200/80 dark:text-zinc-200 dark:hover:bg-zinc-700"
                }`}
              >
                {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  aria-label="Stop"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : hasComposerContent ? (
                <button
                  type="submit"
                  aria-label="Send"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  <ArrowUp className="h-4.5 w-4.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenVoiceCall}
                  title="Start a live voice call with SIA"
                  aria-label="Start live voice call"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  <AudioLines className="h-4.5 w-4.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <p className="mt-1.5 hidden text-center text-[11px] text-slate-400 dark:text-zinc-500 sm:mt-2 sm:block">
          SIA can create games, generate images, search the web, and help on your screen.
        </p>
      </form>
    </div>
  );
});

export function ChatPanel({
  messages,
  isStreaming,
  streamingText,
  streamingThought,
  streamingEngine,
  streamingRouteReason,
  streamingFailover,
  streamingStatusLabel,
  pendingImage,
  hasLiveScreen,
  settings,
  onUpdateSettings,
  onSendMessage,
  onEditChatGame,
  onStopStreaming,
  onRegenerate,
  onAttachFile,
  onCaptureCurrentScreen,
  onClearPendingImage,
  onOpenVisionTab,
  onOpenDesktopTab,
  onOpenVoiceCall,
  onSpeakText,
  isSpeaking,
  speakingMsgId,
  onStopSpeaking,
  onNotify,
}: ChatPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [streamPhase, setStreamPhase] = useState<"understanding" | "active">("understanding");
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const scrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isStreaming) {
      setStreamPhase("understanding");
      return;
    }
    setStreamPhase("understanding");
    const timer = window.setTimeout(() => setStreamPhase("active"), 1350);
    return () => window.clearTimeout(timer);
  }, [isStreaming]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  }, []);

  const scrollToBottomInstant = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = scrollContainerRef.current;
      if (el && stickToBottomRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
    };
  }, []);

  useEffect(() => {
    stickToBottomRef.current = true;
    scrollToBottomInstant();
  }, [messages.length, scrollToBottomInstant]);

  useEffect(() => {
    if (!isStreaming) return;
    scrollToBottomInstant();
  }, [isStreaming, streamingText, streamingThought, scrollToBottomInstant]);

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failure safely
    }
  }, []);

  const lastAssistantId =
    messages.length > 0 && messages[messages.length - 1].role === "assistant"
      ? messages[messages.length - 1].id
      : null;

  const isEmpty = messages.length === 0 && !isStreaming;
  const deepModeActive = settings.reasoningDepth === "deep";

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer?.types?.includes("Files")) {
      e.preventDefault();
      if (!isDraggingImage) setIsDraggingImage(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setIsDraggingImage(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onAttachFile(file);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex h-full min-h-0 flex-col bg-white dark:bg-[#141416]"
    >
      {isDraggingImage && (
        <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-blue-500/70 bg-blue-50/90 text-blue-900 dark:bg-zinc-900/90 dark:text-blue-200">
          <ImagePlus className="h-9 w-9" />
          <p className="mt-2 text-sm font-semibold">Drop any image here for SIA to inspect</p>
        </div>
      )}

      {/* Messages Canvas */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6"
      >
        <div
          className={`mx-auto flex w-full max-w-[760px] flex-col ${
            isEmpty ? "min-h-full justify-center py-10" : "space-y-7 py-8"
          }`}
        >
          {/* Welcome Screen — Clean ChatGPT-style */}
          {isEmpty && (
            <div className="flex flex-col items-center text-center">
              <SiaMark size="xl" className="shadow-md" />

              <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100 sm:text-3xl">
                How can I help you today?
              </h1>
              <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-zinc-400">
                Ask anything, draw images, build playable games, or start a live voice call.
              </p>

              <div className="mt-7 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                {QUICK_STARTERS.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => {
                      if (s.action === "voice") onOpenVoiceCall();
                      else if (s.prompt) onSendMessage(s.prompt, { composerMode: s.mode });
                    }}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3.5 text-left text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/70"
                  >
                    <span>{s.title}</span>
                    {s.action === "voice" && <AudioLines className="h-4.5 w-4.5 shrink-0 text-slate-400 dark:text-zinc-400" />}
                    {s.mode === "game" && <Gamepad2 className="h-4.5 w-4.5 shrink-0 text-slate-400 dark:text-zinc-400" />}
                    {s.mode === "image" && <ImagePlus className="h-4.5 w-4.5 shrink-0 text-slate-400 dark:text-zinc-400" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Memoized Conversation Turns */}
          {messages.map((msg) => (
            <MessageItem
              key={msg.id}
              msg={msg}
              isLastAssistant={lastAssistantId === msg.id}
              isStreaming={isStreaming}
              copiedId={copiedId}
              isSpeaking={isSpeaking}
              speakingMsgId={speakingMsgId}
              onCopy={handleCopy}
              onSpeakText={onSpeakText}
              onStopSpeaking={onStopSpeaking}
              onRegenerate={onRegenerate}
              onSendMessage={onSendMessage}
              onEditChatGame={onEditChatGame}
              onOpenDesktopTab={onOpenDesktopTab}
            />
          ))}

          {/* Streaming Live Reply with Official SIA Orb Video */}
          {isStreaming && (() => {
            const activePersona = resolveStreamingPersona(streamingStatusLabel);
            const activeMood: PersonaMood = streamingText
              ? "speaking"
              : streamPhase === "understanding"
                ? "understanding"
                : activePersona === "mick" || activePersona === "artist"
                  ? "working"
                  : streamingRouteReason === "deep" || streamingRouteReason === "smart"
                    ? "thinking"
                    : "waiting";

            return (
              <article className="flex items-start gap-2.5 sm:gap-3.5">
                {streamingText ? (
                  <SiaMotionOrb size="sm" active playbackRate={1.12} className="mt-0.5" />
                ) : (
                  <PersonaAvatar persona={activePersona} size="sm" mood="idle" className="mt-0.5" />
                )}
                <div className="min-w-0 flex-1 space-y-2.5">
                  {streamingThought && <ThinkingAccordion thought={streamingThought} live />}
                  {streamingText ? (
                    <>
                      <div className="mb-1 flex items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">SIA</span>
                      </div>
                      <div className="text-[15px] leading-[1.8]">
                        <MarkdownRenderer content={streamingText} />
                        <span className="sia-stream-cursor" aria-hidden="true" />
                      </div>
                    </>
                  ) : (
                    <PersonaStage
                      persona={activePersona}
                      mood={activeMood}
                      statusText={
                        streamingStatusLabel
                          ? `${streamingStatusLabel}${streamingFailover ? " (auto failover)" : ""}`
                          : undefined
                      }
                    />
                  )}
                  {!streamingText && streamingEngine && (
                    <span className="sr-only">{streamingEngine}</span>
                  )}
                </div>
              </article>
            );
          })()}
        </div>
      </div>

      {/* Isolated Memoized Composer */}
      <ChatComposer
        isStreaming={isStreaming}
        pendingImage={pendingImage}
        hasLiveScreen={hasLiveScreen}
        enableSearch={settings.enableSearch}
        deepModeActive={deepModeActive}
        onUpdateSettings={onUpdateSettings}
        onSendMessage={onSendMessage}
        onStopStreaming={onStopStreaming}
        onAttachFile={onAttachFile}
        onCaptureCurrentScreen={onCaptureCurrentScreen}
        onClearPendingImage={onClearPendingImage}
        onOpenVisionTab={onOpenVisionTab}
        onOpenVoiceCall={onOpenVoiceCall}
        onNotify={onNotify}
      />
    </div>
  );
}
