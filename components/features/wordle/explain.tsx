"use client";

// A step-through of how each strategy picks its next guess, on a real word.
// The visitor sees the words still possible, the numbers a strategy works out
// for each guess, and the guess it plays. Playing that guess takes the next
// step. The picks come from lib/wordle/explain, which matches the solver.

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ActionButton, Choice, PlayCard, motion } from "@/features/playground";
import { BANK } from "@/lib/wordle/bank";
import {
  frequencyTable,
  groupsFor,
  possibleAfter,
  rankFrequency,
  rankGuesses,
  scoreGuesses,
  type FrequencyRow,
  type FrequencyTable,
  type GuessScore,
  type SplitKind,
} from "@/lib/wordle/explain";
import { ALL_GREEN, score, toCodes } from "@/lib/wordle/strategies";
import { cn } from "@/utils/cn";
import { TILE, marks } from "./play";

type Method = "letter" | "position" | "entropy" | "minimax";

const METHODS: { value: Method; label: string }[] = [
  { value: "letter", label: "Letter frequency" },
  { value: "position", label: "Position frequency" },
  { value: "entropy", label: "Information gain" },
  { value: "minimax", label: "Minimax" },
];

const START_ANSWER = "crane";
const START_GUESS = "slate";
/** Guesses scored per slice, so the page stays responsive on a phone. */
const SLICE = 800;
const SHOW_ROWS = 5;
const SHOW_GROUPS = 8;
const SHOW_WORDS = 18;

const CODES = BANK.map(toCodes);
const INDEX = new Map(BANK.map((w, i) => [w, i]));

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 dark:focus-visible:outline-teal-400";

const num = "font-mono tabular-nums";

export function SolverMath({ answers }: { answers: readonly string[] }) {
  const [answer, setAnswer] = useState(START_ANSWER);
  const [guesses, setGuesses] = useState<string[]>([START_GUESS]);
  const [method, setMethod] = useState<Method>("letter");
  const [chosen, setChosen] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [splits, setSplits] = useState<Record<string, GuessScore[]>>({});
  const [progress, setProgress] = useState({ key: "", done: 0 });

  const played = useMemo(
    () => guesses.map((guess) => ({ guess, pattern: score(guess, answer) })),
    [guesses, answer]
  );
  const solved = played.at(-1)?.pattern === ALL_GREEN;
  const remaining = useMemo(
    () => (solved ? [] : possibleAfter(CODES, played)),
    [played, solved]
  );
  const words = useMemo(() => remaining.map((i) => BANK[i]), [remaining]);
  const key = `${answer}:${guesses.join(",")}`;

  const splitKind: SplitKind | null =
    method === "entropy" || method === "minimax" ? method : null;
  const scores = splits[key];
  const needScores = splitKind !== null && remaining.length > 0 && !scores;

  // Scoring every allowed word against the possible words takes a moment,
  // so it runs a slice at a time and the page keeps drawing in between.
  useEffect(() => {
    if (!needScores) return;
    let cancelled = false;
    let start = 0;
    const out: GuessScore[] = [];
    const step = () => {
      if (cancelled) return;
      const end = Math.min(start + SLICE, CODES.length);
      for (const s of scoreGuesses(CODES, remaining, start, end)) out.push(s);
      start = end;
      if (start < CODES.length) {
        setProgress({ key, done: start / CODES.length });
        timer = setTimeout(step, 0);
      } else {
        setSplits((all) => ({ ...all, [key]: out }));
      }
    };
    let timer = setTimeout(step, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [needScores, remaining, key]);

  const freq = useMemo(
    () =>
      method === "letter" || method === "position"
        ? frequencyTable(words, method)
        : null,
    [words, method]
  );
  const ranked = useMemo(
    () =>
      splitKind && scores
        ? rankGuesses(scores, remaining, splitKind, false)
        : null,
    [splitKind, scores, remaining]
  );
  const rankedPossible = useMemo(
    () =>
      splitKind === "entropy" && scores
        ? rankGuesses(scores, remaining, "entropy", true)
        : null,
    [splitKind, scores, remaining]
  );

  const pick: string | null = freq
    ? (words[freq.top] ?? null)
    : ranked
      ? BANK[ranked[0].guess]
      : null;
  const selected = chosen ?? pick;

  function play(word: string) {
    setGuesses((g) => [...g, word]);
    setChosen(null);
    setShowAll(false);
  }

  function newWord() {
    let next = answer;
    while (next === answer && answers.length > 1) {
      next = answers[Math.floor(Math.random() * answers.length)];
    }
    setAnswer(next);
    setGuesses([START_GUESS]);
    setChosen(null);
    setShowAll(false);
  }

  function undo() {
    setGuesses((g) => (g.length > 1 ? g.slice(0, -1) : g));
    setChosen(null);
  }

  function tryWord(e: FormEvent) {
    e.preventDefault();
    const w = draft.trim().toLowerCase();
    if (!/^[a-z]{5}$/.test(w)) return setError("Type a five-letter word.");
    if (!INDEX.has(w)) return setError(`${w} isn't in the word list.`);
    setError(null);
    setChosen(w);
    setDraft("");
  }

  return (
    <div data-wordle-math="">
      <PlayCard label="Solver math">
        <div className="flex flex-col gap-5 text-sm text-stone-700 dark:text-stone-300">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <ol aria-label="Guesses so far" className="space-y-1">
              {played.map((p, i) => (
                <li key={i}>
                  <Tiles word={p.guess} pattern={p.pattern} />
                </li>
              ))}
            </ol>
            <div className="flex flex-col items-end gap-2">
              <div className="text-right">
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  Answer
                </div>
                <div className="font-mono text-base font-semibold tracking-wider text-stone-900 uppercase dark:text-stone-50">
                  {answer}
                </div>
              </div>
              <ActionButton onClick={newWord}>New word</ActionButton>
            </div>
          </div>

          {solved ? (
            <p className="text-stone-900 dark:text-stone-100">
              Solved in {guesses.length} guesses. Undo to try another strategy
              from an earlier step, or pick a new word.
            </p>
          ) : (
            <Possible
              words={words}
              showAll={showAll}
              onShowAll={() => setShowAll(true)}
            />
          )}

          {!solved && (
            <Choice
              label="Strategy"
              value={method}
              options={METHODS}
              onChange={setMethod}
            />
          )}

          {!solved && freq && (
            <FrequencyPanel
              table={freq}
              selected={selected}
              onSelect={setChosen}
            />
          )}
          {!solved && splitKind && (
            <SplitPanel
              kind={splitKind}
              remaining={remaining}
              ranked={ranked}
              rankedPossible={rankedPossible}
              progress={progress.key === key ? progress.done : 0}
              selected={selected}
              onSelect={setChosen}
            />
          )}

          <div className="flex flex-wrap items-end gap-2 border-t border-stone-200 pt-4 dark:border-stone-800">
            <ActionButton
              variant="primary"
              disabled={solved || !selected}
              onClick={() => selected && play(selected)}
            >
              {selected && !solved ? `Play ${selected}` : "Play"}
            </ActionButton>
            <ActionButton
              variant="quiet"
              disabled={guesses.length < 2}
              onClick={undo}
            >
              Undo
            </ActionButton>
            {!solved && (
              <form
                onSubmit={tryWord}
                className="ml-auto flex items-end gap-2"
                aria-label="Score a word"
              >
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    Score a word
                  </span>
                  <input
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      setError(null);
                    }}
                    maxLength={5}
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="crony"
                    className={cn(
                      motion,
                      focusRing,
                      "h-8 w-28 rounded-md border border-stone-300 bg-transparent px-2.5 font-mono text-[13px] text-stone-900 lowercase placeholder:text-stone-400 hover:border-stone-400 dark:border-stone-700 dark:text-stone-100 dark:placeholder:text-stone-600 dark:hover:border-stone-600"
                    )}
                  />
                </label>
                <ActionButton type="submit">Score</ActionButton>
              </form>
            )}
          </div>
          {error && (
            <p role="alert" className="-mt-3 text-right text-xs text-stone-500">
              {error}
            </p>
          )}
        </div>
      </PlayCard>
    </div>
  );
}

function Tiles({ word, pattern }: { word: string; pattern: number }) {
  const m = marks(pattern);
  return (
    <span
      className="flex gap-1"
      role="img"
      aria-label={`${word}: ${m.map((x) => COLOUR[x]).join(", ")}`}
    >
      {word.split("").map((ch, i) => (
        <span
          key={i}
          className={cn(
            "flex size-7 items-center justify-center rounded-[3px] border font-mono text-xs font-semibold uppercase",
            TILE[m[i]]
          )}
        >
          {ch}
        </span>
      ))}
    </span>
  );
}

/** Five small squares for a colour pattern. */
const COLOUR: Record<string, string> = { g: "green", y: "yellow", "-": "grey" };

function Pattern({ pattern }: { pattern: number }) {
  return (
    <span
      className="flex gap-0.5"
      role="img"
      aria-label={marks(pattern)
        .map((m) => COLOUR[m])
        .join(", ")}
    >
      {marks(pattern).map((m, i) => (
        <span key={i} className={cn("size-3 rounded-[2px] border", TILE[m])} />
      ))}
    </span>
  );
}

function Possible({
  words,
  showAll,
  onShowAll,
}: {
  words: string[];
  showAll: boolean;
  onShowAll: () => void;
}) {
  const shown = showAll ? words : words.slice(0, SHOW_WORDS);
  const more = words.length - shown.length;
  return (
    <div>
      <p className="text-stone-900 dark:text-stone-100">
        <span className={num}>{words.length.toLocaleString()}</span>{" "}
        {words.length === 1 ? "word fits" : "words fit"} the colours so far.
      </p>
      <p className="mt-1 leading-relaxed text-stone-500 dark:text-stone-400">
        {shown.join(", ")}
        {more > 0 && (
          <>
            {" "}
            <button
              type="button"
              onClick={onShowAll}
              className={cn(
                focusRing,
                "rounded-sm text-stone-700 underline decoration-stone-300 underline-offset-4 hover:text-stone-900 dark:text-stone-300 dark:decoration-stone-700 dark:hover:text-stone-100"
              )}
            >
              and {more.toLocaleString()} more
            </button>
          </>
        )}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Letter and position frequency.

const SPOTS = ["1st", "2nd", "3rd", "4th", "5th"];

/** A row for a word that isn't one of the possible words. */
function rowFor(word: string, table: FrequencyTable): FrequencyRow {
  const parts = word.split("").map((ch, i) => {
    const l = ch.charCodeAt(0) - 97;
    return table.counts[table.kind === "letter" ? l : i * 26 + l];
  });
  return {
    index: -1,
    word,
    parts,
    total: parts.reduce((a, b) => a + b, 0),
  };
}

function FrequencyPanel({
  table,
  selected,
  onSelect,
}: {
  table: FrequencyTable;
  selected: string | null;
  onSelect: (word: string) => void;
}) {
  const n = table.rows.length;
  const ranked = useMemo(() => rankFrequency(table), [table]);
  const top = ranked[0];
  const bottom = table.rows[table.bottom];
  const rows = ranked.slice(0, SHOW_ROWS);
  const extra =
    selected && !rows.some((r) => r.word === selected)
      ? (table.rows.find((r) => r.word === selected) ?? rowFor(selected, table))
      : null;
  const rankOf = (w: string) => ranked.findIndex((r) => r.word === w) + 1;

  return (
    <div className="space-y-4">
      {table.kind === "letter" ? (
        <>
          <p>
            Count every letter in the {n.toLocaleString()} possible words. A
            word scores the counts of its five letters added together, so a word
            made of common letters scores high. Letter frequency plays the top
            score.
          </p>
          <LetterCounts counts={table.counts} />
        </>
      ) : (
        <>
          <p>
            Count how often each letter sits in each spot across the{" "}
            {n.toLocaleString()} possible words. A word scores the counts for
            its letters in their spots, added together, so a word shaped like
            the rest scores high. Position frequency plays the top score.
          </p>
          <SpotCounts counts={table.counts} />
        </>
      )}

      <ol aria-label="Top scores" className="space-y-1">
        {rows.map((r, i) => (
          <FrequencyLine
            key={r.word}
            row={r}
            rank={i + 1}
            isPick={i === 0}
            selected={r.word === selected}
            onSelect={onSelect}
          />
        ))}
        {extra && (
          <FrequencyLine
            row={extra}
            rank={extra.index >= 0 ? rankOf(extra.word) : null}
            isPick={false}
            selected
            onSelect={onSelect}
          />
        )}
      </ol>
      {extra && extra.index < 0 && (
        <p className="text-stone-500 dark:text-stone-400">
          {extra.word} can&apos;t be the answer any more, so this strategy never
          plays it.
        </p>
      )}
      {n > 1 && (
        <p>
          The reversed version plays the lowest score, {bottom.word} with{" "}
          <span className={num}>{bottom.total}</span>. The coin flip version
          plays {top.word} on heads and a random possible word on tails.
        </p>
      )}
    </div>
  );
}

function LetterCounts({ counts }: { counts: number[] }) {
  const letters = counts
    .map((c, l) => ({ ch: String.fromCharCode(97 + l), c }))
    .filter((x) => x.c > 0)
    .sort((a, b) => b.c - a.c || a.ch.localeCompare(b.ch));
  const max = letters[0]?.c ?? 1;
  return (
    <ul
      aria-label="Letter counts"
      className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1"
    >
      {letters.map(({ ch, c }) => (
        <li
          key={ch}
          className="relative overflow-hidden rounded-md border border-stone-200 px-1.5 py-1 dark:border-stone-800"
        >
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-0 bg-stone-200 dark:bg-stone-800"
            style={{ height: `${(c / max) * 100}%` }}
          />
          <span className="relative flex items-baseline justify-between gap-1">
            <span className="font-mono font-semibold text-stone-900 uppercase dark:text-stone-50">
              {ch}
            </span>
            <span className={cn(num, "text-xs")}>{c}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function SpotCounts({ counts }: { counts: number[] }) {
  return (
    <div
      role="table"
      aria-label="Most common letters in each spot"
      className="grid grid-cols-5 gap-1"
    >
      {SPOTS.map((label, spot) => {
        const top = Array.from({ length: 26 }, (_, l) => ({
          ch: String.fromCharCode(97 + l),
          c: counts[spot * 26 + l],
        }))
          .filter((x) => x.c > 0)
          .sort((a, b) => b.c - a.c || a.ch.localeCompare(b.ch))
          .slice(0, 4);
        return (
          <div
            key={label}
            role="rowgroup"
            className="rounded-md border border-stone-200 px-1.5 py-1 dark:border-stone-800"
          >
            <div className="mb-0.5 text-xs text-stone-500 dark:text-stone-400">
              {label}
            </div>
            {top.map(({ ch, c }) => (
              <div
                key={ch}
                role="row"
                className="flex items-baseline justify-between gap-1"
              >
                <span className="font-mono font-semibold text-stone-900 uppercase dark:text-stone-50">
                  {ch}
                </span>
                <span className={cn(num, "text-xs")}>{c}</span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function rowButtonClass(selected: boolean) {
  return cn(
    motion,
    focusRing,
    "w-full rounded-md px-2 py-1.5 text-left",
    selected
      ? "bg-white shadow-[0_1px_2px_rgb(0_0_0/0.08)] dark:bg-stone-800"
      : "hover:bg-stone-100 dark:hover:bg-stone-900"
  );
}

function Badge({ children }: { children: string }) {
  return (
    <span className="rounded-sm bg-stone-200 px-1 py-px text-[11px] font-medium text-stone-700 dark:bg-stone-700 dark:text-stone-200">
      {children}
    </span>
  );
}

function FrequencyLine({
  row,
  rank,
  isPick,
  selected,
  onSelect,
}: {
  row: FrequencyRow;
  rank: number | null;
  isPick: boolean;
  selected: boolean;
  onSelect: (word: string) => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(row.word)}
        className={rowButtonClass(selected)}
      >
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className={cn(num, "w-5 text-xs text-stone-400")}>
            {rank ?? ""}
          </span>
          <span className="w-12 font-semibold text-stone-900 dark:text-stone-50">
            {row.word}
          </span>
          <span
            className={cn(
              num,
              "min-w-0 flex-1 text-xs text-stone-500 dark:text-stone-400"
            )}
          >
            {row.word
              .split("")
              .map((ch, i) => `${ch} ${row.parts[i]}`)
              .join(" + ")}{" "}
            ={" "}
            <span className="font-medium text-stone-900 dark:text-stone-100">
              {row.total}
            </span>
          </span>
          {isPick && <Badge>plays this</Badge>}
        </span>
      </button>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Information gain and minimax.

function SplitPanel({
  kind,
  remaining,
  ranked,
  rankedPossible,
  progress,
  selected,
  onSelect,
}: {
  kind: SplitKind;
  remaining: number[];
  ranked: GuessScore[] | null;
  rankedPossible: GuessScore[] | null;
  progress: number;
  selected: string | null;
  onSelect: (word: string) => void;
}) {
  const n = remaining.length;
  const bank = BANK.length.toLocaleString();

  return (
    <div className="space-y-4">
      {kind === "entropy" ? (
        <p>
          A guess sorts the possible words into groups by the colours each one
          would show. Information gain scores a guess by how evenly it splits
          them, in bits: for each group, take its share p of the words and add
          up p × log₂(1/p). More bits means a smaller group left on average. It
          tries all {bank} allowed words, including ones that can&apos;t be the
          answer. On a tie it takes a word that could be the answer, then the
          first in the word list.
        </p>
      ) : (
        <p>
          A guess sorts the possible words into groups by the colours each one
          would show. Minimax looks at the biggest group, since that is how many
          words could be left in the worst case, and plays the guess that makes
          it smallest. On a tie it takes the guess whose groups are smaller
          overall, measured by adding up each group&apos;s size squared, then a
          word that could be the answer. It tries all {bank} allowed words.
        </p>
      )}

      {n <= 2 ? (
        <p>
          With {n === 1 ? "one word" : "two words"} left it plays{" "}
          {BANK[remaining[0]]}.
        </p>
      ) : !ranked ? (
        <p className="text-stone-500 dark:text-stone-400" aria-live="polite">
          Scoring {bank} guesses against {n.toLocaleString()} words
          {progress > 0 ? `, ${Math.round(progress * 100)}% done` : ""}.
        </p>
      ) : (
        <SplitResults
          kind={kind}
          remaining={remaining}
          ranked={ranked}
          rankedPossible={rankedPossible}
          selected={selected}
          onSelect={onSelect}
        />
      )}
    </div>
  );
}

function SplitResults({
  kind,
  remaining,
  ranked,
  rankedPossible,
  selected,
  onSelect,
}: {
  kind: SplitKind;
  remaining: number[];
  ranked: GuessScore[];
  rankedPossible: GuessScore[] | null;
  selected: string | null;
  onSelect: (word: string) => void;
}) {
  const n = remaining.length;
  const rows = ranked.slice(0, SHOW_ROWS);
  const selectedIndex = selected ? (INDEX.get(selected) ?? -1) : -1;
  const rankOf = useMemo(() => {
    const m = new Map<number, number>();
    ranked.forEach((s, i) => m.set(s.guess, i + 1));
    return m;
  }, [ranked]);
  const extra =
    selectedIndex >= 0 && !rows.some((r) => r.guess === selectedIndex)
      ? ranked.find((r) => r.guess === selectedIndex)
      : undefined;
  const current = ranked.find((r) => r.guess === selectedIndex) ?? ranked[0];
  const groups = useMemo(
    () => groupsFor(CODES, CODES[current.guess], remaining),
    [current.guess, remaining]
  );
  const possiblePick = rankedPossible?.[0];
  const word = BANK[current.guess];

  return (
    <>
      <div>
        <div
          aria-hidden
          className="grid grid-cols-[1.25rem_minmax(0,1fr)_repeat(3,3.25rem)] gap-x-3 px-2 pb-1 text-xs text-stone-500 dark:text-stone-400"
        >
          <span />
          <span>Guess</span>
          {kind === "entropy" ? (
            <>
              <span className="text-right">Bits</span>
              <span className="text-right">Groups</span>
              <span className="text-right">Biggest</span>
            </>
          ) : (
            <>
              <span className="text-right">Biggest</span>
              <span className="text-right">Size²</span>
              <span className="text-right">Groups</span>
            </>
          )}
        </div>
        <ol aria-label="Best guesses" className="space-y-1">
          {rows.map((s, i) => (
            <SplitLine
              key={s.guess}
              s={s}
              rank={i + 1}
              kind={kind}
              isPick={i === 0}
              selected={s.guess === current.guess}
              onSelect={onSelect}
            />
          ))}
          {extra && (
            <SplitLine
              s={extra}
              rank={rankOf.get(extra.guess) ?? 0}
              kind={kind}
              isPick={false}
              selected
              onSelect={onSelect}
            />
          )}
        </ol>
      </div>

      <div className="space-y-2">
        <p>
          {word} sorts the {n.toLocaleString()} words into {groups.length}{" "}
          {groups.length === 1 ? "group" : "groups"}
          {kind === "entropy" ? (
            <>
              , worth <span className={num}>{current.entropy.toFixed(2)}</span>{" "}
              bits. One word per group would be log₂ {n.toLocaleString()} ={" "}
              <span className={num}>{Math.log2(n).toFixed(2)}</span> bits.
            </>
          ) : (
            <>
              . The biggest has <span className={num}>{current.biggest}</span>{" "}
              {current.biggest === 1 ? "word" : "words"}.
            </>
          )}
        </p>
        <Groups groups={groups} n={n} kind={kind} />
      </div>

      {kind === "entropy" && possiblePick && (
        <p>
          The version limited to possible words plays {BANK[possiblePick.guess]}
          , worth <span className={num}>{possiblePick.entropy.toFixed(2)}</span>{" "}
          bits.
        </p>
      )}
    </>
  );
}

function SplitLine({
  s,
  rank,
  kind,
  isPick,
  selected,
  onSelect,
}: {
  s: GuessScore;
  rank: number;
  kind: SplitKind;
  isPick: boolean;
  selected: boolean;
  onSelect: (word: string) => void;
}) {
  const cells =
    kind === "entropy"
      ? [s.entropy.toFixed(2), s.groups, s.biggest]
      : [s.biggest, s.squares.toLocaleString(), s.groups];
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(BANK[s.guess])}
        className={rowButtonClass(selected)}
      >
        <span className="grid grid-cols-[1.25rem_minmax(0,1fr)_repeat(3,3.25rem)] items-baseline gap-x-3">
          <span className={cn(num, "text-xs text-stone-400")}>{rank}</span>
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-semibold text-stone-900 dark:text-stone-50">
              {BANK[s.guess]}
            </span>
            {isPick && <Badge>plays this</Badge>}
            {s.possible && <Badge>could be the answer</Badge>}
          </span>
          {cells.map((c, i) => (
            <span key={i} className={cn(num, "text-right")}>
              {c}
            </span>
          ))}
        </span>
      </button>
    </li>
  );
}

function Groups({
  groups,
  n,
  kind,
}: {
  groups: { pattern: number; words: number[] }[];
  n: number;
  kind: SplitKind;
}) {
  const shown = groups.slice(0, SHOW_GROUPS);
  const rest = groups.slice(SHOW_GROUPS);
  const restWords = rest.reduce((a, g) => a + g.words.length, 0);
  const biggest = groups.find((g) => g.pattern !== ALL_GREEN)?.words.length;
  return (
    <ul aria-label="Groups" className="space-y-1.5">
      {shown.map((g) => {
        const size = g.words.length;
        const p = size / n;
        return (
          <li key={g.pattern}>
            <span className="grid grid-cols-[4rem_minmax(0,1fr)_2.5rem] items-center gap-x-3">
              <Pattern pattern={g.pattern} />
              <span
                aria-hidden
                className="h-1.5 rounded-full bg-stone-200/70 dark:bg-stone-800"
              >
                <span
                  className={cn(
                    "block h-full rounded-full",
                    kind === "minimax" &&
                      g.pattern !== ALL_GREEN &&
                      size === biggest
                      ? "bg-stone-700 dark:bg-stone-300"
                      : "bg-stone-400 dark:bg-stone-500"
                  )}
                  style={{ width: `${Math.max(p * 100, 1.5)}%` }}
                />
              </span>
              <span
                className={cn(
                  num,
                  "text-right text-xs text-stone-900 dark:text-stone-100"
                )}
              >
                {size}
              </span>
            </span>
            <span className="block truncate pl-[4.75rem] text-xs text-stone-500 dark:text-stone-400">
              {kind === "entropy" && (
                <span className={num}>
                  {(p * Math.log2(1 / p)).toFixed(2)} bits ·{" "}
                </span>
              )}
              {g.words
                .slice(0, 6)
                .map((i) => BANK[i])
                .join(", ")}
              {size > 6 ? `, and ${size - 6} more` : ""}
            </span>
          </li>
        );
      })}
      {rest.length > 0 && (
        <li className="pl-[4.75rem] text-xs text-stone-500 dark:text-stone-400">
          {rest.length} more {rest.length === 1 ? "group" : "groups"} hold the
          other {restWords} {restWords === 1 ? "word" : "words"}.
        </li>
      )}
    </ul>
  );
}
