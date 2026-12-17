import { describe, expect, it, beforeAll } from "vitest";
import * as tf from "@tensorflow/tfjs-core";
import { blend, fitSize, stylize, type Nets } from "./core";

beforeAll(async () => {
  // Pure-JS reference kernels are enough for these small tensors.
  await import("@tensorflow/tfjs-backend-cpu");
  await tf.setBackend("cpu");
});

describe("fitSize", () => {
  it("shrinks the longest side to the limit", () => {
    expect(fitSize(4000, 3000, 384)).toEqual({ width: 384, height: 288 });
    expect(fitSize(1080, 1920, 640)).toEqual({ width: 360, height: 640 });
  });
  it("never enlarges a small photo", () => {
    expect(fitSize(200, 100, 384)).toEqual({ width: 200, height: 100 });
  });
});

describe("blend", () => {
  it("mixes two style vectors by strength", async () => {
    const a = tf.tensor1d([1, 1]);
    const b = tf.tensor1d([0, 4]);
    expect(Array.from(await blend(a, b, 0.25).data())).toEqual([0.25, 3.25]);
    expect(Array.from(await blend(a, b, 2).data())).toEqual([1, 1]);
  });
});

describe("stylize", () => {
  // Stand-in networks: style net returns a 1x1x1x2 vector, transformer adds it.
  const fake = (fn: (x: any) => tf.Tensor) => ({ predict: fn }) as any;
  const nets: Nets = {
    style: fake((x: tf.Tensor4D) =>
      tf.tile(tf.reshape(tf.mean(x, [1, 2, 3]), [1, 1, 1, 1]), [1, 1, 1, 2])
    ),
    transformer: fake(([c, bn]: [tf.Tensor4D, tf.Tensor4D]) =>
      tf.mul(tf.add(c, tf.mean(bn)), 2)
    ),
  };

  it("keeps the photo's size and clips to 0..1", async () => {
    const content = tf.fill([3, 5, 3], 0.2) as tf.Tensor3D;
    const style = tf.fill([4, 4, 3], 0.6) as tf.Tensor3D;
    const out = stylize(nets, content, style, 1);
    expect(out.shape).toEqual([3, 5, 3]);
    const v = await out.data();
    expect(Math.max(...Array.from(v))).toBeLessThanOrEqual(1);
    expect(v[0]).toBeCloseTo(1); // (0.2 + 0.6) * 2 = 1.6, clipped
  });

  it("blends toward the photo's own style at lower strength", async () => {
    const content = tf.fill([2, 2, 3], 0.1) as tf.Tensor3D;
    const style = tf.fill([2, 2, 3], 0.3) as tf.Tensor3D;
    const v = (await stylize(nets, content, style, 0.5).data())[0];
    // bottleneck = 0.5*0.3 + 0.5*0.1 = 0.2; (0.1 + 0.2) * 2 = 0.6
    expect(v).toBeCloseTo(0.6);
  });

  it("frees every intermediate tensor", () => {
    const content = tf.fill([2, 2, 3], 0.1) as tf.Tensor3D;
    const style = tf.fill([2, 2, 3], 0.3) as tf.Tensor3D;
    const before = tf.memory().numTensors;
    const out = stylize(nets, content, style, 0.5);
    expect(tf.memory().numTensors).toBe(before + 1);
    out.dispose();
  });
});
