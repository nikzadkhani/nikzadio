/**
 * A tiny, dependency-free runner for a Maia chess net (lc0 SE-ResNet, 6 blocks x 64 filters).
 * Batch norm is folded into the convolutions at export time, so every layer here is conv + bias.
 * One forward pass is about 38M multiply-adds and takes tens of milliseconds in a browser.
 */

const C = 64; // filters
const BLOCKS = 6;
const SE = 8; // squeeze-excite width
const IN = 112; // input planes
const POL = 80; // policy planes
export const NUM_MOVES = 1858;

export type MaiaNet = {
  inp: Conv;
  res: {
    c1: Conv;
    c2: Conv;
    se1w: Float32Array;
    se1b: Float32Array;
    se2w: Float32Array;
    se2b: Float32Array;
  }[];
  pol1: Conv;
  pol: Conv;
  gather: Uint16Array; // policy plane index (0..5119) for each of the 1858 moves
};
type Conv = { w: Float32Array; b: Float32Array; cin: number; cout: number };

function halfToFloat(h: number): number {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : s * Infinity;
  return s * Math.pow(2, e - 15) * (1 + f / 1024);
}

/** Parse the weights file written by export_web.py. */
export function parseMaia(buf: ArrayBuffer): MaiaNet {
  const halves = new Uint16Array(buf, 0, (buf.byteLength - NUM_MOVES * 2) / 2);
  let off = 0;
  const take = (n: number) => {
    if (off + n > halves.length)
      throw new Error("Chess model file is too short");
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = halfToFloat(halves[off + i]);
    off += n;
    return out;
  };
  const conv = (cin: number, cout: number): Conv => ({
    w: take(cout * cin * 9),
    b: take(cout),
    cin,
    cout,
  });
  const inp = conv(IN, C);
  const res: MaiaNet["res"] = [];
  for (let i = 0; i < BLOCKS; i++) {
    const c1 = conv(C, C);
    const c2 = conv(C, C);
    res.push({
      c1,
      c2,
      se1w: take(SE * C),
      se1b: take(SE),
      se2w: take(2 * C * SE),
      se2b: take(2 * C),
    });
  }
  const pol1 = conv(C, C);
  const pol = conv(C, POL);
  if (off !== halves.length)
    throw new Error("Chess model file has the wrong size");
  const gather = new Uint16Array(buf.slice(buf.byteLength - NUM_MOVES * 2));
  return { inp, res, pol1, pol, gather };
}

// For each of the 9 kernel taps, the (output square, input square) pairs that stay on the board.
const TAPS: { dst: Int8Array; src: Int8Array }[] = (() => {
  const taps: { dst: Int8Array; src: Int8Array }[] = [];
  for (let k = 0; k < 9; k++) {
    const dr = Math.floor(k / 3) - 1;
    const df = (k % 3) - 1;
    const dst: number[] = [];
    const src: number[] = [];
    for (let sq = 0; sq < 64; sq++) {
      const rr = (sq >> 3) + dr;
      const ff = (sq & 7) + df;
      if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
        dst.push(sq);
        src.push(rr * 8 + ff);
      }
    }
    taps.push({ dst: Int8Array.from(dst), src: Int8Array.from(src) });
  }
  return taps;
})();

/** 3x3 same-padding convolution on 8x8 planes. x is [cin*64], returns [cout*64]. */
function conv3(x: Float32Array, c: Conv, relu: boolean): Float32Array {
  const { w, b, cin, cout } = c;
  const y = new Float32Array(cout * 64);
  // Skip all-zero input planes (most of the 112 input planes are empty).
  const live: number[] = [];
  for (let i = 0; i < cin; i++) {
    for (let s = 0; s < 64; s++) {
      if (x[i * 64 + s] !== 0) {
        live.push(i);
        break;
      }
    }
  }
  const acc = new Float32Array(64);
  for (let o = 0; o < cout; o++) {
    acc.fill(b[o]);
    for (const i of live) {
      const wo = (o * cin + i) * 9;
      const xi = i * 64;
      for (let k = 0; k < 9; k++) {
        const wk = w[wo + k];
        if (wk === 0) continue;
        const { dst, src } = TAPS[k];
        for (let j = 0; j < dst.length; j++) acc[dst[j]] += wk * x[xi + src[j]];
      }
    }
    const yo = o * 64;
    for (let s = 0; s < 64; s++) y[yo + s] = relu && acc[s] < 0 ? 0 : acc[s];
  }
  return y;
}

/** Run the net on 112x8x8 input planes; returns 1858 move logits (lc0 policy order). */
export function runMaia(net: MaiaNet, planes: Float32Array): Float32Array {
  let x = conv3(planes, net.inp, true);
  for (const r of net.res) {
    const y = conv3(conv3(x, r.c1, true), r.c2, false);
    const pooled = new Float32Array(C);
    for (let c = 0; c < C; c++) {
      let s = 0;
      for (let q = 0; q < 64; q++) s += y[c * 64 + q];
      pooled[c] = s / 64;
    }
    const h = new Float32Array(SE);
    for (let j = 0; j < SE; j++) {
      let s = r.se1b[j];
      for (let c = 0; c < C; c++) s += r.se1w[j * C + c] * pooled[c];
      h[j] = s > 0 ? s : 0;
    }
    const e = new Float32Array(2 * C);
    for (let j = 0; j < 2 * C; j++) {
      let s = r.se2b[j];
      for (let k = 0; k < SE; k++) s += r.se2w[j * SE + k] * h[k];
      e[j] = s;
    }
    const out = new Float32Array(C * 64);
    for (let c = 0; c < C; c++) {
      const g = 1 / (1 + Math.exp(-e[c]));
      const bb = e[C + c];
      for (let q = 0; q < 64; q++) {
        const v = x[c * 64 + q] + g * y[c * 64 + q] + bb;
        out[c * 64 + q] = v > 0 ? v : 0;
      }
    }
    x = out;
  }
  const p = conv3(conv3(x, net.pol1, true), net.pol, false);
  const logits = new Float32Array(NUM_MOVES);
  for (let i = 0; i < NUM_MOVES; i++) logits[i] = p[net.gather[i]];
  return logits;
}
