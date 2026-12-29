import React, { memo } from "react";
import { AlertTriangle, Check, VolumeX } from "lucide-react";
import type { VoiceName } from "../types/app";
import { SIA_LOGO_URL, SiaMotionOrb } from "./SiaMotionOrb";

export type PersonaId = "mick" | "artist" | "voice" | "chat";

export type PersonaMood =
  | "idle"
  | "waiting"
  | "understanding"
  | "thinking"
  | "working"
  | "speaking"
  | "celebrating"
  | "error";

export interface PersonaMoodMeta {
  id: PersonaMood;
  label: string;
  chipClass: string;
}

export const PERSONA_MOODS: Record<PersonaMood, PersonaMoodMeta> = {
  idle: {
    id: "idle",
    label: "Ready",
    chipClass: "text-slate-500 dark:text-zinc-400",
  },
  waiting: {
    id: "waiting",
    label: "Preparing",
    chipClass: "text-slate-600 dark:text-zinc-300",
  },
  understanding: {
    id: "understanding",
    label: "Understood",
    chipClass: "text-indigo-600 dark:text-indigo-300",
  },
  thinking: {
    id: "thinking",
    label: "Thinking",
    chipClass: "text-indigo-600 dark:text-indigo-300",
  },
  working: {
    id: "working",
    label: "Working",
    chipClass: "text-blue-600 dark:text-blue-300",
  },
  speaking: {
    id: "speaking",
    label: "Speaking",
    chipClass: "text-indigo-600 dark:text-indigo-300",
  },
  celebrating: {
    id: "celebrating",
    label: "Done",
    chipClass: "text-emerald-600 dark:text-emerald-400",
  },
  error: {
    id: "error",
    label: "Error",
    chipClass: "text-rose-600 dark:text-rose-400",
  },
};

export const PREVIEW_MOOD_ORDER: PersonaMood[] = [
  "waiting",
  "understanding",
  "thinking",
  "working",
  "speaking",
  "celebrating",
  "error",
];

export interface PersonaMeta {
  id: PersonaId;
  name: string;
  role: string;
  shortRole: string;
  personalityTitle: string;
  personalityBio: string;
  sampleLine: string;
  src: string;
  imgClass: string;
  bgClass: string;
  ringClass: string;
  glowColor: string;
  accentDotClass: string;
  accentTextClass: string;
  surfaceClass: string;
  badgeClass: string;
  hasVoice: boolean;
  voiceId?: VoiceName;
  voiceLabel: string;
  speechRate: number;
  speechPitch: number;
  voiceStyle: string;
  moodLabels: Partial<Record<PersonaMood, string>>;
}

const UNIFIED_SIA_STYLE = {
  src: SIA_LOGO_URL,
  imgClass: "scale-[1.28] object-center",
  bgClass: "bg-[#f0f0f0] dark:bg-[#18181d]",
  ringClass: "ring-slate-200/90 dark:ring-white/15",
  glowColor: "rgba(67, 97, 238, 0.45)",
  accentDotClass: "bg-indigo-500",
  accentTextClass: "text-slate-600 dark:text-zinc-300",
  surfaceClass:
    "border-slate-200/80 bg-slate-50/75 dark:border-zinc-800 dark:bg-zinc-900/60",
  badgeClass: "text-slate-600 dark:text-zinc-300",
};

export const PERSONAS: Record<PersonaId, PersonaMeta> = {
  mick: {
    id: "mick",
    name: "SIA",
    role: "Coding & Game Builder",
    shortRole: "Games & code",
    personalityTitle: "Games & Code",
    personalityBio: "Builds interactive HTML5 games and fixes code directly.",
    sampleLine: "Hi, I'm SIA and I'm ready to build your next game.",
    ...UNIFIED_SIA_STYLE,
    hasVoice: true,
    voiceId: "Puck",
    voiceLabel: "SIA voice · Energetic",
    speechRate: 1.06,
    speechPitch: 1.02,
    voiceStyle: "Clear, helpful, energetic English assistant voice",
    moodLabels: {
      waiting: "Preparing game...",
      understanding: "Got your game idea",
      thinking: "Designing game rules...",
      working: "Building and coding the game...",
      speaking: "Responding...",
      celebrating: "Your game is ready to play",
      error: "Hit a small snag — try fixing it",
    },
  },
  artist: {
    id: "artist",
    name: "SIA",
    role: "Image & Art Generation",
    shortRole: "Draw & design",
    personalityTitle: "Image Studio",
    personalityBio: "Turns your prompt into crisp images and illustrations.",
    sampleLine: "Hi, describe any image you imagine and I'll draw it for you.",
    ...UNIFIED_SIA_STYLE,
    hasVoice: true,
    voiceId: "Kore",
    voiceLabel: "SIA voice · Warm",
    speechRate: 1.0,
    speechPitch: 1.0,
    voiceStyle: "Warm, calm, refined English assistant voice",
    moodLabels: {
      waiting: "Preparing scene...",
      understanding: "Got your image description",
      thinking: "Refining composition and lighting...",
      working: "Generating your image...",
      speaking: "Responding...",
      celebrating: "Image created successfully",
      error: "Could not create image — try another prompt",
    },
  },
  voice: {
    id: "voice",
    name: "SIA",
    role: "Live Voice Conversation",
    shortRole: "Live voice",
    personalityTitle: "Live Voice",
    personalityBio: "Fast, natural voice conversation with real task execution.",
    sampleLine: "Hi, I'm live on voice — how can I help you?",
    ...UNIFIED_SIA_STYLE,
    hasVoice: true,
    voiceId: "Zephyr",
    voiceLabel: "SIA voice · Live",
    speechRate: 1.02,
    speechPitch: 0.98,
    voiceStyle: "Natural, crisp, friendly English assistant voice",
    moodLabels: {
      waiting: "Listening...",
      understanding: "Got it",
      thinking: "Thinking...",
      working: "Working on your request...",
      speaking: "SIA is speaking",
      celebrating: "Task completed",
      error: "Connection hiccup — try again",
    },
  },
  chat: {
    id: "chat",
    name: "SIA",
    role: "Chat & Search",
    shortRole: "Text chat",
    personalityTitle: "Chat & Search",
    personalityBio: "Clear, fast answers and accurate web search.",
    sampleLine: "",
    ...UNIFIED_SIA_STYLE,
    hasVoice: false,
    voiceLabel: "Text only",
    speechRate: 1,
    speechPitch: 1,
    voiceStyle: "",
    moodLabels: {
      waiting: "Thinking...",
      understanding: "Got your question",
      thinking: "Thinking and searching...",
      working: "Writing answer...",
      speaking: "Writing...",
      celebrating: "Answer ready",
      error: "Could not fetch a reply — try again",
    },
  },
};

export const PERSONA_ORDER: PersonaId[] = ["chat", "mick", "artist", "voice"];

interface PersonaAvatarProps {
  persona: PersonaId;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  mood?: PersonaMood;
  pulse?: boolean;
  showMoodBadge?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PersonaAvatarProps["size"]>, string> = {
  xs: "h-4.5 w-4.5",
  sm: "h-7.5 w-7.5",
  md: "h-9 w-9",
  lg: "h-12 w-12",
  xl: "h-16 w-16",
};

const VIDEO_MOODS = new Set<PersonaMood>([
  "waiting",
  "thinking",
  "working",
  "speaking",
]);

export const PersonaAvatar = memo(function PersonaAvatar({
  persona,
  size = "sm",
  mood,
  pulse = false,
  showMoodBadge = false,
  className = "",
}: PersonaAvatarProps) {
  const meta = PERSONAS[persona];
  const effectiveMood: PersonaMood = mood ?? (pulse ? "waiting" : "idle");
  const isActiveVideo =
    size !== "xs" && VIDEO_MOODS.has(effectiveMood);

  const badgeIcon =
    showMoodBadge && size !== "xs" && (effectiveMood === "error" || effectiveMood === "understanding")
      ? effectiveMood === "error"
        ? <AlertTriangle className="h-2.5 w-2.5 text-white" />
        : <Check className="h-2.5 w-2.5 text-white" />
      : null;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${SIZE_CLASSES[size]} ${className}`}
      title="SIA"
    >
      {isActiveVideo ? (
        <SiaMotionOrb
          size={size === "xl" ? "lg" : size === "lg" ? "md" : "sm"}
          active
          playbackRate={effectiveMood === "speaking" ? 1.15 : effectiveMood === "thinking" ? 1.0 : 0.9}
          className="!h-full !w-full"
        />
      ) : (
        <span
          className={`relative inline-flex h-full w-full items-center justify-center overflow-hidden rounded-full ring-1 transition-shadow duration-200 ${meta.bgClass} ${
            effectiveMood === "error" ? "ring-rose-500" : meta.ringClass
          }`}
        >
          <img
            src={SIA_LOGO_URL}
            alt="SIA"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full scale-[1.28] select-none object-cover"
          />
        </span>
      )}

      {badgeIcon && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full ring-2 ring-white dark:ring-[#141416] ${
            effectiveMood === "error" ? "bg-rose-500" : "bg-indigo-500"
          }`}
        >
          {badgeIcon}
        </span>
      )}
    </span>
  );
});

interface PersonaStageProps {
  persona: PersonaId;
  mood: PersonaMood;
  statusText?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Clean, minimal ChatGPT-style thinking/working/speaking indicator featuring
 * the official SIA animated orb video.
 */
export const PersonaStage = memo(function PersonaStage({
  persona,
  mood,
  statusText,
  compact = false,
  className = "",
}: PersonaStageProps) {
  const meta = PERSONAS[persona];
  const label = statusText || meta.moodLabels[mood] || PERSONA_MOODS[mood].label;
  const isError = mood === "error";
  const isDone = mood === "celebrating";

  return (
    <div
      className={`sia-stage-in flex items-center gap-3 rounded-2xl border ${
        isError
          ? "border-rose-200 bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/25"
          : "border-slate-200/80 bg-slate-50/80 dark:border-zinc-800 dark:bg-zinc-900/60"
      } ${compact ? "px-3 py-2" : "px-3.5 py-2.5"} ${className}`}
    >
      {isError || isDone ? (
        <PersonaAvatar persona={persona} size={compact ? "sm" : "md"} mood={mood} showMoodBadge={isError} />
      ) : (
        <SiaMotionOrb
          size={compact ? "sm" : "md"}
          active
          playbackRate={mood === "speaking" ? 1.15 : mood === "thinking" ? 1.0 : 0.92}
        />
      )}

      <div className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">SIA</span>
          <span className="text-slate-300 dark:text-zinc-600" aria-hidden="true">·</span>
          <span
            className={`truncate text-xs ${
              isError
                ? "text-rose-700 dark:text-rose-300"
                : "text-slate-600 dark:text-zinc-300"
            }`}
          >
            {label}
          </span>
        </div>
        {!meta.hasVoice && mood === "speaking" && (
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-zinc-500">
            <VolumeX className="h-3 w-3" />
            <span>Text reply</span>
          </p>
        )}
      </div>
    </div>
  );
});
