import { describe, expect, it } from "vitest";
import { parseAnsi, stripAnsi } from "./ansi";
import { parseCommand, routeFor, wordleGuesses } from "./commands";

describe("parseAnsi", () => {
  it("splits text into styled pieces and resets", () => {
    const segs = parseAnsi("a\x1b[1mb\x1b[36mc\x1b[0md");
    expect(segs).toEqual([
      { text: "a" },
      { text: "b", bold: true },
      { text: "c", bold: true, fg: "#22d3ee" },
      { text: "d" },
    ]);
  });

  it("handles stacked codes like a Wordle tile", () => {
    const segs = parseAnsi("\x1b[42m\x1b[30m\x1b[1m A \x1b[0m");
    expect(segs).toEqual([
      { text: " A ", bg: "#16a34a", fg: "#0c0a09", bold: true },
    ]);
  });

  it("ignores codes it doesn't know instead of printing them", () => {
    expect(parseAnsi("\x1b[5mx")).toEqual([{ text: "x" }]);
    expect(stripAnsi("\x1b[1;32mok\x1b[0m")).toBe("ok");
  });
});

describe("parseCommand", () => {
  it("reads curl against the site in its usual forms", () => {
    expect(parseCommand("curl nikzad.io")).toEqual({
      kind: "fetch",
      path: "/",
    });
    expect(
      parseCommand("$ curl -L https://www.nikzad.io/wordle/crane")
    ).toEqual({
      kind: "fetch",
      path: "/wordle/crane",
    });
    expect(parseCommand("curl -sL nikzad.io/wordle")).toEqual({
      kind: "fetch",
      path: "/wordle",
    });
  });

  it("refuses other sites", () => {
    expect(parseCommand("curl example.com").kind).toBe("error");
    expect(parseCommand("curl nikzad.io.evil.com/x").kind).toBe("error");
    expect(parseCommand("curl nikzad.io//evil.com").kind).toBe("error");
  });

  it("treats a bare five-letter word as a guess", () => {
    expect(parseCommand("Crane")).toEqual({ kind: "guess", word: "crane" });
  });

  it("knows help, clear and empty lines", () => {
    expect(parseCommand("help").kind).toBe("help");
    expect(parseCommand("clear").kind).toBe("clear");
    expect(parseCommand("   ").kind).toBe("empty");
    expect(parseCommand("ls").kind).toBe("error");
    expect(parseCommand("curl").kind).toBe("error");
  });
});

describe("wordle helpers", () => {
  it("reads guesses from a path", () => {
    expect(wordleGuesses("/wordle/crane,STAIR")).toEqual(["crane", "stair"]);
    expect(wordleGuesses("/wordle")).toEqual([]);
    expect(wordleGuesses("/")).toBeNull();
  });

  it("serves the home page as text", () => {
    expect(routeFor("/")).toBe("/terminal");
    expect(routeFor("/wordle/crane")).toBe("/wordle/crane");
  });
});
