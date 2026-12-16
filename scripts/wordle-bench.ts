// Plays every Wordle strategy against every answer and saves the results the
// Wordle lab page reads. Nothing runs at request time, so the page needs no
// upkeep. Run it again only if a strategy or a word list changes:
//
//   pnpm exec tsx scripts/wordle-bench.ts
//
// It writes two files:
// - generated/wordle-bench.json: the numbers for the comparison table, on the
//   answer list and on every word in the bank.
// - public/playground/wordle/games.json: every game on the answer list, for
//   the replay. Fetched only when someone opens a replay.
//
// Takes about a minute and a half for the answer list, longer with the bank.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ANSWERS } from "../lib/wordle/answers";
import { BANK } from "../lib/wordle/bank";
import {
  STRATEGIES,
  Solver,
  summarize,
  type Game,
  type StrategyId,
  type Summary,
} from "../lib/wordle/strategies";
import { encodeGame, type GamesFile } from "../lib/wordle/bench-data";

const root = join(__dirname, "..");
const skipBank = process.argv.includes("--answers-only");

function run(words: readonly string[], label: string) {
  const solver = new Solver(BANK);
  const games = new Map<StrategyId, Game[]>();
  const summaries: Summary[] = [];
  for (const { id } of STRATEGIES) {
    const started = Date.now();
    const played = words.map((w) => solver.play(id, w));
    games.set(id, played);
    const s = summarize(id, played);
    summaries.push(s);
    console.log(
      `${label} ${id.padEnd(17)} avg ${s.average.toFixed(3)}  in six ${(
        s.solvedInSix * 100
      ).toFixed(1)}%  worst ${s.worst}  ${Date.now() - started} ms`
    );
  }
  return { games, summaries };
}

const answers = run(ANSWERS, "answers");
const bank = skipBank ? null : run(BANK, "bank");

const gamesFile: GamesFile = {
  answers: [...ANSWERS],
  games: Object.fromEntries(
    STRATEGIES.map(({ id }) => [
      id,
      answers.games.get(id)!.map((g) => encodeGame(g)),
    ])
  ) as GamesFile["games"],
};
const gamesPath = join(root, "public", "playground", "wordle", "games.json");
mkdirSync(dirname(gamesPath), { recursive: true });
const gamesJson = JSON.stringify(gamesFile) + "\n";
writeFileSync(gamesPath, gamesJson);

// The summary records the replay file's size so the page can show a real
// loading bar without asking the server.
const summaryFile = {
  answerCount: ANSWERS.length,
  bankCount: BANK.length,
  gamesBytes: Buffer.byteLength(gamesJson),
  answers: answers.summaries,
  bank: bank?.summaries ?? null,
};
const summaryPath = join(root, "generated", "wordle-bench.json");
writeFileSync(summaryPath, JSON.stringify(summaryFile, null, 2) + "\n");

console.log(`wrote ${summaryPath} and ${gamesPath}`);
