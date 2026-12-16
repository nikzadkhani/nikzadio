/**
 * The tank's behaviour, with no drawing in it. Rules come from the 2021
 * Vivarium (FishModel, SharkModel: a Gaussian push away from predators, tails
 * that swing between ±15°) plus the changes the feasibility spike measured:
 * fish see food across the tank and swim to it, the shark hunts in bursts and
 * rests after a catch, and new fish swim in so the tank never empties.
 *
 * One call to `step` is one 60 Hz tick. Everything random comes from a seeded
 * generator, so tests can replay a tank exactly.
 */
import { wrapDeg } from "./matrix";

const DEG = 180 / Math.PI;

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
  glow: number;
}

export interface Fish extends Body {
  kind: "fish";
  tone: number;
  vmax: number;
  dead?: boolean;
}

export interface Shark extends Body {
  kind: "shark";
  headAy: number;
  /** sim time (s) when the shark gets hungry again */
  fullUntil: number;
  hungry: boolean;
  hunting: boolean;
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
  fish?: number;
}

export interface World {
  t: number;
  ticks: number;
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
const SEE_FOOD = 6; // fish notice food anywhere in the tank
const EAT_RADIUS = 0.09;
const BITE_RADIUS = 0.3;
const HUNT_AFTER = 20; // s before the first hunt: let people watch the fish first
const REST_AFTER_CATCH = 25; // s: a calm tank, with a hunt now and then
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
    glow: 0,
  };
}

export function addFish(w: World, x: number, y: number, z: number): Fish {
  const f: Fish = {
    ...body(w, x, y, z, 0.16),
    kind: "fish",
    tone: w.stats.spawned % 6,
    vmax: 0.006 + w.rand() * 0.003,
  };
  w.stats.spawned++;
  w.fish.push(f);
  return f;
}

function addShark(w: World): Shark {
  const s: Shark = {
    ...body(w, -1, 0.3, -1, 0.4),
    kind: "shark",
    dx: 0.002,
    dz: 0.001,
    ay: 60,
    wx: 1,
    wy: 0,
    wz: 0,
    turn: 0.04,
    pitchLimit: 65,
    ts: 0.5,
    headAy: 0,
    fullUntil: HUNT_AFTER,
    hungry: false,
    hunting: false,
  };
  w.sharks.push(s);
  return s;
}

export function createWorld(opts: WorldOptions = {}): World {
  const w: World = {
    t: 0,
    ticks: 0,
    box: { ...BOX },
    fish: [],
    sharks: [],
    food: [],
    targetFish: opts.fish ?? 9,
    sharkOn: true,
    calm: false,
    watchedId: -1,
    nextId: 1,
    rand: mulberry32(opts.seed ?? 2021),
    stats: { fed: 0, eaten: 0, caught: 0, spawned: 0 },
  };
  const r = () => w.rand() - 0.5;
  for (let i = 0; i < w.targetFish; i++)
    addFish(w, r() * 3, r() * 2.4, r() * 2.5);
  addShark(w);
  w.watchedId = w.fish[0].id;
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
    f.wx = (f.wx + r() * 0.06) * 0.985;
    f.wy = (f.wy + r() * 0.03) * 0.97;
    f.wz = (f.wz + r() * 0.06) * 0.985;

    let target: Food | null = null;
    let best = SEE_FOOD;
    for (const o of w.food) {
      if (o.eaten) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z);
      if (d < best) {
        best = d;
        target = o;
      }
    }
    let v = f.vmax;
    if (target) {
      v = f.vmax * 2.2;
      const k = 0.04,
        inv = 1 / Math.max(best, 1e-4);
      f.dx += ((target.x - f.x) * inv * v - f.dx) * k;
      f.dy += ((target.y - f.y) * inv * v - f.dy) * k;
      f.dz += ((target.z - f.z) * inv * v - f.dz) * k;
      if (best < EAT_RADIUS) {
        target.eaten = true;
        f.glow = 0.6;
        w.stats.eaten++;
      }
    } else {
      f.dx += f.wx * 0.0004;
      f.dy += f.wy * 0.0003;
      f.dz += f.wz * 0.0004;
    }

    // the 2021 Gaussian push away from a shark, stronger while it hunts
    let scared = 0;
    for (const s of hunters) {
      const dx = f.x - s.x,
        dy = f.y - s.y,
        dz = f.z - s.z;
      const g = Math.exp(-(dx * dx + dy * dy + dz * dz) * (s.hungry ? 3 : 1.5));
      const k = s.hungry ? 0.004 : 0.0012;
      f.dx += dx * g * k;
      f.dy += dy * g * k;
      f.dz += dz * g * k;
      if (s.hungry) scared = Math.max(scared, g);
    }

    // soft glass: steer back in near the walls
    for (const k of ["x", "y", "z"] as const) {
      const lim = b[k] - 0.15;
      const dk = ("d" + k) as "dx" | "dy" | "dz";
      if (f[k] > lim) f[dk] -= 0.0004;
      if (f[k] < -lim) f[dk] += 0.0004;
    }
    const sp = Math.hypot(f.dx, f.dy, f.dz);
    const cap = v * 1.4 + scared * 0.003;
    if (sp > cap) {
      f.dx *= cap / sp;
      f.dy *= cap / sp;
      f.dz *= cap / sp;
    }
    f.x = clamp(f.x + f.dx, -b.x, b.x);
    f.y = clamp(f.y + f.dy, -b.y, b.y);
    f.z = clamp(f.z + f.dz, -b.z, b.z);
    face(f);
    f.glow *= 0.97;

    // FishModel.animationUpdate: the tail swings between ±15°
    const ext = 15;
    f.tailAy += f.ts * (0.6 + sp * 150);
    if (Math.abs(f.tailAy) > ext) {
      f.tailAy = Math.sign(f.tailAy) * ext;
      f.ts = -f.ts;
    }
  }

  for (const s of w.sharks) {
    s.wx += r() * 0.02;
    s.wz += r() * 0.02;
    s.wy = (s.wy + r() * 0.01) * 0.98;
    s.hungry = w.sharkOn && !w.calm && w.t > s.fullUntil;
    let prey: Fish | null = null;
    let pd = 3;
    if (s.hungry) {
      for (const f of w.fish) {
        const d = Math.hypot(f.x - s.x, f.y - s.y, f.z - s.z);
        if (d < pd) {
          pd = d;
          prey = f;
        }
      }
    }
    s.hunting = prey !== null;
    if (prey) {
      const k = 0.1,
        v = pd < 1 ? 0.028 : 0.016; // lunge when close
      s.dx += (((prey.x - s.x) / pd) * v - s.dx) * k;
      s.dy += (((prey.y - s.y) / pd) * v - s.dy) * k;
      s.dz += (((prey.z - s.z) / pd) * v - s.dz) * k;
      s.turn = 0.22;
      if (pd < BITE_RADIUS) {
        prey.dead = true;
        s.fullUntil = w.t + REST_AFTER_CATCH;
        w.stats.caught++;
      }
    } else {
      s.dx += s.wx * 0.00004;
      s.dy += s.wy * 0.00002;
      s.dz += s.wz * 0.00004;
      s.turn = 0.04;
    }
    // soft walls: start turning well before the glass
    for (const k of ["x", "y", "z"] as const) {
      const m = b[k] - 0.5,
        o = s[k];
      const dk = ("d" + k) as "dx" | "dy" | "dz";
      if (o > m) s[dk] -= (o - m) * 0.004;
      if (o < -m) s[dk] += (-m - o) * 0.004;
    }
    const sp = Math.hypot(s.dx, s.dy, s.dz);
    const cap = prey ? 0.028 : 0.0045;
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
  // a new fish swims in from one side
  if (w.fish.length < w.targetFish && w.rand() < SPAWN_CHANCE) {
    const side = w.rand() < 0.5 ? -1 : 1;
    const f = addFish(w, side * (b.x - 0.1), r() * 2, r() * 2);
    f.dx = -side * 0.004;
    f.ay = -side * 90;
    if (w.watchedId < 0 || !w.fish.some((g) => g.id === w.watchedId))
      w.watchedId = f.id;
  }
}
