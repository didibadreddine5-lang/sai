import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  Gamepad2,
  Loader2,
  Minimize2,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
  Wrench,
} from "lucide-react";
import {
  IMAGE_STYLES,
  type ImageStyleId,
  type SavedGameItem,
  type SavedImageItem,
} from "../types/app";
import { preparePlayableGameHtml } from "../lib/gameRuntime";
import { STARTER_GAMES, type StarterGameDef } from "../lib/starterGames";
import { speakAsPersona, stopPersonaSpeech } from "../lib/personaVoice";
import {
  PERSONAS,
  PersonaAvatar,
  PersonaStage,
  type PersonaId,
  type PersonaMood,
} from "./PersonaAvatar";

interface ArcadeViewProps {
  games: SavedGameItem[];
  images: SavedImageItem[];
  onCreateGame: (prompt: string) => Promise<SavedGameItem | null>;
  onEditGame: (game: SavedGameItem, instruction: string) => Promise<SavedGameItem | null>;
  onDeleteGame: (id: string) => void;
  onCreateImage: (prompt: string, style: ImageStyleId) => Promise<SavedImageItem | null>;
  onDeleteImage: (id: string) => void;
  onExportBackup: () => void;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
}

const EDIT_PRESETS = [
  "Make the game faster and more exciting",
  "Switch the colors to glowing neon",
  "Add a harder level and bigger challenge",
];

function getStyleLabel(style?: ImageStyleId): string {
  return IMAGE_STYLES.find((s) => s.id === style)?.label ?? "Realistic";
}

function safeFileSlug(title: string, fallback: string): string {
  return (
    title
      .replace(/[^\w\u0600-\u06FF-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || fallback
  );
}

function downloadGameHtml(game: SavedGameItem) {
  const blob = new Blob([preparePlayableGameHtml(game.html)], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeFileSlug(game.title, "sia_game")}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function downloadImageSvg(image: SavedImageItem) {
  if (!image.svg) return;
  const blob = new Blob([image.svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeFileSlug(image.title, "sia_image")}.svg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function downloadImagePng(image: SavedImageItem) {
  const triggerDownload = (href: string, ext: string) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = `${safeFileSlug(image.title, "sia_image")}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (image.dataUrl.startsWith("data:image/png")) {
    triggerDownload(image.dataUrl, "png");
    return;
  }

  const img = new window.Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const w = img.naturalWidth || 1024;
    const h = img.naturalHeight || 1024;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      triggerDownload(canvas.toDataURL("image/png"), "png");
    } else {
      triggerDownload(image.dataUrl, image.mimeType?.includes("webp") ? "webp" : "jpg");
    }
  };
  img.onerror = () => {
    if (image.svg) downloadImageSvg(image);
    else triggerDownload(image.dataUrl, image.mimeType?.includes("webp") ? "webp" : "jpg");
  };
  img.src = image.dataUrl;
}

export function ArcadeView({
  games,
  images,
  onCreateGame,
  onEditGame,
  onDeleteGame,
  onCreateImage,
  onDeleteImage,
  onExportBackup,
  onNotify,
}: ArcadeViewProps) {
  const [section, setSection] = useState<"games" | "images">("games");
  const [gamePrompt, setGamePrompt] = useState("");
  const [creatingGame, setCreatingGame] = useState(false);
  const [mickMood, setMickMood] = useState<PersonaMood>("idle");

  const [imagePrompt, setImagePrompt] = useState("");
  const [imageStyle, setImageStyle] = useState<ImageStyleId>("realistic");
  const [creatingImage, setCreatingImage] = useState(false);
  const [artistMood, setArtistMood] = useState<PersonaMood>("idle");
  const [speakingPersona, setSpeakingPersona] = useState<PersonaId | null>(null);

  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [activeStarter, setActiveStarter] = useState<StarterGameDef | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [editInstruction, setEditInstruction] = useState("");
  const [editingGame, setEditingGame] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const modalIframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    return () => stopPersonaSpeech();
  }, []);

  const previewVoice = (persona: "mick" | "artist") => {
    if (speakingPersona === persona) {
      stopPersonaSpeech();
      setSpeakingPersona(null);
      return;
    }
    void speakAsPersona({
      persona,
      text: PERSONAS[persona].sampleLine,
      onStart: () => setSpeakingPersona(persona),
      onEnd: () => setSpeakingPersona(null),
    });
  };

  const savedActiveGame = games.find((g) => g.id === activeGameId) ?? null;
  const activeGame: SavedGameItem | null =
    savedActiveGame ??
    (activeStarter
      ? {
          id: activeStarter.id,
          title: activeStarter.title,
          description: activeStarter.description,
          html: activeStarter.html,
          prompt: activeStarter.prompt,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          editCount: 0,
        }
      : null);

  const playableModalHtml = useMemo(
    () => (activeGame ? preparePlayableGameHtml(activeGame.html) : ""),
    [activeGame],
  );

  useEffect(() => {
    setRuntimeError(null);
  }, [activeGame?.id, activeGame?.html, runKey]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!modalIframeRef.current || event.source !== modalIframeRef.current.contentWindow) return;
      const payload = event.data as { type?: string; message?: string } | null;
      if (payload?.type === "sia-game-error" && typeof payload.message === "string") {
        setRuntimeError(payload.message.slice(0, 180));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const focusModalIframe = () => {
    try {
      modalIframeRef.current?.focus();
      modalIframeRef.current?.contentWindow?.focus();
    } catch {
      // Ignore sandbox focus restrictions
    }
  };

  useEffect(() => {
    if (!activeGame) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveGameId(null);
        setActiveStarter(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeGame]);

  const handleNewGame = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = gamePrompt.trim();
    if (!trimmed || creatingGame) return;
    setCreatingGame(true);
    setMickMood("understanding");
    const phaseTimer = window.setTimeout(() => setMickMood("working"), 900);
    const created = await onCreateGame(trimmed);
    window.clearTimeout(phaseTimer);
    setCreatingGame(false);
    if (created) {
      setMickMood("celebrating");
      setGamePrompt("");
      setActiveStarter(null);
      setActiveGameId(created.id);
      setRunKey((k) => k + 1);
      window.setTimeout(() => setMickMood("idle"), 2600);
    } else {
      setMickMood("error");
      window.setTimeout(() => setMickMood("idle"), 3200);
    }
  };

  const handleNewImage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = imagePrompt.trim();
    if (!trimmed || creatingImage) return;
    setCreatingImage(true);
    setArtistMood("understanding");
    const phaseTimer = window.setTimeout(() => setArtistMood("working"), 900);
    const created = await onCreateImage(trimmed, imageStyle);
    window.clearTimeout(phaseTimer);
    setCreatingImage(false);
    if (created) {
      setArtistMood("celebrating");
      setImagePrompt("");
      window.setTimeout(() => setArtistMood("idle"), 2600);
    } else {
      setArtistMood("error");
      window.setTimeout(() => setArtistMood("idle"), 3200);
    }
  };

  const handleApplyEdit = async (instructionText?: string) => {
    if (!activeGame || editingGame) return;
    const instruction = (instructionText ?? editInstruction).trim();
    if (!instruction) return;
    setEditingGame(true);
    setRuntimeError(null);
    const updated = await onEditGame(activeGame, instruction);
    setEditingGame(false);
    if (updated) {
      setEditInstruction("");
      setActiveStarter(null);
      setActiveGameId(updated.id);
      setRunKey((k) => k + 1);
      onNotify(`Updated "${updated.title}" successfully`, "success");
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-white px-4 py-7 dark:bg-[#141416] sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Heading + Backup */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Saved Games &amp; Art Gallery
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
              Every game or image you create is saved automatically — play anytime and update any game with a new prompt.
            </p>
          </div>
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Full backup</span>
          </button>
        </header>

        {/* Section Switcher */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setSection("games")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              section === "games"
                ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            <span>Games ({games.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection("images")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              section === "images"
                ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Images ({images.length})</span>
          </button>
        </div>

        {/* GAMES SECTION */}
        {section === "games" && (
          <div className="space-y-6">
            <form
              onSubmit={handleNewGame}
              className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/60"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex shrink-0 items-center gap-2.5">
                  <PersonaAvatar
                    persona="mick"
                    size="md"
                    mood={speakingPersona === "mick" ? "speaking" : mickMood}
                    showMoodBadge={mickMood === "error"}
                  />
                  <div className="text-left">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">SIA</p>
                      <button
                        type="button"
                        onClick={() => previewVoice("mick")}
                        title={speakingPersona === "mick" ? "Stop voice" : "Listen to SIA's voice"}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          speakingPersona === "mick"
                            ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                            : "bg-slate-200/80 text-slate-700 hover:bg-slate-300/80 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        <Volume2 className="h-2.5 w-2.5" />
                        <span>{speakingPersona === "mick" ? "Stop" : "Listen"}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {PERSONAS.mick.personalityTitle}
                    </p>
                  </div>
                </div>
                <input
                  type="text"
                  value={gamePrompt}
                  onChange={(e) => setGamePrompt(e.target.value)}
                  placeholder="Describe any game... e.g., brick breaker or endless obstacle runner"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={creatingGame || !gamePrompt.trim()}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 whitespace-nowrap"
                >
                  {creatingGame ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Gamepad2 className="h-4 w-4" />
                  )}
                  <span>{creatingGame ? "Building..." : "Build game"}</span>
                </button>
              </div>
              {mickMood !== "idle" && (
                <PersonaStage persona="mick" mood={mickMood} compact />
              )}
            </form>

            {/* Instant-Play Verified Arcade Starters */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
                  Ready-to-play games
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Tested with keyboard arrows, mouse, and touch
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {STARTER_GAMES.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    onClick={() => {
                      setActiveGameId(null);
                      setActiveStarter(starter);
                      setRunKey((k) => k + 1);
                    }}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-emerald-400 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:border-emerald-600"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {starter.title}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {starter.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-zinc-400">
                        {starter.description}
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 group-hover:text-emerald-500 dark:text-emerald-400">
                      <Play className="h-3.5 w-3.5" />
                      <span>Play now</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Saved User Games */}
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
                Your saved games ({games.length})
              </h2>
              {games.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-10 text-center dark:border-zinc-800">
                  <Gamepad2 className="mx-auto h-8 w-8 text-slate-400 dark:text-zinc-600" />
                  <p className="mt-2.5 text-sm font-medium text-slate-700 dark:text-zinc-300">
                    No custom games saved yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
                    Play any starter game above, type a new game idea, or request one by voice!
                  </p>
                </div>
              ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {games.map((game) => (
                  <article
                    key={game.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 transition-shadow hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900/60"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                          {game.title}
                        </h2>
                        {game.editCount > 0 && (
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {game.editCount} {game.editCount === 1 ? "edit" : "edits"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                        {game.description}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStarter(null);
                          setActiveGameId(game.id);
                          setRunKey((k) => k + 1);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Play &amp; Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadGameHtml(game)}
                        title="Download HTML"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteGame(game.id)}
                        title="Delete game"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            </section>
          </div>
        )}

        {/* IMAGES SECTION */}
        {section === "images" && (
          <div className="space-y-6">
            <form
              onSubmit={handleNewImage}
              className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/60"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex shrink-0 items-center gap-2.5">
                  <PersonaAvatar
                    persona="artist"
                    size="md"
                    mood={speakingPersona === "artist" ? "speaking" : artistMood}
                    showMoodBadge={artistMood === "error"}
                  />
                  <div className="text-left">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">SIA</p>
                      <button
                        type="button"
                        onClick={() => previewVoice("artist")}
                        title={speakingPersona === "artist" ? "Stop voice" : "Listen to SIA's voice"}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          speakingPersona === "artist"
                            ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                            : "bg-slate-200/80 text-slate-700 hover:bg-slate-300/80 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        <Volume2 className="h-2.5 w-2.5" />
                        <span>{speakingPersona === "artist" ? "Stop" : "Listen"}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {PERSONAS.artist.personalityTitle}
                    </p>
                  </div>
                </div>
                <input
                  type="text"
                  value={imagePrompt}
                  onChange={(e) => setImagePrompt(e.target.value)}
                  placeholder="Describe any image... e.g., a smiling potato or a cat in space"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={creatingImage || !imagePrompt.trim()}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 whitespace-nowrap"
                >
                  {creatingImage ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>{creatingImage ? "Drawing..." : "Generate image"}</span>
                </button>
              </div>
              {artistMood !== "idle" && (
                <PersonaStage persona="artist" mood={artistMood} compact />
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
                  Style:
                </span>
                {IMAGE_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setImageStyle(st.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      imageStyle === st.id
                        ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </form>

            {images.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center dark:border-zinc-800">
                <Sparkles className="mx-auto h-9 w-9 text-slate-400 dark:text-zinc-600" />
                <p className="mt-3 text-sm font-medium text-slate-700 dark:text-zinc-300">
                  No saved images yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
                  Pick a style and type any idea above to generate high-resolution art with open-source AI (FLUX.1-schnell).
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {images.map((image) => (
                  <article
                    key={image.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60"
                  >
                    <div className="aspect-square w-full bg-slate-100 dark:bg-zinc-950">
                      <img
                        src={image.dataUrl}
                        alt={image.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="space-y-2 border-t border-slate-200/80 p-3 dark:border-zinc-800">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {image.title}
                        </span>
                        <span className="shrink-0 rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                          {getStyleLabel(image.style)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => downloadImagePng(image)}
                          className="flex-1 rounded-lg bg-slate-900 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                        >
                          PNG
                        </button>
                        {image.svg && (
                          <button
                            type="button"
                            onClick={() => downloadImageSvg(image)}
                            className="rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                          >
                            SVG
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteImage(image.id)}
                          aria-label="Delete image"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Play & Edit Modal */}
      {activeGame && (
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-slate-950/95 p-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))] sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={activeGame.title}
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-slate-100">
            <div className="flex min-w-0 items-center gap-2">
              <Gamepad2 className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
              <span className="truncate text-sm font-semibold">{activeGame.title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setRunKey((k) => k + 1)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => downloadGameHtml(activeGame)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveGameId(null);
                  setActiveStarter(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Close</span>
              </button>
            </div>
          </div>

          {runtimeError && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/70 px-4 py-2 text-xs text-amber-200">
              <div className="flex min-w-0 items-center gap-2">
                <PersonaAvatar persona="mick" size="sm" mood="error" showMoodBadge />
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span className="truncate">SIA detected a runtime error in the game — click to fix it now</span>
              </div>
              <button
                type="button"
                disabled={editingGame}
                onClick={() =>
                  void handleApplyEdit(
                    `Fix the runtime error preventing this game from working (${runtimeError}) and ensure start, restart, arrow keys, and touch controls work immediately.`,
                  )
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Auto-fix</span>
              </button>
            </div>
          )}

          <div
            className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-800 bg-[#070b14]"
            onClick={focusModalIframe}
          >
            <iframe
              ref={modalIframeRef}
              key={`arcade-${activeGame.id}-${runKey}`}
              srcDoc={playableModalHtml}
              title={activeGame.title}
              sandbox="allow-scripts"
              tabIndex={0}
              onLoad={focusModalIframe}
              className="h-full w-full border-0 outline-none"
            />
          </div>

          {/* Live Edit Bar */}
          <div className="mt-2.5 flex flex-col gap-2 rounded-xl bg-slate-900 p-3 text-slate-100 sm:flex-row sm:items-center">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleApplyEdit();
              }}
              className="flex flex-1 items-center gap-2"
            >
              <input
                type="text"
                value={editInstruction}
                onChange={(e) => setEditInstruction(e.target.value)}
                placeholder="Edit this game with a new prompt..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-base text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none sm:text-xs"
              />
              <button
                type="submit"
                disabled={editingGame || !editInstruction.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                {editingGame ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                <span>{editingGame ? "Updating..." : "Apply edit"}</span>
              </button>
            </form>
            <div className="flex flex-wrap items-center gap-1.5">
              {EDIT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={editingGame}
                  onClick={() => void handleApplyEdit(preset)}
                  className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-50"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
