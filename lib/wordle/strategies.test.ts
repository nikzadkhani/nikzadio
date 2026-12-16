import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import bench from "../../generated/wordle-bench.json";
import { ANSWERS } from "./answers";
import { BANK } from "./bank";
import { decodeGame, encodeGame, type GamesFile } from "./bench-data";
import {
  ALL_GREEN,
  STRATEGIES,
  Solver,
  patternString,
  rng,
  score,
  summarize,
  type StrategyId,
} from "./strategies";

const p = (guess: string, answer: string) =>
  patternString(score(guess, answer));

describe("scoring", () => {
  it("marks greens, yellows and greys", () => {
    expect(p("crane", "crane")).toBe("ggggg");
    expect(p("crane", "react")).toBe("yyg-y");
    expect(p("stamp", "crane")).toBe("--g--");
  });

  it("follows Wordle for repeated letters", () => {
    // abide has one e, so only the first e in speed turns yellow.
    expect(p("speed", "abide")).toBe("--y-y");
    expect(p("eerie", "there")).toBe("y-y-g");
    expect(p("llama", "hello")).toBe("yy---");
    expect(p("geese", "eerie")).toBe("-gy-g");
  });

  it("is the same as the base-3 number it encodes", () => {
    expect(score("crane", "crane")).toBe(ALL_GREEN);
    expect(score("xxxxx", "crane")).toBe(0);
  });
});

describe("the 2022 strategies", () => {
  const bank = ["sores", "bares", "cares", "fuzzy", "esses", "caper"];
  const solver = new Solver(bank);
  const all = bank.map((_, i) => i);
  const r = rng(1);

  it("max by position picks the word with the most common letters in place", () => {
    expect(bank[solver.choose("max-position", all, r)]).toBe("cares");
  });

  it("max by letter counts repeats, so it likes esses, as the original did", () => {
    expect(bank[solver.choose("max-set", all, r)]).toBe("esses");
  });

  it("min strategies pick the rarest letters", () => {
    expect(bank[solver.choose("min-set", all, r)]).toBe("fuzzy");
    expect(bank[solver.choose("min-position", all, r)]).toBe("fuzzy");
  });

  it("every strategy solves every word in a small bank", () => {
    for (const { id } of STRATEGIES) {
      for (const answer of bank) {
        const game = solver.play(id, answer);
        expect(game.solved).toBe(true);
        expect(game.steps.at(-1)!.guess).toBe(answer);
      }
    }
  });
});

describe("baselines", () => {
  it("information gain prefers a guess that splits the words evenly", () => {
    // bills, hills, mills, pills: a guess holding b, h and m tells all four
    // apart, while guessing one of them only checks one word at a time.
    const bank = ["bills", "hills", "mills", "pills", "bhmxx"];
    const solver = new Solver(bank);
    const possible = [0, 1, 2, 3];
    expect(bank[solver.choose("entropy", possible, rng(1))]).toBe("bhmxx");
    expect(bank[solver.choose("minimax", possible, rng(1))]).toBe("bhmxx");
    expect(bank[solver.choose("entropy-possible", possible, rng(1))]).not.toBe(
      "bhmxx"
    );
  });

  it("random picks only possible words and repeats with the same seed", () => {
    const solver = new Solver(BANK);
    const a = solver.play("random", "crane");
    const b = solver.play("random", "crane");
    expect(a).toEqual(b);
  });
});

describe("saved benchmark", () => {
  const games = JSON.parse(
    readFileSync(
      join(__dirname, "../../public/playground/wordle/games.json"),
      "utf8"
    )
  ) as GamesFile;

  it("covers every strategy on the whole answer list", () => {
    expect(games.answers).toEqual([...ANSWERS]);
    expect(bench.answerCount).toBe(ANSWERS.length);
    expect(bench.bankCount).toBe(BANK.length);
    for (const { id } of STRATEGIES) {
      expect(games.games[id]).toHaveLength(ANSWERS.length);
    }
  });

  it("solves every saved game and matches the table", () => {
    for (const { id } of STRATEGIES) {
      const decoded = games.answers.map((a, i) =>
        decodeGame(a, games.games[id][i])
      );
      for (const g of decoded) expect(g.solved).toBe(true);
      const stored = bench.answers.find((s) => s.id === id);
      expect(summarize(id, decoded)).toEqual(stored);
    }
  });

  it("matches a fresh run of the fast strategies", () => {
    const solver = new Solver(BANK);
    const fast: StrategyId[] = ["max-position", "max-set", "alt-set", "random"];
    for (const id of fast) {
      for (const i of [0, 100, 500, ANSWERS.length - 1]) {
        const fresh = solver.play(id, ANSWERS[i]);
        expect(encodeGame(fresh)).toBe(games.games[id][i]);
      }
    }
  });

  it("records the replay file's size for the loading bar", () => {
    const bytes = readFileSync(
      join(__dirname, "../../public/playground/wordle/games.json")
    ).length;
    expect(bench.gamesBytes).toBe(bytes);
  });
});
