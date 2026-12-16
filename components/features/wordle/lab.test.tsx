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
  });

  const renderLab = () =>
    render(
      <WordleLab
        summaries={summaries}
        gamesBytes={bench.gamesBytes}
        answers={ANSWERS}
        initialAnswer="crane"
      />
    );

  it("shows the table straight away, best average first", () => {
    renderLab();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(1 + summaries.answers.length);
    expect(rows[1].textContent).toContain("Information gain");
    expect(screen.getByText(/Loading the saved games/)).toBeTruthy();
  });

  it("replays every strategy on the chosen word once games load", async () => {
    renderLab();
    const list = await screen.findByRole("list", {
      name: "Each strategy's guesses",
    });
    expect(within(list).getAllByRole("listitem")).toHaveLength(10);
    // The board shows the selected strategy's final guess, the answer.
    expect(screen.getAllByText("solved").length).toBe(1);
  });

  it("steps through a game one guess at a time", async () => {
    renderLab();
    await screen.findByRole("list", { name: "Each strategy's guesses" });
    fireEvent.click(
      screen.getByRole("button", { name: "Show one more guess" })
    );
    expect(screen.queryByText("solved")).toBeNull();
    expect(screen.getAllByText(/is still guessing/).length).toBeGreaterThan(0);
  });

  it("switches answers when a listed word is typed and rejects others", async () => {
    renderLab();
    await screen.findByRole("list", { name: "Each strategy's guesses" });
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "zzzzz" } });
    expect(
      screen.getByText("That word isn't on the answer list.")
    ).toBeTruthy();
    fireEvent.change(input, { target: { value: "plant" } });
    expect(screen.getByText(/Any of the 871 answers/)).toBeTruthy();
    expect(screen.getByText(/Guess 1: /).textContent).toBeTruthy();
  });

  it("swaps the table to every bank word", () => {
    renderLab();
    act(() => {
      fireEvent.click(screen.getByRole("radio", { name: /All 12,947 words/ }));
    });
    expect(
      screen.getByText(/played the same 12,947 words/).textContent
    ).toBeTruthy();
  });
});
