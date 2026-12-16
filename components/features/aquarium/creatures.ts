/**
 * The animals and the scenery of the three themes. Like the 2021 models, each
 * one is only spheres and cones placed on the matrix stack: push, translate,
 * rotate, scale, draw, pop. A tail is a child of the body, a fin a child of
 * the tail, a kelp blade a child of the stipe segment below it. Both renderers
 * draw through this file, so WebGL and the CPU fallback show the same tank.
 */
import type { Mat4, MatrixStack } from "./matrix";
import {
  type Primitives,
  FOOD_RADIUS,
  fishHead,
  fishTail,
  foodModel2021,
  pellet,
  sharkHead,
  sharkTail,
} from "./models";
import type { Look, RGB } from "./looks";
import {
  SCENERY,
  SPECIES,
  bellSqueeze,
  type Body,
  type Fish,
  type Shark,
  type World,
} from "./sim";
import { duneHeight, floorY } from "./ground";

export interface Painter extends Primitives {
  /** colour, glow and pale belly for the shapes drawn next */
  color(c: RGB, glow?: number, belly?: number): void;
  /** 1 for WebGL, 0 for the CPU fallback: fewer parts on the big scenery */
  lod: number;
}

export interface Scene {
  world: World;
  look: Look;
  t: number;
  stack: MatrixStack;
  p: Painter;
  /** false when a sphere of radius r at (x, y, z) is wholly outside the part being drawn */
  visible(x: number, y: number, z: number, r: number): boolean;
  /** id of a fish to light up, or -1 */
  highlight: number;
  /** called with the watched fish's model matrix */
  onWatched(m: Mat4): void;
}

export const FOOD_SCALE = 0.12;
const TAU = Math.PI * 2;
const DEG = 180 / Math.PI;

/** Component.draw from 2021: translate, rotate, scale */
export function placeBody(stack: MatrixStack, b: Body): void {
  stack.translate(b.x, b.y, b.z);
  stack.rotate(b.ay, 0, 1, 0); // fix: yaw first, then pitch (2021 did X then Y and rolled belly-up)
  stack.rotate(b.ax, 1, 0, 0);
  stack.rotate(b.az, 0, 0, 1);
  stack.scale(b.s, b.s, b.s);
}

interface Ctx {
  gl: MatrixStack;
  p: Painter;
  /** glow for body parts */
  g: number;
  /** pale belly for body parts */
  b: number;
}

// slices and stacks per detail level; the CPU fallback gets far fewer
const DETAIL: [number, number][][] = [
  [
    [4, 3],
    [6, 4],
    [8, 5],
  ],
  [
    [6, 4],
    [10, 7],
    [16, 10],
  ],
];

/** a unit sphere moved and stretched: the one shape almost everything here is made of */
function ell(
  c: Ctx,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  d = 1
): void {
  c.gl.push();
  c.gl.translate(x, y, z);
  c.gl.scale(sx, sy, sz);
  const [sl, st] = DETAIL[c.p.lod][d];
  c.p.sphere(1, sl, st);
  c.gl.pop();
}

/** a body colour: lit with the animal's glow and pale belly */
const paint = (c: Ctx, rgb: RGB) => c.p.color(rgb, c.g, c.b);
/** a plain colour: no belly fade */
const flat = (c: Ctx, rgb: RGB, glow = c.g) => c.p.color(rgb, glow, 0);

const EYE: RGB = [0.03, 0.03, 0.04];
const WHITE: RGB = [0.97, 0.97, 0.95];
const BLACK: RGB = [0.05, 0.05, 0.06];

// ---------------------------------------------------------------- bony fish

interface Fin {
  c?: RGB;
  /** centre along the body */
  z: number;
  h: number;
  l: number;
}

interface FishPlan {
  body: RGB;
  fin: RGB;
  /** half width, half height and half length of the body ellipsoid, and its centre */
  w: number;
  h: number;
  len: number;
  zc: number;
  peduncle?: RGB;
  /** caudal fin: lobe angle (bigger is more forked), half height, half length */
  tail: { c?: RGB; a: number; w: number; l: number };
  dorsal?: Fin;
  anal?: Fin;
  /** pectoral fins and how far they row, in degrees */
  pec: { c?: RGB; l: number; w: number; flap: number };
  eye: number;
  eyeZ?: number;
}

/** how far out the body surface is at height y and length z, for placing spots on it */
function flank(P: FishPlan, y: number, z: number): number {
  const yn = y / P.h,
    zn = (z - P.zc) / P.len;
  return P.w * Math.sqrt(Math.max(0, 1 - yn * yn - zn * zn));
}

function swimmer(
  c: Ctx,
  P: FishPlan,
  f: Fish,
  decorate?: () => void,
  onPeduncle?: () => void
): void {
  const { gl } = c;
  paint(c, P.body);
  ell(c, 0, 0, P.zc, P.w, P.h, P.len, 2);
  decorate?.();

  const ez = P.eyeZ ?? 0.7,
    ey = 0.22;
  const ex = P.w * Math.sqrt(Math.max(0, 1 - ey * ey - ez * ez)) * 0.9;
  flat(c, EYE, 0);
  for (const s of [-1, 1])
    ell(c, s * ex, ey * P.h, P.zc + ez * P.len, P.eye, P.eye, P.eye, 0);

  for (const [fin, side] of [
    [P.dorsal, 1],
    [P.anal, -1],
  ] as const) {
    if (!fin) continue;
    paint(c, fin.c ?? P.fin);
    ell(c, 0, side * P.h * 0.85, fin.z, 0.014, fin.h, fin.l, 1);
  }

  // pectoral fins row out and back: the side-fin swimming of tangs and damselfish
  paint(c, P.pec.c ?? P.fin);
  const row = 0.5 + 0.5 * Math.sin(f.phase);
  for (const s of [-1, 1]) {
    gl.push();
    gl.translate(s * P.w * 0.75, -P.h * 0.25, P.zc + P.len * 0.35);
    gl.rotate(-s * (25 + P.pec.flap * row), 0, 1, 0);
    ell(c, 0, 0, -P.pec.l, 0.012, P.pec.w, P.pec.l, 1);
    gl.pop();
  }

  // tail: the peduncle swings by the 2021 tail angle, the fin a little more
  gl.push();
  gl.translate(0, 0, P.zc - P.len * 0.82);
  gl.rotate(f.tailAy, 0, 1, 0);
  paint(c, P.peduncle ?? P.body);
  ell(c, 0, 0, -0.18, P.w * 0.45, P.h * 0.32, 0.26, 1);
  onPeduncle?.();
  gl.translate(0, 0, -0.36);
  gl.rotate(f.tailAy * 0.7, 0, 1, 0);
  paint(c, P.tail.c ?? P.fin);
  for (const s of [-1, 1]) {
    gl.push();
    gl.rotate(s * P.tail.a, 1, 0, 0);
    ell(c, 0, 0, -P.tail.l, 0.014, P.tail.w, P.tail.l, 1);
    gl.pop();
  }
  gl.pop();
}

const CLOWN: FishPlan = {
  body: [1, 0.45, 0.06],
  fin: [1, 0.48, 0.1],
  w: 0.36,
  h: 0.48,
  len: 0.78,
  zc: 0.12,
  tail: { a: 14, w: 0.3, l: 0.28 },
  dorsal: { z: -0.05, h: 0.24, l: 0.55 },
  anal: { z: -0.35, h: 0.16, l: 0.22 },
  pec: { l: 0.2, w: 0.12, flap: 35 },
  eye: 0.07,
};

function clownfish(c: Ctx, f: Fish) {
  const P = CLOWN;
  // three white bands, each edged in black: a black disc with a slightly
  // bigger, thinner white one inside it
  const band = (zn: number) => {
    const k = Math.sqrt(1 - zn * zn),
      z = P.zc + zn * P.len;
    flat(c, BLACK);
    ell(c, 0, 0, z, P.w * k * 1.1, P.h * k * 1.08, 0.12, 2);
    paint(c, WHITE);
    ell(c, 0, 0, z, P.w * k * 1.15, P.h * k * 1.12, 0.085, 2);
  };
  swimmer(
    c,
    P,
    f,
    () => {
      band(0.5);
      band(-0.12);
    },
    () => {
      paint(c, WHITE);
      ell(c, 0, 0, -0.22, P.w * 0.52, P.h * 0.38, 0.06, 2);
    }
  );
}

const BLUE_TANG: FishPlan = {
  body: [0.12, 0.3, 0.88],
  fin: [0.06, 0.12, 0.4],
  w: 0.2,
  h: 0.62,
  len: 0.85,
  zc: 0.08,
  peduncle: [1, 0.82, 0.1],
  tail: { c: [1, 0.82, 0.1], a: 12, w: 0.3, l: 0.3 },
  dorsal: { z: -0.05, h: 0.2, l: 0.72 },
  anal: { z: -0.15, h: 0.16, l: 0.55 },
  pec: { c: [1, 0.82, 0.1], l: 0.22, w: 0.14, flap: 45 },
  eye: 0.06,
};

function blueTang(c: Ctx, f: Fish) {
  // the black "palette" mark with a blue oval inside it, on both flanks
  swimmer(c, BLUE_TANG, f, () => {
    flat(c, [0.03, 0.04, 0.1]);
    ell(c, 0, 0.16, -0.08, 0.235, 0.34, 0.62, 2);
    paint(c, BLUE_TANG.body);
    ell(c, 0, 0.1, -0.22, 0.25, 0.14, 0.3, 2);
  });
}

const YELLOW_TANG: FishPlan = {
  body: [1, 0.86, 0.1],
  fin: [1, 0.84, 0.12],
  w: 0.17,
  h: 0.76,
  len: 0.78,
  zc: 0.02,
  tail: { a: 12, w: 0.3, l: 0.26 },
  dorsal: { z: -0.1, h: 0.36, l: 0.62 },
  anal: { z: -0.15, h: 0.32, l: 0.5 },
  pec: { l: 0.18, w: 0.12, flap: 40 },
  eye: 0.065,
  eyeZ: 0.6,
};

function yellowTang(c: Ctx, f: Fish) {
  const P = YELLOW_TANG;
  swimmer(
    c,
    P,
    f,
    () => {
      // the long snout it grazes algae with
      c.gl.push();
      c.gl.translate(0, 0.1, P.zc + P.len * 0.8);
      paint(c, P.body);
      c.p.cone(0.13, 0.3, 8);
      c.gl.pop();
    },
    () => {
      // the white scalpel spine by the tail
      flat(c, WHITE);
      ell(c, 0, 0, -0.15, P.w * 0.5, 0.03, 0.07, 0);
    }
  );
}

const GARIBALDI: FishPlan = {
  body: [1, 0.42, 0.02],
  fin: [1, 0.45, 0.05],
  w: 0.3,
  h: 0.56,
  len: 0.8,
  zc: 0.1,
  tail: { a: 22, w: 0.28, l: 0.3 },
  dorsal: { z: -0.1, h: 0.22, l: 0.65 },
  anal: { z: -0.3, h: 0.17, l: 0.3 },
  pec: { l: 0.2, w: 0.13, flap: 30 },
  eye: 0.065,
};

const ROCKFISH: FishPlan = {
  body: [0.5, 0.43, 0.28],
  fin: [0.4, 0.34, 0.22],
  w: 0.3,
  h: 0.38,
  len: 0.85,
  zc: 0.1,
  tail: { a: 12, w: 0.24, l: 0.26 },
  dorsal: { z: -0.45, h: 0.16, l: 0.3 },
  anal: { z: -0.4, h: 0.15, l: 0.2 },
  pec: { l: 0.28, w: 0.17, flap: 15 },
  eye: 0.085,
};

function rockfish(c: Ctx, f: Fish) {
  const P = ROCKFISH;
  swimmer(c, P, f, () => {
    // mottled brown blotches on both flanks
    flat(c, [0.26, 0.2, 0.13]);
    for (const [y, z] of [
      [0.1, 0.3],
      [-0.05, -0.1],
      [0.16, -0.4],
      [-0.12, 0.45],
      [0.05, -0.62],
    ])
      for (const s of [-1, 1])
        ell(c, s * flank(P, y, z), y, z, 0.03, 0.08, 0.11, 0);
    // a spiny dorsal fin: seven spines, tallest at the front
    paint(c, P.fin);
    for (let i = 0; i < 7; i++) {
      const z = 0.55 - i * 0.13;
      const top = P.h * Math.sqrt(Math.max(0, 1 - ((z - P.zc) / P.len) ** 2));
      c.gl.push();
      c.gl.translate(0, top * 0.9, z);
      c.gl.rotate(-105, 1, 0, 0);
      c.p.cone(0.02, 0.22 - Math.abs(i - 2) * 0.018, 3);
      c.gl.pop();
    }
    // the jutting lower jaw
    paint(c, P.body);
    ell(c, 0, -0.13, P.zc + P.len * 0.85, 0.13, 0.07, 0.15, 1);
  });
}

const TOPSMELT: FishPlan = {
  body: [0.8, 0.84, 0.88],
  fin: [0.72, 0.78, 0.8],
  w: 0.13,
  h: 0.17,
  len: 0.92,
  zc: 0.08,
  tail: { a: 32, w: 0.2, l: 0.3 },
  dorsal: { z: -0.3, h: 0.08, l: 0.15 },
  anal: { z: -0.35, h: 0.07, l: 0.2 },
  pec: { l: 0.14, w: 0.06, flap: 20 },
  eye: 0.05,
};

function topsmelt(c: Ctx, f: Fish) {
  swimmer(c, TOPSMELT, f, () => {
    // a green-blue back and the bright silver stripe along the side
    paint(c, [0.3, 0.46, 0.48]);
    ell(c, 0, 0.035, 0.08, 0.12, 0.155, 0.9, 1);
    flat(c, [0.96, 0.98, 1]);
    ell(c, 0, 0.02, 0.06, 0.133, 0.018, 0.8, 1);
  });
}

const LANTERN: FishPlan = {
  body: [0.34, 0.4, 0.52],
  fin: [0.38, 0.45, 0.56],
  w: 0.13,
  h: 0.19,
  len: 0.85,
  zc: 0.06,
  tail: { a: 30, w: 0.18, l: 0.26 },
  dorsal: { z: -0.05, h: 0.09, l: 0.2 },
  anal: { z: -0.3, h: 0.07, l: 0.25 },
  pec: { l: 0.12, w: 0.05, flap: 20 },
  eye: 0.09,
  eyeZ: 0.68,
};

function lanternfish(c: Ctx, f: Fish) {
  const P = LANTERN;
  swimmer(c, P, f, () => {
    // photophores: a row of lights down each side of the belly
    flat(c, [0.35, 0.95, 1], 1.4);
    for (let i = 0; i < 7; i++) {
      const z = P.zc + P.len * (0.6 - i * 0.19),
        y = -P.h * 0.55;
      for (const s of [-1, 1])
        ell(c, s * flank(P, y, z), y, z, 0.022, 0.022, 0.022, 0);
    }
  });
}

// ---------------------------------------------------------------- the others

function anglerfish(c: Ctx, f: Fish) {
  const { gl, p } = c;
  const ph = f.phase;
  const body: RGB = [0.24, 0.2, 0.21];
  paint(c, body);
  ell(c, 0, 0, 0, 0.55, 0.52, 0.62, 2);

  // the lower jaw, hanging a little open, with its teeth
  gl.push();
  gl.translate(0, -0.12, 0.32);
  gl.rotate(8 + 4 * Math.sin(ph * 0.5), 1, 0, 0);
  paint(c, [0.17, 0.14, 0.14]);
  ell(c, 0, -0.06, 0.18, 0.47, 0.22, 0.32, 2);
  flat(c, [0.9, 0.88, 0.82], 0.1);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 2.4;
    gl.push();
    gl.translate(0.4 * Math.sin(a), 0.08, 0.18 + 0.3 * Math.cos(a));
    gl.rotate(-100, 1, 0, 0);
    p.cone(0.022, 0.16 - Math.abs(i - 3) * 0.015, 3);
    gl.pop();
  }
  gl.pop();
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6 - 0.5) * 2.2;
    gl.push();
    gl.translate(0.44 * Math.sin(a), -0.1, 0.55 * Math.cos(a));
    gl.rotate(95, 1, 0, 0);
    p.cone(0.02, 0.13, 3);
    gl.pop();
  }

  flat(c, EYE, 0);
  for (const s of [-1, 1]) ell(c, s * 0.26, 0.25, 0.45, 0.04, 0.04, 0.04, 0);

  paint(c, body);
  for (const s of [-1, 1]) {
    gl.push();
    gl.translate(s * 0.5, -0.1, -0.05);
    gl.rotate(-s * (40 + 15 * Math.sin(ph)), 0, 1, 0);
    ell(c, 0, 0, -0.15, 0.012, 0.12, 0.15, 1);
    gl.pop();
  }
  gl.push();
  gl.translate(0, 0, -0.55);
  gl.rotate(f.tailAy, 0, 1, 0);
  ell(c, 0, 0, -0.12, 0.1, 0.12, 0.15, 1);
  gl.translate(0, 0, -0.22);
  ell(c, 0, 0, -0.15, 0.012, 0.2, 0.18, 1);
  gl.pop();

  // the lure: a rod of four segments, each bent from the last, with a light at the end
  gl.push();
  gl.translate(0, 0.48, 0.2);
  gl.rotate(-55 + 6 * Math.sin(ph * 0.7), 1, 0, 0);
  flat(c, [0.22, 0.18, 0.16]);
  for (let i = 0; i < 4; i++) {
    ell(c, 0, 0, 0.08, 0.018, 0.018, 0.09, 0);
    gl.translate(0, 0, 0.16);
    gl.rotate(22 + 3 * Math.sin(ph * 0.9 + i), 1, 0, 0);
  }
  flat(c, [0.7, 1, 0.95], 1.6);
  ell(c, 0, 0, 0.04, 0.065, 0.065, 0.065, 1);
  gl.pop();
}

function turtle(c: Ctx, f: Fish) {
  const { gl, p } = c;
  const ph = f.phase;
  const skin: RGB = [0.5, 0.52, 0.38];
  const shell: RGB = [0.38, 0.32, 0.17];

  paint(c, [0.86, 0.8, 0.56]);
  ell(c, 0, -0.1, 0.02, 0.56, 0.13, 0.85, 2); // plastron
  paint(c, shell);
  ell(c, 0, 0.03, 0, 0.62, 0.27, 0.95, 2); // carapace
  // scutes: five down the middle, four on each side
  paint(c, [0.5, 0.41, 0.2]);
  for (const z of [0.55, 0.28, 0, -0.28, -0.55]) {
    const y = 0.03 + 0.27 * Math.sqrt(1 - (z / 0.95) ** 2) - 0.015;
    ell(c, 0, y, z, 0.15, 0.035, 0.12, 1);
  }
  for (const z of [0.42, 0.12, -0.18, -0.48]) {
    const y =
      0.03 + 0.27 * Math.sqrt(Math.max(0, 0.75 - (z / 0.95) ** 2)) - 0.02;
    for (const s of [-1, 1]) ell(c, s * 0.31, y, z, 0.13, 0.035, 0.12, 1);
  }

  paint(c, skin);
  gl.push();
  gl.translate(0, 0, 0.85);
  gl.rotate(4 * Math.sin(ph * 0.5), 1, 0, 0);
  ell(c, 0, 0, 0.12, 0.15, 0.12, 0.2, 1);
  ell(c, 0, 0.03, 0.36, 0.16, 0.14, 0.2, 2);
  flat(c, EYE, 0);
  for (const s of [-1, 1]) ell(c, s * 0.12, 0.08, 0.42, 0.035, 0.035, 0.035, 0);
  gl.pop();

  // front flippers beat together, up and back, like wings
  paint(c, skin);
  for (const s of [-1, 1]) {
    gl.push();
    gl.translate(s * 0.5, -0.04, 0.45);
    gl.rotate(-s * (10 + 25 * Math.cos(ph)), 0, 1, 0);
    gl.rotate(s * 28 * Math.sin(ph), 0, 0, 1);
    ell(c, s * 0.5, 0, -0.08, 0.52, 0.035, 0.16, 1);
    gl.pop();
  }
  // back flippers mostly steer
  for (const s of [-1, 1]) {
    gl.push();
    gl.translate(s * 0.36, -0.06, -0.72);
    gl.rotate(s * 40, 0, 1, 0);
    gl.rotate(s * 10 * Math.sin(ph + 1), 0, 0, 1);
    ell(c, s * 0.17, 0, 0, 0.19, 0.03, 0.11, 1);
    gl.pop();
  }
  gl.push();
  gl.translate(0, -0.02, -0.9);
  gl.rotate(180, 0, 1, 0);
  p.cone(0.06, 0.16, 6);
  gl.pop();
}

function jelly(c: Ctx, f: Fish) {
  const { gl, p } = c;
  const sq = bellSqueeze(f.phase);
  const bell: RGB = [0.62, 0.68, 1];
  const shrink = 1 - 0.22 * sq;

  gl.push();
  gl.scale(shrink, 1 + 0.12 * sq, shrink);
  flat(c, bell, 0.35 + c.g);
  ell(c, 0, 0.2, 0, 1, 0.6, 1, 2);
  // lights round the rim of the bell
  flat(c, [0.45, 0.95, 1], 1.3);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    ell(c, 0.95 * Math.cos(a), -0.05, 0.95 * Math.sin(a), 0.05, 0.05, 0.05, 0);
  }
  gl.pop();

  // eight tentacles, each segment hung from the one above, so a sway travels down them
  const segs = p.lod ? 7 : 5;
  flat(c, bell, 0.4 + c.g);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.2;
    gl.push();
    gl.translate(
      0.85 * shrink * Math.cos(a),
      -0.1,
      0.85 * shrink * Math.sin(a)
    );
    for (let j = 0; j < segs; j++) {
      gl.rotate(9 * Math.sin(f.phase * 0.5 - j * 0.7 + k), 1, 0, 0);
      gl.rotate(9 * Math.cos(f.phase * 0.4 - j * 0.6 + k * 1.3), 0, 0, 1);
      ell(c, 0, -0.22, 0, 0.02, 0.24, 0.02, 0);
      gl.translate(0, -0.44, 0);
    }
    gl.pop();
  }
  // four frilly mouth arms in the middle
  flat(c, [0.78, 0.62, 1], 0.5 + c.g);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + 0.6;
    gl.push();
    gl.translate(0.14 * Math.cos(a), -0.1, 0.14 * Math.sin(a));
    for (let j = 0; j < 3; j++) {
      gl.rotate(7 * Math.sin(f.phase * 0.6 - j + k), 1, 0, 0);
      ell(c, 0, -0.18, 0, 0.07, 0.2, 0.035, 1);
      gl.translate(0, -0.34, 0);
    }
    gl.pop();
  }
}

// ---------------------------------------------------------------- sharks

interface SharkPlan {
  body: RGB;
  /** fin tips; null for none */
  tip: RGB | null;
  spots: RGB | null;
  w: number;
  h: number;
  dorsal: number;
  tailLen: number;
}

const BLACKTIP: SharkPlan = {
  body: [0.6, 0.6, 0.56],
  tip: [0.05, 0.05, 0.06],
  spots: null,
  w: 0.25,
  h: 0.29,
  dorsal: 0.2,
  tailLen: 1.3,
};

const LEOPARD: SharkPlan = {
  body: [0.62, 0.56, 0.45],
  tip: null,
  spots: [0.2, 0.16, 0.12],
  w: 0.2,
  h: 0.22,
  dorsal: 0.15,
  tailLen: 1.55,
};

function shark(c: Ctx, s: Shark, P: SharkPlan) {
  const { gl, p } = c;
  // the front half sways one way while the tail sways the other
  gl.push();
  gl.rotate(s.headAy * 0.5, 0, 1, 0);
  paint(c, P.body);
  ell(c, 0, 0, 0.2, P.w, P.h, 1.0, 2);
  flat(c, EYE, 0);
  for (const k of [-1, 1])
    ell(c, k * P.w * 0.6, 0.07, 0.78, 0.03, 0.03, 0.03, 0);
  if (P.spots) {
    // leopard saddles across the back, and spots on the sides
    flat(c, P.spots);
    for (let i = 0; i < 5; i++) {
      const z = 0.75 - i * 0.3,
        top = P.h * Math.sqrt(Math.max(0, 1 - ((z - 0.15) / 0.95) ** 2));
      ell(c, 0, top * 0.97, z, P.w * 0.55, 0.03, 0.06, 0);
      for (const k of [-1, 1])
        ell(c, k * P.w * 0.8, top * 0.35, z - 0.15, 0.03, 0.04, 0.04, 0);
    }
  }
  // dorsal fin, swept back, its tip dipped in black on a blacktip
  paint(c, P.body);
  gl.push();
  gl.translate(0, P.h * 0.75, 0.05);
  gl.rotate(-30, 1, 0, 0);
  ell(c, 0, P.dorsal * 0.8, 0, 0.018, P.dorsal, P.dorsal * 0.65, 1);
  if (P.tip) {
    flat(c, P.tip);
    ell(c, 0, P.dorsal * 1.6, 0, 0.021, P.dorsal * 0.25, P.dorsal * 0.3, 0);
  }
  gl.pop();
  // pectoral fins, out and back and a little down
  for (const k of [-1, 1]) {
    gl.push();
    gl.translate(k * P.w * 0.72, -P.h * 0.58, 0.4);
    gl.rotate(k * 30, 0, 1, 0);
    gl.rotate(-k * 18, 0, 0, 1);
    paint(c, P.body);
    ell(c, k * 0.3, 0, -0.05, 0.32, 0.018, 0.14, 1);
    if (P.tip) {
      flat(c, P.tip);
      ell(c, k * 0.58, 0, -0.1, 0.07, 0.021, 0.07, 0);
    }
    gl.pop();
  }
  gl.pop();

  // the tail: a cone, then a fin with a longer upper lobe
  gl.push();
  gl.translate(0, 0, -0.6);
  gl.rotate(s.tailAy, 0, 1, 0);
  paint(c, P.body);
  gl.push();
  gl.scale(P.w / 0.25, (P.h / 0.29) * 1.1, 1);
  gl.rotate(180, 0, 1, 0);
  p.cone(0.2, P.tailLen, 10);
  gl.pop();
  ell(c, 0, 0.13, -0.55, 0.012, 0.07, 0.06, 0);
  if (P.spots) {
    flat(c, P.spots);
    for (const d of [0.3, 0.65, 1.0]) {
      const k = 1 - d / P.tailLen;
      ell(c, 0, 0.22 * k, -d, 0.2 * k * 0.6 + 0.02, 0.025, 0.05, 0);
    }
  }
  gl.translate(0, 0, -P.tailLen + 0.15);
  gl.rotate(s.tailAy * 0.8, 0, 1, 0);
  for (const [a, len, h] of [
    [30, 0.46, 0.09],
    [-28, 0.24, 0.07],
  ] as const) {
    gl.push();
    gl.rotate(a, 1, 0, 0);
    paint(c, P.body);
    ell(c, 0, 0, -len * 0.9, 0.018, h, len, 1);
    if (P.tip) {
      flat(c, P.tip);
      ell(c, 0, 0, -len * 1.75, 0.021, h * 0.6, len * 0.24, 0);
    }
    gl.pop();
  }
  gl.pop();
}

// ---------------------------------------------------------------- scenery

function ground(x: number, z: number, fy: number): number {
  return fy + duneHeight(x, z);
}

function rock(c: Ctx, x: number, y: number, z: number, r: number, col: RGB) {
  flat(c, col, 0);
  ell(c, x, y + r * 0.3, z, r * 1.2, r * 0.7, r, 1);
  ell(
    c,
    x + r * 0.7,
    y + r * 0.15,
    z + r * 0.3,
    r * 0.6,
    r * 0.45,
    r * 0.55,
    1
  );
}

function staghorn(c: Ctx, x: number, y: number, z: number) {
  const { gl } = c;
  const depth = c.p.lod ? 3 : 2;
  // a branch is a segment plus two or three smaller branches at its tip
  const branch = (d: number, r: number, L: number, seed: number) => {
    flat(c, d === 0 ? [0.96, 0.9, 0.78] : [0.8, 0.63, 0.42], 0);
    ell(c, 0, L / 2, 0, r, L / 2, r, 0);
    gl.translate(0, L * 0.9, 0);
    if (d === 0) return;
    const n = d >= 2 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      gl.push();
      gl.rotate((k * 360) / n + seed * 37 + d * 25, 0, 1, 0);
      gl.rotate(24 + 9 * ((k + seed) % 2), 0, 0, 1);
      branch(d - 1, r * 0.78, L * 0.82, seed * 3 + k + 1);
      gl.pop();
    }
  };
  gl.push();
  gl.translate(x, y - 0.02, z);
  for (let k = 0; k < 2; k++) {
    gl.push();
    gl.rotate(k * 180 + 15, 0, 1, 0);
    gl.rotate(14, 0, 0, 1);
    branch(depth, 0.045, 0.28, k);
    gl.pop();
  }
  gl.pop();
}

function brainCoral(c: Ctx, x: number, y: number, z: number) {
  const { gl } = c;
  flat(c, [0.78, 0.6, 0.36], 0);
  ell(c, x, y + 0.06, z, 0.32, 0.2, 0.28, 2);
  // the grooves, as a few darker ridges across the dome
  flat(c, [0.55, 0.38, 0.2], 0);
  for (let k = 0; k < 3; k++) {
    gl.push();
    gl.translate(x, y + 0.06, z);
    gl.rotate(k * 60 + 10, 0, 1, 0);
    ell(c, 0, 0, 0, 0.325, 0.205, 0.022, 1);
    gl.pop();
  }
}

function seaFan(c: Ctx, x: number, y: number, z: number, t: number) {
  const { gl } = c;
  // a gorgonian: branches that fork again and again, all in one flat plane
  const fork = (d: number, L: number, r: number, k: number) => {
    ell(c, 0, L / 2, 0, r, L / 2, r, 0);
    gl.translate(0, L * 0.92, 0);
    if (d === 0) return;
    for (const s of [-1, 1]) {
      gl.push();
      gl.rotate(s * (18 + ((k + d) % 3) * 6), 0, 0, 1);
      fork(d - 1, L * 0.8, r * 0.8, k * 2 + (s > 0 ? 1 : 0));
      gl.pop();
    }
  };
  gl.push();
  gl.translate(x, y, z);
  gl.rotate(20, 0, 1, 0);
  gl.rotate(3 * Math.sin(t * 0.6), 1, 0, 0);
  flat(c, [0.62, 0.26, 0.6], 0);
  for (const a of [-24, 0, 24]) {
    gl.push();
    gl.rotate(a, 0, 0, 1);
    fork(c.p.lod ? 3 : 2, 0.2, 0.018, a + 30);
    gl.pop();
  }
  gl.pop();
}

function anemone(c: Ctx, x: number, y: number, z: number, t: number) {
  const { gl } = c;
  gl.push();
  gl.translate(x, y, z);
  flat(c, [0.75, 0.3, 0.4], 0);
  ell(c, 0, 0.07, 0, 0.17, 0.1, 0.17, 1);
  flat(c, [0.8, 0.62, 0.45], 0);
  ell(c, 0, 0.15, 0, 0.16, 0.03, 0.16, 1);
  const N = c.p.lod ? 18 : 10;
  for (let k = 0; k < N; k++) {
    gl.push();
    gl.rotate(k * 137.5, 0, 1, 0);
    gl.translate(0.04 + (0.1 * ((k * 7) % 5)) / 4, 0.15, 0);
    gl.rotate(-25 - ((k * 3) % 4) * 8, 0, 0, 1);
    // each tentacle is three segments, each one bending from the last
    for (let j = 0; j < 3; j++) {
      gl.rotate(-8 - 6 * Math.sin(t * 0.8 + k * 0.7 - j * 0.5), 0, 0, 1);
      gl.rotate(5 * Math.sin(t * 0.6 + k), 1, 0, 0);
      flat(c, j === 2 ? [0.92, 0.9, 0.62] : [0.76, 0.8, 0.5], 0);
      ell(c, 0, 0.05, 0, 0.022, 0.06, 0.022, 0);
      gl.translate(0, 0.1, 0);
    }
    gl.pop();
  }
  gl.pop();
}

function giantKelp(
  c: Ctx,
  x: number,
  y: number,
  z: number,
  ph: number,
  t: number
) {
  const { gl } = c;
  const segs = c.p.lod ? 15 : 11,
    L = 0.24;
  gl.push();
  gl.translate(x, y - 0.02, z);
  flat(c, [0.38, 0.3, 0.12], 0);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU;
    ell(c, 0.06 * Math.cos(a), 0.02, 0.06 * Math.sin(a), 0.05, 0.03, 0.05, 0);
  }
  for (let i = 0; i < segs; i++) {
    // the bend of every segment adds to the ones below it
    gl.rotate(
      Math.sin(t * 0.4 + ph * 1.3 + i * 0.25) * 2.5 + (x > 0 ? -0.8 : 0.8),
      0,
      0,
      1
    );
    gl.rotate(Math.sin(t * 0.5 + ph + i * 0.3) * 2.2, 1, 0, 0);
    flat(c, [0.45, 0.38, 0.12], 0);
    ell(c, 0, L / 2, 0, 0.016, L / 2, 0.016, 0);
    if (i > 1 && (c.p.lod || i % 2 === 0)) {
      // a gas float, and a blade growing out of it
      gl.push();
      gl.rotate(i * 137.5, 0, 1, 0);
      gl.translate(0.02, L * 0.7, 0);
      flat(c, [0.64, 0.53, 0.18], 0);
      ell(c, 0.02, 0, 0, 0.03, 0.03, 0.03, 0);
      gl.translate(0.04, 0, 0);
      gl.rotate(-62 + 8 * Math.sin(t * 0.8 + i + ph), 0, 0, 1);
      flat(c, [0.58, 0.47, 0.14], 0);
      ell(c, 0, 0.19, 0, 0.06, 0.19, 0.008, 1);
      gl.pop();
    }
    gl.translate(0, L, 0);
  }
  gl.pop();
}

function urchin(c: Ctx, x: number, y: number, z: number) {
  const { gl, p } = c;
  const cy = y + 0.05;
  flat(c, [0.38, 0.12, 0.42], 0);
  ell(c, x, cy, z, 0.08, 0.065, 0.08, 1);
  const N = p.lod ? 22 : 12;
  for (let k = 0; k < N; k++) {
    // spines spread evenly over the top half, each turned to point straight out
    const dy = 1 - (k / (N - 1)) * 0.95,
      rr = Math.sqrt(1 - dy * dy),
      a = k * 2.4;
    const dx = rr * Math.cos(a),
      dz = rr * Math.sin(a);
    gl.push();
    gl.translate(x, cy, z);
    gl.rotate(Math.atan2(dx, dz) * DEG, 0, 1, 0);
    gl.rotate(Math.asin(-dy) * DEG, 1, 0, 0);
    gl.translate(0, 0, 0.055);
    p.cone(0.009, 0.13, 3);
    gl.pop();
  }
}

function seaStar(c: Ctx, x: number, y: number, z: number, col: RGB) {
  const { gl } = c;
  gl.push();
  gl.translate(x, y + 0.01, z);
  gl.rotate(x * 97, 0, 1, 0);
  flat(c, col, 0);
  ell(c, 0, 0.025, 0, 0.07, 0.03, 0.07, 1);
  for (let k = 0; k < 5; k++) {
    gl.push();
    gl.rotate(k * 72, 0, 1, 0);
    ell(c, 0, 0.02, 0.13, 0.04, 0.022, 0.12, 1);
    gl.pop();
  }
  gl.pop();
}

function brittleStar(c: Ctx, x: number, y: number, z: number, t: number) {
  const { gl } = c;
  gl.push();
  gl.translate(x, y + 0.01, z);
  flat(c, [0.55, 0.48, 0.55], 0);
  ell(c, 0, 0.02, 0, 0.05, 0.02, 0.05, 1);
  for (let k = 0; k < 5; k++) {
    gl.push();
    gl.rotate(k * 72 + x * 50, 0, 1, 0);
    for (let j = 0; j < 4; j++) {
      gl.rotate(18 * Math.sin(t * 0.3 + k + j), 0, 1, 0);
      ell(c, 0, 0.012, 0.05, 0.012, 0.012, 0.055, 0);
      gl.translate(0, 0, 0.1);
    }
    gl.pop();
  }
  gl.pop();
}

function glassSponge(c: Ctx, x: number, y: number, z: number) {
  flat(c, [0.78, 0.82, 0.78], 0.08);
  ell(c, x, y + 0.3, z, 0.07, 0.32, 0.07, 2);
  ell(c, x, y + 0.6, z, 0.08, 0.025, 0.08, 1);
}

function scenery(c: Ctx, sc: Scene) {
  const { world, t } = sc;
  const fy = floorY(world);
  const at = (x: number, z: number) => ground(x, z, fy);
  const v = (x: number, z: number, r: number, h = r) =>
    sc.visible(x, fy + h, z, r);

  if (world.theme === "reef") {
    const S = SCENERY.reef;
    for (const [x, z, r] of S.rocks)
      if (v(x, z, r * 1.5)) rock(c, x, at(x, z), z, r, [0.58, 0.53, 0.47]);
    for (const [x, z] of S.staghorn)
      if (v(x, z, 0.6, 0.5)) staghorn(c, x, at(x, z), z);
    for (const [x, z] of S.brain)
      if (v(x, z, 0.35)) brainCoral(c, x, at(x, z), z);
    for (const [x, z] of S.fan)
      if (v(x, z, 0.5, 0.5)) seaFan(c, x, at(x, z), z, t);
    const [ax, az] = S.anemone;
    if (v(ax, az, 0.45)) anemone(c, ax, at(ax, az), az, t);
  } else if (world.theme === "kelp") {
    const S = SCENERY.kelp;
    for (const [x, z, r] of S.rocks)
      if (v(x, z, r * 1.5)) {
        rock(c, x, at(x, z), z, r, [0.42, 0.4, 0.36]);
        // pink coralline algae crusting the top
        flat(c, [0.8, 0.45, 0.52], 0);
        ell(
          c,
          x - r * 0.2,
          at(x, z) + r * 0.85,
          z,
          r * 0.5,
          r * 0.12,
          r * 0.45,
          0
        );
      }
    for (const [x, z] of S.urchins) if (v(x, z, 0.2)) urchin(c, x, at(x, z), z);
    for (const [x, z, k] of S.stars)
      if (v(x, z, 0.3))
        seaStar(c, x, at(x, z), z, k ? [0.48, 0.2, 0.48] : [0.92, 0.45, 0.12]);
    for (const [x, z, ph] of S.stipes)
      if (v(x, z, 1.2, 1.6)) giantKelp(c, x, at(x, z), z, ph, t);
  } else {
    const S = SCENERY.deep;
    for (const [x, z, r] of S.rocks)
      if (v(x, z, r * 1.5)) rock(c, x, at(x, z), z, r, [0.14, 0.15, 0.18]);
    for (const [x, z] of S.sponges)
      if (v(x, z, 0.4, 0.3)) glassSponge(c, x, at(x, z), z);
    for (const [x, z] of S.brittle)
      if (v(x, z, 0.5)) brittleStar(c, x, at(x, z), z, t);
  }
}

// ---------------------------------------------------------------- the 2021 tank

const ORANGE_2021: RGB = [1, 0.6, 0.2];
const BLUE_2021: RGB = [0.3, 0.6, 1];

const DRAW: Record<Fish["species"], (c: Ctx, f: Fish) => void> = {
  clownfish,
  blueTang,
  yellowTang,
  turtle,
  garibaldi: (c, f) => swimmer(c, GARIBALDI, f),
  rockfish,
  topsmelt,
  lanternfish,
  anglerfish,
  jelly,
};

/** Draw everything that stands on or swims over the floor. */
export function drawScene(sc: Scene): void {
  const { world, look, t, stack: gl, p } = sc;
  const old = look.id === "2021";
  const c: Ctx = { gl, p, g: 0, b: 0 };
  gl.loadIdentity();

  // the 2021 tank had no scenery: one fish model, one shark model, green food
  if (!old) scenery(c, sc);

  p.color(look.food, look.foodGlow, 0);
  for (const o of world.food) {
    if (!sc.visible(o.x, o.y, o.z, 0.1)) continue;
    gl.push();
    gl.translate(o.x, o.y, o.z);
    gl.rotate(o.spin, 0, 1, 0);
    gl.rotate(Math.sin(o.spin * 0.05) * 20, 1, 0, 0);
    gl.scale(FOOD_SCALE, FOOD_SCALE, FOOD_SCALE);
    if (old) {
      gl.translate(0, -FOOD_RADIUS * 1.5, 0);
      foodModel2021(gl, p);
    } else pellet(gl, p);
    gl.pop();
  }

  for (const f of world.fish) {
    if (!sc.visible(f.x, f.y, f.z, SPECIES[f.species].reach)) continue;
    c.g = look.glow * Math.min(1, f.glow + (f.id === sc.highlight ? 0.45 : 0));
    c.b = look.belly;
    gl.push();
    placeBody(gl, f);
    if (f.id === world.watchedId) sc.onWatched(gl.current);
    if (old) {
      // every animal as the 2021 fish, at its own size
      p.color(ORANGE_2021, c.g, 0);
      gl.scale(0.8, 0.8, 0.8);
      fishHead(gl, p);
      gl.push();
      gl.rotate(f.tailAy, 0, 1, 0);
      gl.rotate(f.tailAy * 0.5, 0, 0, 1);
      fishTail(gl, p);
      gl.pop();
    } else DRAW[f.species](c, f);
    gl.pop();
  }

  if (!world.sharkOn) return;
  // countershaded: dark above, pale below
  c.g = 0;
  c.b = Math.min(1, look.belly * 2.2);
  for (const s of world.sharks) {
    if (!sc.visible(s.x, s.y, s.z, 1.4)) continue;
    gl.push();
    placeBody(gl, s);
    if (old) {
      p.color(BLUE_2021, 0, 0);
      gl.push();
      gl.rotate(s.headAy, 0, 1, 0);
      sharkHead(gl, p);
      gl.pop();
      gl.push();
      gl.rotate(s.tailAy, 0, 1, 0);
      gl.rotate(s.tailAy * 0.5, 0, 0, 1);
      sharkTail(gl, p);
      gl.pop();
    } else shark(c, s, s.species === "leopard" ? LEOPARD : BLACKTIP);
    gl.pop();
  }
}
