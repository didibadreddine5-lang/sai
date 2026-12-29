import React, { memo, useEffect, useState } from "react";
import { Download, Image as ImageIcon, Maximize2, RefreshCw, X } from "lucide-react";
import { IMAGE_STYLES, type GeneratedImagePayload } from "../types/app";

interface GeneratedImageCardProps {
  image: GeneratedImagePayload;
  onRegenerate?: () => void;
}

export const GeneratedImageCard = memo(function GeneratedImageCard({
  image,
  onRegenerate,
}: GeneratedImageCardProps) {
  const [exportingPng, setExportingPng] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen]);

  const safeFilename =
    image.title
      .replace(/[^\w\u0600-\u06FF-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "sia_image";

  const handleDownloadSvg = () => {
    if (!image.svg) return;
    const blob = new Blob([image.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeFilename}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const triggerDirectDownload = (href: string, ext: string) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = `${safeFilename}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadPng = () => {
    if (image.dataUrl.startsWith("data:image/png")) {
      triggerDirectDownload(image.dataUrl, "png");
      return;
    }
    setExportingPng(true);
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const w = img.naturalWidth || 1024;
        const h = img.naturalHeight || 1024;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          triggerDirectDownload(canvas.toDataURL("image/png"), "png");
        } else {
          const ext = image.mimeType?.includes("webp") ? "webp" : "jpg";
          triggerDirectDownload(image.dataUrl, ext);
        }
      } catch {
        const ext = image.mimeType?.includes("webp") ? "webp" : "jpg";
        triggerDirectDownload(image.dataUrl, ext);
      } finally {
        setExportingPng(false);
      }
    };
    img.onerror = () => {
      setExportingPng(false);
      if (image.svg) {
        handleDownloadSvg();
      } else {
        const ext = image.mimeType?.includes("webp") ? "webp" : "jpg";
        triggerDirectDownload(image.dataUrl, ext);
      }
    };
    img.src = image.dataUrl;
  };

  return (
    <>
      <div className="mt-3 max-w-[440px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-700/80 dark:bg-zinc-900">
        <div className="group relative aspect-square w-full bg-slate-100 dark:bg-zinc-950">
          <img
            src={image.dataUrl}
            alt={image.title}
            referrerPolicy="no-referrer"
            onClick={() => setLightboxOpen(true)}
            className="h-full w-full cursor-zoom-in object-cover"
          />
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            title="View full size"
            className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950/60 text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-slate-950/80 group-hover:opacity-100"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-3.5 py-2.5 dark:border-zinc-800">
          <div className="flex min-w-0 items-center gap-1.5">
            <ImageIcon className="h-3.5 w-3.5 shrink-0 text-violet-500" />
            <span className="truncate text-xs font-semibold text-slate-800 dark:text-zinc-100">
              {image.title}
            </span>
            {image.style && (
              <span className="shrink-0 rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                {IMAGE_STYLES.find((s) => s.id === image.style)?.label ?? image.style}
              </span>
            )}
            {image.sourceModel && (
              <span className="hidden shrink-0 text-[10px] text-slate-400 dark:text-zinc-500 sm:inline">
                {image.sourceModel}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={exportingPng}
              onClick={handleDownloadPng}
              title="Download PNG"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-slate-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              <Download className="h-3 w-3" />
              <span>{exportingPng ? "..." : "PNG"}</span>
            </button>
            {image.svg && (
              <button
                type="button"
                onClick={handleDownloadSvg}
                title="Download SVG"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <span>SVG</span>
              </button>
            )}
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                title="Regenerate"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={image.title}
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative flex max-h-[92vh] max-w-[92vw] flex-col overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={image.dataUrl}
              alt={image.title}
              referrerPolicy="no-referrer"
              className="max-h-[82vh] w-auto max-w-[90vw] object-contain"
            />
            <div className="flex items-center justify-between gap-3 border-t border-slate-800 px-4 py-2.5 text-slate-100">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{image.title}</p>
                {image.sourceModel && (
                  <p className="text-[11px] text-slate-400">{image.sourceModel}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={exportingPng}
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Close"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
});
