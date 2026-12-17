/**
 * Keeps the chess model in the browser's Cache Storage, so a repeat visit doesn't download it
 * again. The file name carries a content hash, so a new model is a new URL: it's fetched once,
 * and every other file in this cache is dropped. Anything that goes wrong with storage (no Cache
 * API, private mode, quota refused) falls back to a plain download.
 */
export const MODEL_CACHE = "nikzad-chess-model";

type Storage = Pick<CacheStorage, "open">;

/** Read a response body while reporting how many bytes have arrived. */
async function readWithProgress(
  res: Response,
  onBytes: (n: number) => void
): Promise<ArrayBuffer> {
  if (!res.body || typeof res.body.getReader !== "function") {
    const buf = await res.arrayBuffer();
    onBytes(buf.byteLength);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    onBytes(total);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out.buffer;
}

function defaultStorage(): Storage | undefined {
  try {
    return typeof caches === "undefined" ? undefined : caches;
  } catch {
    return undefined; // some browsers throw on access in private mode
  }
}

export type ModelSource = "cache" | "network";

export async function loadModelBytes(
  url: string,
  {
    onBytes = () => {},
    expectedBytes,
    storage = defaultStorage(),
    cacheName = MODEL_CACHE,
  }: {
    onBytes?: (n: number) => void;
    /** A cached copy of any other size is thrown away and downloaded again. */
    expectedBytes?: number;
    storage?: Storage;
    /** Each cache keeps only its newest file, so other files need their own name. */
    cacheName?: string;
  } = {}
): Promise<{ bytes: ArrayBuffer; source: ModelSource }> {
  const sizeOk = (b: ArrayBuffer) =>
    expectedBytes === undefined || b.byteLength === expectedBytes;
  let cache: Cache | undefined;
  try {
    cache = storage ? await storage.open(cacheName) : undefined;
  } catch {
    cache = undefined;
  }

  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) {
        const bytes = await hit.arrayBuffer();
        if (sizeOk(bytes)) {
          onBytes(bytes.byteLength);
          return { bytes, source: "cache" };
        }
        await cache.delete(url);
      }
    } catch {
      // A broken entry: download it again below.
    }
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = await readWithProgress(res, onBytes);

  if (cache && sizeOk(bytes)) {
    // Storing is best effort: if it fails, the next visit downloads again.
    try {
      await cache.put(
        url,
        new Response(bytes.slice(0), {
          headers: { "Content-Type": "application/octet-stream" },
        })
      );
      for (const req of await cache.keys()) {
        if (new URL(req.url).pathname !== new URL(url, req.url).pathname)
          await cache.delete(req);
      }
    } catch {
      // Quota refused or storage cleared mid-write.
    }
  }
  return { bytes, source: "network" };
}
