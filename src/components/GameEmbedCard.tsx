import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  Gamepad2,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Wand2,
  Wrench,
} from "lucide-react";
import type { GeneratedGamePayload } from "../types/app";
import { preparePlayableGameHtml } from "../lib/gameRuntime";

interface GameEmbedCardProps {
  game: GeneratedGamePayload;
  defaultExpanded?: boolean;
  onRegenerate?: () => void;
  onEditGame?: (game: GeneratedGamePayload, instruction: string) => Promise<void>;
}

export const GameEmbedCard = memo(function GameEmbedCard({
  game,
  defaultExpanded = true,
  onRegenerate,
  onEditGame,
}: GameEmbedCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [fullscreen, setFullscreen] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [editText, setEditText] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const inlineIframeRef = useRef<HTMLIFrameElement | null>(null);
  const fullIframeRef = useRef<HTMLIFrameElement | null>(null);

  const playableHtml = useMemo(() => preparePlayableGameHtml(game.html), [game.html]);

  useEffect(() => {
    setRuntimeError(null);
  }, [game.html, runKey]);

  // Listen strictly for error notices from our own active game iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const fromInline =
        inlineIframeRef.current && event.source === inlineIframeRef.current.contentWindow;
      const fromFull =
        fullIframeRef.current && event.source === fullIframeRef.current.contentWindow;
      if (!fromInline && !fromFull) return;
      const payload = event.data as { type?: string; message?: string } | null;
      if (payload?.type === "sia-game-error" && typeof payload.message === "string") {
        setRuntimeError(payload.message.slice(0, 180));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const focusFrame = (frame: HTMLIFrameElement | null) => {
    try {
      frame?.focus();
      frame?.contentWindow?.focus();
    } catch {
      // Sandbox may restrict focus in some browsers; clicking inside focuses cleanly
    }
  };

  const runEdit = async (instruction: string) => {
    if (!instruction.trim() || !onEditGame || isEditing) return;
    setIsEditing(true);
    setRuntimeError(null);
    try {
      await onEditGame(game, instruction.trim());
      setEditText("");
      setRunKey((k) => k + 1);
    } finally {
      setIsEditing(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runEdit(editText);
  };

  const handleAutoRepair = async () => {
    const errHint = runtimeError ? ` (${runtimeError})` : "";
    await runEdit(
      `Fix any code error preventing this game from starting or moving${errHint}. Make sure start/restart buttons, keyboard arrows/WASD, and touch controls work immediately with zero errors.`,
    );
  };

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const handleDownload = () => {
    const blob = new Blob([playableHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName =
      game.title
        .replace(/[^\w\u0600-\u06FF-]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 40) || "sia_game";
    a.href = url;
    a.download = `${safeName}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm dark:border-zinc-700/80">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3.5 py-2.5 text-slate-100">
          <div className="flex min-w-0 items-center gap-2">
            <Gamepad2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{game.title}</p>
              {game.description && (
                <p className="truncate text-[11px] text-slate-400">{game.description}</p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {expanded && (
              <>
                <button
                  type="button"
                  onClick={() => setRunKey((k) => k + 1)}
                  title="Restart game"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Restart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen(true)}
                  title="Fullscreen"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Expand</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleDownload}
              title="Download game as HTML"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? "Hide game" : "Show game"}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              <span>{expanded ? "Hide" : "Play now"}</span>
            </button>
          </div>
        </div>

        {/* Runtime error alert + 1-click Auto Repair */}
        {runtimeError && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-950/60 px-3.5 py-2 text-xs text-amber-200">
            <div className="flex min-w-0 items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span className="truncate">A runtime error was detected in this game</span>
            </div>
            {onEditGame && (
              <button
                type="button"
                disabled={isEditing}
                onClick={() => void handleAutoRepair()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
              >
                {isEditing ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Wrench className="h-3 w-3" />
                )}
                <span>Auto-fix game</span>
              </button>
            )}
          </div>
        )}

        {/* Sandboxed Playable Surface (allow-scripts ONLY, zero parent-origin access) */}
        {expanded && !fullscreen && (
          <div
            className="relative h-[340px] w-full bg-[#070b14] sm:h-[480px]"
            onClick={() => focusFrame(inlineIframeRef.current)}
          >
            <iframe
              ref={inlineIframeRef}
              key={`inline-${runKey}`}
              srcDoc={playableHtml}
              title={game.title}
              sandbox="allow-scripts"
              tabIndex={0}
              onLoad={() => focusFrame(inlineIframeRef.current)}
              className="h-full w-full border-0 outline-none"
            />
          </div>
        )}

        {(onEditGame || onRegenerate) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 bg-slate-900/80 px-3 py-2">
            {onEditGame && (
              <form
                onSubmit={handleEditSubmit}
                className="flex min-w-[200px] flex-1 items-center gap-1.5"
              >
                <input
                  type="text"
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  placeholder="Edit this game... (e.g., faster speed, neon colors, add levels)"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isEditing || !editText.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {isEditing ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Wand2 className="h-3 w-3" />
                  )}
                  <span>{isEditing ? "Updating..." : "Edit"}</span>
                </button>
              </form>
            )}
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="shrink-0 text-[11px] font-medium text-emerald-400 transition-colors hover:text-emerald-300"
              >
                New version
              </button>
            )}
          </div>
        )}
      </div>

      {/* Fullscreen Overlay Modal */}
      {fullscreen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={game.title}
        >
          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-slate-100">
            <div className="flex min-w-0 items-center gap-2">
              <Gamepad2 className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
              <span className="truncate text-sm font-semibold">{game.title}</span>
              <span className="hidden text-[11px] text-slate-400 sm:inline">
                (Click inside to use arrow keys)
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setRunKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Close</span>
              </button>
            </div>
          </div>
          <div
            className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-800 bg-[#070b14]"
            onClick={() => focusFrame(fullIframeRef.current)}
          >
            <iframe
              ref={fullIframeRef}
              key={`full-${runKey}`}
              srcDoc={playableHtml}
              title={game.title}
              sandbox="allow-scripts"
              tabIndex={0}
              onLoad={() => focusFrame(fullIframeRef.current)}
              className="h-full w-full border-0 outline-none"
            />
          </div>
        </div>
      )}
    </>
  );
});
