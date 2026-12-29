import { PERSONAS, type PersonaId } from "../components/PersonaAvatar";

export interface PersonaSpeakOptions {
  persona: PersonaId;
  text: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

const audioCache = new Map<string, string>();
const MAX_CACHE_ITEMS = 24;

let activeAudioEl: HTMLAudioElement | null = null;
let activeAbort: AbortController | null = null;

function cleanSpeechText(rawText: string): string {
  return rawText
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[#*`_~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
}

function rememberAudio(key: string, dataUrl: string) {
  if (audioCache.size >= MAX_CACHE_ITEMS) {
    const firstKey = audioCache.keys().next().value;
    if (firstKey) audioCache.delete(firstKey);
  }
  audioCache.set(key, dataUrl);
}

function pickArabicVoice(preferredIndex = 0): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices();
  const arVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("ar"));
  if (arVoices.length === 0) return null;
  return arVoices[preferredIndex % arVoices.length] ?? arVoices[0];
}

export function stopPersonaSpeech() {
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = "";
    } catch {
      // Ignore audio pause errors
    }
    activeAudioEl = null;
  }
  if (typeof speechSynthesis !== "undefined") {
    try {
      speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
}

function speakViaBrowserFallback(
  persona: PersonaId,
  cleanText: string,
  onStart?: () => void,
  onEnd?: () => void,
) {
  if (typeof window === "undefined" || typeof speechSynthesis === "undefined") {
    onEnd?.();
    return;
  }
  const meta = PERSONAS[persona];
  const utter = new SpeechSynthesisUtterance(cleanText);
  utter.lang = "ar-SA";
  utter.rate = meta.speechRate;
  utter.pitch = meta.speechPitch;
  const voiceIdx = persona === "mick" ? 0 : persona === "artist" ? 1 : 2;
  const picked = pickArabicVoice(voiceIdx);
  if (picked) utter.voice = picked;
  utter.onstart = () => onStart?.();
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();
  speechSynthesis.speak(utter);
}

/**
 * Plays a character's unique voice via Gemini 3.8 Flash Lite TTS (/api/tts),
 * with an instant per-persona browser SpeechSynthesis fallback.
 * Note: "chat" (SIA) is intentionally silent (text-only) and never speaks.
 */
export async function speakAsPersona({
  persona,
  text,
  onStart,
  onEnd,
  onError,
}: PersonaSpeakOptions): Promise<void> {
  const meta = PERSONAS[persona];
  if (!meta.hasVoice) {
    onEnd?.();
    return;
  }

  const clean = cleanSpeechText(text);
  if (!clean) {
    onEnd?.();
    return;
  }

  stopPersonaSpeech();

  const cacheKey = `${persona}:${clean}`;
  const cachedDataUrl = audioCache.get(cacheKey);
  if (cachedDataUrl) {
    const audio = new Audio(cachedDataUrl);
    activeAudioEl = audio;
    audio.onplay = () => onStart?.();
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      onError?.();
      speakViaBrowserFallback(persona, clean, onStart, onEnd);
    };
    try {
      await audio.play();
      return;
    } catch {
      speakViaBrowserFallback(persona, clean, onStart, onEnd);
      return;
    }
  }

  const controller = new AbortController();
  activeAbort = controller;
  // Notify immediately so speaking mood animation engages while audio loads
  onStart?.();

  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ persona, text: clean }),
    });

    if (controller.signal.aborted) return;

    if (!res.ok) {
      throw new Error(`TTS HTTP ${res.status}`);
    }

    const data = (await res.json()) as { audioDataUrl?: string };
    if (!data.audioDataUrl) {
      throw new Error("Missing audioDataUrl");
    }

    rememberAudio(cacheKey, data.audioDataUrl);
    const audio = new Audio(data.audioDataUrl);
    activeAudioEl = audio;
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      speakViaBrowserFallback(persona, clean, onStart, onEnd);
    };
    await audio.play();
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      return;
    }
    speakViaBrowserFallback(persona, clean, onStart, onEnd);
  } finally {
    if (activeAbort === controller) {
      activeAbort = null;
    }
  }
}
