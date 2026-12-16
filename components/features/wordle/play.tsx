"use client";

// The visitor's own game: a six-row board and an on-screen keyboard. The
// lab owns the state; these pieces only draw it and report key presses.

import { motion } from "@/features/playground";
import type { GameStep } from "@/lib/wordle/strategies";
import { cn } from "@/utils/cn";

export const MAX_GUESSES = 6;

/** Tile colours, shared with the solvers' boards. */
export const TILE: Record<string, string> = {
  g: "bg-emerald-600 text-white border-emerald-600",
  y: "bg-amber-400 text-stone-900 border-amber-400",
  "-": "bg-stone-400 text-white border-stone-400 dark:bg-stone-600 dark:border-stone-600",
};

/** A Wordle pattern number as five marks: g green, y yellow, - grey. */
export function marks(pattern: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < 5; i++) {
    out.push("-yg"[pattern % 3]);
    pattern = Math.floor(pattern / 3);
  }
  return out;
}

const SAID: Record<string, string> = {
  g: "right spot",
  y: "elsewhere in the word",
  "-": "not in the word",
};

/** Reads a scored guess out loud: "c right spot, r not in the word, …". */
export function describe(step: GameStep): string {
  const m = marks(step.pattern);
  return step.guess
    .split("")
    .map((ch, i) => `${ch} ${SAID[m[i]]}`)
    .join(", ");
}

/** The best colour seen so far for each letter, for the keyboard. */
export function letterStates(steps: GameStep[]): Map<string, string> {
  const rank = { "-": 0, y: 1, g: 2 } as Record<string, number>;
  const out = new Map<string, string>();
  for (const step of steps) {
    marks(step.pattern).forEach((m, i) => {
      const ch = step.guess[i];
      const prev = out.get(ch);
      if (prev === undefined || rank[m] > rank[prev]) out.set(ch, m);
    });
  }
  return out;
}

export function PlayerBoard({
  steps,
  current,
}: {
  steps: GameStep[];
  current: string;
}) {
  const rows = Array.from({ length: MAX_GUESSES }, (_, i) => i);
  return (
    <ol aria-label="Your board" className="space-y-1.5">
      {rows.map((r) => {
        const step = steps[r];
        const typing = !step && r === steps.length;
        const letters = step ? step.guess : typing ? current : "";
        const m = step ? marks(step.pattern) : null;
        return (
          <li key={r} className="flex justify-center gap-1.5">
            {Array.from({ length: 5 }, (_, j) => (
              <span
                key={j}
                aria-hidden
                className={cn(
                  "flex size-12 items-center justify-center rounded-[4px] border-2 font-mono text-xl font-semibold uppercase",
                  m
                    ? TILE[m[j]]
                    : letters[j]
                      ? "border-stone-500 text-stone-900 dark:border-stone-400 dark:text-stone-50"
                      : "border-stone-200 dark:border-stone-800"
                )}
              >
                {letters[j] ?? ""}
              </span>
            ))}
            {step && (
              <span className="sr-only">
                Guess {r + 1}: {step.guess}, {describe(step)}.
              </span>
            )}
            {typing && current && (
              <span className="sr-only">Typing {current}.</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

const KEY_TONE: Record<string, string> = {
  g: "bg-emerald-600 text-white",
  y: "bg-amber-400 text-stone-900",
  "-": "bg-stone-400 text-white dark:bg-stone-700 dark:text-stone-300",
};

export function Keyboard({
  states,
  disabled,
  onLetter,
  onEnter,
  onBackspace,
}: {
  states: Map<string, string>;
  disabled?: boolean;
  onLetter: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
}) {
  const key = (
    label: string,
    onPress: () => void,
    { tone, wide, aria }: { tone?: string; wide?: boolean; aria?: string } = {}
  ) => (
    <button
      key={label}
      type="button"
      disabled={disabled}
      aria-label={aria}
      onClick={onPress}
      // A tap or click leaves focus where it was, so Enter on a real
      // keyboard still sends the guess.
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        motion,
        "flex h-12 min-w-0 items-center justify-center rounded-md text-sm font-semibold uppercase select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 disabled:opacity-40 dark:focus-visible:outline-teal-400",
        wide ? "flex-[1.5] text-xs normal-case" : "flex-1",
        tone ??
          "bg-stone-200 text-stone-900 hover:bg-stone-300 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700"
      )}
    >
      {label}
    </button>
  );
  return (
    <div
      role="group"
      aria-label="Keyboard"
      className="mx-auto w-full max-w-[30rem] space-y-1.5"
    >
      {ROWS.map((row, i) => (
        <div key={row} className="flex gap-1.5">
          {i === 1 && <span aria-hidden className="flex-[0.5]" />}
          {i === 2 && key("Enter", onEnter, { wide: true })}
          {row.split("").map((ch) => {
            const s = states.get(ch);
            return key(ch, () => onLetter(ch), {
              tone: s ? KEY_TONE[s] : undefined,
              aria: s ? `${ch}, ${SAID[s]}` : undefined,
            });
          })}
          {i === 2 &&
            key("⌫", onBackspace, { wide: true, aria: "Delete letter" })}
          {i === 1 && <span aria-hidden className="flex-[0.5]" />}
        </div>
      ))}
    </div>
  );
}
