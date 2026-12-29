import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "./firebase";
import { OperationType, handleFirestoreError } from "./firestoreErrors";
import { DEFAULT_SETTINGS } from "./storage";
import type {
  AppSettings,
  ChatMessage,
  Conversation,
  ImageStyleId,
  ModelMode,
  ReasoningDepth,
  SavedGameItem,
  SavedImageItem,
  VoiceName,
} from "../types/app";

// Constants mirrored verbatim from firebase-blueprint.json
const MAX_EMAIL = 320;
const MAX_DISPLAY_NAME = 120;
const MAX_PHOTO_URL = 1024;
const MAX_PROVIDER = 64;
const MAX_TITLE = 120;
const MAX_DESC = 600;
const MAX_PROMPT = 1000;
const MAX_ENHANCED_PROMPT = 1500;
const MAX_GLOBAL_FACTS = 4000;
const MAX_CUSTOM_PERSONA = 2000;
const MAX_MEMORY_SUMMARY = 8000;
const MAX_MESSAGES = 80;
const MAX_GAME_HTML = 160000;
const MAX_IMAGE_DATA_URL = 240000;
const MAX_SOURCE_MODEL = 120;
const MAX_MIME = 64;
const SETTINGS_DOC_ID = "prefs";

const VALID_MODELS: ModelMode[] = ["auto", "gemini-helium", "gemini-3.5-flash-lite"];
const VALID_DEPTHS: ReasoningDepth[] = ["fast", "balanced", "deep"];
const VALID_VOICES: VoiceName[] = ["Zephyr", "Kore", "Puck", "Charon"];
const VALID_INTERVALS: Array<8 | 15 | 30> = [8, 15, 30];
const VALID_STYLES: ImageStyleId[] = [
  "realistic",
  "cartoon",
  "pixel",
  "minimal",
  "neon",
  "watercolor",
];

// Guest ephemeral sessionStorage keys (auto-cleared when the tab/browser closes)
const GUEST_CONVS_KEY = "sia_guest_session_convs_v1";
const GUEST_GAMES_KEY = "sia_guest_session_games_v1";
const GUEST_IMAGES_KEY = "sia_guest_session_images_v1";
const GUEST_SETTINGS_KEY = "sia_guest_session_settings_v1";

function safeId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
}

function clampStr(val: unknown, max: number, fallback = ""): string {
  if (typeof val !== "string") return fallback;
  return val.length > max ? val.slice(0, max) : val;
}

function toMillis(ts: unknown, fallback: number): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === "number" && Number.isFinite(ts)) return ts;
  return fallback;
}

function compressDataUrlForCloud(dataUrl: string): Promise<string> {
  if (dataUrl.length <= MAX_IMAGE_DATA_URL) return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const targetWidths = [640, 480, 360, 280];
      const qualities = [0.72, 0.58, 0.48, 0.4];
      for (let i = 0; i < targetWidths.length; i++) {
        const scale = Math.min(1, targetWidths[i] / Math.max(1, img.width));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) break;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const out = canvas.toDataURL("image/jpeg", qualities[i]);
        if (out.length <= MAX_IMAGE_DATA_URL) {
          resolve(out);
          return;
        }
      }
      resolve(dataUrl.slice(0, MAX_IMAGE_DATA_URL));
    };
    img.onerror = () => resolve(dataUrl.slice(0, MAX_IMAGE_DATA_URL));
    img.src = dataUrl;
  });
}

/**
 * Strip oversized inline blobs from messages so each Firestore conversation doc
 * stays compact, fast, and safely under the 1MB Firestore document limit.
 */
function sanitizeMessagesForCloud(messages: ChatMessage[]): Array<Record<string, unknown>> {
  return messages.slice(-MAX_MESSAGES).map((m) => {
    const entry: Record<string, unknown> = {
      id: safeId(m.id, "msg"),
      role: m.role === "assistant" ? "assistant" : "user",
      content: clampStr(m.content, 6000),
      createdAt: typeof m.createdAt === "number" ? m.createdAt : Date.now(),
    };
    if (m.thinkingSummary) entry.thinkingSummary = clampStr(m.thinkingSummary, 800);
    if (m.engineUsed) entry.engineUsed = clampStr(m.engineUsed, 64);
    if (m.routeReason) entry.routeReason = clampStr(m.routeReason, 24);
    if (m.failoverApplied) entry.failoverApplied = true;
    if (m.isError) entry.isError = true;
    if (m.interrupted) entry.interrupted = true;
    if (m.imagePreview && m.imagePreview.length <= 24000) {
      entry.imagePreview = m.imagePreview;
    }
    if (Array.isArray(m.citations) && m.citations.length > 0) {
      entry.citations = m.citations.slice(0, 8).map((c) => ({
        url: clampStr(c.url, 500),
        title: clampStr(c.title, 160),
      }));
    }
    if (m.quickAction) {
      entry.quickAction = {
        id: clampStr(m.quickAction.id, 64),
        label: clampStr(m.quickAction.label, 120),
        type: m.quickAction.type,
        ...(m.quickAction.helperId ? { helperId: clampStr(m.quickAction.helperId, 64) } : {}),
        ...(m.quickAction.url ? { url: clampStr(m.quickAction.url, 500) } : {}),
        ...(m.quickAction.tab ? { tab: m.quickAction.tab } : {}),
      };
    }
    if (m.generatedGame) {
      entry.generatedGame = {
        ...(m.generatedGame.id ? { id: safeId(m.generatedGame.id, "game") } : {}),
        title: clampStr(m.generatedGame.title, MAX_TITLE, "SIA Game"),
        description: clampStr(m.generatedGame.description, MAX_DESC),
        prompt: clampStr(m.generatedGame.prompt, MAX_PROMPT),
        html: m.generatedGame.html.length <= 16000 ? m.generatedGame.html : "",
        updatedAt: m.generatedGame.updatedAt ?? Date.now(),
      };
    }
    if (m.generatedImage) {
      entry.generatedImage = {
        ...(m.generatedImage.id ? { id: safeId(m.generatedImage.id, "img") } : {}),
        title: clampStr(m.generatedImage.title, MAX_TITLE, "SIA Artwork"),
        description: clampStr(m.generatedImage.description, MAX_DESC),
        prompt: clampStr(m.generatedImage.prompt, MAX_PROMPT),
        style: m.generatedImage.style ?? "realistic",
        sourceModel: clampStr(m.generatedImage.sourceModel, MAX_SOURCE_MODEL),
        dataUrl: m.generatedImage.dataUrl.length <= 36000 ? m.generatedImage.dataUrl : "",
        createdAt: m.generatedImage.createdAt ?? Date.now(),
      };
    }
    return entry;
  });
}

// --- Guest Ephemeral Session Helpers (Forgotten When Browser Tab Closes) ---
export function loadGuestSession(): {
  conversations: Conversation[];
  games: SavedGameItem[];
  images: SavedImageItem[];
  settings: AppSettings;
} {
  try {
    const rawConvs = sessionStorage.getItem(GUEST_CONVS_KEY);
    const rawGames = sessionStorage.getItem(GUEST_GAMES_KEY);
    const rawImages = sessionStorage.getItem(GUEST_IMAGES_KEY);
    const rawSettings = sessionStorage.getItem(GUEST_SETTINGS_KEY);
    const parsedSettings = rawSettings ? (JSON.parse(rawSettings) as Partial<AppSettings>) : {};
    return {
      conversations: rawConvs ? (JSON.parse(rawConvs) as Conversation[]) : [],
      games: rawGames ? (JSON.parse(rawGames) as SavedGameItem[]) : [],
      images: rawImages ? (JSON.parse(rawImages) as SavedImageItem[]) : [],
      settings: { ...DEFAULT_SETTINGS, ...parsedSettings },
    };
  } catch {
    return {
      conversations: [],
      games: [],
      images: [],
      settings: { ...DEFAULT_SETTINGS },
    };
  }
}

export function saveGuestConversations(convs: Conversation[]): void {
  try {
    sessionStorage.setItem(GUEST_CONVS_KEY, JSON.stringify(convs.slice(0, 12)));
  } catch {
    // Ephemeral fallback stays in RAM only
  }
}

export function saveGuestGames(games: SavedGameItem[]): void {
  try {
    sessionStorage.setItem(GUEST_GAMES_KEY, JSON.stringify(games.slice(0, 10)));
  } catch {
    // Ignore quota errors
  }
}

export function saveGuestImages(images: SavedImageItem[]): void {
  try {
    sessionStorage.setItem(GUEST_IMAGES_KEY, JSON.stringify(images.slice(0, 8)));
  } catch {
    // Ignore quota errors
  }
}

export function saveGuestSettings(settings: AppSettings): void {
  try {
    sessionStorage.setItem(GUEST_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function clearGuestSession(): void {
  try {
    sessionStorage.removeItem(GUEST_CONVS_KEY);
    sessionStorage.removeItem(GUEST_GAMES_KEY);
    sessionStorage.removeItem(GUEST_IMAGES_KEY);
    sessionStorage.removeItem(GUEST_SETTINGS_KEY);
  } catch {
    // Ignore
  }
}

// --- Firestore Private Per-User Operations ---
export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const providerId = user.providerData?.[0]?.providerId || "password";
  const payload = {
    email: clampStr(user.email, MAX_EMAIL),
    displayName: clampStr(user.displayName || user.email?.split("@")[0] || "SIA User", MAX_DISPLAY_NAME),
    photoURL: clampStr(user.photoURL, MAX_PHOTO_URL),
    provider: clampStr(providerId, MAX_PROVIDER),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserCloudSettings(uid: string): Promise<AppSettings> {
  const path = `users/${uid}/settings/${SETTINGS_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, "users", uid, "settings", SETTINGS_DOC_ID));
    if (!snap.exists()) return { ...DEFAULT_SETTINGS };
    const d = snap.data();
    return {
      modelMode: VALID_MODELS.includes(d.modelMode) ? d.modelMode : DEFAULT_SETTINGS.modelMode,
      reasoningDepth: VALID_DEPTHS.includes(d.reasoningDepth)
        ? d.reasoningDepth
        : DEFAULT_SETTINGS.reasoningDepth,
      voiceName: VALID_VOICES.includes(d.voiceName) ? d.voiceName : DEFAULT_SETTINGS.voiceName,
      enableSearch: Boolean(d.enableSearch),
      autoSpeak: Boolean(d.autoSpeak),
      autoWatchIntervalSec: VALID_INTERVALS.includes(d.autoWatchIntervalSec)
        ? d.autoWatchIntervalSec
        : DEFAULT_SETTINGS.autoWatchIntervalSec,
      globalFacts: clampStr(d.globalFacts, MAX_GLOBAL_FACTS),
      customPersona: clampStr(d.customPersona, MAX_CUSTOM_PERSONA),
      darkMode: Boolean(d.darkMode),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserCloudSettings(uid: string, settings: AppSettings): Promise<void> {
  const path = `users/${uid}/settings/${SETTINGS_DOC_ID}`;
  const ref = doc(db, "users", uid, "settings", SETTINGS_DOC_ID);
  const payload = {
    modelMode: VALID_MODELS.includes(settings.modelMode) ? settings.modelMode : "auto",
    reasoningDepth: VALID_DEPTHS.includes(settings.reasoningDepth)
      ? settings.reasoningDepth
      : "balanced",
    voiceName: VALID_VOICES.includes(settings.voiceName) ? settings.voiceName : "Zephyr",
    enableSearch: Boolean(settings.enableSearch),
    autoSpeak: Boolean(settings.autoSpeak),
    autoWatchIntervalSec: VALID_INTERVALS.includes(settings.autoWatchIntervalSec)
      ? settings.autoWatchIntervalSec
      : 15,
    globalFacts: clampStr(settings.globalFacts, MAX_GLOBAL_FACTS),
    customPersona: clampStr(settings.customPersona, MAX_CUSTOM_PERSONA),
    darkMode: Boolean(settings.darkMode),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { uid, ...payload });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserCloudConversations(uid: string): Promise<Conversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, "users", uid, "conversations"),
      orderBy("clientUpdatedAt", "desc"),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const updated = toMillis(d.clientUpdatedAt, toMillis(d.updatedAt, Date.now()));
      return {
        id: docSnap.id,
        title: clampStr(d.title, MAX_TITLE, "Saved chat"),
        pinned: Boolean(d.pinned),
        createdAt: toMillis(d.createdAt, updated),
        updatedAt: updated,
        memorySummary: clampStr(d.memorySummary, MAX_MEMORY_SUMMARY),
        compactedCount: typeof d.compactedCount === "number" ? d.compactedCount : 0,
        messages: Array.isArray(d.messages) ? (d.messages as ChatMessage[]) : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserCloudConversation(uid: string, conv: Conversation): Promise<void> {
  const convId = safeId(conv.id, "conv");
  const path = `users/${uid}/conversations/${convId}`;
  const ref = doc(db, "users", uid, "conversations", convId);
  const fields = {
    title: clampStr(conv.title.trim() || "New chat", MAX_TITLE, "New chat"),
    pinned: Boolean(conv.pinned),
    memorySummary: clampStr(conv.memorySummary, MAX_MEMORY_SUMMARY),
    compactedCount: Math.max(0, Math.min(10000, Number(conv.compactedCount) || 0)),
    messages: sanitizeMessagesForCloud(conv.messages),
    clientUpdatedAt: typeof conv.updatedAt === "number" ? conv.updatedAt : Date.now(),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, fields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserCloudConversation(uid: string, convId: string): Promise<void> {
  const id = safeId(convId, "conv");
  const path = `users/${uid}/conversations/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "conversations", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllUserCloudConversations(uid: string): Promise<void> {
  const convs = await loadUserCloudConversations(uid);
  await Promise.all(convs.map((c) => deleteUserCloudConversation(uid, c.id)));
}

export async function loadUserCloudGames(uid: string): Promise<SavedGameItem[]> {
  const path = `users/${uid}/games`;
  try {
    const q = query(
      collection(db, "users", uid, "games"),
      orderBy("clientUpdatedAt", "desc"),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const updated = toMillis(d.clientUpdatedAt, toMillis(d.updatedAt, Date.now()));
      return {
        id: docSnap.id,
        title: clampStr(d.title, MAX_TITLE, "SIA Game"),
        description: clampStr(d.description, MAX_DESC),
        html: clampStr(d.html, MAX_GAME_HTML),
        prompt: clampStr(d.prompt, MAX_PROMPT),
        editCount: typeof d.editCount === "number" ? d.editCount : 0,
        createdAt: toMillis(d.createdAt, updated),
        updatedAt: updated,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserCloudGame(uid: string, game: SavedGameItem): Promise<void> {
  const gameId = safeId(game.id, "game");
  const path = `users/${uid}/games/${gameId}`;
  const ref = doc(db, "users", uid, "games", gameId);
  const fields = {
    title: clampStr(game.title.trim() || "SIA Game", MAX_TITLE, "SIA Game"),
    description: clampStr(game.description, MAX_DESC),
    html: clampStr(game.html || "<div></div>", MAX_GAME_HTML, "<div></div>"),
    prompt: clampStr(game.prompt, MAX_PROMPT),
    editCount: Math.max(0, Math.min(10000, Number(game.editCount) || 0)),
    clientUpdatedAt: typeof game.updatedAt === "number" ? game.updatedAt : Date.now(),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, fields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserCloudGame(uid: string, gameId: string): Promise<void> {
  const id = safeId(gameId, "game");
  const path = `users/${uid}/games/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "games", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserCloudImages(uid: string): Promise<SavedImageItem[]> {
  const path = `users/${uid}/images`;
  try {
    const q = query(
      collection(db, "users", uid, "images"),
      orderBy("clientCreatedAt", "desc"),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const created = toMillis(d.clientCreatedAt, toMillis(d.createdAt, Date.now()));
      return {
        id: docSnap.id,
        title: clampStr(d.title, MAX_TITLE, "SIA Artwork"),
        description: clampStr(d.description, MAX_DESC),
        prompt: clampStr(d.prompt, MAX_PROMPT),
        style: VALID_STYLES.includes(d.style) ? d.style : "realistic",
        sourceModel: clampStr(d.sourceModel, MAX_SOURCE_MODEL),
        enhancedPrompt: clampStr(d.enhancedPrompt, MAX_ENHANCED_PROMPT),
        dataUrl: clampStr(d.dataUrl, MAX_IMAGE_DATA_URL),
        mimeType: clampStr(d.mimeType, MAX_MIME, "image/jpeg"),
        createdAt: created,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserCloudImage(uid: string, image: SavedImageItem): Promise<void> {
  const imgId = safeId(image.id, "img");
  const path = `users/${uid}/images/${imgId}`;
  const compressed = await compressDataUrlForCloud(image.dataUrl);
  const fields = {
    uid,
    title: clampStr(image.title.trim() || "SIA Artwork", MAX_TITLE, "SIA Artwork"),
    description: clampStr(image.description, MAX_DESC),
    prompt: clampStr(image.prompt, MAX_PROMPT),
    style: VALID_STYLES.includes(image.style) ? image.style : "realistic",
    sourceModel: clampStr(image.sourceModel, MAX_SOURCE_MODEL),
    enhancedPrompt: clampStr(image.enhancedPrompt, MAX_ENHANCED_PROMPT),
    dataUrl: clampStr(compressed, MAX_IMAGE_DATA_URL),
    mimeType: clampStr(
      compressed.startsWith("data:image/jpeg") ? "image/jpeg" : image.mimeType,
      MAX_MIME,
      "image/jpeg",
    ),
    clientCreatedAt: typeof image.createdAt === "number" ? image.createdAt : Date.now(),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "users", uid, "images", imgId), fields);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserCloudImage(uid: string, imgId: string): Promise<void> {
  const id = safeId(imgId, "img");
  const path = `users/${uid}/images/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "images", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
