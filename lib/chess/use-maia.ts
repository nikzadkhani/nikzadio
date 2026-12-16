"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { parseMaia, runMaia, type MaiaNet } from "./maia";

export const MODEL_URL = "/chess/khanini17.bin";
export type ModelStatus = "loading" | "ready" | "error";
/** Size of public/chess/khanini17.bin, for progress when the response has no length. */
export const MODEL_BYTES = 1_205_380;

/** Read a response body while reporting how many bytes have arrived. */
async function readWithProgress(
  res: Response,
  onBytes: (n: number) => void
): Promise<ArrayBuffer> {
  if (!res.body || typeof res.body.getReader !== "function")
    return res.arrayBuffer();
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

/**
 * Downloads and parses the chess net once. `evaluate` returns its 1858 logits for a
 * position's input planes. A pass takes well under a tenth of a second on a laptop, so it
 * runs on the main thread, after a short pause that lets the last move's animation finish.
 */
export function useMaia() {
  const [status, setStatus] = useState<ModelStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const net = useRef<MaiaNet | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setLoaded(0);
    fetch(MODEL_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return readWithProgress(res, (n) => !cancelled && setLoaded(n));
      })
      .then((buf) => {
        if (cancelled) return;
        net.current = parseMaia(buf);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const evaluate = useCallback(
    (planes: Float32Array, delayMs = 0): Promise<Float32Array> =>
      new Promise((resolve, reject) => {
        setTimeout(() => {
          if (!net.current) return reject(new Error("Model not loaded"));
          try {
            resolve(runMaia(net.current, planes));
          } catch (err) {
            reject(err);
          }
        }, delayMs);
      }),
    []
  );

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { status, evaluate, retry, loaded, total: MODEL_BYTES };
}
