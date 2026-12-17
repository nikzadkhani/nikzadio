import { describe, expect, it, vi } from "vitest";

const progress: ((f: number) => void)[] = [];
const done: (() => void)[] = [];
vi.mock("@tensorflow/tfjs-converter", () => ({
  loadGraphModel: (_url: string, opts: { onProgress: (f: number) => void }) => {
    progress.push(opts.onProgress);
    return new Promise((resolve) => done.push(() => resolve({})));
  },
}));
vi.mock("@tensorflow/tfjs-core", () => ({
  setBackend: async () => true,
  ready: async () => {},
}));
vi.mock("@tensorflow/tfjs-backend-wasm", () => ({ setWasmPaths: () => {} }));

import { loadNets, netsProgress } from "./engine";

describe("loadNets", () => {
  it("tells a caller who joins late how far the download has got", async () => {
    const first = loadNets();
    await vi.waitFor(() => expect(progress).toHaveLength(2));
    progress[0](0.5); // style net, 80% of the bytes
    expect(netsProgress()).toBeCloseTo(0.4);

    const heard: number[] = [];
    const second = loadNets((f) => heard.push(f));
    progress[1](1); // transformer
    expect(heard.at(-1)).toBeCloseTo(0.6);

    done.forEach((d) => d());
    await Promise.all([first, second]);
    expect(netsProgress()).toBe(1);
  });
});
