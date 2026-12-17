// Browser-only: picks a TF.js backend and loads the two style networks once.
import * as tf from "@tensorflow/tfjs-core";
import { loadGraphModel } from "@tensorflow/tfjs-converter";
import type { Nets } from "./core";

export const MODEL_ROOT = "/models/style-transfer";
export const WASM_ROOT = "/tfjs-wasm/";

let backendPromise: Promise<string> | null = null;
let netsPromise: Promise<Nets> | null = null;

/** WebAssembly first (what the feasibility test measured), then WebGL. */
export function initBackend(): Promise<string> {
  backendPromise ??= (async () => {
    try {
      const wasm = await import("@tensorflow/tfjs-backend-wasm");
      wasm.setWasmPaths(WASM_ROOT);
      if (await tf.setBackend("wasm")) {
        await tf.ready();
        return "wasm";
      }
    } catch {
      // Fall through to WebGL.
    }
    await import("@tensorflow/tfjs-backend-webgl");
    if (!(await tf.setBackend("webgl"))) throw new Error("No backend");
    await tf.ready();
    return "webgl";
  })();
  return backendPromise;
}

const listeners = new Set<(fraction: number) => void>();
let progress = 0;

/** How much of the model has downloaded so far, from 0 to 1. */
export function netsProgress() {
  return progress;
}

/**
 * Loads both networks (about 6 MB, cached by the browser). Every caller's
 * onProgress hears the download, including callers that join one already
 * under way, so a page can start the download early and show it later.
 */
export function loadNets(
  onProgress?: (fraction: number) => void
): Promise<Nets> {
  netsPromise ??= (async () => {
    await initBackend();
    // The style net is about 80% of the bytes, so weight its progress.
    let a = 0;
    let b = 0;
    const report = () => {
      progress = 0.8 * a + 0.2 * b;
      listeners.forEach((l) => l(progress));
    };
    const [style, transformer] = await Promise.all([
      loadGraphModel(`${MODEL_ROOT}/style/model.json`, {
        onProgress: (f) => ((a = f), report()),
      }),
      loadGraphModel(`${MODEL_ROOT}/transformer/model.json`, {
        onProgress: (f) => ((b = f), report()),
      }),
    ]);
    progress = 1;
    return { style, transformer };
  })().catch((e) => {
    netsPromise = null; // allow a retry
    progress = 0;
    throw e;
  });
  if (!onProgress) return netsPromise;
  listeners.add(onProgress);
  return netsPromise.finally(() => listeners.delete(onProgress));
}
