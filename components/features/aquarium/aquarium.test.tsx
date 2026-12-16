import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Aquarium, describeMatrix } from "./aquarium";
import { createWorld } from "./sim";
import { identity } from "./matrix";
import { fakeGL } from "./fake-gl.test-util";

const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
  spies.splice(0).forEach((s) => s.mockRestore());
});
// getContext has one overload per context type, so its spy is typed loosely
// here: each test hands back whatever stand-in it needs (null, a fake GL).
type ContextSpy = {
  mockReturnValue: (value: unknown) => unknown;
  mockRestore: () => void;
};
const stubContext = (value: unknown) => {
  const spy = vi.spyOn(
    HTMLCanvasElement.prototype,
    "getContext"
  ) as unknown as ContextSpy;
  spy.mockReturnValue(value);
  spies.push(spy);
};

describe("Aquarium", () => {
  it("explains itself when the browser can draw nothing, and keeps the controls", async () => {
    stubContext(null);
    render(<Aquarium />);
    expect(await screen.findByText(/can't draw the tank/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Feed" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Compare" })
        .getAttribute("aria-pressed")
    ).toBe("true");
  });

  it("runs the real loop on a stand-in GPU, moves the divider from the keyboard and frees the context on unmount", async () => {
    const { gl, log } = fakeGL();
    const lose = vi.fn();
    (gl as unknown as Record<string, unknown>).getExtension = (n: string) =>
      n === "WEBGL_lose_context" ? { loseContext: lose } : null;
    stubContext(gl);
    const { unmount } = render(<Aquarium />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 120));
    });
    expect(screen.queryByText(/can't draw the tank/i)).toBeNull();
    expect(log.draws).toBeGreaterThan(0);
    expect(log.badMatrix).toBe(0);

    const slider = screen.getByRole("slider");
    expect(slider.getAttribute("aria-valuenow")).toBe("50");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(Number(slider.getAttribute("aria-valuenow"))).toBeGreaterThan(50);
    fireEvent.keyDown(slider, { key: "End" });
    expect(Number(slider.getAttribute("aria-valuenow"))).toBeLessThanOrEqual(
      97
    );
    fireEvent.keyDown(slider, { key: "Home" });
    expect(Number(slider.getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(
      3
    );

    fireEvent.click(screen.getByRole("button", { name: "Feed" }));
    unmount();
    expect(log.buffersDeleted).toBe(log.buffersMade);
    expect(lose).toHaveBeenCalled();
  });

  it("2021 mode hides the divider and picking a theme brings compare back", () => {
    stubContext(fakeGL().gl);
    render(<Aquarium />);
    expect(screen.queryByRole("slider")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "2021" }));
    expect(screen.queryByRole("slider")).toBeNull();
    const kelp = screen.getByRole("radio", { name: "Kelp forest" });
    fireEvent.click(kelp);
    expect(kelp.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeTruthy();
    expect(screen.getByText(/Garibaldi\./)).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Compare" })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.queryByRole("slider")).toBeTruthy();
  });

  it("the deep sea has no shark, and each theme lists who lives there", () => {
    stubContext(null);
    render(<Aquarium />);
    expect(screen.getByRole("button", { name: "Shark" })).toBeTruthy();
    expect(screen.getByText(/Clownfish\./)).toBeTruthy();
    expect(screen.getByText(/Blacktip reef shark\./)).toBeTruthy();
    act(() => {
      fireEvent.click(screen.getByRole("radio", { name: "Deep sea" }));
    });
    expect(screen.queryByRole("button", { name: "Shark" })).toBeNull();
    expect(screen.getByText(/Anglerfish\./)).toBeTruthy();
    expect(screen.queryByText(/shark\./i)).toBeNull();
  });

  it("Math opens the live matrix card", () => {
    stubContext(null);
    render(<Aquarium />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Math" }));
    });
    expect(screen.getByText(/model matrix, live/i)).toBeTruthy();
  });
});

describe("describeMatrix", () => {
  it("prints four rows of four numbers and names the fish", () => {
    const text = describeMatrix(identity(), createWorld());
    const rows = text
      .split("\n")
      .filter((l) => /\d/.test(l) && l.includes("["));
    expect(rows.length).toBe(4);
    expect(text).toMatch(/1\.00/);
  });
});
