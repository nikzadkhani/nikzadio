/**
 * The 2021 displayables (FishHeadDisplayable.java, SharkTailDisplayable.java,
 * ...), ported call for call. Each one only talks to the matrix stack and to
 * two GLUT-style primitives, so the same code feeds the 2021 renderer and the
 * new one. Lines marked "fix" are changes from the 2021 code.
 */
import type { MatrixStack } from "./matrix";

export interface Primitives {
  /** glutSolidSphere(radius, slices, stacks) */
  sphere(radius: number, slices: number, stacks: number): void;
  /** glutSolidCone(base, height, slices, stacks), base at z = 0, tip at z = height */
  cone(base: number, height: number, slices: number): void;
}

const DEG = 180 / Math.PI;

export function fishHead(gl: MatrixStack, p: Primitives): void {
  const BODY_RADIUS = 0.4;
  gl.push();
  gl.push();
  gl.scale(0.8, 1, 1.5);
  p.sphere(BODY_RADIUS, 30, 30);
  gl.pop();
  gl.pop();
}

/** new: two small eyes, set just inside the 0.32 x 0.4 x 0.6 head ellipsoid */
export function fishEyes(gl: MatrixStack, p: Primitives): void {
  for (const side of [-1, 1]) {
    gl.push();
    gl.translate(side * 0.25, 0.1, 0.32);
    p.sphere(0.075, 10, 8);
    gl.pop();
  }
}

export function fishTail(gl: MatrixStack, p: Primitives): void {
  const BODY_RADIUS = 0.4;
  const TAIL_LENGTH = 1;
  const TAIL_FIN_WIDTH = BODY_RADIUS * 0.8;
  const TAIL_FIN_LENGTH = BODY_RADIUS;
  const FIN_WIDTH = 0.2;
  const FIN_LENGTH = 2 * FIN_WIDTH;
  gl.push();
  gl.rotate(180, 0, 1, 0);

  gl.push();
  gl.translate(0, 0, BODY_RADIUS * 0.5);
  gl.scale(0.8, 1, 1.5);
  p.cone(BODY_RADIUS, TAIL_LENGTH, 30);
  gl.translate(0, 0, TAIL_LENGTH);
  gl.rotate(180, 0, 1, 0);
  gl.rotate(90, 0, 0, 1); // fix: a two-slice cone is a flat triangle, and it lay flat
  p.cone(TAIL_FIN_WIDTH, TAIL_FIN_LENGTH, 2);
  gl.pop();

  gl.push();
  gl.translate(0, -BODY_RADIUS * 0.6, TAIL_LENGTH * 0.7);
  gl.rotate(70, 1, 0, 0);
  p.cone(FIN_WIDTH, FIN_LENGTH, 2);
  gl.pop();

  gl.push();
  gl.translate(0, BODY_RADIUS * 0.6, TAIL_LENGTH * 0.7);
  gl.rotate(-70, 1, 0, 0);
  p.cone(FIN_WIDTH, FIN_LENGTH, 2);
  gl.pop();

  gl.pop();
}

export function sharkHead(gl: MatrixStack, p: Primitives): void {
  const BODY_RADIUS = 0.4;
  const TAIL_LENGTH = 2;
  const HEAD_LENGTH = 0.8;
  const DORSAL_FIN_ANGLE = Math.atan(TAIL_LENGTH / BODY_RADIUS) * DEG;
  const PECTORAL_FIN_LENGTH = 0.7;
  gl.push();
  p.cone(BODY_RADIUS, HEAD_LENGTH, 7);

  gl.push();
  gl.scale(1, 1, 0.7);
  p.sphere(BODY_RADIUS * 0.85, 20, 20);
  gl.pop();

  for (const side of [1, -1]) {
    gl.push();
    gl.rotate(side * 125, 0, 0, 1);
    gl.translate(0, BODY_RADIUS * 0.7, 0);
    gl.rotate(-DORSAL_FIN_ANGLE, 1, 0, 0);
    gl.rotate(90, 0, 0, 1); // fix: the pectoral fin faced forward like a plate
    p.cone(BODY_RADIUS * 0.5, PECTORAL_FIN_LENGTH, 2);
    gl.pop();
  }
  gl.pop();
}

export function sharkTail(gl: MatrixStack, p: Primitives): void {
  const BODY_RADIUS = 0.4;
  const TAIL_LENGTH = 2;
  const TAIL_FIN_LENGTH = 0.5;
  const DORSAL_FIN_LENGTH = 0.6;
  const DORSAL_FIN_ANGLE = Math.atan(TAIL_LENGTH / BODY_RADIUS) * DEG;
  gl.push();

  gl.push();
  gl.rotate(180, 0, 1, 0);
  p.cone(BODY_RADIUS, TAIL_LENGTH, 7);
  gl.translate(0, 0, TAIL_LENGTH);
  gl.rotate(180, 0, 1, 0);
  gl.rotate(90, 0, 0, 1); // fix: the tail fin lay flat
  p.cone(BODY_RADIUS, TAIL_FIN_LENGTH, 2);
  gl.pop();

  gl.push();
  gl.translate(0, BODY_RADIUS * 0.7, -BODY_RADIUS);
  gl.rotate(DORSAL_FIN_ANGLE, 1, 0, 0);
  gl.rotate(180, 0, 1, 0);
  gl.rotate(90, 0, 0, 1); // fix: the dorsal fin faced forward like a sail
  p.cone(BODY_RADIUS, DORSAL_FIN_LENGTH, 2);
  gl.pop();

  gl.pop();
}

/** FoodSegmentDisplayable: one green sphere. FoodModel stacks three. */
export const FOOD_RADIUS = 0.2;
export function foodModel2021(gl: MatrixStack, p: Primitives): void {
  for (let i = 0; i < 3; i++) {
    gl.push();
    gl.translate(0, FOOD_RADIUS * 1.5 * i, 0);
    p.sphere(FOOD_RADIUS, 30, 30);
    gl.pop();
  }
}

/** new: a single soft pellet */
export function pellet(gl: MatrixStack, p: Primitives): void {
  gl.push();
  gl.scale(0.8, 0.7, 0.8);
  p.sphere(FOOD_RADIUS * 1.3, 12, 10);
  gl.pop();
}

/**
 * new: a kelp blade as a chain of segments, each one a child of the last.
 * Every segment is "move up one segment, bend a little, draw a leaf", so the
 * bends add up along the blade: the same hierarchy idea as the fish.
 */
export function kelp(
  gl: MatrixStack,
  p: Primitives,
  segments: number,
  segLen: number,
  bend: (i: number) => [number, number]
): void {
  gl.push();
  for (let i = 0; i < segments; i++) {
    const [bx, bz] = bend(i);
    gl.rotate(bz, 0, 0, 1);
    gl.rotate(bx, 1, 0, 0);
    gl.push();
    gl.translate(0, segLen * 0.5, 0);
    const w = 1 - (i / segments) * 0.55;
    gl.scale(0.09 * w, segLen * 0.78, 0.03 * w + 0.01); // overlap so the blade reads as one leaf, not beads
    p.sphere(1, 10, 8);
    gl.pop();
    gl.translate(0, segLen, 0);
  }
  gl.pop();
}
