import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { renderTerminal } from "@/lib/terminal";
import { COMMAND, CurlReplay } from "./curl-replay";
import { stripAnsi } from "./ansi";

const OUTPUT = renderTerminal();

function mockMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: reduce,
      addEventListener() {},
      removeEventListener() {},
    }))
  );
}

// Drive requestAnimationFrame by hand so the replay runs on fake time.
function mockFrames() {
  let now = 0;
  let queue: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    queue.push(cb);
    return queue.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    queue = [];
  });
  return (ms: number) => {
    const end = now + ms;
    while (now < end && queue.length) {
      now += 16;
      const run = queue;
      queue = [];
      act(() => run.forEach((cb) => cb(now)));
    }
  };
}

function screenText() {
  return screen
    .getByLabelText(`Output of ${COMMAND}`)
    .querySelector("[aria-hidden]")!.textContent!;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CurlReplay", () => {
  it("types the command, then the output, then stops", () => {
    mockMotion(false);
    const advance = mockFrames();
    render(<CurlReplay output={OUTPUT} />);

    advance(500);
    const early = screenText();
    expect(early.startsWith("$ curl")).toBe(true);
    expect(early).not.toContain("Experience");

    advance(20_000);
    expect(screenText()).toContain(
      stripAnsi(OUTPUT).trim().split("\n")[0].trim()
    );
    expect(screenText()).toContain("Full site");
    expect(screen.getByRole("button", { name: "Replay" })).toBeDefined();
  });

  it("can skip to the end", () => {
    mockMotion(false);
    const advance = mockFrames();
    render(<CurlReplay output={OUTPUT} />);
    advance(1500);
    fireEvent.click(screen.getByRole("button", { name: "Skip to the end" }));
    expect(screenText()).toContain("Full site");
  });

  it("shows the finished output at once with reduced motion", () => {
    mockMotion(true);
    const advance = mockFrames();
    render(<CurlReplay output={OUTPUT} />);
    advance(16);
    expect(screenText()).toContain("Full site");
    expect(screenText()).toContain(`$ ${COMMAND}`);
  });

  it("gives screen readers the whole text and no contact details", () => {
    mockMotion(true);
    render(<CurlReplay output={OUTPUT} />);
    const all = screen.getByLabelText(`Output of ${COMMAND}`).textContent!;
    expect(all).not.toMatch(/@|\+?\d{3}[-. )]\d{3}[-. ]\d{4}/);
  });
});
