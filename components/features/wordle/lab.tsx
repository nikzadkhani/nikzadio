"use client";

// The Wordle lab: every strategy plays the same answer side by side, one
// guess at a time, and a table compares them over the whole answer list.
// All games were played ahead of time by scripts/wordle-bench.ts; this file
// only replays them, so nothing heavy runs in the browser.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Dock,
  DockButton,
  DockDivider,
  Segmented,
  Stage,
  StatChip,
  motion,
} from "@/features/playground";
import { decodeGame, type GamesFile } from "@/lib/wordle/bench-data";
import {
  ALL_GREEN,
  STRATEGIES,
  type Game,
  type StrategyId,
  type Summary,
} from "@/lib/wordle/strategies";
import { cn } from "@/utils/cn";

export const GAMES_URL = "/playground/wordle/games.json";
const STEP_MS = 650;

type Summaries = {
  answerCount: number;
  bankCount: number;
  answers: Summary[];
  bank: Summary[] | null;
};

export function WordleLab({
  summaries,
  gamesBytes,
  answers,
  initialAnswer,
}: {
  summaries: Summaries;
  /** Size of the replay file, for the loading bar. */
  gamesBytes: number;
  /** The answer list, so typing a word can be checked before games load. */
  answers: readonly string[];
  initialAnswer: string;
}) {
  const { data, loaded, failed } = useGames(gamesBytes);
  const [answer, setAnswer] = useState(initialAnswer);
  const [draft, setDraft] = useState(initialAnswer);
  const [selected, setSelected] = useState<StrategyId>("max-position");
  // How many guesses to show. null shows the whole game.
  const [turn, setTurn] = useState<number | null>(null);
  const answerSet = useMemo(() => new Set(answers), [answers]);

  const games = useMemo(() => {
    if (!data) return null;
    const at = data.answers.indexOf(answer);
    if (at < 0) return null;
    const out = {} as Record<StrategyId, Game>;
    for (const { id } of STRATEGIES) {
      out[id] = decodeGame(answer, data.games[id][at]);
    }
    return out;
  }, [data, answer]);

  const longest = games
    ? Math.max(...STRATEGIES.map(({ id }) => games[id].steps.length))
    : 0;
  const playing = turn !== null && turn < longest;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(
      () => setTurn((t) => (t === null ? null : t + 1)),
      STEP_MS
    );
    return () => window.clearTimeout(timer);
  }, [playing, turn]);

  const choose = useCallback((word: string) => {
    setAnswer(word);
    setDraft(word);
    setTurn(null);
  }, []);

  const randomWord = () => {
    let next = answer;
    while (next === answer) {
      next = answers[Math.floor(Math.random() * answers.length)];
    }
    choose(next);
  };

  const draftClean = draft.trim().toLowerCase();
  const draftProblem =
    draftClean.length === 5 && !answerSet.has(draftClean)
      ? "That word isn't on the answer list."
      : null;

  return (
    <div className="space-y-12">
      <div>
        <Stage label="Every strategy on one word" className="min-h-[34rem]">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (answerSet.has(draftClean)) choose(draftClean);
              }}
            >
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-500 dark:text-stone-400">
                  Answer
                </span>
                <input
                  value={draft}
                  maxLength={5}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={draftProblem ? true : undefined}
                  aria-describedby="wordle-answer-hint"
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^a-z]/gi, "");
                    setDraft(v);
                    const w = v.toLowerCase();
                    if (w.length === 5 && answerSet.has(w)) choose(w);
                  }}
                  className={cn(
                    motion,
                    "h-9 w-28 rounded-lg border border-stone-200 bg-white px-3 font-mono text-sm tracking-[0.2em] text-stone-900 lowercase outline-none focus-visible:border-teal-700 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-100 dark:focus-visible:border-teal-400"
                  )}
                />
              </label>
              <p
                id="wordle-answer-hint"
                className={cn(
                  "pb-2 text-xs",
                  draftProblem
                    ? "text-stone-900 dark:text-stone-100"
                    : "text-stone-500 dark:text-stone-400"
                )}
              >
                {draftProblem ??
                  `Any of the ${answers.length.toLocaleString()} answers.`}
              </p>
            </form>
            <div className="flex gap-x-5">
              <StatChip
                label="Guess"
                value={turn === null ? "all" : Math.min(turn, longest)}
              />
              <StatChip
                label="Fewest"
                tone="good"
                value={fewestSoFar(games, turn) ?? "–"}
              />
            </div>
          </div>

          {!data && (
            <Loading loaded={loaded} total={gamesBytes} failed={failed} />
          )}

          {games && (
            <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
              <Race
                games={games}
                turn={turn}
                selected={selected}
                onSelect={setSelected}
              />
              <Board
                game={games[selected]}
                name={STRATEGIES.find((s) => s.id === selected)!.name}
                turn={turn}
              />
            </div>
          )}
          {/* Room for the dock, which overlaps the stage's bottom edge. */}
          <div aria-hidden className="h-6" />
        </Stage>
        <Dock label="Replay controls">
          <DockButton
            variant="primary"
            disabled={!games}
            onClick={() => setTurn(playing ? null : 0)}
          >
            {playing ? "Show all" : "Play guess by guess"}
          </DockButton>
          <DockButton
            disabled={!games || (turn !== null && turn >= longest)}
            onClick={() => setTurn((t) => (t === null ? 1 : t + 1))}
            aria-label="Show one more guess"
          >
            Step
          </DockButton>
          <DockDivider />
          <DockButton onClick={randomWord}>Random word</DockButton>
        </Dock>
      </div>

      <Leaderboard
        summaries={summaries}
        selected={selected}
        onSelect={setSelected}
      />
    </div>
  );
}

/** Downloads the saved games once, reporting progress in bytes. */
function useGames(expectedBytes: number) {
  const [data, setData] = useState<GamesFile | null>(null);
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const res = await fetch(GAMES_URL);
        if (!res.ok || !res.body) throw new Error(String(res.status));
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let text = "";
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += decoder.decode(value, { stream: true });
          got += value.length;
          setLoaded(got);
        }
        text += decoder.decode();
        setData(JSON.parse(text) as GamesFile);
        setLoaded(Math.max(got, expectedBytes));
      } catch {
        setFailed(true);
      }
    })();
  }, [expectedBytes]);

  return { data, loaded, failed };
}

function Loading({
  loaded,
  total,
  failed,
}: {
  loaded: number;
  total: number;
  failed: boolean;
}) {
  const mb = (n: number) => (n / 1_000_000).toFixed(1);
  const share = total ? Math.min(1, loaded / total) : 0;
  return (
    <div className="mt-10 max-w-sm space-y-2" aria-live="polite">
      <div className="h-0.5 w-full bg-stone-200 dark:bg-stone-800">
        <div
          className="h-full bg-stone-900 dark:bg-stone-100"
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <p className="text-sm text-stone-500 dark:text-stone-400">
        {failed
          ? "The saved games didn't load. Reload the page to try again."
          : `Loading the saved games, ${mb(loaded)} of ${mb(total)} MB`}
      </p>
    </div>
  );
}

const TILE: Record<string, string> = {
  g: "bg-emerald-600 text-white border-emerald-600",
  y: "bg-amber-400 text-stone-900 border-amber-400",
  "-": "bg-stone-400 text-white border-stone-400 dark:bg-stone-600 dark:border-stone-600",
};

function marks(pattern: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < 5; i++) {
    out.push("-yg"[pattern % 3]);
    pattern = Math.floor(pattern / 3);
  }
  return out;
}

/** The fewest guesses among games that have finished by this turn. */
function fewestSoFar(
  games: Record<StrategyId, Game> | null,
  turn: number | null
): number | null {
  if (!games) return null;
  const done = STRATEGIES.map(({ id }) => games[id].steps.length).filter(
    (n) => turn === null || n <= turn
  );
  return done.length ? Math.min(...done) : null;
}

function shown(game: Game, turn: number | null) {
  return turn === null ? game.steps : game.steps.slice(0, turn);
}

/** One row per strategy: its guesses as small coloured squares. */
function Race({
  games,
  turn,
  selected,
  onSelect,
}: {
  games: Record<StrategyId, Game>;
  turn: number | null;
  selected: StrategyId;
  onSelect: (id: StrategyId) => void;
}) {
  const best = Math.min(...STRATEGIES.map(({ id }) => games[id].steps.length));
  return (
    <ol
      aria-label="Each strategy's guesses"
      className="divide-y divide-stone-200 dark:divide-stone-800"
    >
      {STRATEGIES.map((s) => {
        const game = games[s.id];
        const steps = shown(game, turn);
        const done = steps.length === game.steps.length;
        const isSelected = s.id === selected;
        return (
          <li key={s.id}>
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(s.id)}
              className={cn(
                motion,
                "grid w-full grid-cols-[minmax(0,11rem)_minmax(0,1fr)_2.5rem] items-center gap-3 rounded-lg px-2 py-2 text-left",
                isSelected
                  ? "bg-white dark:bg-stone-900"
                  : "hover:bg-white/60 dark:hover:bg-stone-900/60"
              )}
            >
              <span className="min-w-0">
                <span
                  className={cn(
                    "block truncate text-sm",
                    isSelected
                      ? "font-semibold text-stone-900 dark:text-stone-50"
                      : "text-stone-700 dark:text-stone-300"
                  )}
                >
                  {s.name}
                </span>
                <span className="block text-xs text-stone-500 dark:text-stone-400">
                  {s.origin === "mine" ? "Mine, 2022" : "Baseline"}
                </span>
              </span>
              <span
                aria-hidden
                className="flex min-h-3 flex-wrap items-center gap-x-1.5 gap-y-1"
              >
                {steps.map((step, i) => (
                  <span
                    key={i}
                    className={cn(
                      "flex gap-px",
                      i === 6 && "border-l border-stone-400 pl-1.5"
                    )}
                  >
                    {marks(step.pattern).map((m, j) => (
                      <span
                        key={j}
                        className={cn("size-2 rounded-[2px]", TILE[m])}
                      />
                    ))}
                  </span>
                ))}
              </span>
              <span
                className={cn(
                  "text-right font-mono text-sm tabular-nums",
                  done && game.steps.length === best
                    ? "font-medium text-teal-700 dark:text-teal-400"
                    : done
                      ? "text-stone-900 dark:text-stone-100"
                      : "text-stone-400 dark:text-stone-500"
                )}
              >
                {done ? game.steps.length : "…"}
                <span className="sr-only">
                  {done
                    ? ` guesses for ${s.name}`
                    : ` ${s.name} is still guessing`}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** The selected strategy's game as a Wordle board, with words left. */
function Board({
  game,
  name,
  turn,
}: {
  game: Game;
  name: string;
  turn: number | null;
}) {
  const steps = shown(game, turn);
  return (
    // Tall enough for six guesses, so the stage doesn't grow during a replay.
    <div aria-live="polite" className="min-h-[15rem]">
      <p className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-50">
        {name}
      </p>
      <ol aria-label={`${name}'s board`} className="space-y-1.5">
        {steps.map((step, i) => (
          <li key={i}>
            {i === 6 && (
              <p className="mb-1.5 border-t border-stone-300 pt-1.5 text-xs text-stone-500 dark:border-stone-700 dark:text-stone-400">
                Past six guesses, a real game would be lost
              </p>
            )}
            <div className="flex items-center gap-3">
              <span className="flex gap-1">
                {marks(step.pattern).map((m, j) => (
                  <span
                    key={j}
                    className={cn(
                      "flex size-8 items-center justify-center rounded-[4px] border font-mono text-sm font-semibold uppercase",
                      TILE[m]
                    )}
                  >
                    {step.guess[j]}
                  </span>
                ))}
              </span>
              <span className="font-mono text-xs whitespace-nowrap text-stone-500 tabular-nums dark:text-stone-400">
                {step.pattern === ALL_GREEN
                  ? "solved"
                  : `${step.left.toLocaleString()} left`}
              </span>
            </div>
            <span className="sr-only">
              Guess {i + 1}: {step.guess}.
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const SETS = { answers: "answers", bank: "bank" } as const;
type SetKey = keyof typeof SETS;

function Leaderboard({
  summaries,
  selected,
  onSelect,
}: {
  summaries: Summaries;
  selected: StrategyId;
  onSelect: (id: StrategyId) => void;
}) {
  const [set, setSet] = useState<SetKey>("answers");
  const rows = [
    ...(set === "bank" && summaries.bank ? summaries.bank : summaries.answers),
  ].sort((a, b) => a.average - b.average);
  const bestAverage = rows[0]?.average;
  const count = set === "bank" ? summaries.bankCount : summaries.answerCount;

  return (
    <section aria-labelledby="wordle-scores" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            id="wordle-scores"
            className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-50"
          >
            How they compare
          </h2>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Every strategy played the same {count.toLocaleString()} words under
            the same rules. Fewer guesses is better.
          </p>
        </div>
        {summaries.bank && (
          <Segmented<SetKey>
            label="Words played"
            hideLabel
            value={set}
            onChange={setSet}
            options={[
              {
                value: "answers",
                label: `${summaries.answerCount} answers`,
              },
              {
                value: "bank",
                label: `All ${summaries.bankCount.toLocaleString()} words`,
              },
            ]}
          />
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm sm:min-w-[36rem]">
          <thead>
            <tr className="border-b border-stone-200 text-left text-xs text-stone-500 dark:border-stone-800 dark:text-stone-400">
              <th scope="col" className="py-2 pr-4 font-medium">
                Strategy
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Average guesses
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Solved in six
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Worst game
              </th>
              <th scope="col" className="hidden py-2 font-medium sm:table-cell">
                Guesses needed, 1 to 7+
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
            {rows.map((r) => {
              const info = STRATEGIES.find((s) => s.id === r.id)!;
              const peak = Math.max(...r.distribution);
              const isSelected = r.id === selected;
              return (
                <tr key={r.id} className="align-middle">
                  <th
                    scope="row"
                    className="py-2.5 pr-3 text-left font-normal sm:pr-4"
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(r.id)}
                      aria-pressed={isSelected}
                      title={info.summary}
                      className={cn(
                        motion,
                        "text-left decoration-1 underline-offset-4 hover:underline",
                        isSelected
                          ? "font-semibold text-stone-900 dark:text-stone-50"
                          : "text-stone-700 dark:text-stone-300"
                      )}
                    >
                      {info.name}
                    </button>
                    <span className="block text-xs text-stone-500 dark:text-stone-400">
                      {info.origin === "mine" ? "Mine, 2022" : "Baseline"}
                    </span>
                  </th>
                  <td
                    className={cn(
                      "py-2.5 pr-4 text-right font-mono tabular-nums",
                      r.average === bestAverage
                        ? "font-medium text-teal-700 dark:text-teal-400"
                        : "text-stone-900 dark:text-stone-100"
                    )}
                  >
                    {r.average.toFixed(2)}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono text-stone-900 tabular-nums dark:text-stone-100">
                    {formatShare(r.solvedInSix)}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono text-stone-900 tabular-nums dark:text-stone-100">
                    {r.worst}
                  </td>
                  <td className="hidden py-2.5 sm:table-cell">
                    <span
                      className="flex h-6 items-end gap-0.5"
                      role="img"
                      aria-label={r.distribution
                        .map(
                          (n, i) => `${n} in ${i === 6 ? "7 or more" : i + 1}`
                        )
                        .join(", ")}
                    >
                      {r.distribution.map((n, i) => (
                        <span
                          key={i}
                          className={cn(
                            "w-2.5 rounded-t-[2px]",
                            i === 6
                              ? "bg-stone-400 dark:bg-stone-600"
                              : "bg-stone-800 dark:bg-stone-200"
                          )}
                          style={{
                            height: `${peak ? Math.max(n ? 2 : 0, (n / peak) * 24) : 0}px`,
                          }}
                        />
                      ))}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <dl className="grid gap-x-8 gap-y-3 border-t border-stone-200 pt-4 text-sm sm:grid-cols-2 dark:border-stone-800">
        {STRATEGIES.map((s) => (
          <div key={s.id}>
            <dt className="font-medium text-stone-900 dark:text-stone-50">
              {s.name}
            </dt>
            <dd className="text-stone-600 dark:text-stone-300">{s.summary}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function formatShare(x: number): string {
  if (x === 1) return "100%";
  // Never round a miss up to 100%.
  return `${Math.min(99.9, Math.round(x * 1000) / 10).toFixed(1)}%`;
}
