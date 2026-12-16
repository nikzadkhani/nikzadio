import { describe, expect, it } from "vitest";
import { createRenderer } from "./renderer";
import { LOOKS } from "./looks";
import { createWorld, feed, step } from "./sim";
import { fakeGL } from "./fake-gl.test-util";

const canvas = () => ({ width: 0, height: 0 }) as HTMLCanvasElement;

describe("renderer", () => {
  it("draws every look without bad matrices", () => {
    const { gl, log } = fakeGL();
    const r = createRenderer(canvas(), gl);
    r.resize(800, 450);
    const w = createWorld();
    feed(w, 0, 1);
    for (const look of Object.values(LOOKS)) {
      log.draws = 0;
      r.render(w, {
        left: look,
        right: look,
        split: 1,
        time: 3,
        yaw: 2,
        highlight: w.watchedId,
      });
      expect(log.draws).toBeGreaterThan(40);
      expect(log.badMatrix).toBe(0);
    }
    expect(r.watchedMatrix).not.toBeNull();
  });

  it("compare mode scissors two halves and skips fish that sit wholly on the other side", () => {
    const { gl, log } = fakeGL();
    const r = createRenderer(canvas(), gl);
    r.resize(800, 450);
    const w = createWorld();
    for (let i = 0; i < 120; i++) step(w);
    r.render(w, {
      left: LOOKS.lagoon,
      right: LOOKS.lagoon,
      split: 1,
      time: 1,
      yaw: 0,
      highlight: -1,
    });
    const single = log.draws;
    log.draws = 0;
    log.scissors.length = 0;
    r.render(w, {
      left: LOOKS["2021"],
      right: LOOKS.lagoon,
      split: 0.5,
      time: 1,
      yaw: 0,
      highlight: -1,
    });
    expect(log.scissors).toEqual([
      [0, 0, 400, 450],
      [400, 0, 400, 450],
    ]);
    // two looks, but culling keeps it well under twice the work
    expect(log.draws).toBeLessThan(single * 1.75);
  });

  it("picks the point under a pixel on the middle plane, and the centre maps near the middle", () => {
    const { gl } = fakeGL();
    const r = createRenderer(canvas(), gl);
    r.resize(800, 450);
    const w = createWorld();
    r.render(w, {
      left: LOOKS.lagoon,
      right: LOOKS.lagoon,
      split: 1,
      time: 0,
      yaw: 0,
      highlight: -1,
    });
    const mid = r.pick(400, 225)!;
    expect(Math.abs(mid[0])).toBeLessThan(0.01);
    const right = r.pick(700, 225)!;
    expect(right[0]).toBeGreaterThan(1);
    const top = r.pick(400, 40)!;
    expect(top[1]).toBeGreaterThan(mid[1]);
  });

  it("frees every buffer and program it made", () => {
    const { gl, log } = fakeGL();
    const r = createRenderer(canvas(), gl);
    r.resize(400, 400);
    r.render(createWorld(), {
      left: LOOKS["2021"],
      right: LOOKS["2021"],
      split: 1,
      time: 0,
      yaw: 0,
      highlight: -1,
    });
    r.dispose();
    expect(log.buffersDeleted).toBe(log.buffersMade);
    expect(log.programsDeleted).toBe(4);
  });
});
