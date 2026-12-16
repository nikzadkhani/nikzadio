/**
 * Plain WebGL 1 renderer. It draws one world with one or two looks: in
 * compare mode the left part of the canvas uses one look and the right part
 * another, through the scissor box, with one camera, so the fish line up
 * across the divider.
 */
import {
  type Mat4,
  MatrixStack,
  identity,
  invert,
  multiply,
  normalMatrix,
  perspective,
  rotation,
  transformPoint,
  translation,
} from "./matrix";
import {
  type Primitives,
  FOOD_RADIUS,
  fishEyes,
  fishHead,
  fishTail,
  foodModel2021,
  kelp,
  pellet,
  sharkHead,
  sharkTail,
} from "./models";
import type { Look, RGB } from "./looks";
import type { Body, World } from "./sim";

export const FOV = 40;
const FISH_RADIUS = 0.3; // fish scale 0.16 x body length ~1.8
const SHARK_RADIUS = 1.3;
export const FOOD_SCALE = 0.12;

export function floorY(world: World): number {
  return -world.box.y - 0.12;
}

/** gentle sand dunes; flatter in the middle of the tank */
export function duneHeight(x: number, z: number): number {
  const edge = Math.min(1, (x * x) / 9 + (z * z) / 6);
  return (
    (0.035 + 0.05 * edge) * Math.sin(x * 1.3 + z * 0.4) +
    0.03 * Math.sin(z * 2.1 - x * 0.7) +
    0.015 * Math.sin(x * 3.7 + z * 2.9)
  );
}

export interface RenderView {
  /** looks for the left and right side; equal for a single view */
  left: Look;
  right: Look;
  /** where the divider sits, 0..1 of the canvas width */
  split: number;
  time: number;
  /** degrees of camera yaw from pointer parallax */
  yaw: number;
  /** id of a fish to light up, or -1 */
  highlight: number;
}

export interface Renderer {
  resize(width: number, height: number): void;
  render(world: World, view: RenderView): void;
  /** world point on the plane z = 0 under a canvas pixel, or null */
  pick(px: number, py: number): [number, number] | null;
  /** the model matrix the watched fish was last drawn with */
  watchedMatrix: Mat4 | null;
  /** draw calls in the last frame */
  drawCalls: number;
  dispose(): void;
}

type GL = WebGLRenderingContext;

interface Mesh {
  buffers: WebGLBuffer[];
  count: number;
  mode: number;
}

function compile(gl: GL, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error("shader: " + log);
  }
  return s;
}

function program(gl: GL, vs: string, fs: string) {
  const p = gl.createProgram()!;
  const v = compile(gl, gl.VERTEX_SHADER, vs);
  const f = compile(gl, gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error("link: " + gl.getProgramInfoLog(p));
  }
  const u: Record<string, WebGLUniformLocation | null> = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) ?? 0;
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    if (info)
      u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, info.name);
  }
  return {
    p,
    u: (name: string) => u[name] ?? null,
    a: (name: string) => gl.getAttribLocation(p, name),
  };
}

const MESH_VS = `
attribute vec3 aP;
attribute vec3 aN;
uniform mat4 uModel, uView, uProj;
uniform mat3 uNormal;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUV;
varying float vDepth;
void main() {
  vec4 w = uModel * vec4(aP, 1.0);
  vW = w.xyz;
  vN = uNormal * aN;
  vUV = aP.xz;
  vec4 e = uView * w;
  vDepth = -e.z;
  gl_Position = uProj * e;
}`;

const MESH_FS = `
precision mediump float;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUV;
varying float vDepth;
uniform vec3 uCol, uLightDir, uLight, uAmbTop, uAmbBot, uRim, uFog, uEye;
uniform float uSpec, uShin, uRimPow, uCaus, uWrap, uFogNear, uFogFar, uT, uGlow, uBelly, uAlpha;
uniform int uMode; // 0 lit, 1 checked floor (GL_DECAL: no lighting), 2 soft shadow blob
float caustic(vec2 p, float t) {
  float a = sin(p.x * 3.1 + t * 0.7) * sin(p.y * 2.7 - t * 0.5);
  float b = sin((p.x + p.y) * 2.3 - t * 0.9) * sin((p.x - p.y) * 1.7 + t * 0.6);
  float c = a + b * 0.7;
  return c * c;
}
void main() {
  if (uMode == 1) {
    float s = mod(floor(vW.x * 2.0) + floor(vW.z * 2.0), 2.0);
    gl_FragColor = vec4(vec3(s), 1.0);
    return;
  }
  if (uMode == 2) {
    float a = (1.0 - smoothstep(0.15, 1.0, length(vUV))) * uAlpha;
    gl_FragColor = vec4(uCol, a);
    return;
  }
  vec3 V = normalize(uEye - vW);
  vec3 N = normalize(vN);
  if (dot(N, V) < 0.0) N = -N; // two-sided, so the flat fins light from both faces
  vec3 col = mix(uCol, vec3(1.0), uBelly * clamp(-N.y, 0.0, 1.0));
  float d = max((dot(N, uLightDir) + uWrap) / (1.0 + uWrap), 0.0);
  vec3 amb = mix(uAmbBot, uAmbTop, N.y * 0.5 + 0.5);
  float c = uCaus * caustic(vW.xz, uT) * max(N.y, 0.0);
  vec3 H = normalize(uLightDir + V);
  float sp = uSpec * pow(max(dot(N, H), 0.0), uShin);
  float rim = pow(1.0 - max(dot(N, V), 0.0), uRimPow);
  vec3 o = col * (amb + uLight * d * (1.0 + c)) + uLight * sp + uRim * rim * 0.35 + col * uGlow;
  float f = clamp((vDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  gl_FragColor = vec4(mix(o, uFog, f), uAlpha);
}`;

const BG_VS = `
attribute vec2 aP;
void main() { gl_Position = vec4(aP, 0.999, 1.0); }`;

const BG_FS = `
precision mediump float;
uniform vec2 uRes;
uniform vec3 uTop, uBot;
uniform float uRays, uVig, uT;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 c = mix(uBot, uTop, smoothstep(0.0, 1.0, uv.y));
  if (uRays > 0.0) {
    float x = uv.x + (1.0 - uv.y) * 0.35;
    float r = max(sin(x * 13.0 + uT * 0.21), 0.0) * max(sin(x * 7.3 - uT * 0.13 + 1.3), 0.0);
    c += vec3(0.8, 1.0, 1.0) * pow(r, 3.0) * uRays * uv.y * uv.y;
  }
  vec2 d = uv - 0.5;
  c *= 1.0 - uVig * dot(d, d) * 1.6;
  gl_FragColor = vec4(c, 1.0);
}`;

const LINE_VS = `
attribute vec3 aP;
uniform mat4 uView, uProj;
void main() { gl_Position = uProj * uView * vec4(aP, 1.0); }`;

const LINE_FS = `
precision mediump float;
uniform vec3 uCol;
void main() { gl_FragColor = vec4(uCol, 1.0); }`;

const POINT_VS = `
attribute vec4 aP; // xyz and size
uniform mat4 uView, uProj;
uniform float uScale;
void main() {
  vec4 e = uView * vec4(aP.xyz, 1.0);
  gl_Position = uProj * e;
  gl_PointSize = max(1.0, aP.w * uScale / max(-e.z, 0.1));
}`;

const POINT_FS = `
precision mediump float;
uniform vec3 uCol;
uniform float uAlpha, uRing;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float a = 1.0 - smoothstep(0.6, 1.0, r);
  a = mix(a, a * (0.35 + 0.65 * smoothstep(0.4, 0.9, r)), uRing); // bubbles are brighter at the rim
  gl_FragColor = vec4(uCol, a * uAlpha);
}`;

/** where the kelp blades stand: x, z, segments, phase */
export const KELP = [
  [-1.7, -1.2, 9, 0.0],
  [-1.25, -1.45, 7, 1.7],
  [-0.4, -1.5, 8, 2.9],
  [0.9, -1.35, 9, 4.1],
  [1.55, -1.1, 7, 5.3],
  [1.9, -0.4, 6, 0.8],
  [-2.0, -0.2, 6, 3.6],
  [0.25, -1.7, 10, 6.2],
];

export interface CameraOut {
  view: Mat4;
  proj: Mat4;
  viewProj: Mat4;
  eye: Float32Array;
  tmp: Mat4;
}

/** the camera both renderers share: back far enough that the tank fits the canvas */
export function computeCamera(
  world: World,
  aspect: number,
  yaw: number,
  o: CameraOut
): void {
  const b = world.box;
  const half = Math.tan((FOV * Math.PI) / 360);
  const need = aspect < 1.25 ? (b.x + 0.35) / aspect : b.y + 0.55;
  const camZ = Math.max(6, need / half + b.z);
  // view = T(0, -0.15, -camZ) · Rx(7°) · Ry(yaw): the camera looks a little down into the tank
  translation(0, -0.15, -camZ, o.view);
  multiply(o.view, rotation(7, 1, 0, 0, o.tmp), o.view);
  multiply(o.view, rotation(yaw, 0, 1, 0, o.tmp), o.view);
  perspective(FOV, aspect, 0.1, 40, o.proj);
  multiply(o.proj, o.view, o.viewProj);
  const inv = invert(o.view, o.tmp);
  if (inv) {
    o.eye[0] = inv[12];
    o.eye[1] = inv[13];
    o.eye[2] = inv[14];
  }
}

/** Component.draw from 2021: translate, rotate, scale */
export function placeBody(stack: MatrixStack, b: Body): void {
  stack.translate(b.x, b.y, b.z);
  stack.rotate(b.ay, 0, 1, 0); // fix: yaw first, then pitch (2021 did X then Y and rolled belly-up)
  stack.rotate(b.ax, 1, 0, 0);
  stack.rotate(b.az, 0, 0, 1);
  stack.scale(b.s, b.s, b.s);
}

/** unproject a canvas pixel onto the plane z = 0 */
export function pickPlane(
  viewProj: Mat4,
  tmp: Mat4,
  width: number,
  height: number,
  px: number,
  py: number
): [number, number] | null {
  const inv = invert(viewProj, tmp);
  if (!inv) return null;
  const nx = (px / width) * 2 - 1,
    ny = 1 - (py / height) * 2;
  const a = transformPoint(inv, nx, ny, -1),
    b = transformPoint(inv, nx, ny, 1);
  const dz = b[2] - a[2];
  if (Math.abs(dz) < 1e-6) return null;
  const s = -a[2] / dz;
  return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
}

export function createRenderer(canvas: HTMLCanvasElement, gl: GL): Renderer {
  const meshP = program(gl, MESH_VS, MESH_FS);
  const bgP = program(gl, BG_VS, BG_FS);
  const lineP = program(gl, LINE_VS, LINE_FS);
  const pointP = program(gl, POINT_VS, POINT_FS);
  const allBuffers: WebGLBuffer[] = [];

  const buffer = (
    target: number,
    data: BufferSource,
    usage: number = gl.STATIC_DRAW
  ) => {
    const b = gl.createBuffer()!;
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, usage);
    allBuffers.push(b);
    return b;
  };

  const mesh = (pos: number[], nor: number[], idx: number[]): Mesh => ({
    buffers: [
      buffer(gl.ARRAY_BUFFER, new Float32Array(pos)),
      buffer(gl.ARRAY_BUFFER, new Float32Array(nor)),
      buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx)),
    ],
    count: idx.length,
    mode: gl.TRIANGLES,
  });

  // glutSolidSphere on the unit sphere; the radius goes in the matrix
  const cache = new Map<string, Mesh>();
  const sphereMesh = (sl: number, st: number): Mesh => {
    sl = Math.max(6, Math.min(sl, 24));
    st = Math.max(4, Math.min(st, 16));
    const key = `s${sl}_${st}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const p: number[] = [],
      i: number[] = [];
    for (let a = 0; a <= st; a++) {
      const th = (a * Math.PI) / st;
      for (let b = 0; b <= sl; b++) {
        const ph = (b * 2 * Math.PI) / sl;
        p.push(
          Math.sin(th) * Math.cos(ph),
          Math.sin(th) * Math.sin(ph),
          Math.cos(th)
        );
      }
    }
    for (let a = 0; a < st; a++)
      for (let b = 0; b < sl; b++) {
        const q = a * (sl + 1) + b;
        i.push(q, q + sl + 1, q + 1, q + 1, q + sl + 1, q + sl + 2);
      }
    const m = mesh(p, p, i);
    cache.set(key, m);
    return m;
  };

  // glutSolidCone: base circle at z = 0, tip at z = 1. A two-slice cone is a flat triangle (a fin).
  const coneMesh = (sl: number): Mesh => {
    sl = Math.max(2, Math.min(sl, 24));
    const key = `c${sl}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const p: number[] = [],
      n: number[] = [],
      i: number[] = [];
    for (let b = 0; b < sl; b++) {
      const a0 = (b * 2 * Math.PI) / sl,
        a1 = ((b + 1) * 2 * Math.PI) / sl;
      const v = p.length / 3;
      // side: smooth normals at the base corners, averaged at the tip
      const n0 = [Math.cos(a0), Math.sin(a0), 0.7],
        n1 = [Math.cos(a1), Math.sin(a1), 0.7];
      const am = (a0 + a1) / 2,
        nm = [Math.cos(am), Math.sin(am), 0.7];
      if (sl === 2) {
        // a flat fin: one triangle, normal across it
        p.push(
          Math.cos(a0),
          Math.sin(a0),
          0,
          Math.cos(a1),
          Math.sin(a1),
          0,
          0,
          0,
          1
        );
        const fx = -Math.sin(am),
          fy = Math.cos(am);
        n.push(fx, fy, 0, fx, fy, 0, fx, fy, 0);
        if (b === 0) i.push(v, v + 1, v + 2);
        continue;
      }
      p.push(
        Math.cos(a0),
        Math.sin(a0),
        0,
        Math.cos(a1),
        Math.sin(a1),
        0,
        0,
        0,
        1,
        Math.cos(a0),
        Math.sin(a0),
        0,
        Math.cos(a1),
        Math.sin(a1),
        0,
        0,
        0,
        0
      );
      n.push(...n0, ...n1, ...nm, 0, 0, -1, 0, 0, -1, 0, 0, -1);
      i.push(v, v + 1, v + 2, v + 4, v + 3, v + 5);
    }
    const m = mesh(p, n, i);
    cache.set(key, m);
    return m;
  };

  const quad = mesh(
    [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1],
    [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    [0, 1, 2, 0, 2, 3]
  );

  const dunes = (() => {
    const NX = 48,
      NZ = 32,
      X0 = -7,
      X1 = 7,
      Z0 = -6,
      Z1 = 3.5;
    const p: number[] = [],
      n: number[] = [],
      i: number[] = [];
    for (let a = 0; a <= NZ; a++)
      for (let b = 0; b <= NX; b++) {
        const x = X0 + ((X1 - X0) * b) / NX,
          z = Z0 + ((Z1 - Z0) * a) / NZ;
        const h = duneHeight(x, z),
          e = 0.01;
        p.push(x, h, z);
        const hx = (duneHeight(x + e, z) - duneHeight(x - e, z)) / (2 * e);
        const hz = (duneHeight(x, z + e) - duneHeight(x, z - e)) / (2 * e);
        const l = Math.hypot(hx, 1, hz);
        n.push(-hx / l, 1 / l, -hz / l);
      }
    for (let a = 0; a < NZ; a++)
      for (let b = 0; b < NX; b++) {
        const q = a * (NX + 1) + b;
        i.push(q, q + NX + 1, q + 1, q + 1, q + NX + 1, q + NX + 2);
      }
    return mesh(p, n, i);
  })();

  const bgTri = buffer(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3])
  );
  let tankLines: { buf: WebGLBuffer; count: number; key: string } | null = null;
  const POINTS = 96;
  const pointData = new Float32Array(POINTS * 4);
  const pointBuf = buffer(gl.ARRAY_BUFFER, pointData, gl.DYNAMIC_DRAW);

  // ---------- state ----------
  const stack = new MatrixStack();
  const view = identity();
  const proj = identity();
  const viewProj = identity();
  const tmp = new Float32Array(16);
  const nrm = new Float32Array(9);
  const eye = new Float32Array(3);
  let width = 1,
    height = 1,
    aspect = 1;
  let drawCalls = 0;
  let watchedMatrix: Mat4 | null = null;
  let watchedId = -1;
  let currentLook: Look | null = null;
  let regionLo = 0,
    regionHi = 1; // current scissor box in pixels, for culling

  const bindMesh = (m: Mesh) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[0]);
    gl.vertexAttribPointer(aMeshP, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[1]);
    gl.vertexAttribPointer(aMeshN, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.buffers[2]);
  };
  const aMeshP = meshP.a("aP"),
    aMeshN = meshP.a("aN");

  const drawMesh = (m: Mesh) => {
    gl.uniformMatrix4fv(meshP.u("uModel"), false, stack.current);
    gl.uniformMatrix3fv(
      meshP.u("uNormal"),
      false,
      normalMatrix(stack.current, nrm)
    );
    bindMesh(m);
    gl.drawElements(m.mode, m.count, gl.UNSIGNED_SHORT, 0);
    drawCalls++;
  };

  const prim: Primitives = {
    sphere(r, sl, st) {
      stack.push();
      stack.scale(r, r, r);
      drawMesh(sphereMesh(sl, st));
      stack.pop();
    },
    cone(r, h, sl) {
      stack.push();
      stack.scale(r, r, h);
      drawMesh(coneMesh(sl));
      stack.pop();
    },
  };

  const setColor = (c: RGB, glow = 0) => {
    gl.uniform3f(meshP.u("uCol"), c[0], c[1], c[2]);
    gl.uniform1f(meshP.u("uGlow"), glow);
  };

  /** horizontal pixel span of a sphere of radius r at (x, y, z), for culling one side of the split */
  const spanX = (
    x: number,
    y: number,
    z: number,
    r: number
  ): [number, number] => {
    const [cx, , , w] = transformPoint(viewProj, x, y, z);
    if (w <= 0.05) return [-Infinity, Infinity];
    const px = ((cx + 1) / 2) * width;
    const pr = ((r * proj[0]) / w) * (width / 2) * 1.2;
    return [px - pr, px + pr];
  };
  const visible = (x: number, y: number, z: number, r: number) => {
    const [a, b] = spanX(x, y, z, r);
    return b >= regionLo && a <= regionHi;
  };

  /** Component.draw from 2021: translate, rotate, scale, then the displayable and children */

  const ensureTankLines = (world: World) => {
    const b = world.box,
      f = floorY(world);
    const key = `${b.x},${b.y},${b.z}`;
    if (tankLines?.key === key) return tankLines;
    const X = b.x + 0.15,
      Y0 = f,
      Y1 = b.y + 0.15,
      Z = b.z + 0.15;
    const c = [
      [-X, Y0, -Z],
      [X, Y0, -Z],
      [X, Y1, -Z],
      [-X, Y1, -Z],
      [-X, Y0, Z],
      [X, Y0, Z],
      [X, Y1, Z],
      [-X, Y1, Z],
    ];
    const e = [
      0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7,
    ];
    const data = new Float32Array(e.flatMap((k) => c[k]));
    if (tankLines) gl.deleteBuffer(tankLines.buf);
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    tankLines = { buf, count: e.length, key };
    return tankLines;
  };

  const drawLook = (world: World, look: Look, t: number) => {
    currentLook = look;
    const b = world.box;
    const fy = floorY(world);

    // background
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(bgP.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, bgTri);
    const aBg = bgP.a("aP");
    gl.enableVertexAttribArray(aBg);
    gl.vertexAttribPointer(aBg, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(bgP.u("uRes"), width, height);
    gl.uniform3fv(bgP.u("uTop"), look.skyTop);
    gl.uniform3fv(bgP.u("uBot"), look.skyBottom);
    gl.uniform1f(bgP.u("uRays"), look.rays);
    gl.uniform1f(bgP.u("uVig"), look.vignette);
    gl.uniform1f(bgP.u("uT"), t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(aBg);
    drawCalls++;
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);

    // meshes
    gl.useProgram(meshP.p);
    gl.enableVertexAttribArray(aMeshP);
    gl.enableVertexAttribArray(aMeshN);
    gl.uniformMatrix4fv(meshP.u("uView"), false, view);
    gl.uniformMatrix4fv(meshP.u("uProj"), false, proj);
    gl.uniform3fv(meshP.u("uEye"), eye);
    // 2021 light: GL_POSITION (1, 1, 1, 0), a direction, set before gluLookAt
    const L = look.id === "2021" ? [1, 1, 1] : [0.35, 1, 0.45];
    const ll = Math.hypot(L[0], L[1], L[2]);
    gl.uniform3f(meshP.u("uLightDir"), L[0] / ll, L[1] / ll, L[2] / ll);
    gl.uniform3fv(meshP.u("uLight"), look.light);
    gl.uniform3fv(meshP.u("uAmbTop"), look.ambientTop);
    gl.uniform3fv(meshP.u("uAmbBot"), look.ambientBottom);
    gl.uniform3fv(meshP.u("uRim"), look.rim);
    gl.uniform3fv(meshP.u("uFog"), look.fog);
    gl.uniform1f(meshP.u("uSpec"), look.specular);
    gl.uniform1f(meshP.u("uShin"), look.shininess);
    gl.uniform1f(meshP.u("uRimPow"), look.rimPower);
    gl.uniform1f(meshP.u("uCaus"), look.caustics);
    gl.uniform1f(meshP.u("uWrap"), look.wrap);
    gl.uniform1f(meshP.u("uFogNear"), look.fogNear);
    gl.uniform1f(meshP.u("uFogFar"), look.fogFar);
    gl.uniform1f(meshP.u("uT"), t);
    gl.uniform1f(meshP.u("uBelly"), 0);
    gl.uniform1f(meshP.u("uAlpha"), 1);
    gl.uniform1i(meshP.u("uMode"), 0);

    // floor
    stack.loadIdentity();
    if (look.floor === "checker") {
      gl.uniform1i(meshP.u("uMode"), 1);
      stack.push();
      stack.translate(0, fy, 0);
      stack.scale(b.x + 0.15, 1, b.z + 0.15);
      drawMesh(quad);
      stack.pop();
      gl.uniform1i(meshP.u("uMode"), 0);
    } else {
      setColor(look.sand);
      stack.push();
      stack.translate(0, fy, 0);
      drawMesh(dunes);
      stack.pop();
    }

    // kelp, built segment by segment on the matrix stack
    if (look.kelp) {
      setColor(look.kelp);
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

    // food
    const food2021 = look.id === "2021";
    setColor(look.food, look.foodGlow);
    for (const o of world.food) {
      if (!visible(o.x, o.y, o.z, 0.1)) continue;
      stack.push();
      stack.translate(o.x, o.y, o.z);
      stack.rotate(o.spin, 0, 1, 0);
      stack.rotate(Math.sin(o.spin * 0.05) * 20, 1, 0, 0);
      stack.scale(FOOD_SCALE, FOOD_SCALE, FOOD_SCALE);
      if (food2021) {
        stack.translate(0, -FOOD_RADIUS * 1.5, 0);
        foodModel2021(stack, prim);
      } else pellet(stack, prim);
      stack.pop();
    }

    // fish
    gl.uniform1f(meshP.u("uBelly"), look.belly);
    for (const f of world.fish) {
      if (!visible(f.x, f.y, f.z, FISH_RADIUS)) continue;
      const col = look.fish[f.tone % look.fish.length];
      const glow =
        look.glow * Math.min(1, f.glow + (f.id === watchedId ? 0.45 : 0));
      setColor(col, glow);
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
      if (look.eyes) {
        gl.uniform1f(meshP.u("uBelly"), 0);
        setColor(look.eyes, look.id === "abyss" ? 0.8 : 0);
        fishEyes(stack, prim);
        gl.uniform1f(meshP.u("uBelly"), look.belly);
      }
      stack.pop();
    }

    // shark
    if (world.sharkOn) {
      setColor(look.shark, 0);
      for (const s of world.sharks) {
        if (!visible(s.x, s.y, s.z, SHARK_RADIUS)) continue;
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
    gl.uniform1f(meshP.u("uBelly"), 0);

    // soft shadows on the sand
    if (look.shadows > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1i(meshP.u("uMode"), 2);
      const sc = look.sand.map((v) => v * 0.45) as RGB;
      gl.uniform3fv(meshP.u("uCol"), sc);
      const shade = (x: number, y: number, z: number, r: number) => {
        const hgt = y - fy;
        stack.push();
        stack.translate(x, fy + duneHeight(x, z) + 0.012, z);
        const rr = r * (1 + hgt * 0.25);
        stack.scale(rr, 1, rr * 0.8);
        gl.uniform1f(meshP.u("uAlpha"), look.shadows / (1 + hgt * 0.9));
        drawMesh(quad);
        stack.pop();
      };
      for (const f of world.fish)
        if (visible(f.x, fy, f.z, 0.3)) shade(f.x, f.y, f.z, 0.22);
      if (world.sharkOn)
        for (const s of world.sharks)
          if (visible(s.x, fy, s.z, 1)) shade(s.x, s.y, s.z, 0.75);
      gl.uniform1f(meshP.u("uAlpha"), 1);
      gl.uniform1i(meshP.u("uMode"), 0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.disableVertexAttribArray(aMeshP);
    gl.disableVertexAttribArray(aMeshN);

    // the purple wire tank from Tank.java
    if (look.wireTank) {
      const tl = ensureTankLines(world);
      gl.useProgram(lineP.p);
      const aL = lineP.a("aP");
      gl.enableVertexAttribArray(aL);
      gl.bindBuffer(gl.ARRAY_BUFFER, tl.buf);
      gl.vertexAttribPointer(aL, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(lineP.u("uView"), false, view);
      gl.uniformMatrix4fv(lineP.u("uProj"), false, proj);
      gl.uniform3fv(lineP.u("uCol"), look.wireTank);
      gl.drawArrays(gl.LINES, 0, tl.count);
      gl.disableVertexAttribArray(aL);
      drawCalls++;
    }

    // bubbles and drifting motes: positions are a function of time, so they need no state
    if (look.bubbles || look.motes) {
      gl.useProgram(pointP.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      const aPt = pointP.a("aP");
      gl.enableVertexAttribArray(aPt);
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf);
      gl.vertexAttribPointer(aPt, 4, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(pointP.u("uView"), false, view);
      gl.uniformMatrix4fv(pointP.u("uProj"), false, proj);
      gl.uniform1f(pointP.u("uScale"), (height / 2) * proj[5]);
      const H = b.y * 2 + 0.4;
      let n = 0;
      if (look.bubbles) {
        for (let i = 0; i < 28; i++) {
          const src = KELP[i % KELP.length];
          const v = 0.25 + ((i * 0.37) % 0.3);
          const y = fy + ((t * v + i * 0.71) % H);
          pointData[n * 4] =
            src[0] + Math.sin(t * 1.3 + i) * 0.06 + ((i * 0.13) % 0.2);
          pointData[n * 4 + 1] = y;
          pointData[n * 4 + 2] = src[1] + 0.2 + ((i * 0.29) % 0.4);
          pointData[n * 4 + 3] = 0.035 + ((i * 7) % 5) * 0.006;
          n++;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, pointData.subarray(0, n * 4));
        gl.uniform3fv(pointP.u("uCol"), look.bubbles);
        gl.uniform1f(pointP.u("uAlpha"), 0.7);
        gl.uniform1f(pointP.u("uRing"), 1);
        gl.drawArrays(gl.POINTS, 0, n);
        drawCalls++;
      }
      if (look.motes) {
        const start = n;
        for (let i = 0; i < 60 && n < POINTS; i++) {
          const sx = ((i * 0.618) % 1) * 2 - 1,
            sy = ((i * 0.754) % 1) * 2 - 1,
            sz = ((i * 0.381) % 1) * 2 - 1;
          pointData[n * 4] = sx * (b.x + 1) + Math.sin(t * 0.11 + i) * 0.3;
          pointData[n * 4 + 1] =
            sy * (b.y + 0.3) + Math.sin(t * 0.07 + i * 2.1) * 0.25;
          pointData[n * 4 + 2] =
            sz * (b.z + 1.2) + Math.cos(t * 0.09 + i) * 0.3;
          pointData[n * 4 + 3] = 0.018 + (i % 4) * 0.006;
          n++;
        }
        gl.bufferSubData(
          gl.ARRAY_BUFFER,
          start * 16,
          pointData.subarray(start * 4, n * 4)
        );
        gl.uniform3fv(pointP.u("uCol"), look.motes);
        gl.uniform1f(pointP.u("uAlpha"), look.id === "abyss" ? 0.85 : 0.45);
        gl.uniform1f(pointP.u("uRing"), 0);
        gl.drawArrays(gl.POINTS, start, n - start);
        drawCalls++;
      }
      gl.disableVertexAttribArray(aPt);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  };

  const setCamera = (world: World, yaw: number) =>
    computeCamera(world, aspect, yaw, { view, proj, viewProj, eye, tmp });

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
      aspect = width / height;
    },
    render(world, v) {
      if (gl.isContextLost()) return;
      drawCalls = 0;
      watchedId = v.highlight;
      setCamera(world, v.yaw);
      gl.viewport(0, 0, width, height);
      const splitPx = Math.round(Math.min(1, Math.max(0, v.split)) * width);
      const single = v.left === v.right || splitPx <= 0 || splitPx >= width;
      gl.enable(gl.SCISSOR_TEST);
      const pass = (look: Look, x0: number, x1: number) => {
        if (x1 <= x0) return;
        regionLo = x0;
        regionHi = x1;
        gl.scissor(x0, 0, x1 - x0, height);
        gl.clearColor(
          look.skyBottom[0],
          look.skyBottom[1],
          look.skyBottom[2],
          1
        );
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        drawLook(world, look, v.time);
      };
      if (single) {
        const look = splitPx <= 0 ? v.right : v.left;
        pass(look, 0, width);
      } else {
        pass(v.left, 0, splitPx);
        pass(v.right, splitPx, width);
      }
      gl.disable(gl.SCISSOR_TEST);
      void currentLook;
    },
    pick(px, py) {
      return pickPlane(viewProj, tmp, width, height, px, py);
    },
    dispose() {
      for (const b of allBuffers) gl.deleteBuffer(b);
      if (tankLines) gl.deleteBuffer(tankLines.buf);
      for (const p of [meshP, bgP, lineP, pointP]) gl.deleteProgram(p.p);
      cache.clear();
    },
  };
}
