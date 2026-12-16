"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { parseMaia, runMaia, type MaiaNet } from "./maia";

export const MODEL_URL = "/chess/khanini17.bin";
export type ModelStatus = "loading" | "ready" | "error";

/**
 * Downloads and parses the chess net once. `evaluate` returns its 1858 logits for a
 * position's input planes. A pass takes well under a tenth of a second on a laptop, so it
 * runs on the main thread, after a short pause that lets the last move's animation finish.
 */
export function useMaia() {
  const [status, setStatus] = useState<ModelStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const net = useRef<MaiaNet | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    fetch(MODEL_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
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
  return { status, evaluate, retry };
}
