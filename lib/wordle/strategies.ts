// Wordle solving strategies, compared on the same words under the same rules.
//
// Six of them come from my 2022 WordleAnalysis repo: three ways of picking a
// word (max likelihood, min likelihood, and a coin flip between max and a
// random word) times two ways of scoring a word (by how common its letters
// are, or by how common each letter is in its position). The other three are
// well-known baselines: information gain, minimax and plain random.
//
// The rules, the same for every strategy:
// - It starts knowing only the guess bank (12,947 words), not the answer list.
// - After each guess it drops every word that would not have produced the
//   same colours. Colours follow real Wordle, including repeated letters.
// - The 2022 strategies and the random baseline pick from the words still
//   possible. Information gain and minimax may guess any bank word, which is
//   how they are usually defined, and one more row runs information gain
//   under the same limit as mine so the two can be compared directly.
// - A game keeps going until it is solved, so a slow strategy still gets a
//   guess count. Solving within six is reported separately.

export type StrategyId =
  | "max-position"
  | "max-set"
  | "min-position"
  | "min-set"
  | "alt-position"
  | "alt-set"
  | "entropy"
  | "entropy-possible"
  | "minimax"
  | "random";

export type StrategyInfo = {
  id: StrategyId;
  name: string;
  /** Who wrote it: my 2022 repo, or a standard baseline. */
  origin: "mine" | "baseline";
  /** One plain sentence on how it picks a word. */
  summary: string;
};

export const STRATEGIES: readonly StrategyInfo[] = [
  {
    id: "max-position",
    name: "Most likely, by position",
    origin: "mine",
    summary:
      "Picks the possible word whose letters are most common in their spots, like s first or e last.",
  },
  {
    id: "max-set",
    name: "Most likely, by letter",
    origin: "mine",
    summary:
      "Picks the possible word made of the most common letters, wherever they sit.",
  },
  {
    id: "alt-position",
    name: "Coin flip, by position",
    origin: "mine",
    summary:
      "Flips a coin each turn: heads plays the most likely word by position, tails a random possible word.",
  },
  {
    id: "alt-set",
    name: "Coin flip, by letter",
    origin: "mine",
    summary:
      "Flips a coin each turn: heads plays the most likely word by letter, tails a random possible word.",
  },
  {
    id: "min-position",
    name: "Least likely, by position",
    origin: "mine",
    summary:
      "Picks the possible word whose letters are rarest in their spots. A deliberately bad control.",
  },
  {
    id: "min-set",
    name: "Least likely, by letter",
    origin: "mine",
    summary:
      "Picks the possible word made of the rarest letters. A deliberately bad control.",
  },
  {
    id: "entropy",
    name: "Information gain",
    origin: "baseline",
    summary:
      "Picks the guess whose colours are hardest to predict, so on average it learns the most.",
  },
  {
    id: "entropy-possible",
    name: "Information gain, possible words only",
    origin: "baseline",
    summary:
      "The same as information gain, but it may only guess words that could still be the answer, like my strategies.",
  },
  {
    id: "minimax",
    name: "Minimax",
    origin: "baseline",
    summary:
      "Picks the guess whose worst-case colours leave the fewest words standing.",
  },
  {
    id: "random",
    name: "Random possible word",
    origin: "baseline",
    summary: "Picks any word that is still possible, at random.",
  },
];

export const PATTERN_COUNT = 243; // 3^5
export const ALL_GREEN = PATTERN_COUNT - 1;

/** Letter counts reused by scoreCodes, which leaves it all zeros. */
const scratch = new Uint8Array(26);

/** A word as five letter codes, 0 for a through 25 for z. */
type Codes = Uint8Array;

export function toCodes(word: string): Codes {
  const out = new Uint8Array(5);
  for (let i = 0; i < 5; i++) out[i] = word.charCodeAt(i) - 97;
  return out;
}

/**
 * The colours a guess gets against an answer, as a base-3 number: digit i
 * (from the least significant end) is position i, 0 grey, 1 yellow, 2 green.
 * Repeated letters follow real Wordle: greens first, then yellows only while
 * the answer still has that letter left over.
 */
export function scoreCodes(guess: Codes, answer: Codes): number {
  const left = scratch;
  let m0 = 0,
    m1 = 0,
    m2 = 0,
    m3 = 0,
    m4 = 0;
  if (guess[0] === answer[0]) m0 = 2;
  else left[answer[0]]++;
  if (guess[1] === answer[1]) m1 = 2;
  else left[answer[1]]++;
  if (guess[2] === answer[2]) m2 = 2;
  else left[answer[2]]++;
  if (guess[3] === answer[3]) m3 = 2;
  else left[answer[3]]++;
  if (guess[4] === answer[4]) m4 = 2;
  else left[answer[4]]++;
  if (m0 === 0 && left[guess[0]] > 0) {
    m0 = 1;
    left[guess[0]]--;
  }
  if (m1 === 0 && left[guess[1]] > 0) {
    m1 = 1;
    left[guess[1]]--;
  }
  if (m2 === 0 && left[guess[2]] > 0) {
    m2 = 1;
    left[guess[2]]--;
  }
  if (m3 === 0 && left[guess[3]] > 0) {
    m3 = 1;
    left[guess[3]]--;
  }
  if (m4 === 0 && left[guess[4]] > 0) {
    m4 = 1;
    left[guess[4]]--;
  }
  // Put the scratch counts back to zero for the next call.
  for (let i = 0; i < 5; i++) left[answer[i]] = 0;
  return m0 + 3 * m1 + 9 * m2 + 27 * m3 + 81 * m4;
}

export function score(guess: string, answer: string): number {
  return scoreCodes(toCodes(guess), toCodes(answer));
}

/** "gyb.." style: g green, y yellow, - grey. Position 0 first. */
export function patternString(pattern: number): string {
  let s = "";
  for (let i = 0; i < 5; i++) {
    s += "-yg"[pattern % 3];
    pattern = Math.floor(pattern / 3);
  }
  return s;
}

/** A small seeded random number generator (mulberry32), so runs repeat. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// The two probability functions from WordleAnalysis, ported as written. Both
// are rebuilt from the words still possible on every turn, as in the original.

/**
 * LetterSetLikelihood: each letter's share of all letters in the words, and a
 * word scores the sum over its five letters (repeats count each time).
 */
function letterSetScores(words: Codes[]): Float64Array {
  const counts = new Float64Array(26);
  for (const w of words) for (let i = 0; i < 5; i++) counts[w[i]]++;
  const total = words.length * 5;
  const out = new Float64Array(words.length);
  for (let k = 0; k < words.length; k++) {
    const w = words[k];
    let s = 0;
    for (let i = 0; i < 5; i++) s += counts[w[i]] / total;
    out[k] = s;
  }
  return out;
}

/**
 * LetterPositionLikelihood: how often each letter appears in each of the five
 * spots, over all letters in the words, and a word scores the sum over its
 * spots.
 */
function letterPositionScores(words: Codes[]): Float64Array {
  const counts = new Float64Array(5 * 26);
  for (const w of words) for (let i = 0; i < 5; i++) counts[i * 26 + w[i]]++;
  const total = words.length * 5;
  const out = new Float64Array(words.length);
  for (let k = 0; k < words.length; k++) {
    const w = words[k];
    let s = 0;
    for (let i = 0; i < 5; i++) s += counts[i * 26 + w[i]] / total;
    out[k] = s;
  }
  return out;
}

/**
 * The index of the best score. Python's max() and min() keep the first of
 * equal scores, and so does this, so ties break by bank order as they did.
 */
function pick(scores: Float64Array, want: "max" | "min"): number {
  let best = 0;
  for (let k = 1; k < scores.length; k++) {
    if (want === "max" ? scores[k] > scores[best] : scores[k] < scores[best]) {
      best = k;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// The solver. One instance holds the bank as letter codes.

export type GameStep = {
  guess: string;
  pattern: number;
  /** How many bank words are still possible after this guess. */
  left: number;
};

export type Game = {
  answer: string;
  steps: GameStep[];
  /** False only if the game hit GIVE_UP_AFTER guesses without solving. */
  solved: boolean;
};

export const GIVE_UP_AFTER = 30;

export class Solver {
  readonly words: readonly string[];
  private readonly codes: Codes[];
  private readonly index = new Map<string, number>();
  /** Choices for strategies with no randomness, keyed by the game so far. */
  private readonly memo = new Map<string, number>();

  constructor(bank: readonly string[]) {
    this.words = bank;
    this.codes = bank.map(toCodes);
    bank.forEach((w, i) => this.index.set(w, i));
  }

  has(word: string): boolean {
    return this.index.has(word);
  }

  /** Plays one game to the end and returns every guess. */
  play(id: StrategyId, answer: string): Game {
    const target = this.index.get(answer);
    if (target === undefined) throw new Error(`${answer} is not in the bank`);
    const answerCodes = this.codes[target];
    const random = rng(hashString(`${id}:${answer}`));

    let remaining: number[] = this.codes.map((_, i) => i);
    let key = id;
    const steps: GameStep[] = [];

    while (steps.length < GIVE_UP_AFTER) {
      const deterministic =
        id !== "random" && id !== "alt-position" && id !== "alt-set";
      let guess: number;
      if (deterministic && this.memo.has(key)) {
        guess = this.memo.get(key)!;
      } else {
        guess = this.choose(id, remaining, random);
        if (deterministic) this.memo.set(key, guess);
      }

      const pattern = scoreCodes(this.codes[guess], answerCodes);
      const guessCodes = this.codes[guess];
      remaining = remaining.filter(
        (i) => i !== guess && scoreCodes(guessCodes, this.codes[i]) === pattern
      );
      if (pattern === ALL_GREEN) remaining = [];
      steps.push({
        guess: this.words[guess],
        pattern,
        left: pattern === ALL_GREEN ? 1 : remaining.length,
      });
      if (pattern === ALL_GREEN) break;
      key += `|${guess}:${pattern}`;
    }
    const solved = steps.at(-1)?.pattern === ALL_GREEN;
    return { answer, steps, solved };
  }

  /** Picks the next guess, as a bank index. */
  choose(id: StrategyId, remaining: number[], random: () => number): number {
    if (remaining.length === 1) return remaining[0];
    const words = remaining.map((i) => this.codes[i]);
    switch (id) {
      case "max-position":
        return remaining[pick(letterPositionScores(words), "max")];
      case "max-set":
        return remaining[pick(letterSetScores(words), "max")];
      case "min-position":
        return remaining[pick(letterPositionScores(words), "min")];
      case "min-set":
        return remaining[pick(letterSetScores(words), "min")];
      case "alt-position":
      case "alt-set": {
        // RandomAlternating: randint(0, 1) picks max likelihood, else choice().
        const heads = random() < 0.5;
        if (!heads) return remaining[Math.floor(random() * remaining.length)];
        const scores =
          id === "alt-position"
            ? letterPositionScores(words)
            : letterSetScores(words);
        return remaining[pick(scores, "max")];
      }
      case "random":
        return remaining[Math.floor(random() * remaining.length)];
      case "entropy":
        return this.bestSplit(remaining, "entropy", false);
      case "entropy-possible":
        return this.bestSplit(remaining, "entropy", true);
      case "minimax":
        return this.bestSplit(remaining, "minimax", false);
    }
  }

  /**
   * For the baselines: try every bank word as a guess and sort the possible
   * words by the colours they would give. Information gain wants the most
   * even split (highest entropy). Minimax wants the smallest biggest group.
   * Ties go to a word that could itself be the answer, then to bank order.
   * With possibleOnly it may only guess words that are still possible.
   */
  private bestSplit(
    remaining: number[],
    kind: "entropy" | "minimax",
    possibleOnly: boolean
  ): number {
    if (remaining.length === 2) return remaining[0];
    const possible = new Set(remaining);
    const buckets = new Uint32Array(PATTERN_COUNT);
    const n = remaining.length;
    let best = -1;
    let bestPrimary = -Infinity;
    let bestSecondary = -Infinity;
    let bestIsPossible = false;

    const pool = possibleOnly ? remaining : this.codes.map((_, i) => i);
    for (const g of pool) {
      buckets.fill(0);
      const gc = this.codes[g];
      for (const i of remaining) buckets[scoreCodes(gc, this.codes[i])]++;

      let entropy = 0;
      let biggest = 0;
      let squares = 0;
      for (let p = 0; p < PATTERN_COUNT; p++) {
        const c = buckets[p];
        if (!c) continue;
        entropy -= (c / n) * Math.log2(c / n);
        if (p !== ALL_GREEN && c > biggest) biggest = c;
        squares += c * c;
      }
      // Guessing the answer ends the game, which is worth a little extra.
      const isPossible = possible.has(g);
      const primary = kind === "entropy" ? entropy : -biggest;
      const secondary = kind === "entropy" ? 0 : -squares;

      const better =
        primary > bestPrimary + 1e-12 ||
        (Math.abs(primary - bestPrimary) <= 1e-12 &&
          (secondary > bestSecondary ||
            (secondary === bestSecondary && isPossible && !bestIsPossible)));
      if (better) {
        best = g;
        bestPrimary = primary;
        bestSecondary = secondary;
        bestIsPossible = isPossible;
      }
    }
    return best;
  }
}

// ---------------------------------------------------------------------------
// Summaries for the comparison table.

export type Summary = {
  id: StrategyId;
  games: number;
  /** Mean guesses to solve, counting games that ran past six. */
  average: number;
  /** Share of games solved in six guesses or fewer, 0 to 1. */
  solvedInSix: number;
  /** Most guesses any game needed. */
  worst: number;
  /** distribution[k] = games solved in k + 1 guesses; the last slot is 7+. */
  distribution: number[];
};

export function summarize(id: StrategyId, games: Game[]): Summary {
  const distribution = [0, 0, 0, 0, 0, 0, 0];
  let total = 0;
  let worst = 0;
  for (const g of games) {
    const n = g.steps.length;
    total += n;
    worst = Math.max(worst, n);
    distribution[Math.min(n, 7) - 1]++;
  }
  const inSix = games.length - distribution[6];
  return {
    id,
    games: games.length,
    average: games.length ? total / games.length : 0,
    solvedInSix: games.length ? inSix / games.length : 0,
    worst,
    distribution,
  };
}
