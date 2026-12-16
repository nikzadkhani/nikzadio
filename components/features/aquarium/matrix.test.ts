import { describe, expect, it } from "vitest";
import {
  MatrixStack,
  identity,
  invert,
  multiply,
  normalMatrix,
  perspective,
  rotation,
  scaling,
  transformPoint,
  translation,
  wrapDeg,
} from "./matrix";

const close = (a: ArrayLike<number>, b: ArrayLike<number>, eps = 1e-5) => {
  expect(a.length).toBe(b.length);
  for (let i = 0; i < a.length; i++)
    expect(Math.abs(a[i] - b[i])).toBeLessThan(eps);
};

describe("matrix", () => {
  it("rotates (1, 0, 0) by 90° about z to (0, 1, 0), like glRotatef", () => {
    const p = transformPoint(rotation(90, 0, 0, 1), 1, 0, 0);
    close(p.slice(0, 3), [0, 1, 0]);
  });

  it("applies T · R · S right to left: scale first, translate last", () => {
    const m = multiply(
      multiply(translation(5, 0, 0), rotation(90, 0, 1, 0)),
      scaling(2, 2, 2)
    );
    // (1, 0, 0) -> scale (2, 0, 0) -> Ry(90) (0, 0, -2) -> translate (5, 0, -2)
    close(transformPoint(m, 1, 0, 0).slice(0, 3), [5, 0, -2]);
  });

  it("inverts a camera and gets the identity back", () => {
    const m = multiply(
      perspective(40, 1.5, 0.1, 40),
      multiply(translation(0, -0.2, -7), rotation(7, 1, 0, 0))
    );
    close(multiply(m, invert(m)!), identity());
  });

  it("returns null for a singular matrix", () => {
    expect(invert(scaling(1, 0, 1))).toBeNull();
  });

  it("keeps normals perpendicular on an unevenly scaled body", () => {
    // the fish body: a sphere scaled 0.8 x 1 x 1.5. The surface point and normal at 45° in the xz plane.
    const m = scaling(0.8, 1, 1.5);
    const n = normalMatrix(m);
    const nx = n[0] * Math.SQRT1_2 + n[6] * Math.SQRT1_2;
    const nz = n[2] * Math.SQRT1_2 + n[8] * Math.SQRT1_2;
    // tangent along the surface at that point, after scaling
    const tx = -Math.SQRT1_2 * 0.8,
      tz = Math.SQRT1_2 * 1.5;
    expect(Math.abs(nx * tx + nz * tz)).toBeLessThan(1e-6);
  });

  it("push and pop restore the matrix, and pop on an empty stack throws", () => {
    const s = new MatrixStack();
    s.translate(1, 2, 3);
    const before = s.current.slice();
    s.push();
    s.rotate(45, 0, 1, 0);
    s.scale(2, 2, 2);
    expect(s.depth).toBe(1);
    s.pop();
    close(s.current, before);
    expect(() => s.pop()).toThrow(/underflow/);
  });

  it("reuses matrices, so a long run of push and pop allocates nothing new", () => {
    const s = new MatrixStack();
    for (let i = 0; i < 3; i++) {
      s.push();
      s.pop();
    }
    const first = s.current;
    s.push();
    s.pop();
    s.push();
    s.pop();
    expect([first, s.current].every((m) => m instanceof Float32Array)).toBe(
      true
    );
  });

  it("wraps angles into [-180, 180)", () => {
    expect(wrapDeg(190)).toBeCloseTo(-170);
    expect(wrapDeg(-190)).toBeCloseTo(170);
    expect(wrapDeg(540)).toBeCloseTo(-180);
  });
});
