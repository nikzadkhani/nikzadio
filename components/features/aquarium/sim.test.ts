import { describe, expect, it } from "vitest";
import {
  MAX_FOOD,
  SCENERY,
  THEMES,
  THEME_IDS,
  bellSqueeze,
  createWorld,
  face,
  feed,
  noseOf,
  step,
  type Body,
} from "./sim";

const run = (w: ReturnType<typeof createWorld>, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(w);
};

const finite = (b: Body) =>
  [b.x, b.y, b.z, b.dx, b.dy, b.dz, b.ax, b.ay, b.tailAy].every(
    Number.isFinite
  );

describe("tank rules", () => {
  it("replays exactly from the same seed", () => {
    const a = createWorld({ seed: 7 }),
      b = createWorld({ seed: 7 });
    run(a, 600);
    run(b, 600);
    expect(a.fish.map((f) => [f.x, f.y, f.z])).toEqual(
      b.fish.map((f) => [f.x, f.y, f.z])
    );
  });

  it("fish reach food within a few seconds of a tap", () => {
    const w = createWorld({ seed: 3 });
    w.sharkOn = false;
    const delays: number[] = [];
    for (let i = 0; i < 20; i++) {
      run(w, 300);
      w.food = [];
      const before = w.stats.eaten;
      feed(w, (i % 5) - 2, 0.8 - (i % 3) * 0.6);
      let t = 0;
      while (w.stats.eaten === before && t < 1200) {
        step(w);
        t++;
      }
      delays.push(t / 60);
    }
    delays.sort((a, b) => a - b);
    expect(delays[10]).toBeLessThan(3.5); // median
    expect(delays[19]).toBeLessThan(15); // every tap gets eaten
  });

  it("caps food when someone spams taps, dropping the oldest first", () => {
    const w = createWorld();
    for (let i = 0; i < 100; i++) feed(w, 0, 1);
    expect(w.food.length).toBe(MAX_FOOD);
    run(w, 60);
    expect(w.food.length).toBeLessThanOrEqual(MAX_FOOD);
  });

  it("food on the sand dissolves, so it never piles up", () => {
    const w = createWorld();
    w.fish = [];
    w.targetFish = 0;
    feed(w, 0, 1);
    run(w, 60 * 40);
    expect(w.food.length).toBe(0);
  });

  it("clamps taps outside the glass into the tank", () => {
    const w = createWorld();
    feed(w, 99, -99, 99);
    for (const o of w.food) {
      expect(Math.abs(o.x)).toBeLessThan(w.box.x);
      expect(Math.abs(o.z)).toBeLessThan(w.box.z);
      expect(o.y).toBeGreaterThan(-w.box.y);
    }
  });

  it("the shark hunts, rests after a catch, and the tank refills", () => {
    const w = createWorld({ seed: 11 });
    let lowest = w.fish.length;
    for (let i = 0; i < 60 * 300; i++) {
      step(w);
      lowest = Math.min(lowest, w.fish.length);
    }
    expect(w.stats.caught).toBeGreaterThan(3);
    expect(lowest).toBeGreaterThanOrEqual(5);
    expect(w.fish.every(finite) && w.sharks.every(finite)).toBe(true);
  });

  it("the fish get a few seconds before the first hunt", () => {
    for (const seed of [1, 2, 3, 11, 2021]) {
      const w = createWorld({ seed });
      run(w, 60 * 6);
      expect(w.stats.caught).toBe(0);
    }
  });

  it("the shark starts a chase within a few seconds and catches something soon after", () => {
    for (const seed of [1, 2, 3, 7, 42]) {
      const w = createWorld({ seed });
      let firstHunt = -1;
      for (let i = 0; i < 60 * 20 && w.stats.caught === 0; i++) {
        step(w);
        if (firstHunt < 0 && w.sharks[0].hunting) firstHunt = w.t;
      }
      expect(firstHunt).toBeGreaterThan(0);
      expect(firstHunt).toBeLessThan(8);
      expect(w.stats.caught).toBeGreaterThan(0);
    }
  });

  it("gives up on a fish that keeps escaping rather than circling it forever", () => {
    for (const seed of [1, 2, 3, 7, 42]) {
      const w = createWorld({ seed });
      let chase = 0,
        longest = 0;
      for (let i = 0; i < 60 * 120; i++) {
        const before = w.sharks[0].targetId;
        step(w);
        const s = w.sharks[0];
        chase = s.hunting && s.targetId === before ? chase + 1 / 60 : 0;
        longest = Math.max(longest, chase);
      }
      expect(longest).toBeLessThan(9.5);
      expect(w.stats.caught).toBeGreaterThanOrEqual(3);
    }
  });

  it("a calm shark never catches anything", () => {
    const w = createWorld({ seed: 11 });
    w.calm = true;
    run(w, 60 * 120);
    expect(w.stats.caught).toBe(0);
  });

  it("nobody leaves the tank", () => {
    const w = createWorld({ seed: 5 });
    for (let i = 0; i < 60 * 120; i++) {
      step(w);
      if (i % 30 === 0) feed(w, Math.sin(i) * 3, 1);
      for (const f of w.fish) {
        expect(Math.abs(f.x)).toBeLessThanOrEqual(w.box.x);
        expect(Math.abs(f.y)).toBeLessThanOrEqual(w.box.y);
        expect(Math.abs(f.z)).toBeLessThanOrEqual(w.box.z);
      }
    }
  });

  it("never swims belly-up: pitch stays inside its limit while turning around", () => {
    const w = createWorld({ seed: 9 });
    let worst = 0;
    for (let i = 0; i < 60 * 120; i++) {
      step(w);
      for (const b of [...w.fish, ...w.sharks])
        worst = Math.max(worst, Math.abs(b.ax) - b.pitchLimit);
    }
    expect(worst).toBeLessThanOrEqual(0.001);
  });

  it("faces the way it swims: the nose ends up along the velocity", () => {
    const b = {
      dx: -0.3,
      dy: 0.1,
      dz: -0.5,
      ax: 0,
      ay: 0,
      az: 0,
      turn: 1,
      pitchLimit: 90,
    } as Body;
    face(b);
    const n = noseOf(b),
      l = Math.hypot(b.dx, b.dy, b.dz);
    const cos = (n[0] * b.dx + n[1] * b.dy + n[2] * b.dz) / l;
    expect(cos).toBeGreaterThan(0.999);
  });

  it("keeps a watched fish even after the shark eats it", () => {
    const w = createWorld({ seed: 11 });
    for (let i = 0; i < 60 * 200; i++) {
      step(w);
      if (w.fish.length)
        expect(w.fish.some((f) => f.id === w.watchedId)).toBe(true);
    }
  });
});

describe("themes", () => {
  it("each theme fills the tank with its own animals, and they all stay inside", () => {
    for (const theme of THEME_IDS) {
      const w = createWorld({ seed: 3, theme });
      const want = THEMES[theme].animals.reduce((n, [, k]) => n + k, 0);
      expect(w.fish.length, theme).toBe(want);
      for (let i = 0; i < 60 * 60; i++) {
        step(w);
        if (i % 120 === 0) feed(w, Math.cos(i) * 2, 0.5);
      }
      for (const f of [...w.fish, ...w.sharks]) {
        expect(finite(f), theme).toBe(true);
        expect(Math.abs(f.x)).toBeLessThanOrEqual(w.box.x);
        expect(Math.abs(f.y)).toBeLessThanOrEqual(w.box.y);
        expect(Math.abs(f.z)).toBeLessThanOrEqual(w.box.z);
      }
      const kinds = new Set(w.fish.map((f) => f.species));
      for (const [id] of THEMES[theme].animals)
        expect(kinds.has(id)).toBe(true);
    }
  });

  it("the deep sea has no shark, and the leopard shark leaves the fish alone", () => {
    expect(createWorld({ theme: "deep" }).sharks.length).toBe(0);
    const w = createWorld({ seed: 2, theme: "kelp" });
    expect(w.sharks[0].species).toBe("leopard");
    run(w, 60 * 120);
    expect(w.stats.caught).toBe(0);
    // it keeps near the sand
    expect(w.sharks[0].y).toBeLessThan(-w.box.y + 0.8);
  });

  it("clownfish stay close to their anemone", () => {
    const w = createWorld({ seed: 4, theme: "reef" });
    const [ax, az] = SCENERY.reef.anemone;
    w.sharkOn = false;
    run(w, 60 * 60);
    for (const f of w.fish.filter((f) => f.species === "clownfish"))
      expect(Math.hypot(f.x - ax, f.z - az)).toBeLessThan(1.4);
  });

  it("topsmelt keep together as a school", () => {
    const w = createWorld({ seed: 6, theme: "kelp" });
    run(w, 60 * 45);
    const s = w.fish.filter((f) => f.species === "topsmelt");
    const cx = s.reduce((a, f) => a + f.x, 0) / s.length,
      cy = s.reduce((a, f) => a + f.y, 0) / s.length,
      cz = s.reduce((a, f) => a + f.z, 0) / s.length;
    const spread =
      s.reduce((a, f) => a + Math.hypot(f.x - cx, f.y - cy, f.z - cz), 0) /
      s.length;
    expect(spread).toBeLessThan(1.6);
  });

  it("a jellyfish rises while its bell squeezes and drifts down between", () => {
    const w = createWorld({ seed: 8, theme: "deep" });
    run(w, 120);
    const j = w.fish.find((f) => f.species === "jelly")!;
    let up = 0,
      down = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const y0 = j.y,
        sq = bellSqueeze(j.phase);
      step(w);
      if (Math.abs(j.y) > w.box.y - 0.3) continue; // near the glass the walls push back
      if (sq > 0.5) up += j.y - y0;
      else if (sq === 0) down += j.y - y0;
    }
    expect(up).toBeGreaterThan(0);
    expect(down).toBeLessThan(0);
  });
});
