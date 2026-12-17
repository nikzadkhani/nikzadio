/**
 * The tank's behaviour, with no drawing in it. Rules come from the 2021
 * Vivarium (FishModel, SharkModel: a Gaussian push away from predators, tails
 * that swing between ±15°), plus food finding, a shark that hunts in bursts,
 * new fish that swim in, and a way of moving for each species.
 *
 * One call to `step` is one 60 Hz tick. Everything random comes from a seeded
 * generator, so tests can replay a tank exactly.
 */
import { wrapDeg } from "./matrix";

const DEG = 180 / Math.PI;
const TAU = Math.PI * 2;

export type ThemeId = "reef" | "kelp" | "deep";

export type SpeciesId =
  | "clownfish"
  | "blueTang"
  | "yellowTang"
  | "turtle"
  | "garibaldi"
  | "rockfish"
  | "topsmelt"
  | "lanternfish"
  | "anglerfish"
  | "jelly";

export type SharkSpecies = "blacktip" | "leopard";

/**
 * dart: short bursts, then hang (damselfish)
 * cruise: steady swimming with the side fins (tangs)
 * glide: slow, wide strokes (sea turtle)
 * school: match the neighbours' speed and heading (topsmelt, lanternfish)
 * hover: nearly still, head a little up (rockfish)
 * lurk: still until food comes close, then a lunge (anglerfish)
 * pulse: the bell squeezes and the body rises, then sinks (jellyfish)
 */
export type Style =
  | "dart"
  | "cruise"
  | "glide"
  | "school"
  | "hover"
  | "lurk"
  | "pulse";

export interface Species {
  name: string;
  /** how it moves, in a few words */
  note: string;
  /** model scale; the models are about 2 units long */
  s: number;
  vmin: number;
  vmax: number;
  style: Style;
  /** comes for food, and how far away it notices it */
  eats: boolean;
  see: number;
  /** a blacktip will hunt it */
  prey: boolean;
  /** tail swing in degrees; 0 for a body that doesn't bend */
  tail: number;
  /** fin, flipper or bell beats per second at rest */
  beat: number;
  /** the height it keeps to, as a share of the tank: 0 is the sand, 1 the top */
  band: [number, number];
  /** stays within this distance of its home spot, if it has one */
  leash: number;
  turn: number;
  pitchLimit: number;
  /** roughly how far the model reaches from its centre, for culling */
  reach: number;
}

export const SPECIES: Record<SpeciesId, Species> = {
  clownfish: {
    name: "Clownfish",
    note: "They stay close to their anemone and swim in short bursts.",
    s: 0.14,
    vmin: 0.005,
    vmax: 0.0065,
    style: "dart",
    eats: true,
    see: 6,
    prey: true,
    tail: 15,
    beat: 3,
    band: [0.02, 0.35],
    leash: 0.45,
    turn: 0.1,
    pitchLimit: 35,
    reach: 0.2,
  },
  blueTang: {
    name: "Blue tang",
    note: "They row with their side fins and keep their bodies nearly straight.",
    s: 0.17,
    vmin: 0.0055,
    vmax: 0.0075,
    style: "cruise",
    eats: true,
    see: 6,
    prey: true,
    tail: 6,
    beat: 2.4,
    band: [0.25, 0.9],
    leash: 0,
    turn: 0.07,
    pitchLimit: 30,
    reach: 0.25,
  },
  yellowTang: {
    name: "Yellow tang",
    note: "They graze near the coral and turn on the spot.",
    s: 0.16,
    vmin: 0.005,
    vmax: 0.007,
    style: "cruise",
    eats: true,
    see: 6,
    prey: true,
    tail: 6,
    beat: 2.6,
    band: [0.1, 0.6],
    leash: 0,
    turn: 0.09,
    pitchLimit: 30,
    reach: 0.22,
  },
  turtle: {
    name: "Green sea turtle",
    note: "It glides with slow strokes of both front flippers.",
    s: 0.38,
    vmin: 0.003,
    vmax: 0.0038,
    style: "glide",
    eats: true,
    see: 2.5,
    prey: false,
    tail: 0,
    beat: 0.45,
    band: [0.3, 0.85],
    leash: 0,
    turn: 0.025,
    pitchLimit: 22,
    reach: 0.75,
  },
  garibaldi: {
    name: "Garibaldi",
    note: "Each one guards a rock and darts out at anything nearby.",
    s: 0.16,
    vmin: 0.005,
    vmax: 0.007,
    style: "dart",
    eats: true,
    see: 6,
    prey: true,
    tail: 14,
    beat: 2.6,
    band: [0.05, 0.4],
    leash: 0.7,
    turn: 0.1,
    pitchLimit: 35,
    reach: 0.25,
  },
  rockfish: {
    name: "Kelp rockfish",
    note: "They hang still between the kelp with their heads a little up.",
    s: 0.17,
    vmin: 0.0015,
    vmax: 0.0025,
    style: "hover",
    eats: true,
    see: 2,
    prey: true,
    tail: 8,
    beat: 1.2,
    band: [0.2, 0.75],
    leash: 0.4,
    turn: 0.04,
    pitchLimit: 30,
    reach: 0.28,
  },
  topsmelt: {
    name: "Topsmelt",
    note: "They swim as one school near the top.",
    s: 0.1,
    vmin: 0.007,
    vmax: 0.009,
    style: "school",
    eats: true,
    see: 6,
    prey: true,
    tail: 16,
    beat: 4,
    band: [0.5, 0.95],
    leash: 0,
    turn: 0.12,
    pitchLimit: 30,
    reach: 0.15,
  },
  lanternfish: {
    name: "Lanternfish",
    note: "They rise and sink as a loose school, with lights along the belly.",
    s: 0.09,
    vmin: 0.004,
    vmax: 0.006,
    style: "school",
    eats: true,
    see: 3,
    prey: true,
    tail: 14,
    beat: 3,
    band: [0.15, 0.9],
    leash: 0,
    turn: 0.1,
    pitchLimit: 35,
    reach: 0.14,
  },
  anglerfish: {
    name: "Anglerfish",
    note: "It waits with its lure lit, then lunges at food.",
    s: 0.16,
    vmin: 0.0006,
    vmax: 0.001,
    style: "lurk",
    eats: true,
    see: 0.9,
    prey: false,
    tail: 8,
    beat: 0.6,
    band: [0.1, 0.5],
    leash: 0,
    turn: 0.03,
    pitchLimit: 20,
    reach: 0.3,
  },
  jelly: {
    name: "Jellyfish",
    note: "They squeeze their bells to rise, then drift down.",
    s: 0.14,
    vmin: 0,
    vmax: 0,
    style: "pulse",
    eats: false,
    see: 0,
    prey: false,
    tail: 0,
    beat: 0.45,
    band: [0.2, 0.95],
    leash: 0,
    turn: 0,
    pitchLimit: 20,
    reach: 0.5,
  },
};

export interface SharkSpec {
  name: string;
  note: string;
  s: number;
  hunts: boolean;
}

export const SHARKS: Record<SharkSpecies, SharkSpec> = {
  blacktip: {
    name: "Blacktip reef shark",
    note: "It patrols and now and then hunts a small fish.",
    s: 0.42,
    hunts: true,
  },
  leopard: {
    name: "Leopard shark",
    note: "It cruises just over the sand and leaves the fish alone.",
    s: 0.4,
    hunts: false,
  },
};

/** who lives in each theme, and how many of each */
export const THEMES: Record<
  ThemeId,
  { label: string; animals: [SpeciesId, number][]; shark: SharkSpecies | null }
> = {
  reef: {
    label: "Reef",
    animals: [
      ["clownfish", 3],
      ["blueTang", 3],
      ["yellowTang", 3],
      ["turtle", 1],
    ],
    shark: "blacktip",
  },
  kelp: {
    label: "Kelp forest",
    animals: [
      ["garibaldi", 2],
      ["rockfish", 3],
      ["topsmelt", 9],
    ],
    shark: "leopard",
  },
  deep: {
    label: "Deep sea",
    animals: [
      ["lanternfish", 8],
      ["jelly", 4],
      ["anglerfish", 1],
    ],
    shark: null,
  },
};

export const THEME_IDS: ThemeId[] = ["reef", "kelp", "deep"];

/**
 * Where the fixed things stand on the sand, as (x, z) and sometimes a size.
 * The sim keeps homes here and the renderer draws the scenery at the same spots.
 */
export const SCENERY = {
  reef: {
    anemone: [-1.0, -0.45] as const,
    staghorn: [
      [1.25, -1.1],
      [-1.75, -1.15],
    ] as const,
    brain: [
      [0.35, -1.25],
      [1.75, 0.25],
    ] as const,
    fan: [[-0.35, -1.5]] as const,
    rocks: [
      [0.75, -0.55, 0.22],
      [-1.6, 0.55, 0.18],
      [1.85, -0.7, 0.2],
    ] as const,
  },
  kelp: {
    /** x, z, sway phase */
    stipes: [
      [-1.6, -1.2, 0.0],
      [-0.85, -1.45, 1.7],
      [0.1, -1.3, 2.9],
      [1.0, -1.5, 4.1],
      [1.7, -1.0, 5.3],
      [-1.95, -0.25, 3.6],
    ] as const,
    rock: [1.1, -0.45] as const,
    rocks: [
      [1.1, -0.45, 0.3],
      [-0.5, -0.9, 0.2],
      [1.85, 0.4, 0.16],
    ] as const,
    urchins: [
      [-0.35, -0.55],
      [-0.15, -0.35],
      [0.55, 0.35],
      [1.45, -0.15],
      [-1.3, -0.6],
    ] as const,
    /** x, z, colour: 0 ochre orange, 1 ochre purple */
    stars: [
      [-1.2, 0.35, 0],
      [0.85, 0.65, 1],
      [0.15, -0.75, 0],
    ] as const,
  },
  deep: {
    rocks: [
      [-1.25, -1.0, 0.28],
      [1.5, -0.85, 0.24],
      [0.3, -1.45, 0.18],
    ] as const,
    brittle: [
      [-0.5, 0.2],
      [0.85, -0.35],
      [1.6, 0.55],
    ] as const,
    sponges: [
      [-1.65, -1.3],
      [0.45, -1.35],
    ] as const,
  },
};

export interface Body {
  id: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  /** pitch, yaw and roll in degrees; drawn as T · Ry(yaw) · Rx(pitch) · Rz(roll) · S */
  ax: number;
  ay: number;
  az: number;
  s: number;
  /** wander direction */
  wx: number;
  wy: number;
  wz: number;
  turn: number;
  pitchLimit: number;
  /** tail swing (Ry) and the direction it is swinging */
  tailAy: number;
  ts: number;
  /** fin, flipper or bell cycle, in radians */
  phase: number;
  glow: number;
}

export interface Fish extends Body {
  kind: "fish";
  species: SpeciesId;
  vmax: number;
  home: [number, number, number] | null;
  /** ticks left in a burst of speed */
  burst: number;
  dead?: boolean;
}

export interface Shark extends Body {
  kind: "shark";
  species: SharkSpecies;
  headAy: number;
  /** sim time (s) when the shark gets hungry again */
  fullUntil: number;
  hungry: boolean;
  hunting: boolean;
  /** id of the fish it is chasing, or -1 */
  targetId: number;
  /** sim time (s) when the current chase began */
  huntStart: number;
}

export interface Food {
  id: number;
  x: number;
  y: number;
  z: number;
  spin: number;
  /** ticks spent lying on the sand */
  rest: number;
  eaten?: boolean;
}

export interface Box {
  x: number;
  y: number;
  z: number;
}

export interface WorldOptions {
  seed?: number;
  theme?: ThemeId;
}

export interface World {
  t: number;
  ticks: number;
  theme: ThemeId;
  box: Box;
  fish: Fish[];
  sharks: Shark[];
  food: Food[];
  targetFish: number;
  sharkOn: boolean;
  /** calm: the shark only wanders and never hunts */
  calm: boolean;
  watchedId: number;
  nextId: number;
  rand: () => number;
  stats: { fed: number; eaten: number; caught: number; spawned: number };
}

export const BOX: Box = { x: 2.1, y: 1.5, z: 1.6 };
/** most food on screen at once; the oldest goes first */
export const MAX_FOOD = 30;
const FOOD_FALL = 0.0035;
const FOOD_SAND_TICKS = 900; // 15 s on the sand
const EAT_RADIUS = 0.09;
const BITE_RADIUS = 0.3;
const HUNT_AFTER = 6; // s before the first hunt
const REST_AFTER_CATCH = 14; // s of slow cruising after a catch
const REST_AFTER_MISS = 4; // s before it tries again after a fish gets away
const STALK = 1.2; // s of slow, steady approach before the chase
const GIVE_UP = 9; // s of chasing before it lets the fish go
const SPAWN_CHANCE = 1 / 240; // per tick while below the target

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function body(w: World, x: number, y: number, z: number, s: number): Body {
  const r = () => w.rand() - 0.5;
  return {
    id: w.nextId++,
    x,
    y,
    z,
    dx: 0,
    dy: 0,
    dz: 0,
    ax: 0,
    ay: r() * 360,
    az: 0,
    s,
    wx: r(),
    wy: r() * 0.3,
    wz: r(),
    turn: 0.08,
    pitchLimit: 40,
    tailAy: 0,
    ts: 0.9,
    phase: w.rand() * TAU,
    glow: 0,
  };
}

/** height in the tank for a share of it: 0 is the bottom of the swim space, 1 the top */
export function bandY(w: World, share: number): number {
  return -w.box.y + share * 2 * w.box.y;
}

function homeFor(
  w: World,
  species: SpeciesId,
  i: number
): [number, number, number] | null {
  const fy = -w.box.y;
  if (species === "clownfish") {
    const [x, z] = SCENERY.reef.anemone;
    return [x, fy + 0.3, z];
  }
  if (species === "garibaldi") {
    const [x, z] = SCENERY.kelp.rock;
    return [x, fy + 0.45, z + 0.35];
  }
  if (species === "rockfish") {
    const st = SCENERY.kelp.stipes[(i * 2 + 1) % SCENERY.kelp.stipes.length];
    return [st[0] + 0.25, fy + 0.9 + (i % 3) * 0.35, st[1] + 0.35];
  }
  return null;
}

export function addFish(
  w: World,
  x: number,
  y: number,
  z: number,
  species: SpeciesId = THEMES[w.theme].animals[0][0]
): Fish {
  const sp = SPECIES[species];
  const n = w.fish.filter((f) => f.species === species).length;
  const f: Fish = {
    ...body(w, x, y, z, sp.s),
    kind: "fish",
    species,
    vmax: sp.vmin + w.rand() * (sp.vmax - sp.vmin),
    home: homeFor(w, species, n),
    burst: 0,
    turn: sp.turn,
    pitchLimit: sp.pitchLimit,
  };
  w.stats.spawned++;
  w.fish.push(f);
  return f;
}

function addShark(w: World, species: SharkSpecies): Shark {
  const s: Shark = {
    ...body(w, -1, species === "leopard" ? -1.1 : 0.3, -1, SHARKS[species].s),
    kind: "shark",
    species,
    dx: 0.002,
    dz: 0.001,
    ay: 60,
    wx: 1,
    wy: 0,
    wz: 0,
    turn: 0.04,
    pitchLimit: species === "leopard" ? 20 : 65,
    ts: 0.5,
    headAy: 0,
    fullUntil: HUNT_AFTER,
    hungry: false,
    hunting: false,
    targetId: -1,
    huntStart: 0,
  };
  w.sharks.push(s);
  return s;
}

function population(theme: ThemeId): SpeciesId[] {
  return THEMES[theme].animals.flatMap(([id, n]) =>
    Array.from({ length: n }, () => id)
  );
}

export function createWorld(opts: WorldOptions = {}): World {
  const theme = opts.theme ?? "reef";
  const w: World = {
    t: 0,
    ticks: 0,
    theme,
    box: { ...BOX },
    fish: [],
    sharks: [],
    food: [],
    targetFish: 0,
    sharkOn: true,
    calm: false,
    watchedId: -1,
    nextId: 1,
    rand: mulberry32(opts.seed ?? 2021),
    stats: { fed: 0, eaten: 0, caught: 0, spawned: 0 },
  };
  const r = () => w.rand() - 0.5;
  const all = population(theme);
  w.targetFish = all.length;
  for (const id of all) {
    const [lo, hi] = SPECIES[id].band;
    const y = bandY(w, lo + w.rand() * (hi - lo));
    const f = addFish(w, r() * 3, y, r() * 2.5, id);
    if (f.home) {
      f.x = f.home[0] + r() * 0.5;
      f.y = f.home[1] + r() * 0.3;
      f.z = f.home[2] + r() * 0.5;
    }
  }
  const shark = THEMES[theme].shark;
  if (shark) addShark(w, shark);
  // watch a fish whose tail swings, so the matrix panel has something to show
  const first = w.fish.find((f) => SPECIES[f.species].tail > 0) ?? w.fish[0];
  w.watchedId = first ? first.id : -1;
  return w;
}

/** Drop a pinch of food (three pellets) near (x, y) at the front-to-back middle. */
export function feed(w: World, x: number, y: number, z = 0): void {
  const b = w.box;
  const cx = clamp(x, -b.x + 0.2, b.x - 0.2);
  const cy = clamp(y, -b.y + 0.15, b.y);
  const cz = clamp(z, -b.z + 0.2, b.z - 0.2);
  for (let i = 0; i < 3; i++) {
    w.food.push({
      id: w.nextId++,
      x: cx + (w.rand() - 0.5) * 0.15,
      y: cy + (w.rand() - 0.5) * 0.1,
      z: cz + (w.rand() - 0.5) * 0.3,
      spin: w.rand() * 360,
      rest: 0,
    });
  }
  while (w.food.length > MAX_FOOD) w.food.shift();
  w.stats.fed++;
}

export function watchedFish(w: World): Fish | undefined {
  return w.fish.find((f) => f.id === w.watchedId) ?? w.fish[0];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * faceTowardsNewDirection, fixed. 2021 rotated X then Y, so turning around
 * meant rolling belly-up. Drawn as Ry(yaw) · Rx(pitch), the nose (0, 0, 1)
 * points along the heading when yaw = atan2(x, z) and pitch = asin(-y).
 */
export function face(b: Body): void {
  const l = Math.hypot(b.dx, b.dy, b.dz);
  if (l < 1e-6) return;
  const x = b.dx / l,
    y = b.dy / l,
    z = b.dz / l;
  const yaw = Math.atan2(x, z) * DEG;
  const pitch = clamp(
    Math.asin(clamp(-y, -1, 1)) * DEG,
    -b.pitchLimit,
    b.pitchLimit
  );
  b.ay = wrapDeg(b.ay + wrapDeg(yaw - b.ay) * b.turn);
  b.ax += (pitch - b.ax) * b.turn;
}

/** The direction the nose points, from yaw and pitch. */
export function noseOf(b: Body): [number, number, number] {
  const a = b.ax / DEG,
    y = b.ay / DEG;
  return [Math.cos(a) * Math.sin(y), -Math.sin(a), Math.cos(a) * Math.cos(y)];
}

/** How far through a squeeze a jellyfish bell is: 0 at rest, 1 fully shut. */
export function bellSqueeze(phase: number): number {
  const p = ((phase % TAU) + TAU) % TAU;
  return p < TAU * 0.35 ? Math.sin((p / (TAU * 0.35)) * Math.PI) : 0;
}

function stepJelly(w: World, f: Fish, sp: Species) {
  const b = w.box;
  const r = () => w.rand() - 0.5;
  f.phase += (TAU * sp.beat) / 60;
  if (f.phase > TAU * 1000) f.phase -= TAU * 1000;
  const c = bellSqueeze(f.phase);
  // thrust while the bell shuts, a slow sink otherwise, and a faint current
  f.dy += c * 0.00022 - 0.00004;
  f.wx = (f.wx + r() * 0.02) * 0.995;
  f.wz = (f.wz + r() * 0.02) * 0.995;
  f.dx += f.wx * 0.00003;
  f.dz += f.wz * 0.00003;
  const [lo, hi] = sp.band;
  if (f.y < bandY(w, lo)) f.dy += 0.00008;
  if (f.y > bandY(w, hi)) f.dy -= 0.0001;
  for (const k of ["x", "z"] as const) {
    const lim = b[k] - 0.35;
    const dk = ("d" + k) as "dx" | "dz";
    if (f[k] > lim) f[dk] -= 0.00005;
    if (f[k] < -lim) f[dk] += 0.00005;
  }
  f.dx *= 0.985;
  f.dy *= 0.975;
  f.dz *= 0.985;
  f.x = clamp(f.x + f.dx, -b.x, b.x);
  f.y = clamp(f.y + f.dy, -b.y, b.y);
  f.z = clamp(f.z + f.dz, -b.z, b.z);
  // a jellyfish has no nose: it turns slowly and rocks a little
  f.ay = wrapDeg(f.ay + 0.06);
  f.ax = 7 * Math.sin(w.t * 0.4 + f.id);
  f.az = 5 * Math.sin(w.t * 0.31 + f.id * 2);
  f.tailAy = 0;
}

function school(w: World, f: Fish) {
  // match the neighbours, close in on them, but keep a little room
  let n = 0,
    ax = 0,
    ay = 0,
    az = 0,
    cx = 0,
    cy = 0,
    cz = 0;
  for (const g of w.fish) {
    if (g === f || g.species !== f.species) continue;
    const ex = g.x - f.x,
      ey = g.y - f.y,
      ez = g.z - f.z;
    const d = Math.hypot(ex, ey, ez);
    if (d > 1.1) continue;
    n++;
    ax += g.dx;
    ay += g.dy;
    az += g.dz;
    cx += ex;
    cy += ey;
    cz += ez;
    if (d < 0.16 && d > 1e-4) {
      f.dx -= (ex / d) * 0.0005;
      f.dy -= (ey / d) * 0.0005;
      f.dz -= (ez / d) * 0.0005;
    }
  }
  if (!n) return;
  f.dx += (ax / n - f.dx) * 0.05 + (cx / n) * 0.0006;
  f.dy += (ay / n - f.dy) * 0.05 + (cy / n) * 0.0006;
  f.dz += (az / n - f.dz) * 0.05 + (cz / n) * 0.0006;
}

export function step(w: World): void {
  const b = w.box;
  const r = () => w.rand() - 0.5;
  w.ticks++;
  w.t += 1 / 60;

  // food sinks, rocks a little, and dissolves after a while on the sand
  for (const o of w.food) {
    if (o.y > -b.y - 0.02) o.y -= FOOD_FALL;
    else o.rest++;
    o.spin += 1.2;
  }
  if (w.food.some((o) => o.eaten || o.rest >= FOOD_SAND_TICKS)) {
    w.food = w.food.filter((o) => !o.eaten && o.rest < FOOD_SAND_TICKS);
  }

  const hunters = w.sharkOn ? w.sharks : [];
  for (const f of w.fish) {
    const sp = SPECIES[f.species];
    if (sp.style === "pulse") {
      stepJelly(w, f, sp);
      continue;
    }
    f.wx = (f.wx + r() * 0.06) * 0.985;
    f.wy = (f.wy + r() * 0.03) * 0.97;
    f.wz = (f.wz + r() * 0.06) * 0.985;

    let target: Food | null = null;
    let best = sp.see;
    if (sp.eats)
      for (const o of w.food) {
        if (o.eaten) continue;
        const d = Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z);
        if (d < best) {
          best = d;
          target = o;
        }
      }
    const big = sp.style === "glide" || sp.style === "lurk";
    let v = f.vmax;
    if (target) {
      // an anglerfish lunges; a turtle hurries a little; the rest dash
      v =
        sp.style === "lurk"
          ? 0.02
          : sp.style === "glide"
            ? f.vmax * 1.6
            : f.vmax * 2.2;
      const k = sp.style === "lurk" ? 0.2 : 0.04,
        inv = 1 / Math.max(best, 1e-4);
      f.dx += ((target.x - f.x) * inv * v - f.dx) * k;
      f.dy += ((target.y - f.y) * inv * v - f.dy) * k;
      f.dz += ((target.z - f.z) * inv * v - f.dz) * k;
      if (best < EAT_RADIUS + (big ? 0.1 : 0)) {
        target.eaten = true;
        f.glow = 0.6;
        w.stats.eaten++;
      }
    } else {
      const wander =
        sp.style === "hover" || sp.style === "lurk"
          ? 0.25
          : sp.style === "glide"
            ? 0.5
            : 1;
      f.dx += f.wx * 0.0004 * wander;
      f.dy += f.wy * 0.0003 * wander;
      f.dz += f.wz * 0.0004 * wander;

      // keep to its depth
      let [lo, hi] = sp.band;
      if (f.species === "lanternfish") {
        // the nightly climb, sped up: the school's height drifts over a minute and a half
        const mid = 0.5 + 0.3 * Math.sin((w.t * TAU) / 90);
        lo = mid - 0.15;
        hi = mid + 0.15;
      }
      if (f.y < bandY(w, lo)) f.dy += 0.00012;
      if (f.y > bandY(w, hi)) f.dy -= 0.00012;

      // a home spot pulls back once the fish strays past its leash
      if (f.home) {
        const hx = f.home[0] - f.x,
          hy = f.home[1] - f.y,
          hz = f.home[2] - f.z;
        const d = Math.hypot(hx, hy, hz);
        if (d > sp.leash) {
          const k = 0.00025 * Math.min(3, d / sp.leash);
          f.dx += (hx / d) * k;
          f.dy += (hy / d) * k;
          f.dz += (hz / d) * k;
        }
      }

      if (sp.style === "school") school(w, f);
      else if (sp.style === "dart") {
        // a short dash now and then, then a pause
        if (f.burst > 0) f.burst--;
        else if (w.rand() < 1 / 150) {
          f.burst = 25;
          f.dx += f.wx * 0.006;
          f.dz += f.wz * 0.006;
        }
        if (f.burst === 0) {
          f.dx *= 0.985;
          f.dy *= 0.985;
          f.dz *= 0.985;
        } else v = f.vmax * 2;
      } else if (sp.style === "hover" || sp.style === "lurk") {
        f.dx *= 0.97;
        f.dy *= 0.97;
        f.dz *= 0.97;
      }
    }

    // the 2021 Gaussian push away from a shark, stronger while it hunts,
    // and strongest for the fish it is after
    let scared = 0;
    for (const s of hunters) {
      const dx = f.x - s.x,
        dy = f.y - s.y,
        dz = f.z - s.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const chased = s.hunting && s.targetId === f.id;
      const g = Math.exp(-d2 * (chased ? 0.8 : s.hunting ? 2 : 1.5));
      const k = chased ? 0.009 : s.hunting ? 0.004 : 0.0012;
      f.dx += dx * g * k;
      f.dy += dy * g * k;
      f.dz += dz * g * k;
      if (s.hunting) scared = Math.max(scared, chased ? g * 2 : g);
    }

    // soft glass: steer back in near the walls
    const margin = 0.15 + sp.reach * 0.5;
    for (const k of ["x", "y", "z"] as const) {
      const lim = b[k] - margin;
      const dk = ("d" + k) as "dx" | "dy" | "dz";
      if (f[k] > lim) f[dk] -= 0.0004;
      if (f[k] < -lim) f[dk] += 0.0004;
    }
    const sp2 = Math.hypot(f.dx, f.dy, f.dz);
    const cap = v * 1.4 + scared * 0.0035;
    if (sp2 > cap) {
      f.dx *= cap / sp2;
      f.dy *= cap / sp2;
      f.dz *= cap / sp2;
    }
    f.x = clamp(f.x + f.dx, -b.x, b.x);
    f.y = clamp(f.y + f.dy, -b.y, b.y);
    f.z = clamp(f.z + f.dz, -b.z, b.z);
    face(f);
    if (sp.style === "hover" && !target) f.ax += (-12 - f.ax) * 0.02; // rockfish rest head-up
    f.ax = clamp(f.ax, -f.pitchLimit, f.pitchLimit);
    f.glow *= 0.97;

    // FishModel.animationUpdate: the tail swings between ±ext degrees
    const speed = Math.hypot(f.dx, f.dy, f.dz);
    if (sp.tail > 0) {
      f.tailAy += f.ts * (0.6 + speed * 150) * (sp.tail / 15);
      if (Math.abs(f.tailAy) > sp.tail) {
        f.tailAy = Math.sign(f.tailAy) * sp.tail;
        f.ts = -f.ts;
      }
    } else f.tailAy = 0;
    f.phase += (TAU * sp.beat * (0.7 + speed * 60)) / 60;
    if (f.phase > TAU * 1000) f.phase -= TAU * 1000;
  }

  for (const s of w.sharks) {
    const spec = SHARKS[s.species];
    s.wx += r() * 0.02;
    s.wz += r() * 0.02;
    s.wy = (s.wy + r() * 0.01) * 0.98;
    s.hungry = spec.hunts && w.sharkOn && !w.calm && w.t > s.fullUntil;
    let prey: Fish | null = null;
    if (s.hungry) {
      prey = w.fish.find((f) => f.id === s.targetId && !f.dead) ?? null;
      if (!prey) {
        // pick the nearest fish it eats and stay on it
        let best = Infinity;
        for (const f of w.fish) {
          if (f.dead || !SPECIES[f.species].prey) continue;
          const d = Math.hypot(f.x - s.x, f.y - s.y, f.z - s.z);
          if (d < best) {
            best = d;
            prey = f;
          }
        }
        if (prey) {
          s.targetId = prey.id;
          s.huntStart = w.t;
        }
      }
      if (prey && w.t - s.huntStart > GIVE_UP) {
        prey = null;
        s.fullUntil = w.t + REST_AFTER_MISS;
      }
    }
    if (!prey) s.targetId = -1;
    s.hunting = prey !== null;
    let cruise = 0.0045;
    if (prey) {
      // aim a little ahead of where the fish is going
      const lead = 12;
      const tx = prey.x + prey.dx * lead - s.x,
        ty = prey.y + prey.dy * lead - s.y,
        tz = prey.z + prey.dz * lead - s.z;
      const tl = Math.hypot(tx, ty, tz) || 1;
      const pd = Math.hypot(prey.x - s.x, prey.y - s.y, prey.z - s.z);
      // slow, steady stalk, then the chase, then a lunge when close
      const stalking = w.t - s.huntStart < STALK;
      let v = stalking ? 0.009 : pd < 0.9 ? 0.024 : 0.017;
      // ease off while turning hard, so it closes in rather than circling
      const [nx, ny, nz] = noseOf(s);
      const align = (nx * tx + ny * ty + nz * tz) / tl;
      v *= 0.3 + 0.7 * Math.max(0, align);
      cruise = v;
      const k = 0.1;
      s.dx += ((tx / tl) * v - s.dx) * k;
      s.dy += ((ty / tl) * v - s.dy) * k;
      s.dz += ((tz / tl) * v - s.dz) * k;
      s.turn = pd < 0.9 ? 0.35 : 0.2;
      if (pd < BITE_RADIUS) {
        prey.dead = true;
        s.fullUntil = w.t + REST_AFTER_CATCH;
        s.targetId = -1;
        w.stats.caught++;
      }
    } else {
      s.dx += s.wx * 0.00004;
      s.dy += s.wy * 0.00002;
      s.dz += s.wz * 0.00004;
      s.turn = 0.04;
    }
    // a leopard shark keeps low, just over the sand
    if (s.species === "leopard") s.dy += (-b.y + 0.3 - s.y) * 0.0004;
    // soft walls: start turning well before the glass
    for (const k of ["x", "y", "z"] as const) {
      const m = b[k] - 0.5,
        o = s[k];
      const dk = ("d" + k) as "dx" | "dy" | "dz";
      if (o > m) s[dk] -= (o - m) * 0.004;
      if (o < -m) s[dk] += (-m - o) * 0.004;
    }
    const sp = Math.hypot(s.dx, s.dy, s.dz);
    const cap = prey
      ? Math.max(cruise, 0.003)
      : s.species === "leopard"
        ? 0.004
        : 0.0045;
    if (sp > cap) {
      s.dx *= cap / sp;
      s.dy *= cap / sp;
      s.dz *= cap / sp;
    }
    face(s);
    // the shark swims where its nose points, so it never slides sideways
    const sp2 = Math.hypot(s.dx, s.dy, s.dz);
    const [nx, ny, nz] = noseOf(s);
    s.dx = nx * sp2;
    s.dy = ny * sp2;
    s.dz = nz * sp2;
    s.x = clamp(s.x + s.dx, -b.x - 0.2, b.x + 0.2);
    s.y = clamp(s.y + s.dy, -b.y - 0.2, b.y + 0.2);
    s.z = clamp(s.z + s.dz, -b.z - 0.2, b.z + 0.2);

    const ext = 10,
      wag = prey ? 2.2 : 1;
    s.tailAy -= s.ts * 0.5 * wag;
    s.headAy += s.ts * 0.7 * wag;
    if (Math.abs(s.tailAy) > ext || Math.abs(s.headAy) > ext) s.ts = -s.ts;
  }

  if (w.fish.some((f) => f.dead)) {
    w.fish = w.fish.filter((f) => !f.dead);
    if (!w.fish.some((f) => f.id === w.watchedId) && w.fish.length)
      w.watchedId = w.fish[0].id;
  }
  // a fish of a missing species swims in from one side
  if (w.fish.length < w.targetFish && w.rand() < SPAWN_CHANCE) {
    const missing = THEMES[w.theme].animals.find(
      ([id, n]) => w.fish.filter((f) => f.species === id).length < n
    );
    const species = missing?.[0] ?? THEMES[w.theme].animals[0][0];
    const sp = SPECIES[species];
    const side = w.rand() < 0.5 ? -1 : 1;
    const y = bandY(w, (sp.band[0] + sp.band[1]) / 2);
    const f = addFish(w, side * (b.x - 0.1), y, r() * 2, species);
    f.dx = -side * 0.004;
    f.ay = -side * 90;
    if (w.watchedId < 0 || !w.fish.some((g) => g.id === w.watchedId))
      w.watchedId = f.id;
  }
}
