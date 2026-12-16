import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { WebTerminal } from "./web-terminal";

const tile = (bg: number, c: string) =>
  `\x1b[${bg}m\x1b[30m\x1b[1m ${c} \x1b[0m`;

function plainText(body: string) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WebTerminal", () => {
  it("reads out what each Wordle tile colour means", async () => {
    const row = [tile(42, "C"), tile(43, "R"), tile(100, "A")].join(" ");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: URL) =>
        plainText(String(url).includes("/wordle/") ? `  ${row}\n` : "hello\n")
      )
    );
    render(<WebTerminal />);
    await screen.findByText("hello");

    const input = screen.getByLabelText("Command");
    fireEvent.change(input, {
      target: { value: "curl nikzad.io/wordle/crane" },
    });
    fireEvent.submit(input.closest("form")!);

    expect(await screen.findByText(/right spot/)).toBeDefined();
    expect(screen.getAllByText(/in the word,/)).toHaveLength(2);
    expect(screen.getByText(/not in the word/)).toBeDefined();
  });

  it("lets keyboard users focus the output to scroll it", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => plainText("hi\n"))
    );
    render(<WebTerminal />);
    expect(screen.getByRole("log").getAttribute("tabindex")).toBe("0");
  });
});
