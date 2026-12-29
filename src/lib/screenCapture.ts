import type { CapturedFrame } from "../types/app";

export type ScreenShareErrorCode =
  | "iframe_policy"
  | "cancelled"
  | "unsupported"
  | "no_source"
  | "unknown";

export class ScreenShareError extends Error {
  code: ScreenShareErrorCode;
  constructor(code: ScreenShareErrorCode, message: string) {
    super(message);
    this.name = "ScreenShareError";
    this.code = code;
  }
}

export function isEmbeddedInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function canUseDisplayMedia(): boolean {
  return Boolean(
    typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getDisplayMedia === "function",
  );
}

export async function startScreenShareStream(): Promise<MediaStream> {
  if (!canUseDisplayMedia()) {
    throw new ScreenShareError(
      "unsupported",
      "Screen sharing is not supported on this browser or mobile device. Open the app in Chrome or Edge on desktop, or upload an image directly.",
    );
  }

  try {
    return await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
    });
  } catch (firstErr) {
    const err = firstErr as { name?: string; message?: string };
    const name = err?.name ?? "";
    const msg = (err?.message ?? "").toLowerCase();

    if (
      msg.includes("permissions policy") ||
      msg.includes("disallowed") ||
      msg.includes("feature policy") ||
      (name === "NotAllowedError" && isEmbeddedInIframe() && msg.includes("permission"))
    ) {
      throw new ScreenShareError(
        "iframe_policy",
        "The browser blocked screen sharing inside the embedded preview. Click \"Open in new tab\" below and screen sharing will work immediately.",
      );
    }

    if (name === "NotAllowedError" || name === "AbortError") {
      if (isEmbeddedInIframe()) {
        throw new ScreenShareError(
          "iframe_policy",
          "Screen sharing was blocked or cancelled. If the screen picker did not appear, open the app in a new tab and try again.",
        );
      }
      throw new ScreenShareError(
        "cancelled",
        "Screen sharing was cancelled. Click again and choose the screen or window you want SIA to see.",
      );
    }

    if (name === "NotFoundError") {
      throw new ScreenShareError(
        "no_source",
        "No screen or window is currently available to share.",
      );
    }

    if (name === "NotSupportedError" || name === "TypeError") {
      throw new ScreenShareError(
        "unsupported",
        "Your current device or browser does not allow direct screen sharing. Try opening in a new tab or uploading an image.",
      );
    }

    throw new ScreenShareError(
      "unknown",
      `Could not start screen sharing (${name || "unknown error"}). Try opening the app in a new tab or refreshing the page.`,
    );
  }
}

export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }
  return typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
}

export async function startCameraStream(
  facingMode: "environment" | "user" = "environment",
): Promise<MediaStream> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    throw new Error("Could not access the camera in this browser.");
  }
  return await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: facingMode },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  });
}

export function captureFrameFromVideo(
  video: HTMLVideoElement,
  source: "screen" | "camera",
  maxWidth = 960,
  quality = 0.68,
): CapturedFrame | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const scale = vw > maxWidth ? maxWidth / vw : 1;
  const width = Math.round(vw * scale);
  const height = Math.round(vh * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");

  return {
    dataUrl,
    base64,
    mimeType: "image/jpeg",
    capturedAt: Date.now(),
    source,
  };
}

export function computeFrameSignature(video: HTMLVideoElement): Uint8Array | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const w = 64;
  const h = 36;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    out[i] = Math.round(data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114);
  }
  return out;
}

export function frameDifferenceRatio(prev: Uint8Array | null, next: Uint8Array | null): number {
  if (!prev || !next || prev.length !== next.length) return 1;
  let changed = 0;
  for (let i = 0; i < prev.length; i++) {
    if (Math.abs(prev[i] - next[i]) > 14) {
      changed++;
    }
  }
  return changed / prev.length;
}

export async function compressImageFile(
  file: Blob,
  maxWidth = 960,
  quality = 0.72,
): Promise<CapturedFrame> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read the selected image."));
      el.src = objectUrl;
    });

    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not prepare the image.");

    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");

    return {
      dataUrl,
      base64,
      mimeType: "image/jpeg",
      capturedAt: Date.now(),
      source: "upload",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function createThumbnailDataUrl(dataUrl: string, maxWidth = 420): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.65));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
