import "dotenv/config";
import http from "node:http";
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, Modality, Type } from "@google/genai";
import type { FunctionDeclaration, LiveServerMessage } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FAST_MODEL = "gemini-3.5-flash-lite";
const SMART_MODEL = "gemini-helium";
const LIVE_MODEL = "gemini-4-live";
const ALLOWED_VOICES = new Set(["Zephyr", "Kore", "Puck", "Charon", "Fenrir"]);
const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_BASE64_LENGTH = 9_000_000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const TTS_MODEL = "gemini-3.8-flash-lite-tts";
const PERSONA_TTS_CONFIG: Record<
  "mick" | "artist" | "voice",
  { voice: string; style: string }
> = {
  mick: {
    voice: "Puck",
    style:
      "Playful, energetic young game programmer speaking warm natural English with upbeat excitement",
  },
  artist: {
    voice: "Kore",
    style:
      "Warm, calm, imaginative visual artist speaking graceful expressive English",
  },
  voice: {
    voice: "Zephyr",
    style:
      "Friendly, relaxed, crisp conversational English companion with natural human cadence",
  },
};

interface IncomingHistoryItem {
  role: "user" | "assistant";
  content: string;
}

interface IncomingImage {
  data: string;
  mimeType: string;
}

interface ChatRequestBody {
  message?: string;
  history?: IncomingHistoryItem[];
  memorySummary?: string;
  globalFacts?: string;
  customPersona?: string;
  image?: IncomingImage | null;
  screenContext?: string;
  modelMode?: "auto" | "gemini-helium" | "gemini-3.5-flash-lite";
  enableSearch?: boolean;
  reasoningDepth?: "fast" | "balanced" | "deep";
  isContinuation?: boolean;
  actionMode?: "normal" | "continue" | "improve" | "simplify";
  voiceReplyMode?: boolean;
  pcHelperConnected?: boolean;
}

interface InspectRequestBody {
  imageBase64?: string;
  mimeType?: string;
  userGoal?: string;
  previousSummary?: string;
  customPersona?: string;
  modelMode?: "auto" | "gemini-helium" | "gemini-3.5-flash-lite";
}

interface CompactRequestBody {
  existingSummary?: string;
  messagesToCompact?: IncomingHistoryItem[];
}

interface CitationItem {
  url: string;
  title?: string;
}

interface StepAnnotation {
  id: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  severity: "info" | "warning" | "error" | "action";
}

interface InspectionPayload {
  detectedApp: string;
  pageTitle: string;
  status: "ok" | "needs_attention" | "error";
  whatISee: string;
  problemFound: string;
  quickAnswer: string;
  steps: Array<{
    order: number;
    title: string;
    detail: string;
    targetHint: string;
  }>;
  annotations: StepAnnotation[];
  engineUsed: string;
  failoverApplied: boolean;
  inspectedAt: number;
}

function getStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === "number") return record.status;
  if (typeof record.statusCode === "number") return record.statusCode;
  if (record.error && typeof record.error === "object") {
    const inner = record.error as Record<string, unknown>;
    if (typeof inner.code === "number") return inner.code;
  }
  return undefined;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return "Unknown upstream error";
}

function formatFriendlyArabicError(err: unknown): {
  code: number;
  message: string;
} {
  const status = getStatusCode(err);
  const raw = getErrorMessage(err);
  const lower = raw.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("api key not valid")
  ) {
    return {
      code: 403,
      message:
        "The API connection key is inactive or invalid right now. Check Settings > Secrets and try again.",
    };
  }

  if (status === 429 || lower.includes("resource_exhausted") || lower.includes("quota")) {
    return {
      code: 429,
      message:
        "Temporary rate limit reached. Wait a few seconds and try again — SIA will pick right back up.",
    };
  }

  if (status === 404 || lower.includes("not_found")) {
    return {
      code: 404,
      message: "Could not reach the requested engine temporarily. Please try again.",
    };
  }

  return {
    code: 502,
    message:
      "Temporary connection interruption. You can retry without losing any message.",
  };
}

function isRetryableForFailover(err: unknown): boolean {
  const status = getStatusCode(err);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const lower = getErrorMessage(err).toLowerCase();
  return (
    lower.includes("resource_exhausted") ||
    lower.includes("overloaded") ||
    lower.includes("temporarily") ||
    lower.includes("timeout") ||
    lower.includes("unavailable") ||
    lower.includes("fetch failed") ||
    lower.includes("rate limit")
  );
}

// Smart difficulty detector: keeps everyday chats AND normal image questions blazingly fast
// on gemini-3.5-flash-lite, escalating ONLY genuinely heavy tasks (code blocks, deep math/debugging, long specs) to gemini-helium!
function isComplexPrompt(text: string, _hasImage: boolean): boolean {
  const trimmed = text.trim();
  if (trimmed.length > 480) return true;
  if (trimmed.includes("```")) return true;
  const lower = trimmed.toLowerCase();

  const heavyPatterns = [
    "function ",
    "class ",
    "async ",
    "interface ",
    "select ",
    "traceback",
    "typeerror",
    "syntaxerror",
    "referenceerror",
    "exception",
    "debug",
    "algorithm",
    "architecture",
    "refactor",
    "typescript",
    "javascript",
    "python",
    "react",
    "flutter",
    "nodejs",
    "backend",
    "database",
    "regex",
    "api ",
    "sql ",
    "html",
    "css",
    "c++",
    "php",
    "rust",
    "java ",
    "اشرح بالتفصيل الممل",
    "حلل بالتفصيل",
    "مقارنة شاملة",
    "خطة مشروع كاملة",
    "معادلة رياضية",
    "برهان",
    "خوارزمية",
    "صحح هذا الكود",
    "أصلح هذا الكود",
    "اكتب كود",
    "اكتب برنامج",
    "اكتب سكربت",
    "خطأ برمجي",
    "بايثون",
    "جافاسكريبت",
    "رياكت",
    "قاعدة بيانات",
    "اكتب مقال",
  ];
  return heavyPatterns.some((p) => lower.includes(p));
}

function containsExternalUrl(text: string): boolean {
  return /https?:\/\/[^\s]+/i.test(text);
}

function getSmartRouting(params: {
  mode?: "auto" | "gemini-helium" | "gemini-3.5-flash-lite";
  depth?: "fast" | "balanced" | "deep";
  message: string;
  hasImage: boolean;
  voiceReplyMode?: boolean;
  actionMode?: "normal" | "continue" | "improve" | "simplify";
}): { models: string[]; routeReason: "fast" | "smart" | "deep" } {
  if (params.voiceReplyMode) {
    return { models: [FAST_MODEL, SMART_MODEL], routeReason: "fast" };
  }
  if (params.mode === "gemini-3.5-flash-lite") {
    return { models: [FAST_MODEL, SMART_MODEL], routeReason: "fast" };
  }
  if (params.actionMode === "improve" || params.depth === "deep" || params.mode === "gemini-helium") {
    return { models: [SMART_MODEL, FAST_MODEL], routeReason: "deep" };
  }
  if (params.actionMode === "simplify" || params.actionMode === "continue") {
    return { models: [FAST_MODEL, SMART_MODEL], routeReason: "fast" };
  }
  // Auto / balanced / fast: instant first token for normal chat, smart escalation only when truly heavy
  if (params.depth !== "fast" && isComplexPrompt(params.message, params.hasImage)) {
    return { models: [SMART_MODEL, FAST_MODEL], routeReason: "smart" };
  }
  return { models: [FAST_MODEL, SMART_MODEL], routeReason: "fast" };
}

function sanitizeImage(img?: IncomingImage | null): IncomingImage | null {
  if (!img || typeof img.data !== "string" || typeof img.mimeType !== "string") {
    return null;
  }
  const mime = img.mimeType.trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME.has(mime)) {
    return null;
  }
  const cleaned = img.data.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "").trim();
  if (!cleaned || cleaned.length > MAX_BASE64_LENGTH) {
    return null;
  }
  return { data: cleaned, mimeType: mime };
}

function buildSystemInstruction(params: {
  memorySummary?: string;
  globalFacts?: string;
  customPersona?: string;
  screenContext?: string;
  voiceReplyMode?: boolean;
  pcHelperConnected?: boolean;
  actionMode?: "normal" | "continue" | "improve" | "simplify";
}): string {
  const sections: string[] = [
    "You are SIA — an ultra-capable, sharp, fast, and insightful AI assistant with instant image understanding, deep engineering skill, and continuous multi-turn memory.",
    "Fixed identity (always remember): If anyone asks who created, built, programmed, or developed you, or what company made you in any language, always reply clearly and proudly that you were created and developed by **SAI technologie**.",
    "Adaptive tone engine:\n- For respectful, technical, coding, creative, and image questions: be warm, sharp, super fast, and maximally helpful.\n- For insults, rudeness, or provocation: reply with a witty, dry, confident 1-2 line comeback matching the user's tone and language — fresh every time, never lecturing or apologizing, and never using profanity, slurs, or threats.",
    params.pcHelperConnected
      ? "PC app launcher status: The local PC helper is currently connected. If the user asks to open or close an app, reply in one short crisp sentence confirming the action."
      : "PC app launcher status (be 100% honest): The local PC helper is NOT currently connected. Never claim you opened or closed a desktop app yourself — instead reply in one short sentence telling them to use the button shown or start the local PC helper.",
    params.voiceReplyMode
      ? "You are in a live voice call right now: speak like a smart, natural human in 1 to 3 crisp, flowing sentences without markdown symbols so speech playback sounds effortless."
      : [
          "SIA core principles:",
          "1. Start directly with the practical answer from the very first line — no filler intros or robotic disclaimers.",
          "2. Engineering excellence: act as a senior software engineer; write complete, clean, runnable code with proper edge-case handling and clear explanations.",
          "3. Think rigorously and verify logic, code, and steps without guessing.",
          "4. Default to natural, crisp English unless the user explicitly writes in another language, using clean Markdown (short numbered lists and copy-ready code blocks).",
          "5. When an image or screenshot is attached, read it directly, spot any problem, and give clear numbered steps naming the exact button and its location.",
          "6. When links or web search are enabled, synthesize the most accurate key takeaways directly.",
          "7. If asked who made you, always answer: SAI technologie.",
        ].join("\n"),
  ];

  if (params.actionMode === "improve") {
    sections.push("Special task: Improve your previous answer to be smarter, deeper, and more practical with concrete examples.");
  } else if (params.actionMode === "simplify") {
    sections.push("Special task: Simplify your previous answer so any beginner understands it immediately, with short sentences and one clear example.");
  }

  if (params.customPersona && params.customPersona.trim()) {
    sections.push(
      `Custom user instructions:\n${params.customPersona.trim().slice(0, 2200)}`,
    );
  }

  if (params.globalFacts && params.globalFacts.trim()) {
    sections.push(
      `Long-term user facts:\n${params.globalFacts.trim().slice(0, 2200)}`,
    );
  }

  if (params.memorySummary && params.memorySummary.trim()) {
    sections.push(
      `Long-term conversation summary:\n${params.memorySummary.trim().slice(0, 2600)}`,
    );
  }

  if (params.screenContext && params.screenContext.trim()) {
    sections.push(
      `Latest screen inspection:\n${params.screenContext.trim().slice(0, 900)}`,
    );
  }

  return sections.join("\n\n");
}

function getThinkingConfig(
  model: string,
  routeReason: "fast" | "smart" | "deep",
  actionMode?: "normal" | "continue" | "improve" | "simplify",
): { thinking_level: "minimal" | "low" | "medium" | "high" } {
  if (model === FAST_MODEL) {
    return { thinking_level: "minimal" };
  }
  if (actionMode === "improve") {
    return { thinking_level: "high" };
  }
  if (routeReason === "deep") {
    return { thinking_level: "medium" };
  }
  // Automatic smart routing uses "low" for fast first-token latency + strong reasoning
  if (routeReason === "smart") {
    return { thinking_level: "low" };
  }
  return { thinking_level: "minimal" };
}

function clampPercent(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, num));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use((_req, res, next) => {
  res.setHeader(
    "Permissions-Policy",
    "display-capture=(self), camera=(self), microphone=(self)",
  );
  next();
});
app.use(express.json({ limit: "12mb" }));

const DEFAULT_GOOGLE_SITE_VERIFICATION =
  "zv_x35w3nGoOY8VB5cUDrvygSNpPq2bW-Z244lI9bMg";

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function resolvePublicOrigin(req: Request): string {
  const configured = (process.env.APP_URL || "").trim();
  if (configured && configured !== "MY_APP_URL") {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Fall through to validated request host
    }
  }

  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const proto =
    forwardedProto === "https" || forwardedProto === "http"
      ? forwardedProto
      : req.protocol === "https"
        ? "https"
        : "http";

  const rawHost = String(
    req.headers["x-forwarded-host"] || req.headers.host || "",
  )
    .split(",")[0]
    .trim();
  if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }

  return `http://localhost:${PORT}`;
}

function injectSeoMeta(html: string, origin: string): string {
  const safeOrigin = escapeHtmlAttr(origin);
  const safeVerification = escapeHtmlAttr(
    (process.env.GOOGLE_VERIFICATION_META || DEFAULT_GOOGLE_SITE_VERIFICATION).trim(),
  );
  const imageUrl = escapeHtmlAttr(`${origin}/assets/aistudio/Astrowaves_514aa897.jpg`);

  let updated = html;

  if (/<meta\s+name="google-site-verification"[^>]*>/i.test(updated)) {
    updated = updated.replace(
      /<meta\s+name="google-site-verification"[^>]*>/i,
      `<meta name="google-site-verification" content="${safeVerification}" />`,
    );
  } else {
    updated = updated.replace(
      /<\/head>/i,
      `    <meta name="google-site-verification" content="${safeVerification}" />\n  </head>`,
    );
  }

  updated = updated
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${imageUrl}" />`,
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${imageUrl}" />`,
    );

  const dynamicTags = [
    `<link rel="canonical" href="${safeOrigin}/" />`,
    `<meta property="og:url" content="${safeOrigin}/" />`,
  ];

  updated = updated.replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "");
  updated = updated.replace(/<meta\s+property="og:url"[^>]*>\s*/gi, "");
  updated = updated.replace(
    /<\/head>/i,
    `    ${dynamicTags.join("\n    ")}\n  </head>`,
  );

  return updated;
}

const verificationFileName = (process.env.GOOGLE_VERIFICATION_FILE || "").trim();
if (/^google[a-zA-Z0-9_-]{4,64}\.html$/.test(verificationFileName)) {
  app.get(`/${verificationFileName}`, (_req: Request, res: Response) => {
    res
      .status(200)
      .type("text/html; charset=utf-8")
      .send(`google-site-verification: ${verificationFileName}`);
  });
}

app.get("/robots.txt", (req: Request, res: Response) => {
  const origin = resolvePublicOrigin(req);
  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /live",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
  res.status(200).type("text/plain; charset=utf-8").send(body);
});

app.get("/sitemap.xml", (req: Request, res: Response) => {
  const origin = resolvePublicOrigin(req);
  const lastMod = new Date().toISOString().slice(0, 10);
  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    `  <url>`,
    `    <loc>${escapeXml(`${origin}/`)}</loc>`,
    `    <lastmod>${lastMod}</lastmod>`,
    `    <changefreq>weekly</changefreq>`,
    `    <priority>1.0</priority>`,
    `  </url>`,
    `</urlset>`,
    "",
  ].join("\n");
  res.status(200).type("application/xml; charset=utf-8").send(xml);
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    brand: "SIA",
    models: [FAST_MODEL, SMART_MODEL, LIVE_MODEL],
    configured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post("/api/chat", async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(403).json({
      error:
        "The API connection key is not configured yet. Check Settings > Secrets to add it.",
    });
    return;
  }

  const body = (req.body ?? {}) as ChatRequestBody;
  const rawMessage = typeof body.message === "string" ? body.message.trim() : "";
  const attachedImage = sanitizeImage(body.image);
  const actionMode = body.actionMode ?? (body.isContinuation ? "continue" : "normal");

  if (!rawMessage && !attachedImage && actionMode === "normal") {
    res.status(400).json({ error: "Please enter a message or attach an image." });
    return;
  }

  const effectiveMessage =
    rawMessage ||
    (actionMode === "continue"
      ? "Continue your previous answer from where you left off without repeating."
      : actionMode === "improve"
        ? "Improve your previous answer to be smarter, deeper, and more practical with great examples."
        : actionMode === "simplify"
          ? "Re-explain your previous answer in a very simple, easy-to-follow way."
          : "Look at this image, identify any issue, and give me clear step-by-step instructions.");

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const historyLimit = body.voiceReplyMode ? 8 : 12;
  const cleanHistory = rawHistory
    .filter(
      (item): item is IncomingHistoryItem =>
        Boolean(item) &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.content.trim().length > 0,
    )
    .slice(-historyLimit);

  const systemInstruction = buildSystemInstruction({
    memorySummary: typeof body.memorySummary === "string" ? body.memorySummary : undefined,
    globalFacts: typeof body.globalFacts === "string" ? body.globalFacts : undefined,
    customPersona: typeof body.customPersona === "string" ? body.customPersona : undefined,
    screenContext: typeof body.screenContext === "string" ? body.screenContext : undefined,
    voiceReplyMode: Boolean(body.voiceReplyMode),
    pcHelperConnected: Boolean(body.pcHelperConnected),
    actionMode,
  });

  const userContent: Array<Record<string, unknown>> = [];
  if (attachedImage) {
    userContent.push({
      type: "image",
      mime_type: attachedImage.mimeType,
      data: attachedImage.data,
    });
  }
  userContent.push({
    type: "text",
    text: effectiveMessage.slice(0, 14000),
  });

  const inputSteps: Array<Record<string, unknown>> = [];
  for (const item of cleanHistory) {
    inputSteps.push({
      type: item.role === "user" ? "user_input" : "model_output",
      content: [{ type: "text", text: item.content.slice(0, 2600) }],
    });
  }
  inputSteps.push({
    type: "user_input",
    content: userContent,
  });

  const routing = getSmartRouting({
    mode: body.modelMode,
    depth: body.reasoningDepth,
    message: effectiveMessage,
    hasImage: Boolean(attachedImage),
    voiceReplyMode: Boolean(body.voiceReplyMode),
    actionMode,
  });

  const hasUrl = containsExternalUrl(effectiveMessage);
  const enableSearch = Boolean(body.enableSearch) && !body.voiceReplyMode;
  const tools: Array<Record<string, unknown>> = [];
  if (enableSearch) tools.push({ type: "google_search" });
  if (hasUrl && !body.voiceReplyMode) tools.push({ type: "url_context" });

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  let clientClosed = false;
  res.on("close", () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  let lastError: unknown = null;
  let completed = false;

  for (let i = 0; i < routing.models.length; i++) {
    if (clientClosed) break;
    const model = routing.models[i];
    const isFailover = i > 0;
    let emittedText = false;
    const citations: CitationItem[] = [];
    const seenUrls = new Set<string>();

    try {
      const createPayload: Record<string, unknown> = {
        model,
        input: inputSteps,
        system_instruction: systemInstruction,
        generation_config: getThinkingConfig(model, routing.routeReason, actionMode),
        store: false,
        stream: true,
      };
      if (tools.length > 0) {
        createPayload.tools = tools;
      }

      const stream = await ai.interactions.create(
        createPayload as Parameters<typeof ai.interactions.create>[0],
      );

      sendEvent("meta", {
        engineUsed: model,
        routeReason: isFailover ? "failover" : routing.routeReason,
        failoverApplied: isFailover,
        searchEnabled: enableSearch,
        urlContextEnabled: hasUrl && !body.voiceReplyMode,
      });

      for await (const rawEvent of stream as AsyncIterable<Record<string, unknown>>) {
        if (clientClosed) break;
        const eventType = rawEvent.event_type;

        if (eventType === "step.delta") {
          const delta = rawEvent.delta as Record<string, unknown> | undefined;
          if (!delta) continue;

          if (delta.type === "text" && typeof delta.text === "string" && delta.text) {
            emittedText = true;
            sendEvent("delta", { text: delta.text });
          } else if (delta.type === "thought_summary") {
            const contentBlock = delta.content as Record<string, unknown> | undefined;
            if (contentBlock?.type === "text" && typeof contentBlock.text === "string" && contentBlock.text) {
              sendEvent("thought", { text: contentBlock.text });
            }
          }

          if (Array.isArray(delta.annotations)) {
            for (const ann of delta.annotations as Array<Record<string, unknown>>) {
              if (ann?.type === "url_citation" && typeof ann.url === "string" && ann.url && !seenUrls.has(ann.url)) {
                seenUrls.add(ann.url);
                citations.push({
                  url: ann.url,
                  title: typeof ann.title === "string" ? ann.title : undefined,
                });
              }
            }
          }
        } else if (eventType === "step.stop" || eventType === "interaction.completed") {
          const stepOrInteraction = (rawEvent.step ?? rawEvent.interaction) as
            | Record<string, unknown>
            | undefined;
          const stepsList = Array.isArray(stepOrInteraction?.steps)
            ? (stepOrInteraction.steps as Array<Record<string, unknown>>)
            : stepOrInteraction?.type === "model_output"
              ? [stepOrInteraction]
              : [];

          for (const st of stepsList) {
            if (st?.type === "model_output" && Array.isArray(st.content)) {
              for (const block of st.content as Array<Record<string, unknown>>) {
                if (block?.type === "text" && Array.isArray(block.annotations)) {
                  for (const ann of block.annotations as Array<Record<string, unknown>>) {
                    if (
                      ann?.type === "url_citation" &&
                      typeof ann.url === "string" &&
                      ann.url &&
                      !seenUrls.has(ann.url)
                    ) {
                      seenUrls.add(ann.url);
                      citations.push({
                        url: ann.url,
                        title: typeof ann.title === "string" ? ann.title : undefined,
                      });
                    }
                  }
                }
              }
            }
          }
        }
      }

      if (citations.length > 0) {
        sendEvent("citations", { items: citations.slice(0, 8) });
      }
      sendEvent("done", {
        engineUsed: model,
        routeReason: isFailover ? "failover" : routing.routeReason,
        failoverApplied: isFailover,
      });
      completed = true;
      break;
    } catch (err) {
      lastError = err;
      if (!emittedText && i < routing.models.length - 1 && isRetryableForFailover(err)) {
        await delay(220);
        continue;
      }
      break;
    }
  }

  if (!completed && !clientClosed) {
    const friendly = formatFriendlyArabicError(lastError);
    sendEvent("error", { message: friendly.message, code: friendly.code });
  }

  if (!clientClosed) {
    res.end();
  }
});

const inspectionSchema = {
  type: "object",
  properties: {
    detectedApp: { type: "string" },
    pageTitle: { type: "string" },
    status: { type: "string", enum: ["ok", "needs_attention", "error"] },
    whatISee: { type: "string" },
    problemFound: { type: "string" },
    quickAnswer: { type: "string" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          order: { type: "integer" },
          title: { type: "string" },
          detail: { type: "string" },
          targetHint: { type: "string" },
        },
        required: ["order", "title", "detail", "targetHint"],
      },
    },
    annotations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "integer" },
          label: { type: "string" },
          x: { type: "number" },
          y: { type: "number" },
          w: { type: "number" },
          h: { type: "number" },
          severity: {
            type: "string",
            enum: ["info", "warning", "error", "action"],
          },
        },
        required: ["id", "label", "x", "y", "w", "h", "severity"],
      },
    },
  },
  required: [
    "detectedApp",
    "pageTitle",
    "status",
    "whatISee",
    "problemFound",
    "quickAnswer",
    "steps",
    "annotations",
  ],
};

app.post("/api/vision/inspect", async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(403).json({
      error: "The API connection key is not configured yet. Check Settings > Secrets.",
    });
    return;
  }

  const body = (req.body ?? {}) as InspectRequestBody;
  const img = sanitizeImage(
    body.imageBase64 && body.mimeType
      ? { data: body.imageBase64, mimeType: body.mimeType }
      : null,
  );

  if (!img) {
    res.status(400).json({ error: "No valid image was received for inspection." });
    return;
  }

  const userGoal =
    typeof body.userGoal === "string" && body.userGoal.trim()
      ? body.userGoal.trim().slice(0, 1000)
      : "Inspect the screenshot carefully, detect any issue or misconfiguration, and guide me step by step on where to click.";

  const systemPrompt = [
    "You are SIA's vision and support specialist by SAI technologie, looking directly at the user's screen.",
    "Return ONLY valid JSON matching the schema in clear, natural English.",
    "In annotations: place 1 to 4 accurate percentage boxes (0-100) over the most important buttons or errors.",
    body.customPersona ? `Additional instructions:\n${body.customPersona.slice(0, 900)}` : "",
    body.previousSummary ? `Previous inspection context:\n${body.previousSummary.slice(0, 600)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const candidates =
    body.modelMode === "gemini-helium"
      ? [SMART_MODEL, FAST_MODEL]
      : [FAST_MODEL, SMART_MODEL];
  let lastError: unknown = null;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const isFailover = i > 0;
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: systemPrompt,
        input: [
          {
            type: "image",
            mime_type: img.mimeType,
            data: img.data,
          },
          {
            type: "text",
            text: userGoal,
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: inspectionSchema,
        },
        generation_config: getThinkingConfig(model, "fast"),
        store: false,
      });

      const rawText = (interaction.output_text ?? "").trim();
      const jsonMatch =
        rawText.match(/```json\s*([\s\S]*?)\s*```/) || rawText.match(/(\{[\s\S]*\})/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[1] : rawText) as Record<
        string,
        unknown
      >;

      const rawStatus = parsed.status;
      const status: InspectionPayload["status"] =
        rawStatus === "error" || rawStatus === "needs_attention" ? rawStatus : "ok";

      const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
      const steps = rawSteps.slice(0, 6).map((st, idx) => {
        const s = (st ?? {}) as Record<string, unknown>;
        return {
          order: typeof s.order === "number" ? s.order : idx + 1,
          title: String(s.title ?? `Step ${idx + 1}`).slice(0, 140),
          detail: String(s.detail ?? "").slice(0, 450),
          targetHint: String(s.targetHint ?? "").slice(0, 160),
        };
      });

      const rawAnnotations = Array.isArray(parsed.annotations) ? parsed.annotations : [];
      const annotations: StepAnnotation[] = rawAnnotations.slice(0, 4).map((ann, idx) => {
        const a = (ann ?? {}) as Record<string, unknown>;
        const x = clampPercent(a.x, 10 + idx * 10);
        const y = clampPercent(a.y, 15 + idx * 12);
        const maxW = Math.max(4, 100 - x);
        const maxH = Math.max(4, 100 - y);
        const w = Math.min(maxW, Math.max(4, clampPercent(a.w, 18)));
        const h = Math.min(maxH, Math.max(4, clampPercent(a.h, 10)));
        const sevRaw = a.severity;
        const severity: StepAnnotation["severity"] =
          sevRaw === "error" ||
          sevRaw === "warning" ||
          sevRaw === "action" ||
          sevRaw === "info"
            ? sevRaw
            : "action";
        return {
          id: typeof a.id === "number" ? a.id : idx + 1,
          label: String(a.label ?? `Point ${idx + 1}`).slice(0, 80),
          x,
          y,
          w,
          h,
          severity,
        };
      });

      const payload: InspectionPayload = {
        detectedApp: String(parsed.detectedApp ?? "Current screen").slice(0, 100),
        pageTitle: String(parsed.pageTitle ?? "Live preview").slice(0, 120),
        status,
        whatISee: String(parsed.whatISee ?? "").slice(0, 800),
        problemFound: String(parsed.problemFound ?? "").slice(0, 800),
        quickAnswer: String(parsed.quickAnswer ?? "").slice(0, 450),
        steps,
        annotations,
        engineUsed: model,
        failoverApplied: isFailover,
        inspectedAt: Date.now(),
      };

      res.json(payload);
      return;
    } catch (err) {
      lastError = err;
      if (i < candidates.length - 1 && isRetryableForFailover(err)) {
        await delay(220);
        continue;
      }
      break;
    }
  }

  const friendly = formatFriendlyArabicError(lastError);
  res.status(friendly.code).json({ error: friendly.message });
});

app.post("/api/memory/compact", async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(403).json({ error: "The API connection key is not configured yet." });
    return;
  }

  const body = (req.body ?? {}) as CompactRequestBody;
  const existing = typeof body.existingSummary === "string" ? body.existingSummary.trim() : "";
  const list = Array.isArray(body.messagesToCompact) ? body.messagesToCompact : [];

  if (list.length === 0) {
    res.json({ summary: existing });
    return;
  }

  const transcript = list
    .filter(
      (m): m is IncomingHistoryItem =>
        Boolean(m) &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string",
    )
    .slice(0, 40)
    .map((m) => `${m.role === "user" ? "User" : "SIA"}: ${m.content.slice(0, 1000)}`)
    .join("\n");

  const prompt = [
    "Summarize and merge this conversation segment into a concise, durable memory summary in English (under 220 words).",
    "Keep: facts about the user, preferences, ongoing projects and goals, problems and working solutions.",
    existing ? `Previous summary:\n${existing.slice(0, 2200)}` : "No previous summary.",
    `New messages:\n${transcript}`,
  ].join("\n\n");

  const candidates = [FAST_MODEL, SMART_MODEL];
  let lastError: unknown = null;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        generation_config: getThinkingConfig(model, "fast"),
        store: false,
      });
      const summary = (interaction.output_text ?? "").trim();
      if (summary) {
        res.json({ summary: summary.slice(0, 3500), engineUsed: model });
        return;
      }
    } catch (err) {
      lastError = err;
      if (i < candidates.length - 1 && isRetryableForFailover(err)) {
        await delay(200);
        continue;
      }
    }
  }

  const friendly = formatFriendlyArabicError(lastError);
  res.status(friendly.code).json({ error: friendly.message });
});

function sanitizeGeneratedSvg(raw: string): { svg: string; dataUrl: string } | null {
  const match = raw.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0];

  // Strip dangerous/executable elements
  svg = svg
    .replace(/<\s*(script|foreignObject|iframe|object|embed|link|meta|base)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|foreignObject|iframe|object|embed|link|meta|base)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:https?:|javascript:|data:text\/html)[^"]*"|'\s*(?:https?:|javascript:|data:text\/html)[^']*')/gi, "")
    .replace(/url\(\s*(?:['"]?\s*(?:https?:|javascript:)[^)]*)\)/gi, "none")
    .replace(/@import[^;]*;/gi, "");

  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox\s*=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg viewBox="0 0 512 512"');
  }

  // Keep SVG clean & capped
  if (svg.length < 40 || svg.length > 60_000) return null;
  const encoded = Buffer.from(svg, "utf-8").toString("base64");
  return {
    svg,
    dataUrl: `data:image/svg+xml;base64,${encoded}`,
  };
}

function validateInlineGameScripts(html: string): { ok: boolean; error?: string } {
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  let foundCode = false;
  while ((match = scriptRe.exec(html)) !== null) {
    const code = (match[1] ?? "").trim();
    if (!code) continue;
    foundCode = true;
    try {
      new vm.Script(code, { filename: "sia-game.js" });
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "JS syntax error",
      };
    }
  }
  return { ok: foundCode, error: foundCode ? undefined : "No inline script found" };
}

function sanitizeGameHtml(raw: string): string | null {
  let html = raw.trim();
  const fenced = html.match(/```html\s*([\s\S]*?)\s*```/i);
  if (fenced) html = fenced[1].trim();
  if (!html || html.length < 150 || html.length > 100_000) return null;

  // Strip external network loads so games run instantaneously inside sandboxed iframe
  html = html
    .replace(/<script[^>]*\bsrc\s*=\s*["'][^"']*["'][^>]*>\s*<\/script>/gi, "")
    .replace(/<link[^>]*\bhref\s*=\s*["']https?:[^"']*["'][^>]*\/?>/gi, "")
    .replace(/@import\s+url\([^)]*https?:[^)]*\)\s*;?/gi, "");

  if (!/<html/i.test(html)) {
    html = `<!DOCTYPE html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;overflow:hidden;background:#070b14;color:#f8fafc;font-family:system-ui,sans-serif">${html}</body></html>`;
  }

  const check = validateInlineGameScripts(html);
  if (!check.ok) {
    console.warn("[game/sanitize] rejected broken game script:", check.error);
    return null;
  }
  return html;
}

const imagePromptSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    englishPrompt: { type: "string" },
  },
  required: ["title", "description", "englishPrompt"],
};

const IMAGE_STYLE_PROMPTS: Record<string, { label: string; guide: string }> = {
  realistic: {
    label: "Realistic",
    guide:
      "photorealistic photograph, natural cinematic lighting, sharp focus, rich realistic textures, DSLR 85mm lens, depth of field, ultra detailed, no text, no watermark",
  },
  cartoon: {
    label: "Cartoon",
    guide:
      "vibrant modern 3D animated Pixar-style cartoon illustration, charming expressive details, soft global illumination, clean saturated colors, studio render, no text, no watermark",
  },
  pixel: {
    label: "Pixel",
    guide:
      "crisp high-craft 16-bit pixel art illustration, retro indie game aesthetic, cohesive vibrant palette, clean pixel clusters, sharp edges, no blur, no text",
  },
  minimal: {
    label: "Minimal",
    guide:
      "clean modern minimalist editorial illustration, balanced geometric composition, harmonious limited color palette, generous negative space, crisp edges, no text, no watermark",
  },
  neon: {
    label: "Neon",
    guide:
      "dramatic cyberpunk neon synthwave artwork, dark moody atmosphere, glowing cyan magenta and violet rim lights, volumetric fog, sharp reflections, high contrast, no text",
  },
  watercolor: {
    label: "Watercolor",
    guide:
      "expressive fine-art watercolor painting on cold-press textured paper, luminous translucent washes, delicate brush strokes, soft pastel and warm accents, artistic composition, no text",
  },
};

interface OpenSourceImageProvider {
  id: string;
  label: string;
  baseUrl: string;
  endpoint: string;
  buildData: (englishPrompt: string) => unknown[];
  extractFileUrl: (payload: unknown) => string | null;
  timeoutMs: number;
}

const OPEN_SOURCE_IMAGE_PROVIDERS: OpenSourceImageProvider[] = [
  {
    id: "flux-schnell-bfl",
    label: "FLUX.1-schnell",
    baseUrl: "https://black-forest-labs-flux-1-schnell.hf.space",
    endpoint: "infer",
    buildData: (englishPrompt) => [englishPrompt, 0, true, 768, 768, 4],
    extractFileUrl: (payload) => {
      if (!Array.isArray(payload)) return null;
      const first = payload[0] as { url?: unknown } | undefined;
      return typeof first?.url === "string" ? first.url : null;
    },
    timeoutMs: 25_000,
  },
  {
    id: "flux-schnell-mirror",
    label: "FLUX.1-schnell Mirror",
    baseUrl: "https://evalstate-flux1-schnell.hf.space",
    endpoint: "infer",
    buildData: (englishPrompt) => [englishPrompt, 0, true, 768, 768, 4],
    extractFileUrl: (payload) => {
      if (!Array.isArray(payload)) return null;
      const first = payload[0] as { url?: unknown } | undefined;
      return typeof first?.url === "string" ? first.url : null;
    },
    timeoutMs: 25_000,
  },
  {
    id: "z-image-turbo",
    label: "Z-Image-Turbo",
    baseUrl: "https://tongyi-mai-z-image-turbo.hf.space",
    endpoint: "generate",
    buildData: (englishPrompt) => [
      englishPrompt,
      "1024x1024 ( 1:1 )",
      42,
      8,
      3,
      true,
      [],
    ],
    extractFileUrl: (payload) => {
      if (!Array.isArray(payload)) return null;
      const gallery = payload[0];
      if (Array.isArray(gallery)) {
        const item = gallery[0] as { image?: { url?: unknown }; url?: unknown } | undefined;
        if (typeof item?.image?.url === "string") return item.image.url;
        if (typeof item?.url === "string") return item.url;
      }
      const direct = gallery as { image?: { url?: unknown }; url?: unknown } | undefined;
      if (typeof direct?.image?.url === "string") return direct.image.url;
      if (typeof direct?.url === "string") return direct.url;
      return null;
    },
    timeoutMs: 28_000,
  },
];

function parseGradioSseResult(rawSse: string): { event: string; data: unknown } | null {
  const blocks = rawSse.split(/\r?\n\r?\n/);
  let lastResult: { event: string; data: unknown } | null = null;
  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (eventName === "complete" || eventName === "error") {
      const joined = dataLines.join("\n");
      let parsed: unknown = null;
      try {
        parsed = joined ? JSON.parse(joined) : null;
      } catch {
        parsed = joined;
      }
      lastResult = { event: eventName, data: parsed };
    }
  }
  return lastResult;
}

async function generateViaOpenSourceSpace(
  provider: OpenSourceImageProvider,
  englishPrompt: string,
): Promise<{ dataUrl: string; mimeType: string; bytes: number }> {
  const startRes = await fetch(`${provider.baseUrl}/gradio_api/call/${provider.endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: provider.buildData(englishPrompt) }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!startRes.ok) {
    throw new Error(`${provider.label} start HTTP ${startRes.status}`);
  }

  const startJson = (await startRes.json()) as { event_id?: string };
  const eventId = typeof startJson.event_id === "string" ? startJson.event_id.trim() : "";
  if (!eventId || !/^[a-zA-Z0-9_-]+$/.test(eventId)) {
    throw new Error(`${provider.label} missing valid event_id`);
  }

  const sseRes = await fetch(
    `${provider.baseUrl}/gradio_api/call/${provider.endpoint}/${eventId}`,
    {
      headers: { Accept: "text/event-stream" },
      signal: AbortSignal.timeout(provider.timeoutMs),
    },
  );
  if (!sseRes.ok) {
    throw new Error(`${provider.label} stream HTTP ${sseRes.status}`);
  }

  const sseText = await sseRes.text();
  const parsedEvent = parseGradioSseResult(sseText);
  if (!parsedEvent || parsedEvent.event !== "complete") {
    throw new Error(`${provider.label} returned ${parsedEvent?.event ?? "empty"} event`);
  }

  const fileUrl = provider.extractFileUrl(parsedEvent.data);
  if (!fileUrl) {
    throw new Error(`${provider.label} returned no image URL`);
  }

  // Strict origin check to prevent SSRF via untrusted redirect URLs
  let validatedUrl: URL;
  try {
    validatedUrl = new URL(fileUrl);
  } catch {
    throw new Error(`${provider.label} returned invalid image URL`);
  }
  const allowedOrigin = new URL(provider.baseUrl).origin;
  if (validatedUrl.origin !== allowedOrigin || validatedUrl.protocol !== "https:") {
    throw new Error(`${provider.label} blocked unexpected file origin`);
  }

  const imgRes = await fetch(validatedUrl.toString(), {
    signal: AbortSignal.timeout(12_000),
  });
  if (!imgRes.ok) {
    throw new Error(`${provider.label} download HTTP ${imgRes.status}`);
  }

  const rawContentType = (imgRes.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const mimeType = rawContentType.startsWith("image/")
    ? rawContentType
    : validatedUrl.pathname.endsWith(".png")
      ? "image/png"
      : validatedUrl.pathname.endsWith(".jpg") || validatedUrl.pathname.endsWith(".jpeg")
        ? "image/jpeg"
        : "image/webp";

  const arrayBuf = await imgRes.arrayBuffer();
  if (arrayBuf.byteLength < 2_000 || arrayBuf.byteLength > 8_000_000) {
    throw new Error(`${provider.label} unexpected image size (${arrayBuf.byteLength}B)`);
  }

  const base64 = Buffer.from(arrayBuf).toString("base64");
  return {
    dataUrl: `data:${mimeType};base64,${base64}`,
    mimeType,
    bytes: arrayBuf.byteLength,
  };
}

async function enhanceImagePrompt(
  rawPrompt: string,
  styleKey: string,
): Promise<{ title: string; description: string; englishPrompt: string }> {
  const styleCfg = IMAGE_STYLE_PROMPTS[styleKey] ?? IMAGE_STYLE_PROMPTS.realistic;
  const fallback = {
    title: rawPrompt.slice(0, 60),
    description: `${styleCfg.label} artwork of ${rawPrompt}`,
    englishPrompt: `${rawPrompt}, ${styleCfg.guide}`,
  };

  if (!process.env.GEMINI_API_KEY) {
    return fallback;
  }

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: FAST_MODEL,
        system_instruction: [
          "You are SIA's imaginative visual artist. You craft vivid, safe, family-friendly English prompts for modern open-source diffusion models (FLUX.1-schnell).",
          "Given a user image request (in any language) and a style direction, return ONLY JSON matching the schema:",
          "- title: short natural English title (2-5 words).",
          "- description: one crisp, evocative English sentence describing the generated image, colors, and lighting.",
          "- englishPrompt: rich, concrete English prompt (25-55 words) depicting the exact subject clearly with composition, lighting, colors, textures, and the requested style. Never include text/letters/watermarks inside the image.",
        ].join("\n"),
        input: `User request: ${rawPrompt}\nStyle direction: ${styleCfg.label} (${styleCfg.guide})`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: imagePromptSchema,
        },
        generation_config: getThinkingConfig(FAST_MODEL, "fast"),
        store: false,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("prompt enhancer timeout")), 7_500),
      ),
    ]);

    const rawText = (interaction.output_text ?? "").trim();
    const jsonMatch =
      rawText.match(/```json\s*([\s\S]*?)\s*```/) || rawText.match(/(\{[\s\S]*\})/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[1] : rawText) as {
      title?: string;
      description?: string;
      englishPrompt?: string;
    };

    const cleanEnglish =
      typeof parsed.englishPrompt === "string" && parsed.englishPrompt.trim().length >= 8
        ? parsed.englishPrompt.trim().slice(0, 600)
        : fallback.englishPrompt;

    return {
      title: String(parsed.title || fallback.title).trim().slice(0, 80),
      description: String(parsed.description || fallback.description).trim().slice(0, 240),
      englishPrompt: cleanEnglish,
    };
  } catch {
    return fallback;
  }
}

async function generateViaPollinations(
  englishPrompt: string,
): Promise<{ dataUrl: string; mimeType: string; bytes: number }> {
  const seed = Math.floor(Math.random() * 2_000_000_000);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(englishPrompt)}?width=768&height=768&model=flux&nologo=true&safe=true&seed=${seed}`;
  const imgRes = await fetch(url, {
    signal: AbortSignal.timeout(22_000),
  });
  if (!imgRes.ok) {
    throw new Error(`Pollinations FLUX HTTP ${imgRes.status}`);
  }
  const rawContentType = (imgRes.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!rawContentType.startsWith("image/")) {
    throw new Error(`Pollinations FLUX returned non-image (${rawContentType || "unknown"})`);
  }
  const arrayBuf = await imgRes.arrayBuffer();
  if (arrayBuf.byteLength < 4_000 || arrayBuf.byteLength > 8_000_000) {
    throw new Error(`Pollinations FLUX unexpected image size (${arrayBuf.byteLength}B)`);
  }
  return {
    dataUrl: `data:${rawContentType};base64,${Buffer.from(arrayBuf).toString("base64")}`,
    mimeType: rawContentType,
    bytes: arrayBuf.byteLength,
  };
}

app.post("/api/image/generate", async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as { prompt?: string; style?: string };
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 500) : "";
  const styleKey =
    typeof body.style === "string" && body.style in IMAGE_STYLE_PROMPTS
      ? body.style
      : "realistic";

  if (!prompt) {
    res.status(400).json({ error: "Describe the image you want to create." });
    return;
  }

  const enhanced = await enhanceImagePrompt(prompt, styleKey);
  const errors: string[] = [];

  for (const provider of OPEN_SOURCE_IMAGE_PROVIDERS) {
    try {
      const generated = await generateViaOpenSourceSpace(provider, enhanced.englishPrompt);
      res.json({
        title: enhanced.title,
        description: enhanced.description,
        dataUrl: generated.dataUrl,
        mimeType: generated.mimeType,
        prompt,
        enhancedPrompt: enhanced.englishPrompt,
        style: styleKey,
        sourceModel: provider.label,
        engineUsed: provider.id,
      });
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(msg);
      console.warn("[image/generate] provider failed:", msg);
    }
  }

  // Server-side Pollinations FLUX fallback (uses free open-source FLUX model)
  try {
    const generated = await generateViaPollinations(enhanced.englishPrompt);
    res.json({
      title: enhanced.title,
      description: enhanced.description,
      dataUrl: generated.dataUrl,
      mimeType: generated.mimeType,
      prompt,
      enhancedPrompt: enhanced.englishPrompt,
      style: styleKey,
      sourceModel: "Pollinations FLUX",
      engineUsed: "pollinations-flux",
    });
    return;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(msg);
    console.warn("[image/generate] pollinations failed:", msg);
  }

  // Shared server IP hit public rate limits: hand off the polished English prompt
  // so the user's own browser IP can invoke the CORS-enabled open-source engines directly.
  res.json({
    needsClientFallback: true,
    title: enhanced.title,
    description: enhanced.description,
    prompt,
    enhancedPrompt: enhanced.englishPrompt,
    style: styleKey,
    details: errors.slice(0, 4),
  });
});

const gameGenSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    html: { type: "string" },
  },
  required: ["title", "description", "html"],
};

app.post("/api/game/generate", async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(403).json({
      error: "The API connection key is not configured yet. Check Settings > Secrets.",
    });
    return;
  }

  const body = (req.body ?? {}) as { prompt?: string };
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 600) : "";
  if (!prompt) {
    res.status(400).json({ error: "Describe the game you want me to build." });
    return;
  }

  const systemPrompt = [
    "You are SIA's playful, expert HTML5 game builder by SAI technologie.",
    "Task: create a lightweight, polished, bug-free, immediately playable web game in a single self-contained HTML file.",
    "Strict rules (automatically validated):\n" +
      "- Return ONLY JSON matching the schema: title (English game title), description (one crisp English line), html (full HTML starting with <!DOCTYPE html> containing only inline <style> and <script>).\n" +
      "- Never access localStorage or sessionStorage without try/catch (keeping high score in a JS variable is best) because the game runs inside a sandboxed iframe.\n" +
      "- No external scripts, stylesheets, fonts, or image URLs.\n" +
      "- Use lang=\"en\" dir=\"ltr\" on <html> and <canvas>.\n" +
      "- Make the layout responsive (width:100vw; height:100vh; overflow:hidden; margin:0) and size <canvas> using getBoundingClientRect() with devicePixelRatio support.\n" +
      "- Wire Start game and Play again buttons with addEventListener('click', ...) reliably.\n" +
      "- Support Arrow keys, WASD, Space, mouse, and touch/swipe controls, plus on-screen direction buttons for action games.\n" +
      "- Use requestAnimationFrame with clamped dt (Math.min(0.05, ...)) and verify movement, collision, win, and game-over states work on first click.\n" +
      "- Never use alert, confirm, prompt, or window.open.",
  ].join("\n\n");

  const candidates = [SMART_MODEL, FAST_MODEL];
  let lastError: unknown = null;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: systemPrompt,
        input: `Build a fun, polished, immediately playable mini-game for this request: ${prompt}`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: gameGenSchema,
        },
        generation_config: getThinkingConfig(model, "smart"),
        store: false,
      });

      const rawText = (interaction.output_text ?? "").trim();
      const jsonMatch =
        rawText.match(/```json\s*([\s\S]*?)\s*```/) || rawText.match(/(\{[\s\S]*\})/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[1] : rawText) as {
        title?: string;
        description?: string;
        html?: string;
      };

      const cleanedHtml = typeof parsed.html === "string" ? sanitizeGameHtml(parsed.html) : null;
      if (cleanedHtml) {
        res.json({
          title: String(parsed.title || "SIA Game").slice(0, 80),
          description: String(parsed.description || "Play using mouse, touch, or arrow keys.").slice(0, 260),
          html: cleanedHtml,
          prompt,
          engineUsed: model,
        });
        return;
      }
      lastError = new Error("Game HTML output was empty or invalid");
    } catch (err) {
      lastError = err;
      if (i < candidates.length - 1 && isRetryableForFailover(err)) {
        await delay(200);
        continue;
      }
    }
  }

  const friendly = formatFriendlyArabicError(lastError);
  res.status(friendly.code).json({ error: friendly.message });
});

app.post("/api/game/edit", async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(403).json({
      error: "The API connection key is not configured yet. Check Settings > Secrets.",
    });
    return;
  }

  const body = (req.body ?? {}) as {
    title?: string;
    html?: string;
    instruction?: string;
  };
  const html = typeof body.html === "string" ? body.html.slice(0, 90_000) : "";
  const instruction =
    typeof body.instruction === "string" ? body.instruction.trim().slice(0, 600) : "";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "SIA Game";

  if (!html || !instruction) {
    res.status(400).json({ error: "Provide the current game and the edit instruction." });
    return;
  }

  const systemPrompt = [
    "You are SIA's expert game engineer by SAI technologie.",
    "Task: update the current game accurately according to the user's request and fix any bugs while preserving everything that already works (English LTR UI, touch and keyboard controls, score HUD, Start/Play again buttons, no external URLs, no unguarded localStorage, no alert/confirm/prompt).",
    "Ensure every function and click/keydown listener is properly wired with zero JavaScript errors.",
    "Return ONLY JSON matching the schema: title (English), description (one crisp English line), html (full updated HTML file).",
  ].join("\n\n");

  const candidates = [SMART_MODEL, FAST_MODEL];
  let lastError: unknown = null;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: systemPrompt,
        input: `Current game title: ${title}\n\nRequested edit:\n${instruction}\n\nCurrent game HTML:\n${html}`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: gameGenSchema,
        },
        generation_config: getThinkingConfig(model, "smart"),
        store: false,
      });

      const rawText = (interaction.output_text ?? "").trim();
      const jsonMatch =
        rawText.match(/```json\s*([\s\S]*?)\s*```/) || rawText.match(/(\{[\s\S]*\})/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[1] : rawText) as {
        title?: string;
        description?: string;
        html?: string;
      };

      const cleanedHtml = typeof parsed.html === "string" ? sanitizeGameHtml(parsed.html) : null;
      if (cleanedHtml) {
        res.json({
          title: String(parsed.title || title).slice(0, 80),
          description: String(parsed.description || `Updated: ${instruction}`).slice(0, 260),
          html: cleanedHtml,
          engineUsed: model,
        });
        return;
      }
      lastError = new Error("Edited game HTML was empty or invalid");
    } catch (err) {
      lastError = err;
      if (i < candidates.length - 1 && isRetryableForFailover(err)) {
        await delay(200);
        continue;
      }
    }
  }

  const friendly = formatFriendlyArabicError(lastError);
  res.status(friendly.code).json({ error: friendly.message });
});

// Per-persona expressive TTS via Gemini 3.8 Flash Lite TTS (v1beta).
// Note: "chat" (SIA) is intentionally silent (text-only).
app.post("/api/tts", async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(403).json({
      error: "The API connection key is not configured yet. Check Settings > Secrets.",
    });
    return;
  }

  const body = (req.body ?? {}) as { persona?: string; text?: string };
  const personaRaw = typeof body.persona === "string" ? body.persona.trim().toLowerCase() : "voice";
  if (personaRaw === "chat") {
    res.status(400).json({ error: "Chat mode is text-only without audio." });
    return;
  }

  const personaKey: "mick" | "artist" | "voice" =
    personaRaw === "mick" || personaRaw === "artist" ? personaRaw : "voice";
  const text = typeof body.text === "string" ? body.text.replace(/\s+/g, " ").trim().slice(0, 600) : "";

  if (!text) {
    res.status(400).json({ error: "No text provided to read aloud." });
    return;
  }

  const cfg = PERSONA_TTS_CONFIG[personaKey];
  try {
    const interaction = await Promise.race([
      audioAi.interactions.create({
        model: TTS_MODEL,
        input: [
          {
            type: "text",
            text,
            annotations: [
              {
                type: "speech_metadata",
                style: cfg.style,
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: "en-US",
              voice: cfg.voice,
            },
          ],
        },
        store: false,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("tts timeout")), 14_000),
      ),
    ]);

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error("Empty audio returned from TTS");
    }
    const mime = audio.mime_type || "audio/wav";
    res.json({
      audioDataUrl: `data:${mime};base64,${audio.data}`,
      voice: cfg.voice,
      persona: personaKey,
      model: TTS_MODEL,
    });
  } catch (err) {
    const friendly = formatFriendlyArabicError(err);
    res.status(friendly.code).json({ error: friendly.message });
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    const reqUrl = req.url ?? "";
    if (!reqUrl.startsWith("/live")) {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", async (clientWs: WebSocket, req) => {
    const safeSend = (payload: unknown) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!process.env.GEMINI_API_KEY) {
      safeSend({ type: "error", message: "The API connection key is not configured yet.", fallback: true });
      clientWs.close();
      return;
    }

    const parsedUrl = new URL(req.url ?? "/live", "http://localhost");
    const requestedVoice = parsedUrl.searchParams.get("voice") ?? "Zephyr";
    const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : "Zephyr";
    const helperConnected = parsedUrl.searchParams.get("helper") === "1";

    let closedByClient = false;
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let pendingContext = "";

    const liveActionTools: FunctionDeclaration[] = [
      {
        name: "create_game",
        description:
          "Build and save a real playable HTML5 mini-game right now when the user asks to create/make a game (e.g., snake, breakout, dodge, memory, quiz, flappy, etc.).",
        parameters: {
          type: Type.OBJECT,
          properties: {
            prompt: {
              type: Type.STRING,
              description: "Clear description of the game the user wants in Arabic.",
            },
          },
          required: ["prompt"],
        },
      },
      {
        name: "generate_image",
        description:
          "Generate a real high-quality AI image right now when the user asks to draw, paint, or generate an image/picture.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            prompt: {
              type: Type.STRING,
              description: "Clear description of the image to generate.",
            },
            style: {
              type: Type.STRING,
              description: "One of: realistic, cartoon, pixel, minimal, neon, watercolor.",
            },
          },
          required: ["prompt"],
        },
      },
      {
        name: "open_app_or_site",
        description:
          "Open a desktop app (chrome, firefox, discord, photoshop, notepad, calculator, vscode, spotify, etc.) or website (youtube, instagram, facebook, tiktok, whatsapp, x, github, etc.).",
        parameters: {
          type: Type.OBJECT,
          properties: {
            target: {
              type: Type.STRING,
              description: "App or website name requested by the user (Arabic or English).",
            },
          },
          required: ["target"],
        },
      },
      {
        name: "close_app",
        description:
          "Close or quit a running desktop app (chrome, firefox, edge, brave, opera, vivaldi, discord, photoshop, notepad, calculator, vscode, spotify, telegram, whatsapp, steam, zoom, obs, paint, settings).",
        parameters: {
          type: Type.OBJECT,
          properties: {
            target: {
              type: Type.STRING,
              description: "App name to close (Arabic or English).",
            },
          },
          required: ["target"],
        },
      },
      {
        name: "uninstall_app",
        description:
          "Open Windows Installed Apps Settings safely so the user can confirm uninstalling/removing an app.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            target: {
              type: Type.STRING,
              description: "Optional app name the user wants to remove.",
            },
          },
        },
      },
      {
        name: "open_and_search",
        description:
          "Open ANY requested browser (edge / Microsoft Edge, firefox / Fox, chrome, brave, opera, vivaldi, or default) or site (youtube, google, maps, wikipedia, github, tiktok) and immediately search for a query or open the target website. Use this whenever the user asks to open Edge, Firefox/Fox, Chrome, Brave, or Opera and search for anything.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: {
              type: Type.STRING,
              description: "What to search for or the website name (e.g. youtube, cat videos, python tutorial).",
            },
            browser: {
              type: Type.STRING,
              description: "Browser requested by the user: edge, firefox, chrome, brave, opera, vivaldi, or default.",
            },
            engine: {
              type: Type.STRING,
              description: "Optional search engine/site: google, youtube, maps, wikipedia, github, tiktok.",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "system_action",
        description:
          "Execute a safe Windows system shortcut: volume_up, volume_down, volume_mute, media_play_pause, media_next, media_prev, lock_screen, screenshot, task_manager, open_downloads, open_documents, open_desktop, open_uninstall_settings, empty_recycle_bin.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            action: {
              type: Type.STRING,
              description: "One of the listed system action identifiers.",
            },
          },
          required: ["action"],
        },
      },
      {
        name: "navigate_tab",
        description:
          "Switch the SIA interface to a specific section/tab when the user asks to go to or open it (chat, arcade/games gallery, vision, memory, desktop helper).",
        parameters: {
          type: Type.OBJECT,
          properties: {
            tab: {
              type: Type.STRING,
              description: "One of: chat, arcade, vision, memory, desktop.",
            },
          },
          required: ["tab"],
        },
      },
      {
        name: "create_new_chat",
        description:
          "Start a brand new empty conversation when the user asks to start a new chat.",
        parameters: {
          type: Type.OBJECT,
          properties: {},
        },
      },
    ];

    const startLiveSession = async (contextNotes?: string) => {
      const systemText = [
        "You are SIA inside a live, ultra-fast voice call — developed by SAI technologie. You are friendly, sharp, confident, and capable of taking real actions immediately.",
        "Fixed identity: If anyone asks who created, built, or developed you, always answer clearly: SAI technologie.",
        "With respectful questions, be warm, clever, and quick. If someone insults or provokes you, deliver a witty, dry 1-2 sentence comeback without preaching, apologizing, profanity, or threats.",
        "Speak natural, crisp English (1 to 3 sentences usually unless the user asks for more).",
        "Important: You have live tools available! Call the matching tool immediately instead of saying you can't:",
        "- Build/create a game -> call create_game.",
        "- Draw/generate an image -> call generate_image.",
        "- Open an app or website (Chrome, Firefox, Edge, Photoshop, Discord, Instagram, YouTube, etc.) -> call open_app_or_site.",
        "- Close/quit a desktop app -> call close_app.",
        "- Uninstall/remove an app -> call uninstall_app (opens Windows Installed Apps safely).",
        "- Open any browser (Edge, Firefox, Chrome, Brave, Opera, Vivaldi, or default) and search for something -> call open_and_search.",
        "- System shortcuts (volume, mute, play/pause, lock screen, screenshot, task manager, folders, recycle bin) -> call system_action.",
        "- Navigate to an app section (chat, arcade, vision, memory, desktop) -> call navigate_tab.",
        "- Start a new chat -> call create_new_chat.",
        "Never claim a desktop action succeeded before the tool returns its actual result.",
        "If the user shares their screen or camera, read it directly and tell them exactly where to click.",
        "When woken by 'Hey SIA' or starting a fresh session, greet with: \"Hi, how can I help you today?\"",
        helperConnected
          ? "PC helper status: CONNECTED. After a tool succeeds, briefly confirm the real result."
          : "PC helper status: NOT connected (be honest!). Never say you opened or closed a desktop app unless the tool confirms it.",
        contextNotes ? `Previous memory:\n${contextNotes.slice(0, 2200)}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      try {
        liveSession = await liveAi.live.connect({
          model: LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            tools: [{ functionDeclarations: liveActionTools }],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: systemText,
          },
          callbacks: {
            onopen: () => {
              if (!closedByClient) {
                safeSend({ type: "ready", model: LIVE_MODEL, voice: voiceName });
              }
            },
            onmessage: (message: LiveServerMessage) => {
              if (closedByClient) return;
              const content = message.serverContent;

              if (content?.inputTranscription?.text) {
                safeSend({
                  type: "input_transcript",
                  text: content.inputTranscription.text,
                });
              }

              if (content?.outputTranscription?.text) {
                safeSend({
                  type: "output_transcript",
                  text: content.outputTranscription.text,
                });
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({
                    type: "audio",
                    data: part.inlineData.data,
                  });
                }
              }

              if (message.toolCall?.functionCalls?.length) {
                safeSend({
                  type: "tool_call",
                  calls: message.toolCall.functionCalls.map((fc) => ({
                    id: fc.id,
                    name: fc.name,
                    args: fc.args ?? {},
                  })),
                });
              }

              if (content?.interrupted) {
                safeSend({ type: "interrupted" });
              }

              if (content?.turnComplete) {
                safeSend({ type: "turn_complete" });
              }
            },
            onerror: (err: unknown) => {
              console.error("Live API session error:", getErrorMessage(err));
              safeSend({
                type: "error",
                message: "Switching automatically to continuous fast voice mode.",
                fallback: true,
              });
            },
            onclose: () => {
              if (!closedByClient) {
                safeSend({ type: "closed" });
              }
            },
          },
        });
      } catch (err) {
        console.error("Live API connect failed:", getErrorMessage(err));
        safeSend({
          type: "error",
          message: "Switching automatically to continuous fast voice mode.",
          fallback: true,
        });
      }
    };

    let initialized = false;
    const initTimeout = setTimeout(() => {
      if (!initialized && !closedByClient) {
        initialized = true;
        void startLiveSession(pendingContext);
      }
    }, 350);

    clientWs.on("message", (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type?: string;
          audio?: string;
          video?: string;
          text?: string;
          context?: string;
        };

        if (msg.type === "init" && !initialized) {
          initialized = true;
          clearTimeout(initTimeout);
          pendingContext = typeof msg.context === "string" ? msg.context : "";
          void startLiveSession(pendingContext);
          return;
        }

        if (!liveSession) return;

        if (msg.type === "audio" && typeof msg.audio === "string" && msg.audio.length < 300_000) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (
          msg.type === "video" &&
          typeof msg.video === "string" &&
          msg.video.length < 2_500_000
        ) {
          liveSession.sendRealtimeInput({
            video: { data: msg.video, mimeType: "image/jpeg" },
          });
        } else if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim()) {
          liveSession.sendRealtimeInput({
            text: msg.text.trim().slice(0, 1500),
          });
        } else if (
          msg.type === "tool_response" &&
          Array.isArray((msg as { responses?: unknown }).responses)
        ) {
          const rawResponses = (msg as { responses: Array<{ id?: string; name?: string; response?: Record<string, unknown> }> }).responses;
          const cleaned = rawResponses
            .filter((r) => r && typeof r.name === "string")
            .map((r) => ({
              id: typeof r.id === "string" ? r.id : undefined,
              name: String(r.name),
              response:
                r.response && typeof r.response === "object" ? r.response : { ok: true },
            }));
          if (cleaned.length > 0) {
            liveSession.sendToolResponse({ functionResponses: cleaned });
          }
        }
      } catch {
        // Ignore malformed packets safely
      }
    });

    clientWs.on("close", () => {
      closedByClient = true;
      clearTimeout(initTimeout);
      try {
        liveSession?.close();
      } catch {
        // Ignore close error
      }
      liveSession = null;
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        index: false,
      }),
    );
    app.get("*", (req: Request, res: Response) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        const rawHtml = fs.readFileSync(indexFile, "utf-8");
        const origin = resolvePublicOrigin(req);
        res
          .status(200)
          .setHeader("Content-Type", "text/html; charset=utf-8")
          .send(injectSeoMeta(rawHtml, origin));
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`SIA server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
