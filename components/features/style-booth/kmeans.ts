// Color quantization with k-means: find k colors that best match a photo and
// redraw every pixel in the nearest one. Works on RGBA bytes, the way
// canvas getImageData hands them over.
//
// To stay quick on a phone it learns the colors from a random sample of
// pixels (k-means++ start, then a few Lloyd steps), and then redraws the
// whole picture in one pass. That pass remembers the answer for each color
// at 5 bits per channel, so most pixels skip the search.

export type Rgb = [number, number, number];

export type Quantized = {
  /** The redrawn picture, same size and alpha as the input. */
  pixels: Uint8ClampedArray<ArrayBuffer>;
  /** The colors in use, most common first. At most k. */
  palette: Rgb[];
  /** How many pixels use each palette color, in the same order. */
  counts: number[];
};

export type QuantizeOptions = {
  /** Lloyd steps on the sample. */
  iterations?: number;
  /** Pixels used to learn the colors. */
  sampleSize?: number;
  /** Random numbers in [0, 1). Pass a seeded one for repeatable results. */
  random?: () => number;
};

export function quantize(
  rgba: Uint8ClampedArray,
  k: number,
  {
    iterations = 12,
    sampleSize = 50_000,
    random = Math.random,
  }: QuantizeOptions = {}
): Quantized {
  const n = rgba.length >> 2;
  if (n === 0)
    return { pixels: new Uint8ClampedArray(0), palette: [], counts: [] };
  k = Math.max(1, Math.min(256, Math.floor(k)));

  // Sample. Small pictures use every pixel.
  const m = Math.min(sampleSize, n);
  const s = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) {
    const p = (m === n ? i : Math.floor(random() * n)) * 4;
    s[i * 3] = rgba[p];
    s[i * 3 + 1] = rgba[p + 1];
    s[i * 3 + 2] = rgba[p + 2];
  }

  // k-means++ start: each new center is picked with odds that grow with its
  // distance from the centers so far. Stops early if every sample is
  // already sitting on a center, so a 2-color picture gets 2 colors.
  const c = new Float64Array(k * 3);
  const first = Math.floor(random() * m);
  c[0] = s[first * 3];
  c[1] = s[first * 3 + 1];
  c[2] = s[first * 3 + 2];
  let used = 1;
  const dmin = new Float64Array(m).fill(Infinity);
  while (used < k) {
    const j = used - 1;
    let total = 0;
    for (let i = 0; i < m; i++) {
      const dr = s[i * 3] - c[j * 3];
      const dg = s[i * 3 + 1] - c[j * 3 + 1];
      const db = s[i * 3 + 2] - c[j * 3 + 2];
      const d = dr * dr + dg * dg + db * db;
      if (d < dmin[i]) dmin[i] = d;
      total += dmin[i];
    }
    if (total === 0) break;
    let t = random() * total;
    let pick = -1;
    for (let i = 0; i < m; i++) {
      if (dmin[i] === 0) continue;
      pick = i;
      t -= dmin[i];
      if (t <= 0) break;
    }
    c[used * 3] = s[pick * 3];
    c[used * 3 + 1] = s[pick * 3 + 1];
    c[used * 3 + 2] = s[pick * 3 + 2];
    used++;
  }
  k = used;

  // Lloyd steps on the sample.
  const sum = new Float64Array(k * 3);
  const cnt = new Float64Array(k);
  for (let it = 0; it < iterations; it++) {
    sum.fill(0);
    cnt.fill(0);
    let moved = false;
    for (let i = 0; i < m; i++) {
      const best = nearest(c, k, s[i * 3], s[i * 3 + 1], s[i * 3 + 2]);
      sum[best * 3] += s[i * 3];
      sum[best * 3 + 1] += s[i * 3 + 1];
      sum[best * 3 + 2] += s[i * 3 + 2];
      cnt[best]++;
    }
    for (let j = 0; j < k; j++) {
      if (!cnt[j]) continue;
      for (let ch = 0; ch < 3; ch++) {
        const v = sum[j * 3 + ch] / cnt[j];
        if (Math.abs(v - c[j * 3 + ch]) > 0.25) moved = true;
        c[j * 3 + ch] = v;
      }
    }
    if (!moved) break;
  }

  // Round once, so the palette shown is exactly what gets drawn.
  for (let i = 0; i < c.length; i++) c[i] = Math.round(c[i]);

  // Redraw the whole picture. The cache key is the color at 5 bits per
  // channel, and the search uses the middle of that little color cube.
  const cache = new Int16Array(32768).fill(-1);
  const counts = new Float64Array(k);
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let best = cache[key];
    if (best < 0) {
      best = nearest(c, k, (r & ~7) + 3.5, (g & ~7) + 3.5, (b & ~7) + 3.5);
      cache[key] = best;
    }
    out[i] = c[best * 3];
    out[i + 1] = c[best * 3 + 1];
    out[i + 2] = c[best * 3 + 2];
    out[i + 3] = rgba[i + 3];
    counts[best]++;
  }

  // Drop colors nobody uses and sort by how much of the picture they cover.
  const order = Array.from({ length: k }, (_, j) => j)
    .filter((j) => counts[j] > 0)
    .sort((a, b) => counts[b] - counts[a]);
  return {
    pixels: out,
    palette: order.map((j) => [c[j * 3], c[j * 3 + 1], c[j * 3 + 2]] as Rgb),
    counts: order.map((j) => counts[j]),
  };
}

function nearest(c: Float64Array, k: number, r: number, g: number, b: number) {
  let best = 0;
  let bd = Infinity;
  for (let j = 0; j < k; j++) {
    const dr = r - c[j * 3];
    const dg = g - c[j * 3 + 1];
    const db = b - c[j * 3 + 2];
    const d = dr * dr + dg * dg + db * db;
    if (d < bd) {
      bd = d;
      best = j;
    }
  }
  return best;
}

/** Bits each pixel needs to name its palette color. */
export function bitsPerPixel(colors: number) {
  return colors <= 1 ? 0 : Math.ceil(Math.log2(colors));
}

/** A seeded random generator (mulberry32), for tests and repeatable runs. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const toHex = ([r, g, b]: Rgb) =>
  "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
