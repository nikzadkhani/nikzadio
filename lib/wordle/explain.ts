// The numbers behind each strategy's next guess, laid out so a page can show
// them. Every pick here is the same word Solver.choose would play from the
// same position; strategies.test.ts and explain.test.ts check that.

import {
  ALL_GREEN,
  PATTERN_COUNT,
  letterPositionScores,
  letterSetScores,
  pick,
  scoreCodes,
  toCodes,
  type Codes,
} from "./strategies";

/** A guess and the colours it got, as a pattern number. */
export type Played = { guess: string; pattern: number };

/**
 * Bank indices still possible after the guesses, in bank order. Matches the
 * filter in Solver.play: a word stays if it would have given every guess the
 * same colours, and a guessed word drops out.
 */
export function possibleAfter(
  codes: readonly Codes[],
  played: Played[]
): number[] {
  let remaining = codes.map((_, i) => i);
  for (const { guess, pattern } of played) {
    const gc = toCodes(guess);
    remaining = remaining.filter((i) => {
      const c = codes[i];
      if (
        c[0] === gc[0] &&
        c[1] === gc[1] &&
        c[2] === gc[2] &&
        c[3] === gc[3] &&
        c[4] === gc[4]
      ) {
        return false;
      }
      return scoreCodes(gc, c) === pattern;
    });
  }
  return remaining;
}

// ---------------------------------------------------------------------------
// Letter and position frequency.

export type FrequencyKind = "letter" | "position";

export type FrequencyRow = {
  /** Index into the possible words. */
  index: number;
  word: string;
  /** The count each of the word's five letters adds. */
  parts: number[];
  /** The parts added up. */
  total: number;
};

export type FrequencyTable = {
  kind: FrequencyKind;
  /** All letters in the possible words: five per word. */
  letters: number;
  /** letter: counts[letter]. position: counts[spot * 26 + letter]. */
  counts: number[];
  /** One row per possible word, in the order given. */
  rows: FrequencyRow[];
  /** Index of the highest score: the pick. */
  top: number;
  /** Index of the lowest score: the reversed pick. */
  bottom: number;
};

export function frequencyTable(
  words: readonly string[],
  kind: FrequencyKind
): FrequencyTable {
  const codes = words.map(toCodes);
  const counts = new Array<number>(kind === "letter" ? 26 : 130).fill(0);
  for (const c of codes) {
    for (let i = 0; i < 5; i++)
      counts[kind === "letter" ? c[i] : i * 26 + c[i]]++;
  }
  const rows = codes.map((c, index) => {
    const parts = Array.from(
      c,
      (l, i) => counts[kind === "letter" ? l : i * 26 + l]
    );
    return {
      index,
      word: words[index],
      parts,
      total: parts.reduce((a, b) => a + b, 0),
    };
  });
  // Rank with the solver's own float scores so ties land the same way.
  const scores =
    kind === "letter" ? letterSetScores(codes) : letterPositionScores(codes);
  return {
    kind,
    letters: words.length * 5,
    counts,
    rows,
    top: pick(scores, "max"),
    bottom: pick(scores, "min"),
  };
}

/** Rows from the highest total down, the pick first. */
export function rankFrequency(table: FrequencyTable): FrequencyRow[] {
  const rest = table.rows.filter((r) => r.index !== table.top);
  rest.sort((a, b) => b.total - a.total || a.index - b.index);
  return [table.rows[table.top], ...rest];
}

// ---------------------------------------------------------------------------
// Information gain and minimax: how a guess splits the possible words.

export type GuessScore = {
  /** Bank index of the guess. */
  guess: number;
  /** -sum p log2 p over the groups, in bits. */
  entropy: number;
  /** Size of the biggest group, leaving out the all-green group. */
  biggest: number;
  /** Sum of each group's size squared, minimax's tiebreak. */
  squares: number;
  /** How many groups the guess makes. */
  groups: number;
  /** True when the guess could itself be the answer. */
  possible: boolean;
};

/**
 * Scores the guesses bank[start..end) against the possible words. Split into
 * ranges so a page can do the whole bank a slice at a time.
 */
export function scoreGuesses(
  codes: readonly Codes[],
  remaining: readonly number[],
  start = 0,
  end = codes.length
): GuessScore[] {
  const possible = new Set(remaining);
  const buckets = new Uint32Array(PATTERN_COUNT);
  const n = remaining.length;
  const out: GuessScore[] = [];
  for (let g = start; g < end; g++) {
    buckets.fill(0);
    const gc = codes[g];
    for (const i of remaining) buckets[scoreCodes(gc, codes[i])]++;
    let entropy = 0;
    let biggest = 0;
    let squares = 0;
    let groups = 0;
    // Same order of sums as Solver.bestSplit, so the floats match.
    for (let p = 0; p < PATTERN_COUNT; p++) {
      const c = buckets[p];
      if (!c) continue;
      groups++;
      entropy -= (c / n) * Math.log2(c / n);
      if (p !== ALL_GREEN && c > biggest) biggest = c;
      squares += c * c;
    }
    out.push({
      guess: g,
      entropy,
      biggest,
      squares,
      groups,
      possible: possible.has(g),
    });
  }
  return out;
}

export type SplitKind = "entropy" | "minimax";

const EPS = 1e-12;

/** Negative when a ranks ahead of b, by the rules in Solver.bestSplit. */
export function compareGuesses(
  a: GuessScore,
  b: GuessScore,
  kind: SplitKind
): number {
  if (kind === "entropy") {
    if (Math.abs(a.entropy - b.entropy) > EPS) return b.entropy - a.entropy;
  } else {
    if (a.biggest !== b.biggest) return a.biggest - b.biggest;
    if (a.squares !== b.squares) return a.squares - b.squares;
  }
  if (a.possible !== b.possible) return a.possible ? -1 : 1;
  return a.guess - b.guess;
}

/**
 * The guesses in the order the strategy ranks them, best first. With
 * possibleOnly, only guesses that could be the answer. With two or fewer
 * words left the solver plays the first of them, and so does this.
 */
export function rankGuesses(
  scores: readonly GuessScore[],
  remaining: readonly number[],
  kind: SplitKind,
  possibleOnly: boolean
): GuessScore[] {
  const pool = possibleOnly ? scores.filter((s) => s.possible) : [...scores];
  pool.sort((a, b) => compareGuesses(a, b, kind));
  if (remaining.length <= 2 && remaining.length > 0) {
    const first = pool.findIndex((s) => s.guess === remaining[0]);
    if (first > 0) pool.unshift(...pool.splice(first, 1));
  }
  return pool;
}

export type Group = { pattern: number; words: number[] };

/** The groups a guess sorts the possible words into, biggest first. */
export function groupsFor(
  codes: readonly Codes[],
  guess: Codes,
  remaining: readonly number[]
): Group[] {
  const byPattern = new Map<number, number[]>();
  for (const i of remaining) {
    const p = scoreCodes(guess, codes[i]);
    const list = byPattern.get(p);
    if (list) list.push(i);
    else byPattern.set(p, [i]);
  }
  return Array.from(byPattern.entries())
    .map(([pattern, words]) => ({ pattern, words }))
    .sort((a, b) => b.words.length - a.words.length || a.pattern - b.pattern);
}
