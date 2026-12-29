import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_WAKE_GREETING, WAKE_PHRASES } from "../lib/quickCommands";

interface SpeechRecEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function playWakeChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.13, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };

    tone(523.25, now, 0.14);
    tone(783.99, now + 0.09, 0.22);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ignore audio context block gracefully
  }
}

export function speakWakeReply(text = DEFAULT_WAKE_GREETING) {
  if (typeof speechSynthesis === "undefined") return;
  try {
    speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = 1.05;
    speechSynthesis.speak(utter);
  } catch {
    // Ignore safely
  }
}

interface UseWakeWordOptions {
  enabled: boolean;
  paused: boolean;
  onWakeTriggered: (trailingText: string) => void;
}

export function useWakeWord({
  enabled,
  paused,
  onWakeTriggered,
}: UseWakeWordOptions) {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [lastHeard, setLastHeard] = useState("");
  const [error, setError] = useState("");

  const recRef = useRef<SpeechRecInstance | null>(null);
  const activeRef = useRef(false);
  const cooldownUntilRef = useRef(0);
  const callbackRef = useRef(onWakeTriggered);

  useEffect(() => {
    callbackRef.current = onWakeTriggered;
  }, [onWakeTriggered]);

  const stop = useCallback(() => {
    activeRef.current = false;
    setListening(false);
    if (recRef.current) {
      try {
        recRef.current.onend = null;
        recRef.current.stop();
      } catch {
        // Ignore
      }
      recRef.current = null;
    }
  }, []);

  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    const SpeechRecCtor = (win.SpeechRecognition ||
      win.webkitSpeechRecognition) as (new () => SpeechRecInstance) | undefined;

    if (!SpeechRecCtor) {
      setSupported(false);
      return;
    }
    setSupported(true);

    if (!enabled || paused) {
      stop();
      return;
    }

    activeRef.current = true;
    setError("");

    const startListening = () => {
      if (!activeRef.current) return;
      try {
        const rec = new SpeechRecCtor();
        rec.lang = "en-US";
        rec.continuous = true;
        rec.interimResults = true;

        rec.onresult = (event) => {
          let latest = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            latest += event.results[i]?.[0]?.transcript ?? "";
          }
          const cleaned = latest.trim();
          if (!cleaned) return;
          setLastHeard(cleaned);

          const now = Date.now();
          if (now < cooldownUntilRef.current) return;

          const lower = cleaned.toLowerCase();
          for (const phrase of WAKE_PHRASES) {
            const idx = lower.indexOf(phrase);
            if (idx >= 0) {
              cooldownUntilRef.current = now + 2600;
              const trailing = cleaned.slice(idx + phrase.length).replace(/^[,،.!؟\s]+/, "").trim();
              playWakeChime();
              callbackRef.current(trailing);
              break;
            }
          }
        };

        rec.onerror = (e) => {
          if (e.error === "not-allowed" || e.error === "service-not-allowed") {
            setError('Please allow microphone access to enable "Hey SIA" wake word.');
            activeRef.current = false;
            setListening(false);
          }
        };

        rec.onend = () => {
          if (!activeRef.current) {
            setListening(false);
            return;
          }
          setTimeout(startListening, 320);
        };

        recRef.current = rec;
        rec.start();
        setListening(true);
      } catch {
        setTimeout(startListening, 600);
      }
    };

    startListening();
    return stop;
  }, [enabled, paused, stop]);

  return {
    supported,
    listening,
    lastHeard,
    error,
    triggerManually: () => {
      playWakeChime();
      callbackRef.current("");
    },
  };
}
