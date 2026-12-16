/**
 * A fallback for browsers with no WebGL (graphics drivers on a blocklist, a
 * locked-down work laptop, a machine with no GPU). It runs the same models on
 * the same matrix stack, then does by hand what the GPU would: transform every
 * vertex, light each triangle once, sort back to front and fill with Canvas 2D.
 * Flat shading and no caustics, but the same fish, camera, looks and divider.
 */
import { identity, MatrixStack, transformPoint, type Mat4 } from "./matrix";
import {
  fishEyes,
  fishHead,
  fishTail,
  FOOD_RADIUS,
  foodModel2021,
  kelp,
  pellet,
  sharkHead,
  sharkTail,
  type Primitives,
} from "./models";
import type { Look, RGB } from "./looks";
import type { World } from "./sim";
import {
  computeCamera,
  duneHeight,
  floorY,
  FOOD_SCALE,
  KELP,
  pickPlane,
  placeBody,
  type Renderer,
  type RenderView,
} from "./renderer";

interface UnitMesh {
  /** xyz per vertex */
  p: Float32Array;
  /** three vertex indices per triangle */
  t: Uint16Array;
  /** a closed surface, so faces turned away from the camera can be skipped */
  closed: boolean;
}

function unitSphere(sl: number, st: number): UnitMesh {
  const p: number[] = [];
  const t: number[] = [];
  for (let i = 0; i <= st; i++) {
    const v = (i / st) * Math.PI;
    for (let j = 0; j <= sl; j++) {
      const u = (j / sl) * Math.PI * 2;
      p.push(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u));
    }
  }
  for (let i = 0; i < st; i++)
    for (let j = 0; j < sl; j++) {
      const a = i * (sl + 1) + j,
        b = a + sl + 1;
      if (i > 0) t.push(a, a + 1, b);
      if (i < st - 1) t.push(a + 1, b + 1, b);
    }
  return { p: new Float32Array(p), t: new Uint16Array(t), closed: true };
}

function unitCone(sl: number): UnitMesh {
  if (sl <= 2) {
    // glutSolidCone with two slices is one flat triangle
    return {
      p: new Float32Array([-1, 0, 0, 1, 0, 0, 0, 0, 1]),
      t: new Uint16Array([0, 1, 2]),
      closed: false,
    };
  }
  const p: number[] = [0, 0, 1];
  const t: number[] = [];
  for (let j = 0; j < sl; j++) {
    const u = (j / sl) * Math.PI * 2;
    p.push(Math.cos(u), Math.sin(u), 0);
  }
  for (let j = 0; j < sl; j++) t.push(0, 1 + j, 1 + ((j + 1) % sl));
  return { p: new Float32Array(p), t: new Uint16Array(t), closed: false };
}

const MAX_TRIS = 12000;

export function createRenderer2D(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): Renderer {
  const meshes = new Map<string, UnitMesh>();
  const sphere = (sl: number, st: number) => {
    const s = Math.max(5, Math.min(sl, 10)),
      k = Math.max(4, Math.min(st, 7));
    const key = `s${s}x${k}`;
    let m = meshes.get(key);
    if (!m) meshes.set(key, (m = unitSphere(s, k)));
    return m;
  };
  const cone = (sl: number) => {
    const s = sl <= 2 ? 2 : Math.min(sl, 12);
    const key = `c${s}`;
    let m = meshes.get(key);
    if (!m) meshes.set(key, (m = unitCone(s)));
    return m;
  };

  // triangle pool: screen xy for three corners, depth, rgb, alpha
  const TRI = 11;
  const tris = new Float32Array(MAX_TRIS * TRI);
  let order = new Uint32Array(MAX_TRIS);
  let count = 0;
  const wv = new Float32Array(3 * 512);

  const stack = new MatrixStack();
  const cam = {
    view: identity(),
    proj: identity(),
    viewProj: identity(),
    eye: new Float32Array(3),
    tmp: new Float32Array(16),
  };
  let width = 1,
    height = 1;
  let drawCalls = 0;
  let watchedMatrix: Mat4 | null = null;
  let watchedId = -1;
  let regionLo = 0,
    regionHi = 1;

  // per-draw shading state
  let look: Look;
  let col: RGB = [1, 1, 1];
  let glow = 0;
  let belly = 0;
  let alpha = 1;
  let unlit = false;
  const L = new Float32Array(3);

  const emit = (m: UnitMesh, sx: number, sy: number, sz: number) => {
    const M = stack.current;
    const vp = cam.viewProj;
    const e = cam.eye;
    // the whole mesh through the model matrix once
    const n = m.p.length / 3;
    const world = n * 3 <= wv.length ? wv : new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = m.p[i * 3] * sx,
        y = m.p[i * 3 + 1] * sy,
        z = m.p[i * 3 + 2] * sz;
      world[i * 3] = M[0] * x + M[4] * y + M[8] * z + M[12];
      world[i * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
      world[i * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
    }
    for (let k = 0; k < m.t.length && count < MAX_TRIS; k += 3) {
      const a = m.t[k] * 3,
        b = m.t[k + 1] * 3,
        c = m.t[k + 2] * 3;
      const ax = world[a],
        ay = world[a + 1],
        az = world[a + 2];
      const ux = world[b] - ax,
        uy = world[b + 1] - ay,
        uz = world[b + 2] - az;
      const vx = world[c] - ax,
        vy = world[c + 1] - ay,
        vz = world[c + 2] - az;
      let nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-12) continue;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      const cx = (ax + world[b] + world[c]) / 3,
        cy = (ay + world[b + 1] + world[c + 1]) / 3,
        cz = (az + world[b + 2] + world[c + 2]) / 3;
      let Vx = e[0] - cx,
        Vy = e[1] - cy,
        Vz = e[2] - cz;
      const dist = Math.hypot(Vx, Vy, Vz);
      Vx /= dist;
      Vy /= dist;
      Vz /= dist;
      let facing = nx * Vx + ny * Vy + nz * Vz;
      if (m.closed) {
        // skip the far side of a closed surface: outward is away from its centre
        const out = nx * (cx - M[12]) + ny * (cy - M[13]) + nz * (cz - M[14]);
        if ((out >= 0 ? facing : -facing) < 0) continue;
      }
      if (facing < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
        facing = -facing;
      }

      // project
      const o = count * TRI;
      let off = false;
      let xmin = Infinity,
        xmax = -Infinity;
      for (let q = 0; q < 3; q++) {
        const i = q === 0 ? a : q === 1 ? b : c;
        const X = world[i],
          Y = world[i + 1],
          Z = world[i + 2];
        const w = vp[3] * X + vp[7] * Y + vp[11] * Z + vp[15];
        if (w < 0.1) off = true;
        const px =
          ((vp[0] * X + vp[4] * Y + vp[8] * Z + vp[12]) / w + 1) * 0.5 * width;
        const py =
          (1 - (vp[1] * X + vp[5] * Y + vp[9] * Z + vp[13]) / w) * 0.5 * height;
        tris[o + q * 2] = px;
        tris[o + q * 2 + 1] = py;
        if (px < xmin) xmin = px;
        if (px > xmax) xmax = px;
      }
      if (off || xmax < regionLo || xmin > regionHi) continue;
      tris[o + 6] = dist;

      let r: number, g: number, bl: number;
      if (unlit) {
        [r, g, bl] = col;
      } else {
        const bw = belly * Math.max(0, -ny);
        const cr = col[0] + (1 - col[0]) * bw,
          cg = col[1] + (1 - col[1]) * bw,
          cb = col[2] + (1 - col[2]) * bw;
        const d = Math.max(
          (nx * L[0] + ny * L[1] + nz * L[2] + look.wrap) / (1 + look.wrap),
          0
        );
        const h = ny * 0.5 + 0.5;
        const amR =
            look.ambientBottom[0] +
            (look.ambientTop[0] - look.ambientBottom[0]) * h,
          amG =
            look.ambientBottom[1] +
            (look.ambientTop[1] - look.ambientBottom[1]) * h,
          amB =
            look.ambientBottom[2] +
            (look.ambientTop[2] - look.ambientBottom[2]) * h;
        let Hx = L[0] + Vx,
          Hy = L[1] + Vy,
          Hz = L[2] + Vz;
        const hl = Math.hypot(Hx, Hy, Hz) || 1;
        Hx /= hl;
        Hy /= hl;
        Hz /= hl;
        // flat faces catch highlights in blocks, so they get half the shine
        const sp =
          0.5 *
          look.specular *
          Math.pow(Math.max(nx * Hx + ny * Hy + nz * Hz, 0), look.shininess);
        const rim = Math.pow(1 - facing, look.rimPower) * 0.35;
        r =
          cr * (amR + look.light[0] * d) +
          look.light[0] * sp +
          look.rim[0] * rim +
          cr * glow;
        g =
          cg * (amG + look.light[1] * d) +
          look.light[1] * sp +
          look.rim[1] * rim +
          cg * glow;
        bl =
          cb * (amB + look.light[2] * d) +
          look.light[2] * sp +
          look.rim[2] * rim +
          cb * glow;
        const depth = dist;
        const f = Math.min(
          1,
          Math.max(0, (depth - look.fogNear) / (look.fogFar - look.fogNear))
        );
        r += (look.fog[0] - r) * f;
        g += (look.fog[1] - g) * f;
        bl += (look.fog[2] - bl) * f;
      }
      tris[o + 7] = r;
      tris[o + 8] = g;
      tris[o + 9] = bl;
      tris[o + 10] = alpha;
      count++;
    }
  };

  const prim: Primitives = {
    sphere(r, sl, st) {
      emit(sphere(sl, st), r, r, r);
    },
    cone(r, h, sl) {
      emit(cone(sl), r, r, h);
    },
  };

  const toCss = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const rgb = (c: RGB | Float32Array, a = 1) =>
    a >= 1
      ? `rgb(${toCss(c[0])},${toCss(c[1])},${toCss(c[2])})`
      : `rgba(${toCss(c[0])},${toCss(c[1])},${toCss(c[2])},${a.toFixed(3)})`;

  const flush = (sort: boolean) => {
    if (order.length < count) order = new Uint32Array(MAX_TRIS);
    for (let i = 0; i < count; i++) order[i] = i;
    const idx = order.subarray(0, count);
    if (sort) idx.sort((x, y) => tris[y * TRI + 6] - tris[x * TRI + 6]);
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.75;
    for (let k = 0; k < count; k++) {
      const o = idx[k] * TRI;
      const a = tris[o + 10];
      const style =
        a >= 1
          ? `rgb(${toCss(tris[o + 7])},${toCss(tris[o + 8])},${toCss(tris[o + 9])})`
          : `rgba(${toCss(tris[o + 7])},${toCss(tris[o + 8])},${toCss(tris[o + 9])},${a})`;
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.moveTo(tris[o], tris[o + 1]);
      ctx.lineTo(tris[o + 2], tris[o + 3]);
      ctx.lineTo(tris[o + 4], tris[o + 5]);
      ctx.closePath();
      ctx.fill();
      if (a >= 1) {
        // hide the hairline cracks between neighbouring triangles
        ctx.strokeStyle = style;
        ctx.stroke();
      }
    }
    drawCalls += count;
    count = 0;
  };

  const project = (x: number, y: number, z: number) => {
    const [cx, cy, , w] = transformPoint(cam.viewProj, x, y, z);
    return [((cx + 1) / 2) * width, ((1 - cy) / 2) * height, w] as const;
  };
  const visible = (x: number, y: number, z: number, r: number) => {
    const [px, , w] = project(x, y, z);
    if (w <= 0.05) return true;
    const pr = ((r * cam.proj[0]) / w) * (width / 2) * 1.2;
    return px + pr >= regionLo && px - pr <= regionHi;
  };

  // dunes and the checked floor are flat grids drawn before anything above them
  const floor = (world: World) => {
    const b = world.box,
      fy = floorY(world);
    unlit = look.floor === "checker";
    alpha = 1;
    glow = 0;
    belly = 0;
    if (unlit) {
      // Tank.java: black and white checks under GL_DECAL, unlit
      const X = b.x + 0.15,
        Z = b.z + 0.15;
      for (let ix = Math.floor(-X * 2); ix < Math.ceil(X * 2); ix++)
        for (let iz = Math.floor(-Z * 2); iz < Math.ceil(Z * 2); iz++) {
          const x0 = Math.max(-X, ix / 2),
            x1 = Math.min(X, (ix + 1) / 2),
            z0 = Math.max(-Z, iz / 2),
            z1 = Math.min(Z, (iz + 1) / 2);
          const v = (((ix + iz) % 2) + 2) % 2;
          col = [v, v, v];
          stack.push();
          stack.translate((x0 + x1) / 2, fy, (z0 + z1) / 2);
          stack.scale((x1 - x0) / 2, 1, (z1 - z0) / 2);
          emit(QUAD, 1, 1, 1);
          stack.pop();
        }
    } else {
      col = look.sand;
      stack.push();
      stack.translate(0, fy, 0);
      emit(dunes, 1, 1, 1);
      stack.pop();
    }
    unlit = false;
    flush(true);
  };

  const QUAD: UnitMesh = {
    p: new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]),
    t: new Uint16Array([0, 1, 2, 0, 2, 3]),
    closed: false,
  };
  const dunes: UnitMesh = (() => {
    const NX = 18,
      NZ = 12;
    const p: number[] = [];
    const t: number[] = [];
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) {
        const x = -7 + (14 * i) / NX,
          z = -6 + (9.5 * j) / NZ;
        p.push(x, duneHeight(x, z), z);
      }
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const a = j * (NX + 1) + i;
        t.push(a, a + 1, a + NX + 2, a, a + NX + 2, a + NX + 1);
      }
    return { p: new Float32Array(p), t: new Uint16Array(t), closed: false };
  })();

  const tankEdges = (world: World, front: boolean) => {
    if (!look.wireTank) return;
    const b = world.box,
      f = floorY(world);
    const X = b.x + 0.15,
      Y1 = b.y + 0.15,
      Z = b.z + 0.15;
    const c = [
      [-X, f, -Z],
      [X, f, -Z],
      [X, Y1, -Z],
      [-X, Y1, -Z],
      [-X, f, Z],
      [X, f, Z],
      [X, Y1, Z],
      [-X, Y1, Z],
    ];
    const e = [
      0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7,
    ];
    ctx.strokeStyle = rgb(look.wireTank);
    ctx.lineWidth = Math.max(1, width / 900);
    ctx.beginPath();
    for (let k = 0; k < e.length; k += 2) {
      const p = c[e[k]],
        q = c[e[k + 1]];
      const isFront = p[2] > 0 && q[2] > 0;
      if (isFront !== front) continue;
      const [ax, ay] = project(p[0], p[1], p[2]);
      const [bx, by] = project(q[0], q[1], q[2]);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    drawCalls++;
  };

  const background = (x0: number, x1: number) => {
    if (look.skyTop.every((v, i) => v === look.skyBottom[i])) {
      ctx.fillStyle = rgb(look.skyTop);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, rgb(look.skyTop));
      g.addColorStop(1, rgb(look.skyBottom));
      ctx.fillStyle = g;
    }
    ctx.fillRect(x0, 0, x1 - x0, height);
    if (look.vignette > 0) {
      const r = Math.hypot(width, height) / 2;
      const g = ctx.createRadialGradient(
        width / 2,
        height / 2,
        r * 0.35,
        width / 2,
        height / 2,
        r
      );
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${Math.min(0.6, look.vignette * 0.4)})`);
      ctx.fillStyle = g;
      ctx.fillRect(x0, 0, x1 - x0, height);
    }
    drawCalls++;
  };

  const shadows = (world: World) => {
    if (look.shadows <= 0) return;
    const fy = floorY(world);
    const sc = look.sand.map((v) => v * 0.45) as RGB;
    const blob = (x: number, y: number, z: number, r: number) => {
      const hgt = y - fy;
      const gy = fy + duneHeight(x, z) + 0.012;
      const [px, py, w] = project(x, gy, z);
      if (w <= 0.05) return;
      const rr = r * (1 + hgt * 0.25);
      const sx = ((rr * cam.proj[0]) / w) * (width / 2);
      const sy = sx * 0.28;
      const a = look.shadows / (1 + hgt * 0.9);
      const g = ctx.createRadialGradient(px, py, 0, px, py, sx);
      g.addColorStop(0, rgb(sc, a));
      g.addColorStop(1, rgb(sc, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, sx, sy, 0, 0, Math.PI * 2);
      ctx.fill();
      drawCalls++;
    };
    for (const f of world.fish)
      if (visible(f.x, fy, f.z, 0.3)) blob(f.x, f.y, f.z, 0.22);
    if (world.sharkOn)
      for (const s of world.sharks)
        if (visible(s.x, fy, s.z, 1)) blob(s.x, s.y, s.z, 0.75);
  };

  const points = (world: World, t: number) => {
    const b = world.box,
      fy = floorY(world);
    const dot = (
      x: number,
      y: number,
      z: number,
      size: number,
      c: RGB,
      a: number,
      ring: boolean
    ) => {
      const [px, py, w] = project(x, y, z);
      if (w <= 0.1 || px < regionLo - 8 || px > regionHi + 8) return;
      const r = Math.max(0.6, ((size * cam.proj[5]) / w) * (height / 2) * 0.5);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      if (ring) {
        ctx.strokeStyle = rgb(c, a);
        ctx.lineWidth = Math.max(0.75, r * 0.3);
        ctx.stroke();
      } else {
        ctx.fillStyle = rgb(c, a * 0.8);
        ctx.fill();
      }
    };
    if (look.bubbles) {
      const H = b.y * 2 + 0.4;
      for (let i = 0; i < 28; i++) {
        const src = KELP[i % KELP.length];
        const v = 0.25 + ((i * 0.37) % 0.3);
        dot(
          src[0] + Math.sin(t * 1.3 + i) * 0.06 + ((i * 0.13) % 0.2),
          fy + ((t * v + i * 0.71) % H),
          src[1] + 0.2 + ((i * 0.29) % 0.4),
          0.035 + ((i * 7) % 5) * 0.006,
          look.bubbles,
          0.7,
          true
        );
      }
      drawCalls++;
    }
    if (look.motes) {
      for (let i = 0; i < 60; i++) {
        const sx = ((i * 0.618) % 1) * 2 - 1,
          sy = ((i * 0.754) % 1) * 2 - 1,
          sz = ((i * 0.381) % 1) * 2 - 1;
        dot(
          sx * (b.x + 1) + Math.sin(t * 0.11 + i) * 0.3,
          sy * (b.y + 0.3) + Math.sin(t * 0.07 + i * 2.1) * 0.25,
          sz * (b.z + 1.2) + Math.cos(t * 0.09 + i) * 0.3,
          0.018 + (i % 4) * 0.006,
          look.motes,
          look.id === "abyss" ? 0.85 : 0.45,
          false
        );
      }
      drawCalls++;
    }
  };

  const drawLook = (
    world: World,
    lk: Look,
    t: number,
    x0: number,
    x1: number
  ) => {
    look = lk;
    const Ld = lk.id === "2021" ? [1, 1, 1] : [0.35, 1, 0.45];
    const ll = Math.hypot(Ld[0], Ld[1], Ld[2]);
    L[0] = Ld[0] / ll;
    L[1] = Ld[1] / ll;
    L[2] = Ld[2] / ll;
    background(x0, x1);
    tankEdges(world, false);
    floor(world);
    shadows(world);

    stack.loadIdentity();
    alpha = 1;
    belly = 0;
    glow = 0;
    const fy = floorY(world);
    if (lk.kelp) {
      col = lk.kelp;
      for (const [kx, kz, n, ph] of KELP) {
        if (!visible(kx, fy + n * 0.11, kz, n * 0.13)) continue;
        stack.push();
        stack.translate(kx, fy + duneHeight(kx, kz) - 0.02, kz);
        kelp(stack, prim, n, 0.22, (i) => [
          Math.sin(t * 0.7 + ph + i * 0.45) * 3.5,
          Math.sin(t * 0.55 + ph * 1.3 + i * 0.4) * 5 + (kx > 0 ? -2 : 2),
        ]);
        stack.pop();
      }
    }

    col = lk.food;
    glow = lk.foodGlow;
    for (const o of world.food) {
      if (!visible(o.x, o.y, o.z, 0.1)) continue;
      stack.push();
      stack.translate(o.x, o.y, o.z);
      stack.rotate(o.spin, 0, 1, 0);
      stack.scale(FOOD_SCALE, FOOD_SCALE, FOOD_SCALE);
      if (lk.id === "2021") {
        stack.translate(0, -FOOD_RADIUS * 1.5, 0);
        foodModel2021(stack, prim);
      } else pellet(stack, prim);
      stack.pop();
    }

    for (const f of world.fish) {
      if (!visible(f.x, f.y, f.z, 0.3)) continue;
      col = lk.fish[f.tone % lk.fish.length];
      glow = lk.glow * Math.min(1, f.glow + (f.id === watchedId ? 0.45 : 0));
      belly = lk.belly;
      stack.push();
      placeBody(stack, f);
      if (f.id === world.watchedId) {
        watchedMatrix = watchedMatrix ?? new Float32Array(16);
        watchedMatrix.set(stack.current);
      }
      fishHead(stack, prim);
      stack.push();
      stack.rotate(f.tailAy, 0, 1, 0);
      stack.rotate(f.tailAy * 0.5, 0, 0, 1);
      fishTail(stack, prim);
      stack.pop();
      if (lk.eyes) {
        belly = 0;
        col = lk.eyes;
        glow = lk.id === "abyss" ? 0.8 : 0;
        fishEyes(stack, prim);
      }
      stack.pop();
    }
    belly = 0;
    glow = 0;

    if (world.sharkOn) {
      col = lk.shark;
      for (const s of world.sharks) {
        if (!visible(s.x, s.y, s.z, 1.3)) continue;
        stack.push();
        placeBody(stack, s);
        stack.push();
        stack.rotate(s.headAy, 0, 1, 0);
        sharkHead(stack, prim);
        stack.pop();
        stack.push();
        stack.rotate(s.tailAy, 0, 1, 0);
        stack.rotate(s.tailAy * 0.5, 0, 0, 1);
        sharkTail(stack, prim);
        stack.pop();
        stack.pop();
      }
    }
    flush(true);
    tankEdges(world, true);
    points(world, t);
  };

  return {
    get watchedMatrix() {
      return watchedMatrix;
    },
    get drawCalls() {
      return drawCalls;
    },
    resize(w, h) {
      width = Math.max(1, Math.floor(w));
      height = Math.max(1, Math.floor(h));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    },
    render(world, v: RenderView) {
      drawCalls = 0;
      watchedId = v.highlight;
      computeCamera(world, width / height, v.yaw, cam);
      const splitPx = Math.round(Math.min(1, Math.max(0, v.split)) * width);
      const single = v.left === v.right || splitPx <= 0 || splitPx >= width;
      const pass = (lk: Look, x0: number, x1: number) => {
        if (x1 <= x0) return;
        regionLo = x0;
        regionHi = x1;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, 0, x1 - x0, height);
        ctx.clip();
        drawLook(world, lk, v.time, x0, x1);
        ctx.restore();
      };
      if (single) pass(splitPx <= 0 ? v.right : v.left, 0, width);
      else {
        pass(v.left, 0, splitPx);
        pass(v.right, splitPx, width);
      }
    },
    pick(px, py) {
      return pickPlane(cam.viewProj, cam.tmp, width, height, px, py);
    },
    dispose() {
      meshes.clear();
    },
  };
}
