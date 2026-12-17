// Tabular Q-learning on a Frozen Lake grid, ported from
// github.com/nikzadkhani/Q-Learning-with-Frozen-Lake (q.py, 2021).
//
// Gym semantics: actions 0 left, 1 down, 2 right, 3 up. On slippery ice the
// agent slides to one side or the other with the lake's slip chance, split
// evenly between the two, and otherwise goes the way it meant. Gym's classic
// lake slips two thirds of the time.
// An episode ends in a hole, at the goal, or at the time limit. The only
// reward is 1 for reaching the goal.

export type Cell = "S" | "F" | "H" | "G";
export type Variant = "fixed" | "original";
export type Rand = () => number;

export const ACTIONS = ["left", "down", "right", "up"] as const;

export interface Lake {
  size: number;
  cells: Cell[];
  /** Chance a move slides sideways instead, from 0 (solid) up to 1. */
  slip: number;
}

/** How often Gym's classic slippery lake slides a move sideways. */
export const GYM_SLIP = 2 / 3;

export interface Env {
  size: number;
  states: number;
  cells: Cell[];
  start: number;
  goal: number;
  terminal: Uint8Array;
  /**
   * next[s][a] lists where a move can end up: just the square aimed for on
   * solid ice, or slide one way, go straight, slide the other way.
   */
  next: number[][][];
  /** The chance of each entry in a next[s][a] list. */
  odds: number[];
  limit: number;
  slip: number;
}

/** Pick one entry of a next[s][a] list, weighted by env.odds. */
export function pickOutcome(env: Env, rand: Rand): number {
  const { odds } = env;
  if (odds.length === 1) return 0;
  let x = rand();
  for (let i = 0; i < odds.length - 1; i++) {
    if (x < odds[i]) return i;
    x -= odds[i];
  }
  return odds.length - 1;
}

export interface Hyperparams {
  alpha: number;
  gamma: number;
  epsilon: number;
  initialQ: number;
  randomTieBreak: boolean;
}

// The 2021 code as written: zero-initialised Q and np.argmax, which breaks
// ties by taking the first action. On solid ice every action looks equally
// worthless until the goal is found, so it always goes left and never finds it.
// The fix starts Q at 1 (optimism makes it try everything) and breaks ties at
// random.
export const HYPERPARAMS: Record<Variant, Hyperparams> = {
  original: {
    alpha: 0.5,
    gamma: 0.95,
    epsilon: 0.1,
    initialQ: 0,
    randomTieBreak: false,
  },
  fixed: {
    alpha: 0.5,
    gamma: 0.99,
    epsilon: 0.02,
    initialQ: 1,
    randomTieBreak: true,
  },
};

export const MAX_SLIPPERY_SIZE = 8;

export function mulberry32(seed: number): Rand {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lakeFromRows(rows: string[], slip = 0): Lake {
  return {
    size: rows.length,
    cells: rows.join("").split("") as Cell[],
    slip,
  };
}

// Gym's classic maps.
export const CLASSIC_4 = ["SFFF", "FHFH", "FFFH", "HFFG"];
export const CLASSIC_8 = [
  "SFFFFFFF",
  "FFFFFFFF",
  "FFFHFFFF",
  "FFFFFHFF",
  "FFFHFFFF",
  "FHHFFFHF",
  "FHFFHFHF",
  "FFFHFFFG",
];

export function emptyLake(size: number, slip = 0): Lake {
  const cells: Cell[] = Array(size * size).fill("F");
  cells[0] = "S";
  cells[size * size - 1] = "G";
  return { size, cells, slip };
}

export function buildEnv(lake: Lake): Env {
  const { size, cells, slip } = lake;
  const slippery = slip > 0;
  const states = size * size;
  const terminal = new Uint8Array(states);
  for (let s = 0; s < states; s++) {
    if (cells[s] === "H" || cells[s] === "G") terminal[s] = 1;
  }
  const move = (s: number, a: number) => {
    let r = Math.floor(s / size);
    let c = s % size;
    if (a === 0) c = Math.max(c - 1, 0);
    else if (a === 1) r = Math.min(r + 1, size - 1);
    else if (a === 2) c = Math.min(c + 1, size - 1);
    else r = Math.max(r - 1, 0);
    return r * size + c;
  };
  const next: number[][][] = [];
  for (let s = 0; s < states; s++) {
    const row: number[][] = [];
    for (let a = 0; a < 4; a++) {
      row.push(
        slippery
          ? [move(s, (a + 3) % 4), move(s, a), move(s, (a + 1) % 4)]
          : [move(s, a)]
      );
    }
    next.push(row);
  }
  return {
    size,
    states,
    cells,
    start: cells.indexOf("S"),
    goal: cells.indexOf("G"),
    terminal,
    next,
    odds: slippery ? [slip / 2, 1 - slip, slip / 2] : [1],
    limit: states <= 16 ? 100 : 200,
    slip,
  };
}

/** True when the goal can be reached from the start without crossing a hole. */
export function goalReachable(lake: Lake): boolean {
  const { size, cells } = lake;
  const start = cells.indexOf("S");
  const goal = cells.indexOf("G");
  const seen = new Uint8Array(size * size);
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const s = stack.pop()!;
    if (s === goal) return true;
    const r = Math.floor(s / size);
    const c = s % size;
    for (const [dr, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      const k = rr * size + cc;
      if (!seen[k] && cells[k] !== "H") {
        seen[k] = 1;
        stack.push(k);
      }
    }
  }
  return false;
}

/** Random solvable lake with S top-left and G bottom-right. */
export function randomLake(
  size: number,
  density: number,
  rand: Rand,
  slip = 0
): Lake {
  for (let tries = 0; tries < 1000; tries++) {
    const lake = emptyLake(size, slip);
    for (let s = 1; s < size * size - 1; s++) {
      if (rand() < density) lake.cells[s] = "H";
    }
    if (goalReachable(lake)) return lake;
  }
  return emptyLake(size, slip);
}

/** Greedy action for each state, ties to the first action like np.argmax. */
export function greedyPolicy(q: Float64Array, states: number): Int32Array {
  const policy = new Int32Array(states);
  for (let s = 0; s < states; s++) {
    let best = 0;
    for (let a = 1; a < 4; a++) if (q[s * 4 + a] > q[s * 4 + best]) best = a;
    policy[s] = best;
  }
  return policy;
}

/**
 * Exact chance of reaching the goal within the time limit from every square,
 * by finite-horizon value iteration. With no policy it is the best any agent
 * could do.
 */
export function chanceByState(env: Env, policy?: Int32Array): Float64Array {
  const { states, next, odds, terminal, goal, limit } = env;
  let v = new Float64Array(states);
  v[goal] = 1;
  for (let t = 0; t < limit; t++) {
    const w = new Float64Array(states);
    w[goal] = 1;
    for (let s = 0; s < states; s++) {
      if (terminal[s]) continue;
      const value = (a: number) => {
        const ns = next[s][a];
        let sum = 0;
        for (let i = 0; i < ns.length; i++) sum += odds[i] * v[ns[i]];
        return sum;
      };
      if (policy) w[s] = value(policy[s]);
      else w[s] = Math.max(value(0), value(1), value(2), value(3));
    }
    v = w;
  }
  return v;
}

/** Exact chance of reaching the goal from the start within the time limit. */
export function successChance(env: Env, policy?: Int32Array): number {
  return chanceByState(env, policy)[env.start];
}

/**
 * Average number of moves the policy takes on the episodes where it reaches
 * the goal within the time limit, or null if it never does.
 */
export function movesPerWin(env: Env, policy: Int32Array): number | null {
  const { states, next, odds, terminal, goal, start, limit } = env;
  let p = new Float64Array(states);
  p[start] = 1;
  let wins = 0;
  let moves = 0;
  for (let t = 1; t <= limit; t++) {
    const q = new Float64Array(states);
    for (let s = 0; s < states; s++) {
      if (!p[s] || terminal[s]) continue;
      const ns = next[s][policy[s]];
      for (let i = 0; i < ns.length; i++) q[ns[i]] += p[s] * odds[i];
    }
    wins += q[goal];
    moves += t * q[goal];
    for (let s = 0; s < states; s++) if (terminal[s]) q[s] = 0;
    p = q;
  }
  return wins > 1e-9 ? moves / wins : null;
}

export interface Agent {
  variant: Variant;
  q: Float64Array;
  visits: Uint32Array;
  /** How many times each move (state * 4 + action) has been tried. */
  tries: Uint32Array;
  /** Where the agent is in the episode under way. */
  state: number;
  t: number;
  trail: number[];
  /** The last finished episode. */
  lastTrail: number[];
  lastWon: boolean;
  episodes: number;
  wins: number;
  /** 1 or 0 for the last 100 episodes. */
  recent: number[];
  firstWin: number | null;
}

export function createAgent(env: Env, variant: Variant): Agent {
  const q = new Float64Array(env.states * 4);
  const init = HYPERPARAMS[variant].initialQ;
  for (let s = 0; s < env.states; s++) {
    if (!env.terminal[s]) q.fill(init, s * 4, s * 4 + 4);
  }
  return {
    variant,
    q,
    visits: new Uint32Array(env.states),
    tries: new Uint32Array(env.states * 4),
    state: env.start,
    t: 0,
    trail: [env.start],
    lastTrail: [],
    lastWon: false,
    episodes: 0,
    wins: 0,
    recent: [],
    firstWin: null,
  };
}

/**
 * Keep what the agent learned when holes are drawn or erased on a lake of the
 * same size. Cells that turn from hole to ice get fresh starting values, and
 * the episode under way starts over.
 */
export function adaptAgent(agent: Agent, oldEnv: Env, env: Env): Agent {
  const init = HYPERPARAMS[agent.variant].initialQ;
  const q = agent.q.slice();
  const tries = agent.tries.slice();
  for (let s = 0; s < env.states; s++) {
    if (oldEnv.terminal[s] !== env.terminal[s]) tries.fill(0, s * 4, s * 4 + 4);
    if (oldEnv.terminal[s] && !env.terminal[s]) q.fill(init, s * 4, s * 4 + 4);
    if (env.terminal[s]) q.fill(0, s * 4, s * 4 + 4);
  }
  return {
    ...agent,
    q,
    tries,
    state: env.start,
    t: 0,
    trail: [env.start],
  };
}

function chooseAction(agent: Agent, s: number, rand: Rand): number {
  const hp = HYPERPARAMS[agent.variant];
  if (rand() < hp.epsilon) return Math.floor(rand() * 4);
  const o = s * 4;
  const q = agent.q;
  if (!hp.randomTieBreak) {
    let best = 0;
    for (let a = 1; a < 4; a++) if (q[o + a] > q[o + best]) best = a;
    return best;
  }
  let max = q[o];
  let best = 0;
  let count = 1;
  for (let a = 1; a < 4; a++) {
    const v = q[o + a];
    if (v > max) {
      max = v;
      best = a;
      count = 1;
    } else if (v === max && rand() * ++count < 1) {
      best = a;
    }
  }
  return best;
}

/** One move of the agent. Returns true when that move ended an episode. */
export function step(env: Env, agent: Agent, rand: Rand): boolean {
  const hp = HYPERPARAMS[agent.variant];
  const s = agent.state;
  const a = chooseAction(agent, s, rand);
  const options = env.next[s][a];
  const s2 = options[pickOutcome(env, rand)];
  const reward = s2 === env.goal ? 1 : 0;
  let future = 0;
  if (!env.terminal[s2]) {
    const o = s2 * 4;
    const q = agent.q;
    future = Math.max(q[o], q[o + 1], q[o + 2], q[o + 3]);
  }
  const i = s * 4 + a;
  agent.q[i] =
    (1 - hp.alpha) * agent.q[i] + hp.alpha * (reward + hp.gamma * future);
  agent.visits[s]++;
  agent.tries[i]++;
  agent.state = s2;
  agent.t++;
  agent.trail.push(s2);

  if (!env.terminal[s2] && agent.t < env.limit) return false;

  const won = s2 === env.goal;
  agent.episodes++;
  if (won) {
    agent.wins++;
    if (agent.firstWin === null) agent.firstWin = agent.episodes;
  }
  agent.recent.push(won ? 1 : 0);
  if (agent.recent.length > 100) agent.recent.shift();
  agent.lastTrail = agent.trail;
  agent.lastWon = won;
  agent.state = env.start;
  agent.t = 0;
  agent.trail = [env.start];
  return true;
}

/** Finish the episode under way. Returns true if it reached the goal. */
export function runEpisode(env: Env, agent: Agent, rand: Rand): boolean {
  while (!step(env, agent, rand)) {
    // keep moving
  }
  return agent.lastWon;
}

/** The square an action aims for, ignoring slips. */
export function intendedMove(env: Env, s: number, a: number): number {
  const options = env.next[s][a];
  return options[options.length === 1 ? 0 : 1];
}

/** What the agent thinks a square is worth: its best learned move value. */
export function stateValue(q: Float64Array, s: number): number {
  const o = s * 4;
  return Math.max(q[o], q[o + 1], q[o + 2], q[o + 3]);
}

export interface Route {
  /** Squares from the start, following the arrows. */
  cells: number[];
  /** Where following the arrows ends up. */
  end: "goal" | "hole" | "loop";
}

/**
 * Follow the arrows from the start, as if the ice were solid, until the route
 * reaches the goal, falls in a hole or comes back to a square it has seen.
 */
export function greedyRoute(env: Env, policy: Int32Array): Route {
  const cells = [env.start];
  const seen = new Set(cells);
  let s = env.start;
  for (;;) {
    const s2 = intendedMove(env, s, policy[s]);
    if (seen.has(s2)) return { cells, end: "loop" };
    cells.push(s2);
    seen.add(s2);
    if (s2 === env.goal) return { cells, end: "goal" };
    if (env.terminal[s2]) return { cells, end: "hole" };
    s = s2;
  }
}

/** Fewest moves from start to goal on solid ice, or null if there is no way. */
export function shortestPath(env: Env): number | null {
  const dist = new Int32Array(env.states).fill(-1);
  dist[env.start] = 0;
  const queue = [env.start];
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i];
    if (s === env.goal) return dist[s];
    if (env.terminal[s]) continue;
    for (let a = 0; a < 4; a++) {
      const s2 = intendedMove(env, s, a);
      if (dist[s2] === -1) {
        dist[s2] = dist[s] + 1;
        queue.push(s2);
      }
    }
  }
  return null;
}
