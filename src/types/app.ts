export type AppTab = "chat" | "arcade" | "vision" | "memory" | "guides" | "desktop";

export type ModelMode = "auto" | "gemini-helium" | "gemini-3.5-flash-lite";

export type ReasoningDepth = "fast" | "balanced" | "deep";

export type VoiceName = "Zephyr" | "Kore" | "Puck" | "Charon";

export type ReplyActionMode = "normal" | "continue" | "improve" | "simplify";

export type ComposerMode = "chat" | "game" | "image";

export type ImageStyleId =
  | "realistic"
  | "cartoon"
  | "pixel"
  | "minimal"
  | "neon"
  | "watercolor";

export const IMAGE_STYLES: Array<{ id: ImageStyleId; label: string }> = [
  { id: "realistic", label: "Realistic" },
  { id: "cartoon", label: "Cartoon" },
  { id: "pixel", label: "Pixel" },
  { id: "minimal", label: "Minimal" },
  { id: "neon", label: "Neon" },
  { id: "watercolor", label: "Watercolor" },
];

export interface GeneratedGamePayload {
  id?: string;
  title: string;
  description: string;
  html: string;
  prompt: string;
  updatedAt?: number;
}

export interface GeneratedImagePayload {
  id?: string;
  title: string;
  description: string;
  svg?: string;
  dataUrl: string;
  mimeType?: string;
  sourceModel?: string;
  enhancedPrompt?: string;
  prompt: string;
  style?: ImageStyleId;
  createdAt?: number;
}

export interface SavedGameItem {
  id: string;
  title: string;
  description: string;
  html: string;
  prompt: string;
  createdAt: number;
  updatedAt: number;
  editCount: number;
}

export interface SavedImageItem {
  id: string;
  title: string;
  description: string;
  svg?: string;
  dataUrl: string;
  mimeType?: string;
  sourceModel?: string;
  enhancedPrompt?: string;
  prompt: string;
  style: ImageStyleId;
  createdAt: number;
}

export interface CitationItem {
  url: string;
  title?: string;
}

export interface ScreenAnnotation {
  id: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  severity: "info" | "warning" | "error" | "action";
}

export interface InspectionStep {
  order: number;
  title: string;
  detail: string;
  targetHint: string;
}

export interface ScreenInspection {
  detectedApp: string;
  pageTitle: string;
  status: "ok" | "needs_attention" | "error";
  whatISee: string;
  problemFound: string;
  quickAnswer: string;
  steps: InspectionStep[];
  annotations: ScreenAnnotation[];
  engineUsed: string;
  failoverApplied: boolean;
  inspectedAt: number;
}

export interface QuickActionPayload {
  id: string;
  label: string;
  action?: "open" | "close" | "uninstall" | "search" | "system";
  type: "url" | "tab" | "desktop_only";
  helperId?: string;
  url?: string;
  appScheme?: string;
  appSchemeLabel?: string;
  tab?: AppTab;
  searchQuery?: string;
  browserId?: string;
  systemAction?: string;
  statusBadge?: string;
  launchedViaHelper?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  thinkingSummary?: string;
  createdAt: number;
  imagePreview?: string;
  engineUsed?: string;
  routeReason?: "fast" | "smart" | "deep" | "failover" | "live";
  failoverApplied?: boolean;
  citations?: CitationItem[];
  inspection?: ScreenInspection;
  quickAction?: QuickActionPayload;
  generatedGame?: GeneratedGamePayload;
  generatedImage?: GeneratedImagePayload;
  isError?: boolean;
  interrupted?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  memorySummary: string;
  compactedCount: number;
  lastCompactedAt?: number;
}

export interface AppSettings {
  modelMode: ModelMode;
  reasoningDepth: ReasoningDepth;
  voiceName: VoiceName;
  enableSearch: boolean;
  autoSpeak: boolean;
  autoWatchIntervalSec: 8 | 15 | 30;
  globalFacts: string;
  customPersona: string;
  darkMode: boolean;
}

export interface CapturedFrame {
  dataUrl: string;
  base64: string;
  mimeType: string;
  capturedAt: number;
  source: "screen" | "camera" | "upload";
}
