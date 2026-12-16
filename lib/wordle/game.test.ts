import { describe, expect, it } from "vitest";
import { ANSWERS } from "./answers";
import { BANK } from "./bank";
import { answerForDay, isWord, play } from "./game";
import { score, solve } from "./solver";

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("score", () => {
  it("marks greens, yellows and greys", () => {
    expect(score("crane", "crane")).toBe("22222");
    expect(score("crane", "nacre")).toBe("11112");
    expect(score("crane", "pilot")).toBe("00000");
  });

  it("handles repeated letters the standard way", () => {
    // ABBEY has one E, so only the first E in KEEPS lights up.
    expect(score("abbey", "keeps")).toBe("01000");
    expect(score("speed", "abide")).toBe("00011");
    expect(score("eerie", "geese")).toBe("02102");
  });
});

describe("solver", () => {
  it("never empties its candidate list and solves almost every answer", () => {
    let solved = 0;
    for (const a of ANSWERS.slice(0, 150)) {
      const g = solve(a, BANK);
      expect(g.length).toBeGreaterThan(0);
      if (g[g.length - 1] === a) solved++;
    }
    expect(solved).toBeGreaterThan(130);
  });
});

describe("game", () => {
  it("only uses answers the game accepts as guesses", () => {
    for (const a of ANSWERS) expect(isWord(a)).toBe(true);
  });

  it("is the same word all day and cycles through the list", () => {
    const seen = new Set<string>();
    for (let d = 20000; d < 20000 + ANSWERS.length; d++)
      seen.add(answerForDay(d));
    expect(seen.size).toBe(ANSWERS.length);
  });

  it("rejects words not in the list", () => {
    const r = play("zzzzz", "nikzad.io", 20500, "ansi");
    expect(r.status).toBe(400);
  });

  it("asks for the next guess mid-game", () => {
    const day = 20500;
    const wrong = answerForDay(day) === "crane" ? "slate" : "crane";
    const r = play(wrong, "nikzad.io", day, "ansi");
    expect(r.status).toBe(200);
    expect(strip(r.body)).toContain(`curl nikzad.io/wordle/${wrong},<guess>`);
  });

  it("shows the bot's game and a verdict when you solve it", () => {
    const day = 20500;
    const r = play(answerForDay(day), "nikzad.io", day, "plain");
    expect(r.body).toContain("Solved in 1!");
    expect(r.body).toContain("My solver's game:");
    expect(r.body).toMatch(/you 1\/6 · bot \d\/6 · (you win|it's a tie)/);
    expect(r.body).not.toContain("\x1b[");
  });
});
