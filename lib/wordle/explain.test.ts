import { describe, expect, it } from "vitest";
import { ANSWERS } from "./answers";
import { BANK } from "./bank";
import {
  frequencyTable,
  groupsFor,
  possibleAfter,
  rankFrequency,
  rankGuesses,
  scoreGuesses,
  type Played,
} from "./explain";
import { Solver, score, toCodes, type StrategyId } from "./strategies";

const solver = new Solver(BANK);
const codes = BANK.map(toCodes);

// A spread of answers, every one played from its first guess onward.
const SAMPLE = ANSWERS.filter((_, i) => i % 97 === 5);

function pickFor(id: StrategyId, played: Played[]): string {
  const remaining = possibleAfter(codes, played);
  const words = remaining.map((i) => BANK[i]);
  switch (id) {
    case "max-set":
      return words[frequencyTable(words, "letter").top];
    case "min-set":
      return words[frequencyTable(words, "letter").bottom];
    case "max-position":
      return words[frequencyTable(words, "position").top];
    case "min-position":
      return words[frequencyTable(words, "position").bottom];
    case "entropy":
    case "entropy-possible":
    case "minimax": {
      const scores = scoreGuesses(codes, remaining);
      const kind = id === "minimax" ? "minimax" : "entropy";
      return BANK[
        rankGuesses(scores, remaining, kind, id === "entropy-possible")[0].guess
      ];
    }
    default:
      throw new Error(id);
  }
}

describe("explain", () => {
  it("keeps the same words the solver keeps", () => {
    for (const answer of SAMPLE) {
      const game = solver.play("max-position", answer);
      const played: Played[] = [];
      for (const step of game.steps) {
        played.push({ guess: step.guess, pattern: step.pattern });
        if (step.pattern === 242) break;
        expect(possibleAfter(codes, played).length).toBe(step.left);
      }
    }
  });

  it.each(["max-set", "min-set", "max-position", "min-position"] as const)(
    "picks what %s plays at every step",
    (id) => {
      for (const answer of SAMPLE) {
        const game = solver.play(id, answer);
        for (let k = 1; k < game.steps.length; k++) {
          const played = game.steps.slice(0, k);
          expect(pickFor(id, played)).toBe(game.steps[k].guess);
        }
      }
    }
  );

  it.each(["entropy", "entropy-possible", "minimax"] as const)(
    "picks what %s plays after its first guess",
    (id) => {
      for (const answer of SAMPLE.slice(0, 5)) {
        const game = solver.play(id, answer);
        for (let k = 1; k < game.steps.length; k++) {
          const played = game.steps.slice(0, k);
          expect(pickFor(id, played)).toBe(game.steps[k].guess);
        }
      }
    },
    60_000
  );

  it("picks what each strategy would after an opening it didn't choose", () => {
    for (const answer of SAMPLE.slice(0, 6)) {
      const played = [{ guess: "slate", pattern: score("slate", answer) }];
      const remaining = possibleAfter(codes, played);
      for (const id of [
        "max-set",
        "max-position",
        "min-set",
        "entropy",
        "minimax",
      ] as const) {
        const expected = BANK[solver.choose(id, remaining, () => 0)];
        expect(pickFor(id, played)).toBe(expected);
      }
    }
  }, 60_000);

  it("ranks frequency rows from the highest total down", () => {
    const words = ["crane", "crate", "trace", "jumpy"];
    const table = frequencyTable(words, "letter");
    const ranked = rankFrequency(table);
    expect(ranked.at(-1)?.word).toBe("jumpy");
    expect(ranked[0].parts.reduce((a, b) => a + b)).toBe(ranked[0].total);
    expect(table.letters).toBe(20);
  });

  it("splits the possible words into groups that add up", () => {
    const remaining = possibleAfter(codes, [
      { guess: "slate", pattern: score("slate", "crane") },
    ]);
    const groups = groupsFor(codes, toCodes("crony"), remaining);
    expect(groups.reduce((n, g) => n + g.words.length, 0)).toBe(
      remaining.length
    );
    for (let k = 1; k < groups.length; k++) {
      expect(groups[k - 1].words.length).toBeGreaterThanOrEqual(
        groups[k].words.length
      );
    }
  });
});
