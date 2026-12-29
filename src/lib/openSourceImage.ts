import type { ImageStyleId } from "../types/app";

export interface GeneratedImageResult {
  title: string;
  description: string;
  svg?: string;
  dataUrl: string;
  mimeType?: string;
  sourceModel?: string;
  enhancedPrompt?: string;
  style: ImageStyleId;
}

interface GradioClientSpace {
  label: string;
  baseUrl: string;
  endpoint: string;
  buildData: (prompt: string) => unknown[];
}

const CLIENT_HF_SPACES: GradioClientSpace[] = [
  {
    label: "FLUX.1-schnell",
    baseUrl: "https://black-forest-labs-flux-1-schnell.hf.space",
    endpoint: "infer",
    buildData: (prompt) => [prompt, 0, true, 768, 768, 4],
  },
  {
    label: "FLUX.1-schnell Mirror",
    baseUrl: "https://evalstate-flux1-schnell.hf.space",
    endpoint: "infer",
    buildData: (prompt) => [prompt, 0, true, 768, 768, 4],
  },
];

function parseGradioSse(rawSse: string): { event: string; data: unknown } | null {
  const blocks = rawSse.split(/\r?\n\r?\n/);
  let last: { event: string; data: unknown } | null = null;
  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (eventName === "complete" || eventName === "error") {
      const joined = dataLines.join("\n");
      let parsed: unknown = null;
      try {
        parsed = joined ? JSON.parse(joined) : null;
      } catch {
        parsed = joined;
      }
      last = { event: eventName, data: parsed };
    }
  }
  return last;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image."));
    };
    reader.onerror = () => reject(new Error("Could not convert image."));
    reader.readAsDataURL(blob);
  });
}

async function generateViaClientHfSpace(
  space: GradioClientSpace,
  englishPrompt: string,
  signal?: AbortSignal,
): Promise<{ dataUrl: string; mimeType: string; sourceModel: string }> {
  const startRes = await fetch(`${space.baseUrl}/gradio_api/call/${space.endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: space.buildData(englishPrompt) }),
    signal,
  });
  if (!startRes.ok) throw new Error(`${space.label} HTTP ${startRes.status}`);

  const { event_id } = (await startRes.json()) as { event_id?: string };
  if (!event_id) throw new Error(`${space.label} missing event_id`);

  const sseRes = await fetch(`${space.baseUrl}/gradio_api/call/${space.endpoint}/${event_id}`, {
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!sseRes.ok) throw new Error(`${space.label} stream HTTP ${sseRes.status}`);

  const event = parseGradioSse(await sseRes.text());
  if (!event || event.event !== "complete" || !Array.isArray(event.data)) {
    throw new Error(`${space.label} ${event?.event ?? "empty"}`);
  }

  const first = event.data[0] as { url?: unknown } | undefined;
  const fileUrl = typeof first?.url === "string" ? first.url : "";
  if (!fileUrl) throw new Error(`${space.label} missing image url`);

  const allowedOrigin = new URL(space.baseUrl).origin;
  const parsedUrl = new URL(fileUrl);
  if (parsedUrl.origin !== allowedOrigin || parsedUrl.protocol !== "https:") {
    throw new Error(`${space.label} invalid image origin`);
  }

  const imgRes = await fetch(parsedUrl.toString(), { signal });
  if (!imgRes.ok) throw new Error(`${space.label} download HTTP ${imgRes.status}`);
  const blob = await imgRes.blob();
  if (!blob.type.startsWith("image/") || blob.size < 2_000) {
    throw new Error(`${space.label} invalid image blob`);
  }
  const dataUrl = await blobToDataUrl(blob);
  return { dataUrl, mimeType: blob.type, sourceModel: space.label };
}

async function generateViaClientPollinations(
  englishPrompt: string,
  signal?: AbortSignal,
): Promise<{ dataUrl: string; mimeType: string; sourceModel: string }> {
  const seed = Math.floor(Math.random() * 2_000_000_000);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(englishPrompt)}?width=768&height=768&model=flux&nologo=true&safe=true&seed=${seed}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Pollinations HTTP ${res.status}`);
  const blob = await res.blob();
  if (!blob.type.startsWith("image/") || blob.size < 4_000) {
    throw new Error("Pollinations invalid image");
  }
  const dataUrl = await blobToDataUrl(blob);
  return { dataUrl, mimeType: blob.type, sourceModel: "Pollinations FLUX" };
}

/**
 * Generates a real open-source AI image (FLUX.1-schnell / Z-Image-Turbo / Pollinations FLUX).
 * First calls /api/image/generate (which enhances Arabic prompts into vivid English diffusion prompts
 * and tries server-side engines). If the shared server IP hits public rate limits, seamlessly falls back
 * to calling the CORS-enabled open-source engines directly from the user's own browser IP.
 */
export async function generateOpenSourceImage(
  prompt: string,
  style: ImageStyleId,
  signal?: AbortSignal,
): Promise<GeneratedImageResult> {
  const res = await fetch("/api/image/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({ prompt, style }),
  });

  const data = (await res.json().catch(() => null)) as {
    needsClientFallback?: boolean;
    title?: string;
    description?: string;
    svg?: string;
    dataUrl?: string;
    mimeType?: string;
    sourceModel?: string;
    enhancedPrompt?: string;
    style?: ImageStyleId;
    error?: string;
  } | null;

  if (!res.ok || !data) {
    throw new Error(data?.error || "Could not generate the image right now. Please try again shortly.");
  }

  const finalStyle: ImageStyleId = data.style ?? style;
  const title = data.title || prompt;
  const description = data.description || "";

  if (data.dataUrl) {
    return {
      title,
      description,
      svg: data.svg,
      dataUrl: data.dataUrl,
      mimeType: data.mimeType,
      sourceModel: data.sourceModel,
      enhancedPrompt: data.enhancedPrompt,
      style: finalStyle,
    };
  }

  if (data.needsClientFallback && data.enhancedPrompt) {
    // Run open-source CORS-enabled engines directly from the user's own browser IP
    for (const space of CLIENT_HF_SPACES) {
      try {
        const result = await generateViaClientHfSpace(space, data.enhancedPrompt, signal);
        return {
          title,
          description,
          dataUrl: result.dataUrl,
          mimeType: result.mimeType,
          sourceModel: result.sourceModel,
          enhancedPrompt: data.enhancedPrompt,
          style: finalStyle,
        };
      } catch (err) {
        if (signal?.aborted) throw err;
      }
    }

    try {
      const result = await generateViaClientPollinations(data.enhancedPrompt, signal);
      return {
        title,
        description,
        dataUrl: result.dataUrl,
        mimeType: result.mimeType,
        sourceModel: result.sourceModel,
        enhancedPrompt: data.enhancedPrompt,
        style: finalStyle,
      };
    } catch (err) {
      if (signal?.aborted) throw err;
    }

    throw new Error(
      "Free image generation engines (FLUX.1-schnell and Pollinations) are busy right now. Please wait a few seconds and try again.",
    );
  }

  throw new Error(data.error || "Could not generate the image right now.");
}
