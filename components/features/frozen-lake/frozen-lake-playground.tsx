"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/utils/cn";
import {
  Dock,
  DockButton,
  DockDivider,
  InfoCard,
  Segmented,
  Stage,
  StatChip,
} from "@/features/playground";
import {
  ACTIONS,
  CLASSIC_4,
  CLASSIC_8,
  HYPERPARAMS,
  MAX_SLIPPERY_SIZE,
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
  type Variant,
} from "./q-learning";

const SIZES = [4, 6, 8, 10, 12];

const SPEEDS = {
  steps: { label: "Step by step", unit: "step", perSecond: 8 },
  normal: { label: "Normal", unit: "episode", perSecond: 20 },
  fast: { label: "Fast", unit: "episode", perSecond: 200 },
} as const;
type Speed = keyof typeof SPEEDS;

/** Stop on its own after this many episodes without mastering the lake. */
const EPISODE_CAP = 2000;
/** On slippery ice, mastered once the arrows win this share of the best odds. */
const MASTERY = 0.9;

/**
 * Solid ice is mastered once the arrows trace a shortest route to the flag.
 * Slippery ice is mastered once following them wins nearly as often as
 * anything could.
 */
function mastered(sim: Sim, policy: Int32Array) {
  if (sim.lake.slippery)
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

function makeSim(lake: Lake, variant: Variant, agent?: Agent, oldEnv?: Env) {
  const env = buildEnv(lake);
  const next =
    agent && oldEnv && agent.variant === variant
      ? adaptAgent(agent, oldEnv, env)
      : createAgent(env, variant);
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

export function FrozenLakePlayground() {
  const [variant, setVariant] = useState<Variant>("fixed");
  const [speed, setSpeed] = useState<Speed>("normal");
  const [running, setRunning] = useState(false);
  const [stopReason, setStopReason] = useState<"mastered" | "cap" | null>(null);
  const [, setFrame] = useState(0);
  const rerender = useCallback(() => setFrame((f) => f + 1), []);

  const simRef = useRef<Sim | null>(null);
  if (simRef.current === null) {
    simRef.current = makeSim(lakeFromRows(CLASSIC_8), "fixed");
  }
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const replaceSim = useCallback(
    (sim: Sim) => {
      simRef.current = sim;
      setStopReason(null);
      if (!sim.reachable) setRunning(false);
      rerender();
    },
    [rerender]
  );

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
      replaceSim(
        makeSim({ ...cur.lake, cells }, cur.agent.variant, cur.agent, cur.env)
      );
    },
    [replaceSim]
  );

  const paintRef = useRef<{ to: Cell; last: number } | null>(null);
  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest("[data-cell]");
    if (!el) return null;
    return Number(el.getAttribute("data-cell"));
  };
  const onPointerDown = (e: React.PointerEvent) => {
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

  const changeSize = (n: number) => {
    setFocusIdx(1);
    setInspectIdx(null);
    replaceSim(makeSim(lakeForSize(n), variant));
  };
  const changeVariant = (v: Variant) => {
    setVariant(v);
    replaceSim(makeSim(lake, v));
  };
  const toggleSlippery = () =>
    replaceSim(makeSim({ ...lake, slippery: !lake.slippery }, variant));
  const forget = () => replaceSim(makeSim(lake, variant));
  const newLake = () =>
    replaceSim(
      makeSim(randomLake(size, 0.18, Math.random, lake.slippery), variant)
    );
  const clearHoles = () =>
    replaceSim(makeSim(emptyLake(size, lake.slippery), variant));
  const toggleRunning = () => {
    if (!running && (stopReason || agent.episodes >= EPISODE_CAP)) {
      // Starting again after it stopped on its own begins a fresh agent.
      if (agent.episodes >= EPISODE_CAP || stopReason === "mastered") {
        replaceSim(makeSim(lake, variant));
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
  // Once solid ice is learned, park the agent on the flag its route reaches,
  // rather than wherever its last exploring episode happened to end.
  const learnedSolid = stopReason === "mastered" && !lake.slippery;
  const goalCell = lake.cells.indexOf("G");
  const agentAt = stepping
    ? agent.state
    : learnedSolid
      ? goalCell
      : trail.length
        ? trail[trail.length - 1]
        : env.start;
  // On slippery ice the arrows are not a route: a move often slips.
  const route = started && !lake.slippery ? greedyRoute(env, policy) : null;
  const routeMoves =
    route && route.end === "goal" ? route.cells.length - 1 : null;

  // Shade each square the agent has explored. Before its first win a faint
  // tint marks where it has been. After that, on solid ice, squares are
  // ranked by what the agent thinks they are worth, so the slope down to the
  // flag shows; on slippery ice the shade is the exact chance of reaching the
  // flag from that square by following the arrows.
  const odds = useMemo(
    () =>
      lake.slippery && agent.firstWin !== null
        ? chanceByState(env, policy)
        : null,
    [lake.slippery, agent.firstWin, env, policy]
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
  const hp = HYPERPARAMS[variant];
  const canSlip = size <= MAX_SLIPPERY_SIZE;
  const shrink = Math.round((1 - hp.gamma) * 100);
  const tripMoves =
    lake.slippery && odds && chance > 0 ? movesPerWin(env, policy) : null;
  const done = stopReason === "mastered";

  let status: string;
  if (!reachable) status = "No way from start to goal. Erase a hole.";
  else if (done) {
    const learned = `Learned it in ${sim.masteredAt?.toLocaleString()} episodes.`;
    if (lake.slippery)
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
  else if (!started) status = "Draw holes on the ice, then press Train.";
  else status = "Paused.";

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <div>
        <Stage label="Frozen Lake">
          <div className="mb-4 flex flex-wrap justify-center gap-x-5 gap-y-1">
            <StatChip
              label="Episodes"
              value={agent.episodes.toLocaleString()}
            />
            <StatChip
              label="Wins, last 100"
              value={agent.recent.length ? pct(winRate) : "–"}
            />
            {lake.slippery ? (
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

          <div className="mx-auto w-full max-w-[30rem] rounded-lg border border-stone-200 bg-[#f3f6f8] p-2 sm:p-3 dark:border-stone-700 dark:bg-[#262f36]">
            <div className="relative">
              <div
                role="grid"
                aria-label={`Frozen lake, ${size} by ${size}. Arrow keys move, Enter toggles a hole.`}
                className="grid touch-none gap-px overflow-hidden rounded-[6px] bg-[#cbe2ee] ring-1 ring-[#b3d4e4] select-none dark:bg-[#15293a] dark:ring-[#2f4b5f]"
                style={{
                  gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endPaint}
                onPointerCancel={endPaint}
                onPointerLeave={() => {
                  endPaint();
                  setInspectIdx(null);
                }}
              >
                {lake.cells.map((cell, idx) => {
                  const visited = agent.visits[idx] > 0;
                  const onTrail = trailSet.has(idx) && cell !== "H";
                  const label =
                    cell === "S"
                      ? "Start"
                      : cell === "G"
                        ? "Goal"
                        : cell === "H"
                          ? "Hole"
                          : visited
                            ? `Ice, agent goes ${ACTIONS[policy[idx]]}`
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
                      tabIndex={idx === focusIdx ? 0 : -1}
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
                          : cell === "G"
                            ? "bg-[#f3f6f8] text-emerald-700 dark:bg-[#262f36] dark:text-emerald-300"
                            : cell === "S"
                              ? "bg-[#f3f6f8] text-sky-900 dark:bg-[#262f36] dark:text-sky-100"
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
                      {cell === "S" && <span aria-hidden>S</span>}
                      {cell === "G" && <FlagIcon />}
                      {cell === "F" && visited && (
                        <ArrowIcon action={policy[idx]} />
                      )}
                      {onTrail && idx !== agentAt && (
                        <span
                          aria-hidden
                          className="absolute h-[18%] w-[18%] rounded-full bg-orange-400/80"
                        />
                      )}
                      {idx === agentAt && (agent.episodes > 0 || stepping) && (
                        <span
                          aria-hidden
                          className="absolute h-1/2 w-1/2 rounded-full bg-orange-500 shadow ring-2 ring-white dark:ring-stone-900"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              {route && route.cells.length > 1 && (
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
        </Stage>

        <Dock label="Training">
          <DockButton
            variant="primary"
            onClick={toggleRunning}
            disabled={!reachable}
          >
            {running ? "Pause" : started && !stopReason ? "Resume" : "Train"}
          </DockButton>
          <DockButton onClick={forget}>Forget</DockButton>
          <DockDivider />
          {(Object.keys(SPEEDS) as Speed[]).map((k) => (
            <DockButton
              key={k}
              pressed={speed === k}
              onClick={() => setSpeed(k)}
            >
              {SPEEDS[k].label}
            </DockButton>
          ))}
          <DockDivider />
          <DockButton onClick={newLake}>Random lake</DockButton>
          <DockButton onClick={clearHoles}>Clear holes</DockButton>
        </Dock>
      </div>

      <aside className="space-y-4">
        <InfoCard title={lake.slippery ? "Why these arrows" : "Why this route"}>
          <WhyItWorks
            slippery={lake.slippery}
            variant={variant}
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
        </InfoCard>

        <InfoCard title="The lake">
          <div className="space-y-4">
            <Segmented
              label="Size"
              value={String(size)}
              onChange={(v) => changeSize(Number(v))}
              options={SIZES.map((n) => ({ value: String(n), label: `${n}` }))}
            />
            <Segmented
              label="Ice"
              value={lake.slippery ? "slippery" : "solid"}
              onChange={(v) => {
                if ((v === "slippery") !== lake.slippery) toggleSlippery();
              }}
              options={[
                { value: "solid", label: "Solid" },
                { value: "slippery", label: "Slippery", disabled: !canSlip },
              ]}
              hint={
                canSlip
                  ? undefined
                  : `Slippery ice is for ${MAX_SLIPPERY_SIZE}x${MAX_SLIPPERY_SIZE} and smaller.`
              }
            />
            <Segmented
              label="Agent"
              value={variant}
              onChange={changeVariant}
              options={[
                { value: "fixed", label: "Hopeful" },
                { value: "original", label: "2021 original" },
              ]}
            />
          </div>
        </InfoCard>
      </aside>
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

function FlagIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3/5 w-3/5">
      <path
        d="M4 2v12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M4.5 2.5h7l-2 2.75 2 2.75h-7z" fill="currentColor" />
    </svg>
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
        strokeWidth="0.35"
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

/** A loose chip of ice floating in the water. */
const FLOES = [
  "M9.4 9.2 11 8.5l.8 1.2-1.5.9z",
  "M5.2 6.4l1.4-.5.5 1-1.3.6z",
  "M7.8 10.6l1.7-.2.2 1.1-1.6.2z",
];

function OpenWater({ idx }: { idx: number }) {
  const v = variantOf(idx, WATER.length);
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className="absolute inset-0 h-full w-full"
    >
      <path
        d={WATER[v]}
        strokeWidth="0.8"
        strokeLinejoin="round"
        className="fill-[#1d4a68] stroke-white dark:fill-[#061019] dark:stroke-[#5b8199]"
      />
      <path d={FLOES[v]} className="fill-[#cfe6f2] dark:fill-[#3a5a6e]" />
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
  slippery,
  variant,
  shrink,
  fewest,
  tripMoves,
}: {
  slippery: boolean;
  variant: Variant;
  shrink: number;
  fewest: number | null;
  tripMoves: number | null;
}) {
  if (variant === "original")
    return (
      <div className="space-y-2">
        <p>
          The 2021 agent starts every estimate at 0 and breaks ties by taking
          the first move, which is left. On solid ice no move looks better than
          another until it reaches the flag, so it pushes left into the wall and
          never gets there.
        </p>
        <p>Switch back to the hopeful agent to watch it learn.</p>
      </div>
    );
  if (slippery)
    return (
      <div className="space-y-2">
        <p>
          On slippery ice a move goes the intended way only a third of the time,
          and slides to one side or the other the rest. Each square&apos;s shade
          is its chance of reaching the flag from there by following the arrows,
          so a deeper blue means better odds.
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
        Reaching the flag is worth 1, and each extra move cuts that by {shrink}
        %. So squares nearer the flag are worth more, and show a deeper blue.
      </p>
      <p>
        Each arrow points to the move worth the most, so following the arrows
        from S runs downhill to the flag. The line traces that route and turns
        green once it gets there.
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
            {agent.variant === "fixed" &&
              " Untried moves start at 1, so it tries each one."}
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
