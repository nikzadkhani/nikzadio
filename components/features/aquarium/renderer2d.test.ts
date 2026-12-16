import { describe, expect, it } from "vitest";
import { createRenderer2D, lastTriangles } from "./renderer2d";
import { LOOKS } from "./looks";
import { THEME_IDS, createWorld, feed, step } from "./sim";

function fake2d() {
  const log = { fills: 0, bad: 0, clips: [] as number[][] };
  const check = (...n: number[]) => {
    if (!n.every(Number.isFinite)) log.bad++;
  };
  const grad = { addColorStop: () => {} };
  const ctx = {
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    clip() {},
    rect: (...a: number[]) => log.clips.push(a),
    moveTo: check,
    lineTo: check,
    arc: check,
    ellipse: check,
    fill: () => log.fills++,
    stroke() {},
    fillRect: check,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, log };
}
const canvas = () => ({ width: 0, height: 0 }) as HTMLCanvasElement;

describe("canvas 2D fallback", () => {
  it("draws every theme, old and new, with finite coordinates", () => {
    const { ctx, log } = fake2d();
    const r = createRenderer2D(canvas(), ctx);
    r.resize(800, 450);
    for (const theme of THEME_IDS) {
      const w = createWorld({ theme });
      feed(w, 0.5, 0.5);
      for (let i = 0; i < 60; i++) step(w);
      for (const look of [LOOKS["2021"], LOOKS[theme]]) {
        log.fills = 0;
        r.render(w, {
          left: look,
          right: look,
          split: 1,
          time: 2,
          yaw: 3,
          highlight: w.watchedId,
        });
        expect(log.fills).toBeGreaterThan(300);
        expect(log.bad).toBe(0);
      }
      expect(r.watchedMatrix).not.toBeNull();
    }
  });

  it("every theme fits the triangle budget, so nothing gets dropped", () => {
    const { ctx } = fake2d();
    const r = createRenderer2D(canvas(), ctx);
    r.resize(800, 450);
    for (const theme of THEME_IDS) {
      const w = createWorld({ theme });
      for (let k = 0; k < 4; k++) feed(w, k - 1.5, 0.5);
      for (let i = 0; i < 30; i++) step(w);
      r.render(w, {
        left: LOOKS[theme],
        right: LOOKS[theme],
        split: 1,
        time: 5,
        yaw: 0,
        highlight: -1,
      });
      expect(lastTriangles, theme).toBeLessThan(11000);
      expect(lastTriangles, theme).toBeGreaterThan(1000);
    }
  });

  it("clips the two halves of the compare view and keeps the work bounded", () => {
    const { ctx, log } = fake2d();
    const r = createRenderer2D(canvas(), ctx);
    r.resize(800, 450);
    const w = createWorld({ theme: "deep" });
    r.render(w, {
      left: LOOKS.deep,
      right: LOOKS.deep,
      split: 1,
      time: 0,
      yaw: 0,
      highlight: -1,
    });
    const single = log.fills;
    log.fills = 0;
    log.clips.length = 0;
    r.render(w, {
      left: LOOKS["2021"],
      right: LOOKS.deep,
      split: 0.4,
      time: 0,
      yaw: 0,
      highlight: -1,
    });
    expect(log.clips).toEqual([
      [0, 0, 320, 450],
      [320, 0, 480, 450],
    ]);
    expect(log.fills).toBeLessThan(single * 1.6);
    expect(r.drawCalls).toBeLessThan(16000);
  });

  it("picks the same point as the WebGL renderer would", () => {
    const { ctx } = fake2d();
    const r = createRenderer2D(canvas(), ctx);
    r.resize(800, 450);
    r.render(createWorld({ theme: "kelp" }), {
      left: LOOKS.kelp,
      right: LOOKS.kelp,
      split: 1,
      time: 0,
      yaw: 0,
      highlight: -1,
    });
    expect(Math.abs(r.pick(400, 225)![0])).toBeLessThan(0.01);
  });
});
