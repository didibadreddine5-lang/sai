import type {
  AppSettings,
  Conversation,
  SavedGameItem,
  SavedImageItem,
} from "../types/app";

const DB_NAME = "baseer_ai_memory_v1";
const DB_VERSION = 2;
const STORE_CONVERSATIONS = "conversations";
const STORE_SETTINGS = "settings";
const STORE_GAMES = "saved_games";
const STORE_IMAGES = "saved_images";
const SETTINGS_KEY = "app_settings";

const LOCAL_FALLBACK_CONVS = "baseer_fallback_convs";
const LOCAL_FALLBACK_SETTINGS = "baseer_fallback_settings";
const LOCAL_FALLBACK_GAMES = "sia_fallback_games";
const LOCAL_FALLBACK_IMAGES = "sia_fallback_images";

export const DEFAULT_SETTINGS: AppSettings = {
  modelMode: "auto",
  reasoningDepth: "balanced",
  voiceName: "Zephyr",
  enableSearch: false,
  autoSpeak: false,
  autoWatchIntervalSec: 15,
  globalFacts: "",
  customPersona: "",
  darkMode: false,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
        db.createObjectStore(STORE_CONVERSATIONS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
      if (!db.objectStoreNames.contains(STORE_GAMES)) {
        db.createObjectStore(STORE_GAMES, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        db.createObjectStore(STORE_IMAGES, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

export async function loadConversations(): Promise<Conversation[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, "readonly");
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as Conversation[]) ?? [];
        rows.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_CONVS);
      if (!raw) return [];
      const rows = JSON.parse(raw) as Conversation[];
      return Array.isArray(rows) ? rows.sort((a, b) => b.updatedAt - a.updatedAt) : [];
    } catch {
      return [];
    }
  }
}

export async function saveConversation(conv: Conversation): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, "readwrite");
      tx.objectStore(STORE_CONVERSATIONS).put(conv);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await loadConversations();
      const idx = existing.findIndex((c) => c.id === conv.id);
      if (idx >= 0) existing[idx] = conv;
      else existing.unshift(conv);
      localStorage.setItem(LOCAL_FALLBACK_CONVS, JSON.stringify(existing.slice(0, 20)));
    } catch {
      // Storage quota fallback ignored safely
    }
  }
}

export async function deleteConversation(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, "readwrite");
      tx.objectStore(STORE_CONVERSATIONS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await loadConversations();
      const filtered = existing.filter((c) => c.id !== id);
      localStorage.setItem(LOCAL_FALLBACK_CONVS, JSON.stringify(filtered));
    } catch {
      // Ignore safely
    }
  }
}

export async function clearAllConversations(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, "readwrite");
      tx.objectStore(STORE_CONVERSATIONS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.removeItem(LOCAL_FALLBACK_CONVS);
    } catch {
      // Ignore safely
    }
  }
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const db = await openDb();
    const stored = await new Promise<Partial<AppSettings> | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, "readonly");
      const req = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);
      req.onsuccess = () => resolve(req.result as Partial<AppSettings> | undefined);
      req.onerror = () => reject(req.error);
    });
    if (stored && typeof stored === "object") {
      return { ...DEFAULT_SETTINGS, ...stored };
    }
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_SETTINGS);
      if (raw) {
        return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
      }
    } catch {
      // Ignore safely
    }
  }
  return DEFAULT_SETTINGS;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, "readwrite");
      tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(LOCAL_FALLBACK_SETTINGS, JSON.stringify(settings));
    } catch {
      // Ignore safely
    }
  }
}

export function createNewConversation(initialTitle = "New chat"): Conversation {
  const now = Date.now();
  return {
    id: `conv_${now}_${Math.random().toString(36).slice(2, 8)}`,
    title: initialTitle,
    createdAt: now,
    updatedAt: now,
    messages: [],
    memorySummary: "",
    compactedCount: 0,
  };
}

export function deriveConversationTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Visual chat";
  if (cleaned.length <= 42) return cleaned;
  return `${cleaned.slice(0, 42).trim()}…`;
}

export async function loadSavedGames(): Promise<SavedGameItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_GAMES, "readonly");
      const req = tx.objectStore(STORE_GAMES).getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedGameItem[]) ?? [];
        rows.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_GAMES);
      if (!raw) return [];
      const rows = JSON.parse(raw) as SavedGameItem[];
      return Array.isArray(rows) ? rows.sort((a, b) => b.updatedAt - a.updatedAt) : [];
    } catch {
      return [];
    }
  }
}

export async function saveGameItem(game: SavedGameItem): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_GAMES, "readwrite");
      tx.objectStore(STORE_GAMES).put(game);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await loadSavedGames();
      const idx = existing.findIndex((g) => g.id === game.id);
      if (idx >= 0) existing[idx] = game;
      else existing.unshift(game);
      localStorage.setItem(LOCAL_FALLBACK_GAMES, JSON.stringify(existing.slice(0, 30)));
    } catch {
      // Ignore quota fallback safely
    }
  }
}

export async function deleteSavedGame(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_GAMES, "readwrite");
      tx.objectStore(STORE_GAMES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await loadSavedGames();
      localStorage.setItem(
        LOCAL_FALLBACK_GAMES,
        JSON.stringify(existing.filter((g) => g.id !== id)),
      );
    } catch {
      // Ignore safely
    }
  }
}

export async function loadSavedImages(): Promise<SavedImageItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_IMAGES, "readonly");
      const req = tx.objectStore(STORE_IMAGES).getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedImageItem[]) ?? [];
        rows.sort((a, b) => b.createdAt - a.createdAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_IMAGES);
      if (!raw) return [];
      const rows = JSON.parse(raw) as SavedImageItem[];
      return Array.isArray(rows) ? rows.sort((a, b) => b.createdAt - a.createdAt) : [];
    } catch {
      return [];
    }
  }
}

export async function saveImageItem(image: SavedImageItem): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_IMAGES, "readwrite");
      tx.objectStore(STORE_IMAGES).put(image);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await loadSavedImages();
      const idx = existing.findIndex((item) => item.id === image.id);
      if (idx >= 0) existing[idx] = image;
      else existing.unshift(image);
      localStorage.setItem(LOCAL_FALLBACK_IMAGES, JSON.stringify(existing.slice(0, 40)));
    } catch {
      // Ignore quota fallback safely
    }
  }
}

export async function deleteSavedImage(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_IMAGES, "readwrite");
      tx.objectStore(STORE_IMAGES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await loadSavedImages();
      localStorage.setItem(
        LOCAL_FALLBACK_IMAGES,
        JSON.stringify(existing.filter((item) => item.id !== id)),
      );
    } catch {
      // Ignore safely
    }
  }
}

export function estimateStorageBytes(
  conversations: Conversation[],
  settings: AppSettings,
  games: SavedGameItem[] = [],
  images: SavedImageItem[] = [],
): number {
  try {
    return new Blob([JSON.stringify({ conversations, settings, games, images })]).size;
  } catch {
    return 0;
  }
}

export function formatBytesArabic(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
