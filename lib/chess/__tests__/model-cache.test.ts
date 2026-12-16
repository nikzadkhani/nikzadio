import { createHash } from "crypto";
import { readFileSync, statSync } from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MODEL, MODEL_URL } from "../model";
import { MODEL_CACHE, loadModelBytes } from "../model-cache";

const ORIGIN = "https://nikzad.io";

/** An in-memory stand-in for the browser's Cache Storage. */
function fakeStorage({ refusePut = false } = {}) {
  const stores = new Map<string, Map<string, ArrayBuffer>>();
  const open = vi.fn(async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    const key = (r: RequestInfo | URL) =>
      new URL(String(typeof r === "object" && "url" in r ? r.url : r), ORIGIN)
        .href;
    return {
      match: async (r: RequestInfo | URL) => {
        const b = m.get(key(r));
        return b ? new Response(b.slice(0)) : undefined;
      },
      put: async (r: RequestInfo | URL, res: Response) => {
        if (refusePut)
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        m.set(key(r), await res.arrayBuffer());
      },
      keys: async () => Array.from(m.keys()).map((u) => new Request(u)),
      delete: async (r: RequestInfo | URL) => m.delete(key(r)),
    } as unknown as Cache;
  });
  return {
    storage: { open },
    stores,
    entries: () => Array.from(stores.get(MODEL_CACHE)?.keys() ?? []),
  };
}

function serve(bytes: Uint8Array) {
  const f = vi.fn(async () => new Response(bytes.slice(0)));
  vi.stubGlobal("fetch", f);
  return f;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("model file", () => {
  it("has the size and hash that its name and MODEL say", () => {
    const file = path.join(__dirname, "../../../public/chess", MODEL.file);
    expect(statSync(file).size).toBe(MODEL.bytes);
    const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
    expect(MODEL.file).toBe(`khanini17-${hash.slice(0, 10)}.bin`);
    expect(MODEL_URL).toBe(`/chess/${MODEL.file}`);
  });
});

describe("loadModelBytes", () => {
  const v1 = new Uint8Array([1, 2, 3, 4]);

  it("downloads on a miss and stores the file", async () => {
    const { storage, entries } = fakeStorage();
    const f = serve(v1);
    const seen: number[] = [];
    const r = await loadModelBytes("/chess/a-111.bin", {
      storage,
      onBytes: (n) => seen.push(n),
    });
    expect(r.source).toBe("network");
    expect(new Uint8Array(r.bytes)).toEqual(v1);
    expect(f).toHaveBeenCalledTimes(1);
    expect(seen[seen.length - 1]).toBe(4);
    expect(entries()).toEqual([`${ORIGIN}/chess/a-111.bin`]);
  });

  it("serves a repeat visit from the cache without downloading", async () => {
    const { storage } = fakeStorage();
    serve(v1);
    await loadModelBytes("/chess/a-111.bin", { storage });
    const f = serve(new Uint8Array([9]));
    const seen: number[] = [];
    const r = await loadModelBytes("/chess/a-111.bin", {
      storage,
      onBytes: (n) => seen.push(n),
    });
    expect(r.source).toBe("cache");
    expect(new Uint8Array(r.bytes)).toEqual(v1);
    expect(f).not.toHaveBeenCalled();
    expect(seen).toEqual([4]);
  });

  it("fetches a new version once and drops the old one", async () => {
    const { storage, entries } = fakeStorage();
    serve(v1);
    await loadModelBytes("/chess/a-111.bin", { storage });
    const f = serve(new Uint8Array([5, 6]));
    const r = await loadModelBytes("/chess/a-222.bin", { storage });
    expect(r.source).toBe("network");
    expect(new Uint8Array(r.bytes)).toEqual(new Uint8Array([5, 6]));
    expect(f).toHaveBeenCalledTimes(1);
    expect(entries()).toEqual([`${ORIGIN}/chess/a-222.bin`]);
  });

  it("replaces a cached copy of the wrong size", async () => {
    const { storage, entries } = fakeStorage();
    serve(new Uint8Array([1, 2])); // truncated
    await loadModelBytes("/chess/a-111.bin", { storage });
    expect(entries()).toEqual([`${ORIGIN}/chess/a-111.bin`]);
    serve(v1);
    const r = await loadModelBytes("/chess/a-111.bin", {
      storage,
      expectedBytes: 4,
    });
    expect(r.source).toBe("network");
    expect(new Uint8Array(r.bytes)).toEqual(v1);
    const again = await loadModelBytes("/chess/a-111.bin", {
      storage,
      expectedBytes: 4,
    });
    expect(again.source).toBe("cache");
  });

  it("doesn't store a download of the wrong size", async () => {
    const { storage, entries } = fakeStorage();
    serve(new Uint8Array([1, 2]));
    await loadModelBytes("/chess/a-111.bin", { storage, expectedBytes: 4 });
    expect(entries()).toEqual([]);
  });

  it("still loads when the quota is refused", async () => {
    const { storage } = fakeStorage({ refusePut: true });
    serve(v1);
    const r = await loadModelBytes("/chess/a-111.bin", { storage });
    expect(new Uint8Array(r.bytes)).toEqual(v1);
  });

  it("still loads with no Cache API, or when opening it throws", async () => {
    serve(v1);
    expect(
      (await loadModelBytes("/chess/a-111.bin", { storage: undefined })).source
    ).toBe("network");
    const broken = {
      open: vi.fn(async () => {
        throw new Error("SecurityError");
      }),
    };
    expect(
      (await loadModelBytes("/chess/a-111.bin", { storage: broken })).source
    ).toBe("network");
  });

  it("reports a failed download", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 500 }))
    );
    await expect(
      loadModelBytes("/chess/a-111.bin", { storage: fakeStorage().storage })
    ).rejects.toThrow("HTTP 500");
  });
});
