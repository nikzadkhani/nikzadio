import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ANSWERS } from "@/lib/wordle/answers";
import { SolverMath } from "./explain";

const fits = () => screen.getByText(/fits? the colours so far/).textContent;

describe("SolverMath", () => {
  it("shows letter frequency's numbers and plays its pick", () => {
    render(<SolverMath answers={ANSWERS} />);
    expect(fits()).toContain("76 words fit");
    const top = within(screen.getByRole("list", { name: "Top scores" }));
    const first = top.getAllByRole("button")[0].textContent;
    expect(first).toContain("geare");
    expect(first).toContain("plays this");

    fireEvent.click(screen.getByRole("button", { name: "Play geare" }));
    const board = screen.getByRole("list", { name: "Guesses so far" });
    expect(within(board).getAllByRole("img")).toHaveLength(2);
    expect(fits()).not.toContain("76 words");

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(fits()).toContain("76 words fit");
  });

  it("switches to position frequency", () => {
    render(<SolverMath answers={ANSWERS} />);
    fireEvent.click(screen.getByRole("radio", { name: "Position frequency" }));
    screen.getByRole("button", { name: "Play crare" });
    screen.getByRole("table", { name: "Most common letters in each spot" });
  });

  it("ranks every allowed guess for information gain and minimax", async () => {
    render(<SolverMath answers={ANSWERS} />);
    fireEvent.click(screen.getByRole("radio", { name: "Information gain" }));
    screen.getByText(/Scoring 12,947 guesses/);
    await screen.findByRole(
      "button",
      { name: "Play crump" },
      { timeout: 20_000 }
    );
    screen.getByText(/limited to possible words plays crape/);
    screen.getByText(/crump sorts the 76 words into/);

    // Minimax uses the same scores, so it shows straight away.
    fireEvent.click(screen.getByRole("radio", { name: "Minimax" }));
    screen.getByRole("button", { name: "Play grece" });
  }, 30_000);

  it("scores a word you type", () => {
    render(<SolverMath answers={ANSWERS} />);
    const input = screen.getByRole("textbox", { name: "Score a word" });
    fireEvent.change(input, { target: { value: "zzzzz" } });
    fireEvent.submit(input);
    expect(screen.getByRole("alert").textContent).toContain(
      "isn't in the word list"
    );

    fireEvent.change(input, { target: { value: "crony" } });
    fireEvent.submit(input);
    screen.getByRole("button", { name: "Play crony" });
    screen.getByText(/crony can't be the answer any more/);

    // The word stays picked when the strategy changes.
    fireEvent.click(screen.getByRole("radio", { name: "Position frequency" }));
    screen.getByRole("button", { name: "Play crony" });
  });

  it("starts again on a new word", () => {
    render(<SolverMath answers={["crane", "flock"]} />);
    fireEvent.click(screen.getByRole("button", { name: "New word" }));
    screen.getByText("flock");
    expect(fits()).toContain("84 words fit");
  });
});
