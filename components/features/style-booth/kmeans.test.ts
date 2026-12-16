import { describe, expect, it } from "vitest";
import { bitsPerPixel, quantize, seeded, toHex } from "./kmeans";

function image(w: number, h: number, f: (x: number, y: number) => number[]) {
  const a = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b, al = 255] = f(x, y);
      a.set([r, g, b, al], (y * w + x) * 4);
    }
  return a;
}

function psnr(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let e = 0;
  for (let i = 0; i < a.length; i += 4)
    for (let c = 0; c < 3; c++) e += (a[i + c] - b[i + c]) ** 2;
  return 10 * Math.log10((255 * 255) / (e / ((a.length / 4) * 3)));
}

const gradient = image(64, 48, (x, y) => [x * 4, y * 5, 255 - x * 2]);

describe("quantize", () => {
  it("finds both colors of a two-color picture exactly", () => {
    const px = image(10, 10, (x) => (x < 4 ? [200, 30, 40] : [10, 120, 250]));
    const q = quantize(px, 2, { random: seeded(1) });
    expect(q.palette).toEqual([
      [10, 120, 250],
      [200, 30, 40],
    ]);
    expect(q.counts).toEqual([60, 40]);
    expect(Array.from(q.pixels)).toEqual(Array.from(px));
  });

  it("uses fewer colors when the picture has fewer than k", () => {
    const px = image(8, 8, (x, y) =>
      (x + y) % 3 === 0 ? [0, 0, 0] : [255, 255, 255]
    );
    const q = quantize(px, 16, { random: seeded(2) });
    expect(q.palette).toHaveLength(2);
  });

  it("draws every pixel in a palette color and keeps alpha", () => {
    const px = image(40, 30, (x, y) => [x * 6, y * 8, (x * y) % 256, 100 + x]);
    const q = quantize(px, 8, { random: seeded(3) });
    expect(q.palette.length).toBeLessThanOrEqual(8);
    const hexes = new Set(q.palette.map(toHex));
    for (let i = 0; i < q.pixels.length; i += 4) {
      expect(
        hexes.has(toHex([q.pixels[i], q.pixels[i + 1], q.pixels[i + 2]]))
      ).toBe(true);
      expect(q.pixels[i + 3]).toBe(px[i + 3]);
    }
    expect(q.counts.reduce((a, b) => a + b, 0)).toBe(40 * 30);
    for (let j = 1; j < q.counts.length; j++)
      expect(q.counts[j]).toBeLessThanOrEqual(q.counts[j - 1]);
  });

  it("gets closer to the photo as k grows", () => {
    const scores = [2, 8, 32].map((k) =>
      psnr(gradient, quantize(gradient, k, { random: seeded(4) }).pixels)
    );
    expect(scores[1]).toBeGreaterThan(scores[0] + 3);
    expect(scores[2]).toBeGreaterThan(scores[1] + 3);
  });

  it("gives the same answer for the same seed", () => {
    const a = quantize(gradient, 6, { random: seeded(9), sampleSize: 500 });
    const b = quantize(gradient, 6, { random: seeded(9), sampleSize: 500 });
    expect(a.palette).toEqual(b.palette);
  });

  it("handles an empty picture", () => {
    expect(quantize(new Uint8ClampedArray(0), 4).palette).toEqual([]);
  });
});

describe("bitsPerPixel", () => {
  it("counts the bits to name one of n colors", () => {
    expect([1, 2, 3, 8, 9, 16, 64].map(bitsPerPixel)).toEqual([
      0, 1, 2, 3, 4, 4, 6,
    ]);
  });
});
