import { describe, it, expect } from "vitest";
import {
  CLASSIC_4,
  CLASSIC_8,
  GYM_SLIP,
  adaptAgent,
  buildEnv,
  chanceByState,
  createAgent,
  emptyLake,
  goalReachable,
  greedyPolicy,
  greedyRoute,
  lakeFromRows,
  movesPerWin,
  mulberry32,
  randomLake,
  runEpisode,
  shortestPath,
  stateValue,
  successChance,
  type Variant,
} from "./q-learning";

function trainUntilMastered(
  rows: string[],
  slippery: boolean,
  variant: Variant,
  maxEpisodes: number,
  seed = 1
) {
  const env = buildEnv(lakeFromRows(rows, slippery ? GYM_SLIP : 0));
  const agent = createAgent(env, variant);
  const rand = mulberry32(seed);
  const best = successChance(env);
  for (let ep = 1; ep <= maxEpisodes; ep++) {
    runEpisode(env, agent, rand);
    if (ep % 25 === 0) {
      const chance = successChance(env, greedyPolicy(agent.q, env.states));
      if (chance >= 0.9 * best) return { mastered: ep, agent };
    }
  }
  return { mastered: null, agent };
}

describe("Frozen Lake environment", () => {
  it("knows the best possible chance on Gym's slippery 4x4", () => {
    const best = successChance(buildEnv(lakeFromRows(CLASSIC_4, GYM_SLIP)));
    expect(best).toBeGreaterThan(0.7);
    expect(best).toBeLessThan(0.8);
  });

  it("gives a perfect agent a sure win on solid ice", () => {
    expect(successChance(buildEnv(lakeFromRows(CLASSIC_8)))).toBe(1);
  });

  it("spots a goal walled off by holes", () => {
    const lake = lakeFromRows(["SFH", "FHF", "HFG"]);
    expect(goalReachable(lake)).toBe(false);
    expect(goalReachable(lakeFromRows(CLASSIC_8))).toBe(true);
  });

  it("only makes random lakes that can be solved", () => {
    const rand = mulberry32(3);
    for (let i = 0; i < 50; i++) {
      expect(goalReachable(randomLake(10, 0.3, rand))).toBe(true);
    }
  });
});

describe("Q-learning agent", () => {
  it("masters solid classic 8x8 with the fix", () => {
    const { mastered } = trainUntilMastered(CLASSIC_8, false, "fixed", 2000);
    expect(mastered).not.toBeNull();
    expect(mastered!).toBeLessThan(1000);
  });

  it("never wins on solid ice with the 2021 code as written", () => {
    const { mastered, agent } = trainUntilMastered(
      CLASSIC_8,
      false,
      "original",
      1000
    );
    expect(mastered).toBeNull();
    expect(agent.wins).toBe(0);
  });

  it("learns slippery 4x4 with the fix", () => {
    const { mastered } = trainUntilMastered(CLASSIC_4, true, "fixed", 20000);
    expect(mastered).not.toBeNull();
  });

  it("masters visitor-style solid lakes up to 12x12", () => {
    const rand = mulberry32(7);
    for (let i = 0; i < 10; i++) {
      const lake = randomLake(12, 0.2, rand);
      const rows = Array.from({ length: 12 }, (_, r) =>
        lake.cells.slice(r * 12, r * 12 + 12).join("")
      );
      const { mastered } = trainUntilMastered(rows, false, "fixed", 5000, i);
      expect(mastered).not.toBeNull();
    }
  });

  it("keeps learning after a hole is drawn", () => {
    const lake = emptyLake(6);
    const env = buildEnv(lake);
    const agent = createAgent(env, "fixed");
    const rand = mulberry32(5);
    for (let i = 0; i < 300; i++) runEpisode(env, agent, rand);
    lake.cells[7] = "H";
    const env2 = buildEnv({ ...lake, cells: [...lake.cells] });
    const adapted = adaptAgent(agent, env, env2);
    expect(adapted.state).toBe(env2.start);
    expect(Array.from(adapted.q.slice(7 * 4, 7 * 4 + 4))).toEqual([0, 0, 0, 0]);
    for (let i = 0; i < 2000; i++) runEpisode(env2, adapted, rand);
    const chance = successChance(env2, greedyPolicy(adapted.q, env2.states));
    expect(chance).toBe(1);
  });
});

describe("Explaining the learned route", () => {
  it("counts the fewest moves to the goal", () => {
    expect(shortestPath(buildEnv(lakeFromRows(CLASSIC_4)))).toBe(6);
    expect(shortestPath(buildEnv(lakeFromRows(CLASSIC_8)))).toBe(14);
    const walled = lakeFromRows(CLASSIC_4);
    walled.cells[1] = "H";
    walled.cells[4] = "H";
    expect(shortestPath(buildEnv(walled))).toBeNull();
  });

  it("ends a route that runs into a wall as a loop", () => {
    const env = buildEnv(lakeFromRows(CLASSIC_8));
    const agent = createAgent(env, "fixed");
    // All values tie, so every arrow points left, into the wall.
    const route = greedyRoute(env, greedyPolicy(agent.q, env.states));
    expect(route).toEqual({ cells: [0], end: "loop" });
  });

  it("follows a shortest route once mastered, worth more each step", () => {
    const env = buildEnv(lakeFromRows(CLASSIC_8));
    const agent = createAgent(env, "fixed");
    const rand = mulberry32(3);
    for (let ep = 0; ep < 3000; ep++) {
      runEpisode(env, agent, rand);
      const route = greedyRoute(env, greedyPolicy(agent.q, env.states));
      if (route.end === "goal" && route.cells.length - 1 === 14) break;
    }
    const route = greedyRoute(env, greedyPolicy(agent.q, env.states));
    expect(route.end).toBe("goal");
    expect(route.cells.length - 1).toBe(14);
    const values = route.cells.slice(0, -1).map((s) => stateValue(agent.q, s));
    for (let i = 1; i < values.length; i++) {
      expect(values[i]).toBeGreaterThan(values[i - 1]);
    }
  });

  it("counts tries per move and forgets them for redrawn squares", () => {
    const lake = lakeFromRows(CLASSIC_4);
    const env = buildEnv(lake);
    const agent = createAgent(env, "fixed");
    runEpisode(env, agent, mulberry32(1));
    const total = agent.tries.reduce((a, b) => a + b, 0);
    expect(total).toBe(agent.lastTrail.length - 1);
    const cells = [...lake.cells];
    cells[5] = "F";
    const env2 = buildEnv({ ...lake, cells });
    const next = adaptAgent(agent, env, env2);
    expect(Array.from(next.tries.slice(20, 24))).toEqual([0, 0, 0, 0]);
  });
});

describe("Explaining slippery ice", () => {
  /** A policy that always takes the move with the best odds. */
  function bestOdds(env: ReturnType<typeof buildEnv>) {
    const v = chanceByState(env);
    const policy = new Int32Array(env.states);
    for (let s = 0; s < env.states; s++) {
      let best = -1;
      for (let a = 0; a < 4; a++) {
        const ns = env.next[s][a];
        const p = ns.reduce((sum, x, i) => sum + env.odds[i] * v[x], 0);
        if (p > best + 1e-12) {
          best = p;
          policy[s] = a;
        }
      }
    }
    return policy;
  }

  it("gives each square's odds, matching the odds from the start", () => {
    const env = buildEnv(lakeFromRows(CLASSIC_4, GYM_SLIP));
    const policy = bestOdds(env);
    const odds = chanceByState(env, policy);
    expect(odds[env.start]).toBeCloseTo(successChance(env, policy), 12);
    expect(odds[env.goal]).toBe(1);
    expect(odds[5]).toBe(0); // a hole
  });

  it("counts moves per win: the fewest on solid ice, more when slipping", () => {
    const solid = buildEnv(lakeFromRows(CLASSIC_4));
    expect(movesPerWin(solid, bestOddsShortest(solid))).toBe(6);
    const slippery = buildEnv(lakeFromRows(CLASSIC_4, GYM_SLIP));
    const moves = movesPerWin(slippery, bestOdds(slippery))!;
    expect(moves).toBeGreaterThan(6);
    // Every arrow left, into the wall: it never wins.
    expect(movesPerWin(solid, new Int32Array(solid.states))).toBeNull();
  });

  it("gets harder as the slip chance rises", () => {
    const at = (slip: number) =>
      successChance(buildEnv(lakeFromRows(CLASSIC_4, slip)));
    expect(at(0)).toBe(1);
    expect(at(0.2)).toBeLessThan(1);
    expect(at(0.4)).toBeLessThan(at(0.2));
    // Each side gets half the slip chance, and the rest goes straight.
    expect(buildEnv(lakeFromRows(CLASSIC_4, 0.3)).odds).toEqual([
      0.15, 0.7, 0.15,
    ]);
  });

  /** On solid ice, a policy that follows a shortest route. */
  function bestOddsShortest(env: ReturnType<typeof buildEnv>) {
    const agent = createAgent(env, "fixed");
    const rand = mulberry32(7);
    for (let ep = 0; ep < 2000; ep++) {
      runEpisode(env, agent, rand);
      const route = greedyRoute(env, greedyPolicy(agent.q, env.states));
      if (route.end === "goal" && route.cells.length - 1 === 6) break;
    }
    return greedyPolicy(agent.q, env.states);
  }
});
