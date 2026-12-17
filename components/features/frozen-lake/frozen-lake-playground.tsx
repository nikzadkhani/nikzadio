"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/utils/cn";
import {
  Dock,
  DockButton,
  InfoCard,
  Segmented,
  Slider,
  Stage,
  StatChip,
  motion,
} from "@/features/playground";
import {
  ACTIONS,
  CLASSIC_4,
  CLASSIC_8,
  HYPERPARAMS,
  MAX_SLIPPERY_SIZE,
  pickOutcome,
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
  randomLake,
  runEpisode,
  shortestPath,
  stateValue,
  step,
  successChance,
  type Agent,
  type Cell,
  type Env,
  type Lake,
} from "./q-learning";

const SIZES = [4, 6, 8, 10, 12];

const SPEEDS = {
  steps: { label: "Step by step", unit: "step", perSecond: 8 },
  normal: { label: "Normal", unit: "episode", perSecond: 20 },
  fast: { label: "Fast", unit: "episode", perSecond: 200 },
} as const;
type Speed = keyof typeof SPEEDS;

/** The slip chance slider, in percent. */
const SLIP_MAX = 60;
const SLIP_STEP = 10;

/** Stop on its own after this many episodes without mastering the lake. */
const EPISODE_CAP = 2000;
/** On slippery ice, mastered once the arrows win this share of the best odds. */
const MASTERY = 0.9;

/**
 * Solid ice is mastered once the arrows trace a shortest route to the igloo.
 * Slippery ice is mastered once following them wins nearly as often as
 * anything could.
 */
function mastered(sim: Sim, policy: Int32Array) {
  if (sim.lake.slip > 0)
    return sim.best > 0 && sim.chance >= MASTERY * sim.best;
  const route = greedyRoute(sim.env, policy);
  return route.end === "goal" && route.cells.length - 1 === sim.fewest;
}

interface Sim {
  lake: Lake;
  env: Env;
  agent: Agent;
  best: number;
  reachable: boolean;
  chance: number;
  /** Fewest moves from start to goal, ignoring slips. */
  fewest: number | null;
  masteredAt: number | null;
}

function lakeForSize(size: number): Lake {
  if (size === 8) return lakeFromRows(CLASSIC_8);
  if (size === 4) return lakeFromRows(CLASSIC_4);
  return randomLake(size, 0.15, Math.random);
}

function makeSim(lake: Lake, agent?: Agent, oldEnv?: Env) {
  const env = buildEnv(lake);
  const next =
    agent && oldEnv
      ? adaptAgent(agent, oldEnv, env)
      : createAgent(env, "fixed");
  const reachable = goalReachable(lake);
  return {
    lake,
    env,
    agent: next,
    best: reachable ? successChance(env) : 0,
    reachable,
    chance: successChance(env, greedyPolicy(next.q, env.states)),
    fewest: shortestPath(env),
    masteredAt: null,
  } satisfies Sim;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

type Mode = "play" | "learn";
type Mood = "idle" | "slid" | "bump" | "splash" | "home";

/** The visitor's own penguin in Try it yourself. */
interface Play {
  pos: number;
  moves: number;
  trail: number[];
  mood: Mood;
  /** The way the last move went, so the penguin leans into a slide. */
  went: number | null;
  note: string | null;
  splashes: number;
  homes: number;
  /** Counts fresh starts, so a penguin back at the start appears there. */
  life: number;
}

const freshPlay = (env: Env, keep?: Play): Play => ({
  pos: env.start,
  moves: 0,
  trail: [env.start],
  mood: "idle",
  went: null,
  note: null,
  splashes: keep?.splashes ?? 0,
  homes: keep?.homes ?? 0,
  life: (keep?.life ?? 0) + 1,
});

const DIRECTIONS = ["left", "down", "right", "up"];
const KEY_ACTIONS: Record<string, number> = {
  ArrowLeft: 0,
  ArrowDown: 1,
  ArrowRight: 2,
  ArrowUp: 3,
  a: 0,
  s: 1,
  d: 2,
  w: 3,
};
/** How long the penguin stays in the water before climbing out at the start. */
const SPLASH_MS = 900;

export function FrozenLakePlayground() {
  const [speed, setSpeed] = useState<Speed>("normal");
  const [running, setRunning] = useState(false);
  const [stopReason, setStopReason] = useState<"mastered" | "cap" | null>(null);
  const [mode, setMode] = useState<Mode>("play");
  const [, setFrame] = useState(0);
  const rerender = useCallback(() => setFrame((f) => f + 1), []);

  const simRef = useRef<Sim | null>(null);
  if (simRef.current === null) {
    simRef.current = makeSim(lakeFromRows(CLASSIC_8));
  }
  const speedRef = useRef(speed);
  speedRef.current = speed;

  // Try it yourself: the visitor's penguin. Kept in a ref too, so a move can
  // roll the dice once, outside React's state updater.
  const [play, setPlay] = useState<Play>(() => freshPlay(simRef.current!.env));
  const playRef = useRef(play);
  const commitPlay = useCallback((p: Play) => {
    playRef.current = p;
    setPlay(p);
  }, []);

  const replaceSim = useCallback(
    (sim: Sim) => {
      simRef.current = sim;
      setStopReason(null);
      if (!sim.reachable) setRunning(false);
      commitPlay(
        freshPlay(sim.env, { ...playRef.current, splashes: 0, homes: 0 })
      );
      rerender();
    },
    [rerender, commitPlay]
  );

  const movePenguin = useCallback(
    (a: number) => {
      const { env } = simRef.current!;
      let cur = playRef.current;
      if (cur.mood === "splash") return;
      if (cur.mood === "home") cur = freshPlay(env, cur);
      const options = env.next[cur.pos][a];
      const pick = pickOutcome(env, Math.random);
      const to = options[pick];
      // On slippery ice the options are: slide one way, go straight, slide
      // the other way.
      const went =
        options.length === 1 || pick === 1 ? a : (a + (pick === 0 ? 3 : 1)) % 4;
      const slid = went !== a;
      const base = {
        ...cur,
        pos: to,
        moves: cur.moves + 1,
        trail: [...cur.trail, to],
        went,
      };
      if (env.cells[to] === "H") {
        commitPlay({
          ...base,
          mood: "splash",
          note: slid
            ? `It slid ${DIRECTIONS[went]} into a hole. Splash! Back to the start.`
            : "Splash! That was a hole. Back to the start.",
          splashes: cur.splashes + 1,
        });
      } else if (to === env.goal) {
        commitPlay({
          ...base,
          mood: "home",
          note: null,
          homes: cur.homes + 1,
        });
      } else if (to === cur.pos) {
        commitPlay({
          ...base,
          mood: "bump",
          note: slid
            ? `It slid ${DIRECTIONS[went]} into the edge and stayed put.`
            : "Bonk. That's the edge of the lake.",
        });
      } else {
        commitPlay({
          ...base,
          mood: slid ? "slid" : "idle",
          note: slid ? `Whee! It slid ${DIRECTIONS[went]} instead.` : null,
        });
      }
    },
    [commitPlay]
  );

  // After a splash the penguin climbs out back at the start.
  useEffect(() => {
    if (play.mood !== "splash") return;
    const timer = setTimeout(() => {
      const p = playRef.current;
      commitPlay({
        ...freshPlay(simRef.current!.env, p),
        note: p.note,
      });
    }, SPLASH_MS);
    return () => clearTimeout(timer);
  }, [play.mood, commitPlay]);

  // Arrow keys (or WASD) steer the penguin while the page itself, the lake or
  // one of the plain buttons has focus, so nobody has to click into the lake
  // first. Controls that use arrow keys themselves, like the toggles and the
  // slider, keep them.
  const rootRef = useRef<HTMLDivElement>(null);
  const playAreaRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => {
    if (mode !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const a = KEY_ACTIONS[e.key];
      if (a === undefined) return;
      const t = e.target as HTMLElement | null;
      const steers =
        t === document.body ||
        (!!t && !!playAreaRef.current?.contains(t)) ||
        (!!t &&
          !!rootRef.current?.contains(t) &&
          t.tagName === "BUTTON" &&
          !t.getAttribute("role"));
      if (!steers) return;
      e.preventDefault();
      movePenguin(a);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, movePenguin]);

  // After a click or tap on a control, hand focus back to the lake, so the
  // arrow keys steer the penguin and leave the toggle that was clicked alone.
  // Keyboard presses (detail 0) keep focus where the visitor put it.
  const onClickControl = (e: React.MouseEvent) => {
    if (e.detail === 0) return;
    const t = e.target as HTMLElement;
    if (!t.closest("button, input") || t.closest("[data-cell]")) return;
    requestAnimationFrame(() => {
      if (modeRef.current === "play")
        gridRef.current?.focus({ preventScroll: true });
    });
  };

  // Training loop: a fixed number of moves or episodes per second, so
  // visitors can watch it learn instead of seeing the answer appear at once.
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    let lastEval = 0;
    let budget = 0;
    const loop = (now: number) => {
      const sim = simRef.current!;
      const rate = SPEEDS[speedRef.current];
      budget += (Math.min(now - last, 100) / 1000) * rate.perSecond;
      last = now;
      let n = Math.min(Math.floor(budget), 500);
      budget -= Math.floor(budget);
      // Never run past the cap, so the counter stops where the page says.
      if (rate.unit === "episode")
        n = Math.min(n, Math.max(0, EPISODE_CAP - sim.agent.episodes));
      const rand = Math.random;
      for (let i = 0; i < n; i++) {
        if (rate.unit === "step") step(sim.env, sim.agent, rand);
        else runEpisode(sim.env, sim.agent, rand);
      }
      const atCap = sim.agent.episodes >= EPISODE_CAP;
      if ((n > 0 && now - lastEval > 200) || atCap) {
        lastEval = now;
        const policy = greedyPolicy(sim.agent.q, sim.env.states);
        sim.chance = successChance(sim.env, policy);
        let stop: "mastered" | "cap" | null = null;
        if (mastered(sim, policy)) {
          sim.masteredAt = sim.agent.episodes;
          stop = "mastered";
        } else if (sim.agent.episodes >= EPISODE_CAP) stop = "cap";
        if (stop) {
          // Stop right here, so the lake on screen is the one that passed.
          setStopReason(stop);
          setRunning(false);
          rerender();
          return;
        }
      }
      rerender();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, rerender]);

  const sim = simRef.current;
  const { lake, env, agent, best, reachable, chance } = sim;
  const size = lake.size;

  // ---- Editing the lake ----

  const setCell = useCallback(
    (idx: number, to: Cell) => {
      const cur = simRef.current!;
      const c = cur.lake.cells[idx];
      if (c === "S" || c === "G" || c === to) return;
      const cells = [...cur.lake.cells];
      cells[idx] = to;
      replaceSim(makeSim({ ...cur.lake, cells }, cur.agent, cur.env));
    },
    [replaceSim]
  );

  const paintRef = useRef<{ to: Cell; last: number } | null>(null);
  const swipeRef = useRef<{ x: number; y: number; idx: number | null } | null>(
    null
  );
  const cellAt = (x: number, y: number) => {
    // jsdom has no elementFromPoint.
    const el = document.elementFromPoint?.(x, y)?.closest("[data-cell]");
    if (!el) return null;
    return Number(el.getAttribute("data-cell"));
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (mode === "play") {
      e.preventDefault();
      swipeRef.current = {
        x: e.clientX,
        y: e.clientY,
        idx: cellAt(e.clientX, e.clientY),
      };
      return;
    }
    const idx = cellAt(e.clientX, e.clientY);
    if (idx === null) return;
    const c = simRef.current!.lake.cells[idx];
    if (c === "S" || c === "G") return;
    e.preventDefault();
    const to: Cell = c === "H" ? "F" : "H";
    paintRef.current = { to, last: idx };
    setCell(idx, to);
  };
  const [inspectIdx, setInspectIdx] = useState<number | null>(null);
  const onPointerMove = (e: React.PointerEvent) => {
    if (mode === "play") return;
    const paint = paintRef.current;
    const idx = cellAt(e.clientX, e.clientY);
    if (!paint) {
      if (e.pointerType === "mouse") setInspectIdx(idx);
      return;
    }
    if (idx === null || idx === paint.last) return;
    paint.last = idx;
    setCell(idx, paint.to);
  };
  const endPaint = () => {
    paintRef.current = null;
    swipeRef.current = null;
  };
  // A swipe moves the penguin that way. A tap moves it one square toward the
  // square that was tapped.
  const onPointerUp = (e: React.PointerEvent) => {
    const swipe = swipeRef.current;
    endPaint();
    if (mode !== "play" || !swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 24) {
      movePenguin(
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 0) : dy > 0 ? 1 : 3
      );
      return;
    }
    if (swipe.idx === null) return;
    const from = playRef.current.pos;
    const dr = Math.floor(swipe.idx / size) - Math.floor(from / size);
    const dc = (swipe.idx % size) - (from % size);
    if (dr === 0 && dc === 0) return;
    movePenguin(
      Math.abs(dc) >= Math.abs(dr) ? (dc > 0 ? 2 : 0) : dr > 0 ? 1 : 3
    );
  };

  // Keyboard: arrow keys move between squares, Enter or Space toggles a hole.
  const [focusIdx, setFocusIdx] = useState(1);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onCellKey = (e: React.KeyboardEvent, idx: number) => {
    const r = Math.floor(idx / size);
    const c = idx % size;
    let next = idx;
    if (e.key === "ArrowLeft") next = r * size + Math.max(c - 1, 0);
    else if (e.key === "ArrowRight")
      next = r * size + Math.min(c + 1, size - 1);
    else if (e.key === "ArrowUp") next = Math.max(r - 1, 0) * size + c;
    else if (e.key === "ArrowDown") next = Math.min(r + 1, size - 1) * size + c;
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setCell(idx, lake.cells[idx] === "H" ? "F" : "H");
      return;
    } else return;
    e.preventDefault();
    setFocusIdx(next);
    cellRefs.current[next]?.focus();
  };

  // ---- Controls ----

  const changeMode = (m: Mode) => {
    setMode(m);
    setRunning(false);
    setInspectIdx(null);
  };
  const startOver = () =>
    commitPlay(freshPlay(env, { ...playRef.current, splashes: 0, homes: 0 }));
  const changeSize = (n: number) => {
    setFocusIdx(1);
    setInspectIdx(null);
    replaceSim(
      makeSim({
        ...lakeForSize(n),
        slip: n <= MAX_SLIPPERY_SIZE ? lake.slip : 0,
      })
    );
  };
  // A new slip chance changes what every move does, so the penguin starts
  // learning again from scratch.
  const changeSlip = (percent: number) =>
    replaceSim(makeSim({ ...lake, slip: percent / 100 }));
  const forget = () => replaceSim(makeSim(lake));
  const newLake = () =>
    replaceSim(makeSim(randomLake(size, 0.18, Math.random, lake.slip)));
  const clearHoles = () => replaceSim(makeSim(emptyLake(size, lake.slip)));
  const toggleRunning = () => {
    if (!running && (stopReason || agent.episodes >= EPISODE_CAP)) {
      // Starting again after it stopped on its own begins a fresh agent.
      if (agent.episodes >= EPISODE_CAP || stopReason === "mastered") {
        replaceSim(makeSim(lake));
      }
    }
    setStopReason(null);
    setRunning((r) => !r);
  };

  // ---- What to draw ----

  const policy = useMemo(
    () => greedyPolicy(agent.q, env.states),
    // agent.q changes in place; re-derive on every frame we render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agent, env, agent.episodes, agent.t]
  );
  const stepping = running && speed === "steps";
  const trail = stepping ? agent.trail : agent.lastTrail;
  const trailSet = new Set(stepping ? trail : []);
  const fewest = sim.fewest;
  const started = agent.episodes > 0 || agent.t > 0;
  // Once solid ice is learned, park the penguin at the igloo its route reaches,
  // rather than wherever its last exploring episode happened to end.
  const slippery = lake.slip > 0;
  const slipPercent = Math.round(lake.slip * 100);
  const learnedSolid = stopReason === "mastered" && !slippery;
  const goalCell = lake.cells.indexOf("G");
  const agentAt = stepping
    ? agent.state
    : learnedSolid
      ? goalCell
      : trail.length
        ? trail[trail.length - 1]
        : env.start;
  // On slippery ice the arrows are not a route: a move often slips.
  const route = started && !slippery ? greedyRoute(env, policy) : null;
  const routeMoves =
    route && route.end === "goal" ? route.cells.length - 1 : null;

  // Shade each square the agent has explored. Before its first win a faint
  // tint marks where it has been. After that, on solid ice, squares are
  // ranked by what the agent thinks they are worth, so the slope down to the
  // igloo shows; on slippery ice the shade is the exact chance of reaching the
  // igloo from that square by following the arrows.
  const odds = useMemo(
    () =>
      slippery && agent.firstWin !== null ? chanceByState(env, policy) : null,
    [slippery, agent.firstWin, env, policy]
  );
  const explored: number[] = [];
  for (let s = 0; s < env.states; s++) {
    if (!env.terminal[s] && agent.visits[s]) explored.push(s);
  }
  const shade = new Float64Array(env.states);
  if (agent.firstWin === null) {
    for (const s of explored) shade[s] = 0.12;
  } else if (odds) {
    for (const s of explored) shade[s] = 0.06 + 0.64 * odds[s];
  } else {
    const value = (s: number) => stateValue(agent.q, s);
    const ranked = [...explored].sort((a, b) => value(a) - value(b));
    let rank = 0;
    ranked.forEach((s, i) => {
      // Squares worth the same get the same shade.
      if (i > 0 && value(s) > value(ranked[i - 1]) + 1e-12) rank = i;
      shade[s] =
        0.08 + 0.62 * (ranked.length > 1 ? rank / (ranked.length - 1) : 1);
    });
  }
  const winRate = agent.recent.length
    ? agent.recent.reduce((a, b) => a + b, 0) / agent.recent.length
    : 0;
  const hp = HYPERPARAMS.fixed;
  const canSlip = size <= MAX_SLIPPERY_SIZE;
  const shrink = Math.round((1 - hp.gamma) * 100);
  const tripMoves =
    slippery && odds && chance > 0 ? movesPerWin(env, policy) : null;
  const done = stopReason === "mastered";

  let status: string;
  if (!reachable) status = "No way home on this lake. Erase a hole.";
  else if (done) {
    const learned = `It learned the way home in ${sim.masteredAt?.toLocaleString()} episodes.`;
    if (slippery)
      status = `${learned} Following the arrows wins ${pct(chance)} of the time, and the best possible is ${pct(best)}.`;
    else if (routeMoves !== null && routeMoves === fewest)
      status = `${learned} Its route takes ${routeMoves} moves, the fewest possible.`;
    else if (routeMoves !== null)
      status = `${learned} Its route takes ${routeMoves} moves; the fewest possible is ${fewest}.`;
    else status = learned;
  } else if (stopReason === "cap")
    status =
      agent.wins === 0
        ? `Still no win after ${EPISODE_CAP.toLocaleString()} episodes.`
        : `Stopped after ${EPISODE_CAP.toLocaleString()} episodes.`;
  else if (running) status = "Training…";
  else if (!started)
    status =
      "Press Train and watch it learn. Tap the ice to add or remove holes.";
  else status = "Paused.";

  const playing = mode === "play";
  if (playing) {
    if (!reachable) status = "No way home on this lake. Try a random lake.";
    else if (play.mood === "home")
      status =
        !slippery && play.moves === fewest
          ? `Home in ${play.moves} moves, the fewest possible! Press an arrow to go again.`
          : `Home in ${play.moves} moves! Press an arrow to go again.`;
    else
      status =
        play.note ?? "Move with the arrow keys, a swipe, or the buttons.";
  }

  // Where the penguin stands, and how it feels about it.
  const penguinAt = playing ? play.pos : agentAt;
  const penguinCell = lake.cells[penguinAt];
  const mood: Mood =
    penguinCell === "H"
      ? "splash"
      : penguinCell === "G"
        ? "home"
        : playing
          ? play.mood
          : "idle";
  const went = playing ? play.went : null;
  const glide = playing || stepping;
  const playTrail = new Set(playing ? play.trail : []);

  return (
    <div ref={rootRef} onClick={onClickControl} className="space-y-8">
      <Stage label="Frozen Lake">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
          <div>
            <Segmented
              label="Mode"
              hideLabel
              value={mode}
              onChange={changeMode}
              options={[
                { value: "play", label: "Try it yourself" },
                { value: "learn", label: "Watch it learn" },
              ]}
              className="mx-auto mb-3 w-fit"
            />
            <p className="mx-auto mb-4 max-w-[30rem] text-center text-sm text-stone-600 dark:text-stone-300">
              {playing
                ? "Get the penguin home to its igloo. Fall through a hole and it swims back to the start."
                : "Now the penguin tries on its own. It knows nothing about the lake, and learns only from the times it makes it home."}
              {slippery &&
                ` The ice is slippery: a step slides sideways ${slipPercent}% of the time.`}
            </p>
            {playing ? (
              <div className="mb-4 flex flex-wrap justify-center gap-x-5 gap-y-1">
                <StatChip label="Moves" value={String(play.moves)} />
                <StatChip label="Splashes" value={String(play.splashes)} />
                <StatChip
                  label="Made it home"
                  value={String(play.homes)}
                  tone={play.homes > 0 ? "good" : "neutral"}
                />
              </div>
            ) : (
              <div className="mb-4 flex flex-wrap justify-center gap-x-5 gap-y-1">
                <StatChip
                  label="Episodes"
                  value={agent.episodes.toLocaleString()}
                />
                <StatChip
                  label="Wins, last 100"
                  value={agent.recent.length ? pct(winRate) : "–"}
                />
                {slippery ? (
                  <>
                    <StatChip
                      label="Odds now"
                      value={reachable && started ? pct(chance) : "–"}
                      tone={done ? "good" : "neutral"}
                    />
                    <StatChip
                      label="Best possible"
                      value={reachable ? pct(best) : "–"}
                    />
                  </>
                ) : (
                  <>
                    <StatChip
                      label="Its route"
                      value={
                        !started
                          ? "–"
                          : routeMoves !== null
                            ? `${routeMoves} moves`
                            : "None yet"
                      }
                      tone={
                        routeMoves !== null && routeMoves === fewest
                          ? "good"
                          : "neutral"
                      }
                    />
                    <StatChip
                      label="Fewest possible"
                      value={fewest === null ? "–" : String(fewest)}
                    />
                  </>
                )}
              </div>
            )}

            <div ref={playAreaRef}>
              <div className="mx-auto w-full max-w-[30rem] rounded-lg border border-stone-200 bg-[#f3f6f8] p-2 sm:p-3 dark:border-stone-700 dark:bg-[#262f36]">
                <div className="relative">
                  <div
                    ref={gridRef}
                    role="grid"
                    tabIndex={playing ? 0 : undefined}
                    aria-label={
                      playing
                        ? `Frozen lake, ${size} by ${size}. Arrow keys move the penguin.`
                        : `Frozen lake, ${size} by ${size}. Arrow keys move, Enter toggles a hole.`
                    }
                    className="grid touch-none gap-px overflow-hidden rounded-[6px] bg-[#cbe2ee] ring-1 ring-[#b3d4e4] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 dark:bg-[#15293a] dark:ring-[#2f4b5f] dark:focus-visible:outline-stone-100"
                    style={{
                      gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
                    }}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={endPaint}
                    onPointerLeave={() => {
                      endPaint();
                      setInspectIdx(null);
                    }}
                  >
                    {lake.cells.map((cell, idx) => {
                      const visited = !playing && agent.visits[idx] > 0;
                      const onTrail =
                        (playing ? playTrail : trailSet).has(idx) &&
                        cell !== "H";
                      const label =
                        cell === "S"
                          ? "Start"
                          : cell === "G"
                            ? "Goal"
                            : cell === "H"
                              ? "Hole"
                              : visited
                                ? `Ice, penguin goes ${ACTIONS[policy[idx]]}`
                                : "Ice";
                      return (
                        <button
                          key={idx}
                          type="button"
                          role="gridcell"
                          data-cell={idx}
                          ref={(el) => {
                            cellRefs.current[idx] = el;
                          }}
                          tabIndex={!playing && idx === focusIdx ? 0 : -1}
                          aria-label={label}
                          onKeyDown={(e) => onCellKey(e, idx)}
                          onFocus={() => {
                            setFocusIdx(idx);
                            setInspectIdx(idx);
                          }}
                          onBlur={() => setInspectIdx(null)}
                          className={cn(
                            "relative flex aspect-square items-center justify-center overflow-hidden text-[10px] font-bold focus-visible:z-10",
                            cell === "H"
                              ? "cursor-pointer bg-[#dceef7] dark:bg-[#1c3545]"
                              : cell === "G" || cell === "S"
                                ? "bg-[#f3f6f8] dark:bg-[#262f36]"
                                : "cursor-pointer bg-[#dceef7] dark:bg-[#1c3545]"
                          )}
                        >
                          {cell === "F" && <IceCracks idx={idx} />}
                          {cell === "F" && visited && (
                            <span
                              aria-hidden
                              className="absolute inset-0 bg-sky-400 transition-opacity duration-300 dark:bg-sky-500"
                              style={{ opacity: shade[idx] }}
                            />
                          )}
                          {cell === "H" && <OpenWater idx={idx} />}
                          {cell === "S" && <Footprints />}
                          {cell === "G" && <Igloo />}
                          {cell === "F" && visited && (
                            <ArrowIcon action={policy[idx]} />
                          )}
                          {onTrail && idx !== penguinAt && (
                            <span
                              aria-hidden
                              className="absolute h-[18%] w-[18%] rounded-full bg-orange-400/80"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <Penguin
                    key={
                      playing ? `play-${play.life}` : `learn-${agent.episodes}`
                    }
                    size={size}
                    at={penguinAt}
                    mood={mood}
                    went={went}
                    glide={glide}
                  />
                  {!playing && route && route.cells.length > 1 && (
                    <RouteLine
                      size={size}
                      cells={route.cells}
                      reaches={route.end === "goal"}
                    />
                  )}
                </div>
              </div>
              <p
                className="mx-auto mt-4 min-h-[2.5rem] max-w-[30rem] text-center text-sm text-stone-600 dark:text-stone-300"
                aria-live="polite"
              >
                {status}
              </p>
              {playing && <MovePad onMove={movePenguin} />}
            </div>
          </div>

          <ControlPanel>
            {playing ? (
              <Dock label="Your penguin" className="mt-0">
                <DockButton variant="primary" onClick={startOver}>
                  Start over
                </DockButton>
                <DockButton onClick={newLake}>Random lake</DockButton>
              </Dock>
            ) : (
              <>
                <Dock label="Training" className="mt-0">
                  <DockButton
                    variant="primary"
                    onClick={toggleRunning}
                    disabled={!reachable}
                  >
                    {running
                      ? "Pause"
                      : started && !stopReason
                        ? "Resume"
                        : "Train"}
                  </DockButton>
                  <DockButton onClick={forget}>Forget</DockButton>
                </Dock>
                <Segmented
                  label="Speed"
                  value={speed}
                  onChange={setSpeed}
                  options={(Object.keys(SPEEDS) as Speed[]).map((k) => ({
                    value: k,
                    label: SPEEDS[k].label,
                  }))}
                />
              </>
            )}
            <Segmented
              label="Lake size"
              value={String(size)}
              onChange={(v) => changeSize(Number(v))}
              options={SIZES.map((n) => ({ value: String(n), label: `${n}` }))}
            />
            <Slider
              label="Slip chance"
              value={slipPercent}
              min={0}
              max={SLIP_MAX}
              step={SLIP_STEP}
              format={(v) => `${v}%`}
              onChange={changeSlip}
              disabled={!canSlip}
              hint={
                canSlip ? (
                  <SlipOdds percent={slipPercent} />
                ) : (
                  `Slippery ice is for ${MAX_SLIPPERY_SIZE}x${MAX_SLIPPERY_SIZE} and smaller.`
                )
              }
            />
            {!playing && (
              <Dock label="Lake" className="mt-0">
                <DockButton onClick={newLake}>Random lake</DockButton>
                <DockButton onClick={clearHoles}>Clear holes</DockButton>
              </Dock>
            )}
          </ControlPanel>
        </div>
      </Stage>

      {!playing && (
        <InfoCard title={slippery ? "Why these arrows" : "Why this route"}>
          <div className="grid gap-x-8 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <WhyItWorks
              slip={lake.slip}
              shrink={shrink}
              fewest={fewest}
              tripMoves={tripMoves}
            />
            <MoveValues
              idx={inspectIdx}
              size={size}
              lake={lake}
              agent={agent}
              best={policy}
            />
          </div>
        </InfoCard>
      )}
    </div>
  );
}

/** The controls, beside the lake on wide screens and under it on phones. */
function ControlPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5 border-t border-stone-200 pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 dark:border-stone-800">
      {children}
    </div>
  );
}

/**
 * Where one step can end up for a given slip chance: straight ahead most of
 * the time, and an even share to each side.
 */
function SlipOdds({ percent }: { percent: number }) {
  const side = percent / 2;
  const straight = 100 - percent;
  const fmt = (x: number) => `${Number.isInteger(x) ? x : x.toFixed(1)}%`;
  if (percent === 0)
    return (
      <p data-testid="slip-odds">Solid ice. Every step goes where you aim.</p>
    );
  // Arrow thickness follows the chance, so the likely way looks heavier.
  const width = (p: number) => 1 + (p / 100) * 3.5;
  return (
    <div data-testid="slip-odds" className="mt-1 flex items-center gap-3">
      <svg
        aria-hidden
        viewBox="0 0 64 44"
        className="h-11 w-16 shrink-0 text-stone-700 dark:text-stone-200"
      >
        <circle cx="32" cy="34" r="4" className="fill-current" />
        <g
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            d="M32 28V8m-4.5 4.5L32 8l4.5 4.5"
            strokeWidth={width(straight)}
          />
          <path d="M26 34H8m4.5-4.5L8 34l4.5 4.5" strokeWidth={width(side)} />
          <path
            d="M38 34h18m-4.5-4.5L56 34l-4.5 4.5"
            strokeWidth={width(side)}
          />
        </g>
      </svg>
      <p>
        Aim up and it goes up {fmt(straight)} of the time. It slides left{" "}
        {fmt(side)} and right {fmt(side)} of the time.
      </p>
    </div>
  );
}

const ROTATION = [180, 90, 0, 270]; // left, down, right, up

function ArrowIcon({ action }: { action: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className="relative h-1/2 w-1/2 text-sky-800/60 dark:text-sky-200/60"
      style={{ transform: `rotate(${ROTATION[action]}deg)` }}
    >
      <path
        d="M3 8h9M8.5 4.5 12 8l-3.5 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The penguin's home. */
function Igloo() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-4/5 w-4/5">
      <path
        d="M1.8 13.6a6.2 6.2 0 0 1 12.4 0z"
        strokeWidth="0.6"
        strokeLinejoin="round"
        className="fill-white stroke-[#8fb8cc] dark:fill-[#dce9f1] dark:stroke-[#6d93a8]"
      />
      <path
        d="M2.4 11.2h11.2M3.8 8.8h8.4M5.9 7.6v1.2M10.1 7.6v1.2M4.7 11.2V8.8M11.3 11.2V8.8M8 8.8v1.4M4.6 13.6v-2.4M11.4 13.6v-2.4"
        fill="none"
        strokeWidth="0.45"
        className="stroke-[#8fb8cc] dark:stroke-[#6d93a8]"
      />
      <path
        d="M6.3 13.6v-1.8a1.7 1.7 0 0 1 3.4 0v1.8z"
        className="fill-[#24475c] dark:fill-[#0b1720]"
      />
    </svg>
  );
}

/** Little webbed footprints where the penguin sets off. */
function Footprints() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3/5 w-3/5">
      <path
        d="M6 12.5 4.9 10.8M6 12.5V10.4M6 12.5l1.1-1.7M10 8 8.9 6.3M10 8V5.9M10 8l1.1-1.7"
        fill="none"
        strokeWidth="0.8"
        strokeLinecap="round"
        className="stroke-sky-800/35 dark:stroke-sky-200/35"
      />
    </svg>
  );
}

/** Rotations that put speed lines behind a penguin sliding left, down, right, up. */
const TRAIL_ROTATION = [180, 90, 0, -90];
const LEAN = [-16, 0, 16, 0];

/**
 * The penguin, drawn over the lake so it can slide from square to square.
 * Its mood comes from where it is: in the water it splashes, at the igloo
 * it cheers.
 */
function Penguin({
  size,
  at,
  mood,
  went,
  glide,
}: {
  size: number;
  at: number;
  mood: Mood;
  went: number | null;
  glide: boolean;
}) {
  const clip = useId();
  const row = Math.floor(at / size);
  const col = at % size;
  const box = `calc((100% - ${size - 1}px) / ${size})`;
  const slid = mood === "slid" && went !== null;
  const swim = mood === "splash";
  const cheer = mood === "home";
  const ink = "fill-[#273445] stroke-transparent dark:stroke-[#d6e6ef]";
  return (
    <div
      aria-hidden
      data-testid="penguin"
      data-mood={mood}
      data-at={at}
      className={cn(
        "pointer-events-none absolute flex items-center justify-center",
        glide &&
          "transition-[left,top] duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none"
      )}
      style={{
        left: `calc((100% + 1px) * ${col} / ${size})`,
        top: `calc((100% + 1px) * ${row} / ${size})`,
        width: box,
        height: box,
      }}
    >
      <svg
        viewBox="0 0 32 32"
        className={cn(
          "h-[88%] w-[88%] overflow-visible",
          cheer && "animate-bounce motion-reduce:animate-none"
        )}
      >
        <defs>
          <clipPath id={clip}>
            <rect x="-8" y="-8" width="48" height="30" />
          </clipPath>
        </defs>
        {slid && (
          <g
            transform={`rotate(${TRAIL_ROTATION[went]} 16 16)`}
            strokeWidth="1.3"
            strokeLinecap="round"
            className="stroke-sky-700/60 dark:stroke-sky-200/60"
          >
            <path d="M-3 12h5M-5 17h6M-3 22h5" />
          </g>
        )}
        <g
          transform={slid ? `rotate(${LEAN[went]} 16 29)` : undefined}
          clipPath={swim ? `url(#${clip})` : undefined}
        >
          <g transform={swim ? "translate(0 5)" : undefined}>
            <ellipse
              cx="12"
              cy="29"
              rx="3.2"
              ry="1.6"
              className="fill-amber-500"
            />
            <ellipse
              cx="20"
              cy="29"
              rx="3.2"
              ry="1.6"
              className="fill-amber-500"
            />
            {cheer ? (
              <>
                <ellipse
                  cx="5.6"
                  cy="10.5"
                  rx="2.2"
                  ry="5.2"
                  transform="rotate(-32 5.6 10.5)"
                  strokeWidth="0.9"
                  className={ink}
                />
                <ellipse
                  cx="26.4"
                  cy="10.5"
                  rx="2.2"
                  ry="5.2"
                  transform="rotate(32 26.4 10.5)"
                  strokeWidth="0.9"
                  className={ink}
                />
              </>
            ) : (
              <>
                <ellipse
                  cx="6.8"
                  cy="19"
                  rx="2.2"
                  ry="5.5"
                  transform="rotate(18 6.8 19)"
                  strokeWidth="0.9"
                  className={ink}
                />
                <ellipse
                  cx="25.2"
                  cy="19"
                  rx="2.2"
                  ry="5.5"
                  transform="rotate(-18 25.2 19)"
                  strokeWidth="0.9"
                  className={ink}
                />
              </>
            )}
            <ellipse
              cx="16"
              cy="17.5"
              rx="10"
              ry="11.5"
              strokeWidth="0.9"
              className={ink}
            />
            <ellipse cx="16" cy="19" rx="7" ry="9.5" className="fill-white" />
            {cheer ? (
              <path
                d="M11.6 13.1q1.4-1.9 2.8 0M17.6 13.1q1.4-1.9 2.8 0"
                fill="none"
                strokeWidth="1.1"
                strokeLinecap="round"
                className="stroke-[#111827]"
              />
            ) : mood === "bump" ? (
              <path
                d="M11.8 11.4l2.2 1.3-2.2 1.3M20.2 11.4 18 12.7l2.2 1.3"
                fill="none"
                strokeWidth="1"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-[#111827]"
              />
            ) : (
              <>
                <circle cx="13" cy="12.7" r="1.5" className="fill-[#111827]" />
                <circle cx="19" cy="12.7" r="1.5" className="fill-[#111827]" />
                <circle cx="13.5" cy="12.2" r="0.5" className="fill-white" />
                <circle cx="19.5" cy="12.2" r="0.5" className="fill-white" />
              </>
            )}
            <circle cx="11.4" cy="15.6" r="1.1" className="fill-rose-400/60" />
            <circle cx="20.6" cy="15.6" r="1.1" className="fill-rose-400/60" />
            <path d="M14.3 15h3.4L16 17.1z" className="fill-amber-500" />
          </g>
        </g>
        {swim && (
          <g
            fill="none"
            strokeWidth="1"
            className="stroke-white dark:stroke-[#9ccbe2]"
          >
            <ellipse cx="16" cy="22" rx="10" ry="2.2" />
            <ellipse
              cx="16"
              cy="22"
              rx="10"
              ry="2.2"
              className="motion-reduce:hidden"
            >
              <animate
                attributeName="rx"
                from="10"
                to="16"
                dur="0.9s"
                repeatCount="indefinite"
              />
              <animate
                attributeName="ry"
                from="2.2"
                to="3.6"
                dur="0.9s"
                repeatCount="indefinite"
              />
              <animate
                attributeName="opacity"
                from="0.9"
                to="0"
                dur="0.9s"
                repeatCount="indefinite"
              />
            </ellipse>
          </g>
        )}
      </svg>
    </div>
  );
}

const PAD = [
  { action: 3, label: "Move up", spot: "col-start-2 row-start-1" },
  { action: 0, label: "Move left", spot: "col-start-1 row-start-2" },
  { action: 1, label: "Move down", spot: "col-start-2 row-start-2" },
  { action: 2, label: "Move right", spot: "col-start-3 row-start-2" },
];

/** Buttons to steer the penguin, for thumbs and for anyone without arrow keys. */
function MovePad({ onMove }: { onMove: (action: number) => void }) {
  return (
    <div
      role="group"
      aria-label="Move the penguin"
      className="mx-auto mt-3 grid w-fit grid-cols-3 grid-rows-2 gap-1.5"
    >
      {PAD.map((b) => (
        <button
          key={b.action}
          type="button"
          aria-label={b.label}
          onClick={() => onMove(b.action)}
          className={cn(
            motion,
            b.spot,
            "flex h-11 w-11 touch-manipulation items-center justify-center rounded-full border border-stone-200 bg-stone-100 text-stone-800 hover:border-stone-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 active:bg-stone-200 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:hover:border-stone-600 dark:focus-visible:outline-stone-100 dark:active:bg-stone-700"
          )}
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="h-4 w-4"
            style={{ transform: `rotate(${ROTATION[b.action]}deg)` }}
          >
            <path
              d="M3 8h9M8.5 4.5 12 8l-3.5 3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ))}
    </div>
  );
}

/** A stable small number per square, so each square keeps its own look. */
function variantOf(idx: number, count: number) {
  let x = Math.imul(idx + 1, 374761393);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) % count;
}

/** Hairline cracks in the ice. Some squares are left clear. */
const CRACKS = [
  "M0 5.5 4.5 7l2.5-1.5 3 1.8L16 6",
  "M9 0 8 4.2l2.4 2.6-1 3.4L11 16M8 4.2 4 3",
  "M0 12.5 5 10l3.2 1.1L13 8.5l3 .5",
  "M3 0l1.6 5.3L3 9.5M4.6 5.3 9 6.2",
  "",
  "",
];

function IceCracks({ idx }: { idx: number }) {
  const d = CRACKS[variantOf(idx, CRACKS.length)];
  if (!d) return null;
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
    >
      <path
        d={d}
        fill="none"
        strokeWidth="0.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-white/90 dark:stroke-[#3f6176]"
      />
    </svg>
  );
}

/** Ragged patches of open water where the ice has broken through. */
const WATER = [
  "M2.2 5.4 4.6 2.6l3 .9 2.6-1.4 3.3 1.9.6 3.1 1.5 2.3-1.7 3-3.1 1.7-2.6-.6-2.4 1-2.6-1.9-.4-2.8L1.4 8z",
  "M3 3.6 6.2 2l2.2 1.2L11.9 2l2 2.8-.5 2.6 1.2 2.9-2.4 2.3-.4 2.1-3.4-.6-2.3 1.4-2.2-2-2.6-.8.4-3.2-1.5-2.2 1.6-2.5z",
  "M4.4 2.4 8 3.1l3.1-1.3 2.2 2.5-.3 2.9 1.6 2.2-2.1 2.4.4 2.4-3.3.3-2.3-1.3-2.9 1.2-1.6-2.7.9-2.4-1.9-2.3 1.4-2.5z",
];

function OpenWater({ idx }: { idx: number }) {
  const d = WATER[variantOf(idx, WATER.length)];
  return (
    <svg
      aria-hidden
      viewBox="1 1 14 14"
      className="absolute inset-0 h-full w-full"
    >
      <path
        d={d}
        fill="none"
        strokeWidth="2.4"
        strokeLinejoin="round"
        className="stroke-white dark:stroke-[#5b8199]"
      />
      <path
        d={d}
        strokeWidth="1.2"
        strokeLinejoin="round"
        className="fill-[#1f5677] stroke-[#9ccbe2] dark:fill-[#07141e] dark:stroke-[#2c4a5e]"
      />
    </svg>
  );
}

/** The route the arrows trace from the start, drawn over the lake. */
function RouteLine({
  size,
  cells,
  reaches,
}: {
  size: number;
  cells: number[];
  reaches: boolean;
}) {
  const points = cells
    .map((s) => `${(s % size) + 0.5},${Math.floor(s / size) + 0.5}`)
    .join(" ");
  return (
    <svg
      aria-hidden
      data-testid="route"
      data-reaches={reaches}
      viewBox={`0 0 ${size} ${size}`}
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <polyline
        points={points}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={0.16}
        strokeDasharray={reaches ? undefined : "0.2 0.25"}
        className={
          reaches
            ? "stroke-emerald-500/70 dark:stroke-emerald-400/70"
            : "stroke-orange-500/60"
        }
      />
    </svg>
  );
}

const ARROW_GLYPHS = ["←", "↓", "→", "↑"];

/** Why the arrows and the line are the best the agent can do. */
function WhyItWorks({
  slip,
  shrink,
  fewest,
  tripMoves,
}: {
  slip: number;
  shrink: number;
  fewest: number | null;
  tripMoves: number | null;
}) {
  if (slip > 0)
    return (
      <div className="space-y-2">
        <p>
          On this ice a move goes the way it aims {pct(1 - slip)} of the time,
          and slides to one side or the other the rest. Each square&apos;s shade
          is its chance of reaching the igloo from there by following the
          arrows, so a deeper blue means better odds.
        </p>
        <p>
          The arrows pick the move with the best odds of getting there. Some
          point into a wall: pushing into a wall can only leave it where it is
          or slide it along the wall, so it never slips the other way into a
          hole.
        </p>
        {tripMoves !== null && fewest !== null && (
          <p>
            When it wins it takes about {Math.round(tripMoves)} moves, where
            solid ice would take {fewest}. It gives up speed for safety.
          </p>
        )}
      </div>
    );
  return (
    <div className="space-y-2">
      <p>
        Reaching the igloo is worth 1, and each extra move cuts that by {shrink}
        %. So squares nearer the igloo are worth more, and show a deeper blue.
      </p>
      <p>
        Each arrow points to the move worth the most, so following the arrows
        from the start runs downhill to the igloo. The line traces that route
        and turns green once it gets there.
      </p>
      {fewest !== null && (
        <p>
          The fewest possible, {fewest} moves, comes from a separate search of
          every path, so you can check its route against it.
        </p>
      )}
    </div>
  );
}

/** What the agent has learned about one square: the value of each move. */
function MoveValues({
  idx,
  size,
  lake,
  agent,
  best,
}: {
  idx: number | null;
  size: number;
  lake: Lake;
  agent: Agent;
  best: Int32Array;
}) {
  const cell = idx === null ? null : lake.cells[idx];
  const show =
    idx !== null && (cell === "F" || cell === "S") && agent.visits[idx] > 0;
  // Laid out like a compass: up on top, down below, left and right beside.
  // Two moves that round to the same value look like a tie, so say so.
  let tied = false;
  if (show) {
    const shown = [0, 1, 2, 3]
      .filter((a) => agent.tries[idx * 4 + a] > 0)
      .map((a) => agent.q[idx * 4 + a].toFixed(3))
      .sort()
      .reverse();
    tied = shown.length > 1 && shown[0] === shown[1];
  }
  const spots: Record<number, string> = {
    3: "col-start-2 row-start-1",
    0: "col-start-1 row-start-2",
    2: "col-start-3 row-start-2",
    1: "col-start-2 row-start-3",
  };
  return (
    <div className="mt-3 min-h-[7.5rem] text-[13px] leading-snug text-stone-600 dark:text-stone-400 pointer-coarse:hidden">
      {show ? (
        <>
          <div className="text-[11px] text-stone-500">
            Row {Math.floor(idx / size) + 1}, column {(idx % size) + 1}: what
            each move is worth
          </div>
          <div className="mt-1 grid grid-cols-3 grid-rows-3 gap-0.5 text-center font-mono text-xs tabular-nums">
            {ARROW_GLYPHS.map((glyph, a) => {
              const tried = agent.tries[idx * 4 + a] > 0;
              const chosen = best[idx] === a;
              return (
                <div
                  key={a}
                  data-testid={`move-${a}`}
                  className={cn(
                    "rounded-md py-0.5",
                    spots[a],
                    chosen
                      ? "bg-emerald-100 font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                      : ""
                  )}
                >
                  {glyph} {tried ? agent.q[idx * 4 + a].toFixed(3) : "untried"}
                </div>
              );
            })}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            The arrow takes the highest.
            {tied && " Moves that show the same value are equally good."}
            {" Untried moves start at 1, so it tries each one."}
          </div>
        </>
      ) : (
        <p className="text-[12px] text-stone-500">
          {agent.episodes > 0
            ? "Point at a square it has visited to see what each move from there is worth."
            : "Once it has trained, point at a square to see what each move from there is worth."}
        </p>
      )}
    </div>
  );
}
