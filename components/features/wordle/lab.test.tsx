import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bench from "@/generated/wordle-bench.json";
import { ANSWERS } from "@/lib/wordle/answers";
import type { Summary } from "@/lib/wordle/strategies";
import { GAMES_URL, WordleLab } from "./lab";

const gamesText = readFileSync(
  join(__dirname, "../../../public/playground/wordle/games.json"),
  "utf8"
);

const summaries = {
  answerCount: bench.answerCount,
  bankCount: bench.bankCount,
  answers: bench.answers as Summary[],
  bank: bench.bank as Summary[] | null,
};

function stream(text: string) {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      // Two chunks, so the progress code runs more than once.
      const mid = Math.floor(bytes.length / 2);
      controller.enqueue(bytes.slice(0, mid));
      controller.enqueue(bytes.slice(mid));
      controller.close();
    },
  });
}

describe("WordleLab", () => {
  beforeEach(() => {
    // jsdom has no layout, so give it a scrollIntoView that does nothing.
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        expect(url).toBe(GAMES_URL);
        return { ok: true, status: 200, body: stream(gamesText) };
      })
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const renderLab = () =>
    render(
      <WordleLab
        summaries={summaries}
        gamesBytes={bench.gamesBytes}
        answers={ANSWERS}
      />
    );

  // Draw "crane" as the puzzle.
  const pickCrane = () => {
    const at = ANSWERS.indexOf("crane");
    vi.spyOn(Math, "random").mockReturnValue((at + 0.5) / ANSWERS.length);
  };

  const typeWord = (word: string) => {
    for (const key of word) fireEvent.keyDown(window, { key });
    fireEvent.keyDown(window, { key: "Enter" });
  };

  it("shows an empty board, the keyboard and the table straight away", () => {
    renderLab();
    expect(screen.getByRole("list", { name: "Your board" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Keyboard" })).toBeTruthy();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(1 + summaries.answers.length);
    expect(rows[1].textContent).toContain("Information gain");
  });

  it("takes guesses from a real keyboard and ranks you among the solvers", async () => {
    pickCrane();
    renderLab();
    typeWord("crane");
    expect(screen.getByText(/You got CRANE in 1/)).toBeTruthy();
    const list = await screen.findByRole("list", {
      name: "Everyone's guesses on this word",
    });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(11);
    expect(items[0].textContent).toContain("You");
    expect(screen.getByText(/1st of 11/)).toBeTruthy();
    // Picking a solver shows its board.
    fireEvent.click(within(items[1]).getByRole("button"));
    expect(screen.getByRole("list", { name: /'s board$/ })).toBeTruthy();
    fireEvent.click(within(items[0]).getByRole("button"));
    expect(screen.getByRole("list", { name: "Your board" })).toBeTruthy();
  });

  it("takes guesses from the on-screen keyboard and checks them", () => {
    pickCrane();
    renderLab();
    const keys = screen.getByRole("group", { name: "Keyboard" });
    const press = (name: string) =>
      fireEvent.click(within(keys).getByRole("button", { name }));
    for (const ch of "zzz") press(ch);
    press("Enter");
    expect(screen.getByText("Five letters, please.")).toBeTruthy();
    press("z");
    press("z");
    press("Enter");
    expect(screen.getByText("zzzzz isn't in the word list.")).toBeTruthy();
    for (let i = 0; i < 5; i++) press("Delete letter");
    for (const ch of "slate") press(ch);
    press("Enter");
    expect(screen.getByText(/Guess 1: slate, s not in the word/)).toBeTruthy();
    // Letters it has seen take their colour on the keyboard.
    expect(
      within(keys).getByRole("button", { name: "a, right spot" })
    ).toBeTruthy();
  });

  it("keeps focus off the on-screen keys when they're clicked", () => {
    renderLab();
    const key = within(
      screen.getByRole("group", { name: "Keyboard" })
    ).getByRole("button", { name: "q" });
    // fireEvent returns false when the default (moving focus) was prevented.
    expect(fireEvent.mouseDown(key)).toBe(false);
  });

  it("leaves Enter to a focused button", () => {
    pickCrane();
    renderLab();
    for (const key of "crane") fireEvent.keyDown(window, { key });
    const newWord = screen.getByRole("button", { name: "New word" });
    fireEvent.keyDown(newWord, { key: "Enter" });
    expect(screen.queryByText(/You got CRANE/)).toBeNull();
    expect(screen.getByText("Typing crane.")).toBeTruthy();
  });

  it("moves focus off a clicked button once you start typing", async () => {
    pickCrane();
    renderLab();
    const newWord = screen.getByRole("button", { name: "New word" });
    newWord.focus();
    for (const key of "crane")
      fireEvent.keyDown(document.activeElement!, { key });
    expect(document.activeElement).not.toBe(newWord);
    fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    expect(await screen.findByText(/You got CRANE in 1/)).toBeTruthy();
  });

  it("shows the word after six misses and places you after the solvers that got it", async () => {
    pickCrane();
    renderLab();
    for (const w of ["plumb", "sight", "fowls", "dizzy", "jokes", "quack"]) {
      typeWord(w);
    }
    expect(screen.getByText(/The word was CRANE/)).toBeTruthy();
    const list = await screen.findByRole("list", {
      name: "Everyone's guesses on this word",
    });
    expect(within(list).getByText(/you missed in six/)).toBeTruthy();
    expect(screen.getByText(/of the 10 solvers got it in six/)).toBeTruthy();
  });

  it("replays the solvers one guess at a time and starts over", async () => {
    pickCrane();
    renderLab();
    typeWord("crane");
    await screen.findByRole("list", {
      name: "Everyone's guesses on this word",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Show one more solver guess" })
    );
    expect(screen.getAllByText(/is still guessing/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "New word" }));
    expect(screen.getByRole("group", { name: "Keyboard" })).toBeTruthy();
    expect(screen.queryByText(/Guess 1:/)).toBeNull();
  });

  it("swaps the table to every bank word", () => {
    renderLab();
    act(() => {
      fireEvent.click(screen.getByRole("radio", { name: /All 12,947 words/ }));
    });
    expect(screen.getByText(/over all 12,947 words/).textContent).toBeTruthy();
  });
});
