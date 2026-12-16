// TypeScript port of the MaxLikelihoodStrategy + LetterPositionLikelihood solver
// from nikzadkhani/WordleAnalysis, with standard duplicate-letter scoring.
// (The original Python scoring cleared the wrong letter on repeats, which
// could filter the candidate list down to nothing.)

/** Per-letter result: 2 = right spot, 1 = in the word elsewhere, 0 = not in it. */
export type Score = string; // e.g. "20100"

export function score(answer: string, guess: string): Score {
  const left: (string | null)[] = answer.split("");
  const out: number[] = new Array(guess.length).fill(-1);
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === left[i]) {
      out[i] = 2;
      left[i] = null;
    }
  }
  for (let i = 0; i < guess.length; i++) {
    if (out[i] !== -1) continue;
    const j = left.indexOf(guess[i]);
    if (j >= 0) {
      out[i] = 1;
      left[j] = null;
    } else {
      out[i] = 0;
    }
  }
  return out.join("");
}

function letterPositionLikelihood(words: readonly string[]) {
  const counts: Record<string, number>[] = [{}, {}, {}, {}, {}];
  let total = 0;
  for (const w of words) {
    for (let p = 0; p < w.length; p++) {
      counts[p][w[p]] = (counts[p][w[p]] || 0) + 1;
      total++;
    }
  }
  return counts.map((m) => {
    const probs: Record<string, number> = {};
    for (const k of Object.keys(m)) probs[k] = m[k] / total;
    return probs;
  });
}

function nextGuess(words: readonly string[]): string {
  const probs = letterPositionLikelihood(words);
  let best = words[0];
  let bestP = -Infinity;
  for (const w of words) {
    let p = 0;
    for (let i = 0; i < w.length; i++) p += probs[i][w[i]] || 0;
    if (p > bestP) {
      bestP = p;
      best = w;
    }
  }
  return best;
}

/** Plays a full game against `answer` and returns the bot's guesses in order. */
export function solve(
  answer: string,
  bank: readonly string[],
  maxTries = 6
): string[] {
  let candidates = bank.slice();
  const guesses: string[] = [];
  while (guesses.length < maxTries && candidates.length > 0) {
    const g = nextGuess(candidates);
    guesses.push(g);
    if (g === answer) break;
    const s = score(answer, g);
    candidates = candidates.filter((w) => score(w, g) === s);
  }
  return guesses;
}
