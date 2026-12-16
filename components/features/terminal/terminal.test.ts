import { describe, expect, it } from "vitest";
import { parseAnsi, stripAnsi } from "./ansi";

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

  it("handles stacked codes like a coloured label", () => {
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
