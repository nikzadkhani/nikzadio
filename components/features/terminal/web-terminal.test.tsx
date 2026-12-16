import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { WebTerminal } from "./web-terminal";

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
  it("shows the site as text and runs typed commands", async () => {
    const fetch = vi.fn(async (_url: URL) =>
      plainText("\x1b[1mhello\x1b[0m\n")
    );
    vi.stubGlobal("fetch", fetch);
    render(<WebTerminal />);
    await screen.findByText("hello");
    expect(String(fetch.mock.calls[0][0])).toContain("/terminal");

    const input = screen.getByLabelText("Command");
    fireEvent.change(input, { target: { value: "help" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText(/the site as text/)).toBeDefined();
    expect(screen.queryByText(/wordle/i)).toBeNull();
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
