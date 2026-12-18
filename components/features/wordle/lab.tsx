"use client";

// The Wordle page: the visitor plays a random answer, then sees how every
// strategy did on the same word, with their own game ranked among them. A
// table below compares the strategies over the whole answer list. The
// strategies' games were played ahead of time by scripts/wordle-bench.ts;
// this file only replays them, so nothing heavy runs in the browser.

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
import { BANK } from "@/lib/wordle/bank";
import { decodeGame, type GamesFile } from "@/lib/wordle/bench-data";
import {
  ALL_GREEN,
  STRATEGIES,
  score,
  type Game,
  type GameStep,
  type StrategyId,
  type Summary,
} from "@/lib/wordle/strategies";
import { cn } from "@/utils/cn";
import {
  Keyboard,
  MAX_GUESSES,
  PlayerBoard,
  TILE,
  letterStates,
  marks,
} from "./play";

export const GAMES_URL = "/playground/wordle/games.json";
const STEP_MS = 650;

type Summaries = {
  answerCount: number;
  bankCount: number;
  answers: Summary[];
  bank: Summary[] | null;
};

type Pick = StrategyId | "you";

type Entry = {
  key: Pick;
  name: string;
  game: Game;
  /** Guesses taken, or null when the visitor missed in six. */
  count: number | null;
  rank: number;
};

export function WordleLab({
  summaries,
  gamesBytes,
  answers,
}: {
  summaries: Summaries;
  /** Size of the replay file, for the loading bar. */
  gamesBytes: number;
  /** The answer list the puzzle is drawn from. */
  answers: readonly string[];
}) {
  const { data, loaded, failed } = useGames(gamesBytes);
  // Drawn on the first guess, so the server and browser render the same
  // empty board.
  const [answer, setAnswer] = useState<string | null>(null);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<Pick>("you");
  // How many solver guesses to show. null shows the whole game.
  const [turn, setTurn] = useState<number | null>(null);
  const bank = useMemo(() => new Set(BANK), []);

  const steps = useMemo(
    () => (answer ? playerSteps(guesses, answer) : []),
    [guesses, answer]
  );
  const won = answer !== null && guesses.at(-1) === answer;
  const done = won || guesses.length >= MAX_GUESSES;

  const games = useMemo(() => {
    if (!data || !answer || !done) return null;
    const at = data.answers.indexOf(answer);
    if (at < 0) return null;
    const out = {} as Record<StrategyId, Game>;
    for (const { id } of STRATEGIES) {
      out[id] = decodeGame(answer, data.games[id][at]);
    }
    return out;
  }, [data, answer, done]);

  const entries = useMemo(
    () =>
      games && answer
        ? standings(
            games,
            { answer, steps, solved: won },
            won ? steps.length : null
          )
        : null,
    [games, answer, steps, won]
  );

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

  const typeLetter = useCallback(
    (ch: string) => {
      if (done) return;
      setMessage(null);
      setCurrent((c) => (c.length < 5 ? c + ch : c));
    },
    [done]
  );
  const backspace = useCallback(() => {
    if (done) return;
    setMessage(null);
    setCurrent((c) => c.slice(0, -1));
  }, [done]);
  const submit = useCallback(() => {
    if (done) return;
    if (current.length < 5) {
      setMessage("Five letters, please.");
      return;
    }
    if (!bank.has(current)) {
      setMessage(`${current} isn't in the word list.`);
      return;
    }
    const target =
      answer ?? answers[Math.floor(Math.random() * answers.length)];
    setAnswer(target);
    setGuesses((g) => [...g, current]);
    setCurrent("");
    setMessage(null);
  }, [answer, answers, bank, current, done]);

  // Typing on a real keyboard. Enter and Space on a focused button press
  // that button instead. Typing a letter while a button has focus (say,
  // right after clicking New word) moves focus off it, so the Enter that
  // follows submits the guess rather than pressing the button again.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target instanceof Element ? e.target : null;
      if (
        el?.closest(
          "input, textarea, select, [contenteditable=true], [data-wordle-math]"
        )
      ) {
        return;
      }
      const onButton = el?.closest("button, a, [role=radio]");
      const typing = e.key === "Backspace" || /^[a-z]$/i.test(e.key);
      if (typing && !done && onButton instanceof HTMLElement) {
        onButton.blur();
      }
      if (e.key === "Enter") {
        if (onButton) return;
        e.preventDefault();
        submit();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        backspace();
      } else if (/^[a-z]$/i.test(e.key)) {
        typeLetter(e.key.toLowerCase());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submit, backspace, typeLetter, done]);

  // When the game ends, bring the result line into view if the keyboard
  // had scrolled it away.
  const resultRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (done) resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [done]);

  const newWord = () => {
    setAnswer(null);
    setGuesses([]);
    setCurrent("");
    setMessage(null);
    setSelected("you");
    setTurn(null);
  };

  const shownGame: Game | null =
    selected === "you"
      ? answer
        ? { answer, steps, solved: won }
        : null
      : (games?.[selected] ?? null);
  const shownName =
    selected === "you"
      ? "You"
      : STRATEGIES.find((s) => s.id === selected)!.name;

  return (
    <div className="space-y-12">
      <div>
        <Stage label="Wordle" className="min-h-[36rem]">
          {!done ? (
            <div className="flex flex-col items-center gap-4 py-1">
              <PlayerBoard steps={steps} current={current} />
              <p
                aria-live="polite"
                className="min-h-5 text-sm text-stone-600 dark:text-stone-300"
              >
                {message}
              </p>
              <Keyboard
                states={letterStates(steps)}
                onLetter={typeLetter}
                onEnter={submit}
                onBackspace={backspace}
              />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                <p
                  ref={resultRef}
                  aria-live="polite"
                  className="scroll-mt-24 text-base text-stone-900 dark:text-stone-50"
                >
                  {resultLine(answer!, won ? steps.length : null, entries)}
                </p>
                {turn !== null && (
                  <StatChip label="Guess" value={Math.min(turn, longest)} />
                )}
              </div>

              {!data && (
                <Loading loaded={loaded} total={gamesBytes} failed={failed} />
              )}

              {entries && shownGame && (
                <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
                  <Race
                    entries={entries}
                    turn={turn}
                    selected={selected}
                    onSelect={setSelected}
                  />
                  <Board
                    game={shownGame}
                    name={shownName}
                    turn={selected === "you" ? null : turn}
                  />
                </div>
              )}
            </>
          )}
        </Stage>
        <Dock label="Game controls">
          {done && (
            <>
              <DockButton
                disabled={!games}
                onClick={() => setTurn(playing ? null : 0)}
              >
                {playing ? "Show all" : "Replay the solvers"}
              </DockButton>
              <DockButton
                disabled={!games || (turn !== null && turn >= longest)}
                onClick={() => setTurn((t) => (t === null ? 1 : t + 1))}
                aria-label="Show one more solver guess"
              >
                Step
              </DockButton>
              <DockDivider />
            </>
          )}
          <DockButton variant={done ? "primary" : "default"} onClick={newWord}>
            New word
          </DockButton>
        </Dock>
      </div>

      <Leaderboard
        summaries={summaries}
        selected={selected === "you" ? null : selected}
        onSelect={(id) => {
          if (done) setSelected(id);
        }}
      />
    </div>
  );
}

/** Colours each guess and counts the allowed words still possible after it. */
function playerSteps(guesses: string[], answer: string): GameStep[] {
  let left: readonly string[] = BANK;
  return guesses.map((guess) => {
    const pattern = score(guess, answer);
    left = left.filter((w) => score(guess, w) === pattern);
    return { guess, pattern, left: left.length };
  });
}

/**
 * Everyone in order of guesses. A visitor who missed sits after every solver
 * that got it in six. Ties share a place, and the visitor is listed first in
 * a tie.
 */
function standings(
  games: Record<StrategyId, Game>,
  yours: Game,
  yourCount: number | null
): Entry[] {
  const key = (e: Omit<Entry, "rank">) => e.count ?? MAX_GUESSES + 0.5;
  const rows: Omit<Entry, "rank">[] = [
    { key: "you", name: "You", game: yours, count: yourCount },
    ...STRATEGIES.map((s) => ({
      key: s.id,
      name: s.name,
      game: games[s.id],
      count: games[s.id].steps.length,
    })),
  ];
  const sorted = rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => key(a.r) - key(b.r) || a.i - b.i)
    .map(({ r }) => r);
  return sorted.map((r) => ({
    ...r,
    rank: 1 + sorted.filter((o) => key(o) < key(r)).length,
  }));
}

function ordinal(n: number): string {
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

function resultLine(
  answer: string,
  count: number | null,
  entries: Entry[] | null
): string {
  const word = answer.toUpperCase();
  if (!entries) {
    return count === null
      ? `The word was ${word}.`
      : `You got ${word} in ${count}.`;
  }
  const you = entries.find((e) => e.key === "you")!;
  const tied = entries.filter(
    (e) => e.key !== "you" && e.rank === you.rank
  ).length;
  const place =
    `${tied ? "tied for" : ""} ${ordinal(you.rank)} of ${entries.length}`.trim();
  if (count === null) {
    const inSix = entries.filter(
      (e) => e.key !== "you" && e.count !== null && e.count <= MAX_GUESSES
    ).length;
    return `The word was ${word}. ${inSix} of the ${entries.length - 1} solvers got it in six.`;
  }
  return `You got ${word} in ${count}, ${place}.`;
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

function shown(game: Game, turn: number | null) {
  return turn === null ? game.steps : game.steps.slice(0, turn);
}

/** Everyone's game on this word, fewest guesses first. */
function Race({
  entries,
  turn,
  selected,
  onSelect,
}: {
  entries: Entry[];
  turn: number | null;
  selected: Pick;
  onSelect: (key: Pick) => void;
}) {
  return (
    <ol
      aria-label="Everyone's guesses on this word"
      className="divide-y divide-stone-200 dark:divide-stone-800"
    >
      {entries.map((e) => {
        const isYou = e.key === "you";
        const steps = isYou ? e.game.steps : shown(e.game, turn);
        const done = steps.length === e.game.steps.length;
        const isSelected = e.key === selected;
        return (
          <li key={e.key}>
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(e.key)}
              className={cn(
                motion,
                "grid w-full grid-cols-[1.25rem_minmax(0,12rem)_minmax(0,1fr)_2rem] items-center gap-3 rounded-lg px-2 py-2 text-left",
                isSelected
                  ? "bg-white dark:bg-stone-900"
                  : "hover:bg-white/60 dark:hover:bg-stone-900/60"
              )}
            >
              <span className="font-mono text-xs text-stone-500 tabular-nums dark:text-stone-400">
                {e.rank}
              </span>
              <span
                className={cn(
                  "block text-sm leading-snug",
                  isYou || isSelected
                    ? "font-semibold text-stone-900 dark:text-stone-50"
                    : "text-stone-700 dark:text-stone-300"
                )}
              >
                {e.name}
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
                      i === MAX_GUESSES && "border-l border-stone-400 pl-1.5"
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
                  done && e.rank === 1 && e.count !== null
                    ? "font-medium text-teal-700 dark:text-teal-400"
                    : done
                      ? "text-stone-900 dark:text-stone-100"
                      : "text-stone-400 dark:text-stone-500"
                )}
              >
                {!done ? "…" : e.count === null ? "X" : e.count}
                <span className="sr-only">
                  {!done
                    ? ` ${e.name} is still guessing`
                    : e.count === null
                      ? isYou
                        ? ", you missed in six"
                        : `, ${e.name} missed in six`
                      : isYou
                        ? ` guesses for you, place ${e.rank}`
                        : ` guesses for ${e.name}, place ${e.rank}`}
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
      <ol
        aria-label={name === "You" ? "Your board" : `${name}'s board`}
        className="space-y-1.5"
      >
        {steps.map((step, i) => (
          <li key={i}>
            {i === MAX_GUESSES && (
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
  selected: StrategyId | null;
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
            How each strategy did over all {count.toLocaleString()} words. Fewer
            guesses is better.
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
