// The shape of the saved benchmark results, and how a game is packed into a
// short string so the replay file stays small. Colours are not stored: the
// page works them out again from each guess and the answer.

import { ALL_GREEN, score, type Game, type StrategyId } from "./strategies";

export type GamesFile = {
  /** The answer list, in the order games are stored. */
  answers: string[];
  /** For each strategy, one packed game per answer, same order. */
  games: Record<StrategyId, string[]>;
};

/** "tares:4120 lound:50 ..." — each guess and the words left after it. */
export function encodeGame(game: Game): string {
  return game.steps.map((s) => `${s.guess}:${s.left}`).join(" ");
}

export function decodeGame(answer: string, packed: string): Game {
  const steps = packed.split(" ").map((part) => {
    const [guess, left] = part.split(":");
    return { guess, pattern: score(guess, answer), left: Number(left) };
  });
  return {
    answer,
    steps,
    solved: steps.at(-1)?.pattern === ALL_GREEN,
  };
}
