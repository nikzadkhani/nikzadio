import { Chess, type Move } from "chess.js";
import { encodePlanes, policyIndex } from "./encode";
import { runMaia, type MaiaNet } from "./maia";

export type MoveChoice = { move: Move; prob: number };

/**
 * How random the bot plays. Lower is closer to always playing its top pick. At 0.25 its
 * blunder rate (5.5% of moves) stayed close to Nikzad's own (4.4%) in a Stockfish check.
 */
export const BOT_TEMPERATURE = 0.25;

/** Every position of the game, oldest first, ending with the current one. */
export function gameFens(game: Chess): string[] {
  const hist = game.history({ verbose: true });
  return [...hist.map((m) => m.before), game.fen()];
}

/** The net's input for the current position. */
/** The net was trained with my rating in each game; it plays as me at about my recent median. */
export const BOT_RATING = 1500;
export const RATING_PLANE = (BOT_RATING - 1400) / 400;

export function gamePlanes(game: Chess): Float32Array {
  return encodePlanes(gameFens(game), RATING_PLANE);
}

/** Turn the net's 1858 logits into a probability for each legal move, highest first. */
export function choicesFromLogits(
  logits: ArrayLike<number>,
  game: Chess,
  temperature = 1
): MoveChoice[] {
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return [];
  const white = game.turn() === "w";
  const scores = moves.map((m) => {
    const castle = m.flags.includes("k") || m.flags.includes("q");
    return (
      logits[policyIndex(m.from + m.to + (m.promotion ?? ""), white, castle)] /
      temperature
    );
  });
  const max = Math.max(...scores);
  const exps = scores.map((s) => Math.exp(s - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return moves
    .map((move, i) => ({ move, prob: exps[i] / sum }))
    .sort((a, b) => b.prob - a.prob);
}

/** Run the net on the main thread and score the legal moves. */
export function moveProbabilities(
  net: MaiaNet,
  game: Chess,
  temperature = 1
): MoveChoice[] {
  return choicesFromLogits(runMaia(net, gamePlanes(game)), game, temperature);
}

/** Sample a move from the choices. */
export function pickMove(
  choices: MoveChoice[],
  rand: () => number = Math.random
): Move {
  let r = rand();
  for (const c of choices) {
    r -= c.prob;
    if (r <= 0) return c.move;
  }
  return choices[choices.length - 1].move;
}
