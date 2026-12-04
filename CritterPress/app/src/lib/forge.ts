import { bytesToDataUrl, getBinary, postJson } from "@/lib/native-http";
import { getApiKey } from "@/lib/settings";

export type ForgeInput = {
  prompt: string;
  reference?: string;
  rows: number;
  cols: number;
};

export type ForgeResult = { ok: true; image: string } | { ok: false; error: string };

const MODELS = ["grok-imagine-image-2.0", "grok-imagine-image", "grok-2-image"];

function validate(input: unknown): ForgeInput {
  if (!input || typeof input !== "object") throw new Error("Bad request.");
  const raw = input as { prompt?: unknown; reference?: unknown; rows?: unknown; cols?: unknown };
  if (typeof raw.prompt !== "string" || raw.prompt.trim().length < 8 || raw.prompt.length > 4000) {
    throw new Error("The draw prompt is the wrong length.");
  }
  const rows = Number(raw.rows);
  const cols = Number(raw.cols);
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 || rows * cols > 12) {
    throw new Error("That grid is too large.");
  }
  let reference: string | undefined;
  if (raw.reference != null) {
    if (typeof raw.reference !== "string" || !raw.reference.startsWith("data:image/") || raw.reference.length > 1_800_000) {
      throw new Error("The still is missing or too large. Try a smaller image.");
    }
    reference = raw.reference;
  }
  return { prompt: raw.prompt.trim(), reference, rows, cols };
}

type ImagePayload = { data?: { b64_json?: string; url?: string }[]; error?: { message?: string } };

async function payloadToDataUrl(status: number, data: unknown, apiKey: string): Promise<string> {
  const json = (data ?? {}) as ImagePayload;
  if (status < 200 || status >= 300) {
    const message = json.error?.message?.slice(0, 160) || `Image service error ${status}`;
    const error = new Error(message) as Error & { status?: number };
    error.status = status;
    throw error;
  }
  const item = json.data?.[0];
  if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
  if (item?.url) {
    const bytes = await getBinary(item.url, apiKey);
    const mime = item.url.toLowerCase().includes(".jpg") || item.url.toLowerCase().includes(".jpeg") ? "image/jpeg" : "image/png";
    return bytesToDataUrl(bytes, mime);
  }
  throw new Error("The image service returned no image.");
}

function bodiesFor(model: string, input: ForgeInput): unknown[] {
  const base = {
    model,
    prompt: input.prompt,
    response_format: "b64_json" as const,
    aspect_ratio: "3:4" as const,
    n: 1,
  };
  if (!input.reference) return [base];
  return [
    { ...base, image: { url: input.reference, type: "image_url" } },
    { ...base, images: [{ url: input.reference, type: "image_url" }] },
  ];
}

async function drawOnce(apiKey: string, model: string, input: ForgeInput): Promise<string> {
  const endpoint = input.reference ? "https://api.x.ai/v1/images/edits" : "https://api.x.ai/v1/images/generations";
  let last: Error | null = null;
  for (const body of bodiesFor(model, input)) {
    try {
      const res = await postJson(endpoint, body, apiKey);
      return await payloadToDataUrl(res.status, res.data, apiKey);
    } catch (error) {
      last = error instanceof Error ? error : new Error(String(error));
      const status = (error as { status?: number }).status;
      if (status && status !== 400 && status !== 404 && status !== 422) throw last;
    }
  }
  throw last ?? new Error("Drawing failed.");
}

/**
 * Client-side image draw. Same call shape as the old Grok Build server function
 * (`forgeFrame({ data })`) so the studio UI stays the same.
 * Uses the key saved in Settings and Capacitor HTTP on Android (no CORS).
 */
export async function forgeFrame(args: { data: ForgeInput } | ForgeInput): Promise<ForgeResult> {
  try {
    const input = validate("data" in args ? args.data : args);
    const apiKey = getApiKey();
    if (!apiKey) {
      return { ok: false, error: "Add your xAI API key in Settings to draw. You can still upload frames." };
    }
    let last = "Drawing failed.";
    for (const model of MODELS) {
      try {
        const image = await drawOnce(apiKey, model, input);
        return { ok: true, image };
      } catch (error) {
        const status = (error as { status?: number }).status;
        last = error instanceof Error ? error.message : last;
        if (status && status !== 400 && status !== 404 && status !== 422) break;
      }
    }
    return { ok: false, error: last };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Drawing failed." };
  }
}
