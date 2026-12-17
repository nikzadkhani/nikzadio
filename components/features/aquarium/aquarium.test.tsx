import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Aquarium, describeMatrix } from "./aquarium";
import { createWorld } from "./sim";
import { identity } from "./matrix";
import { fakeGL } from "./fake-gl.test-util";

// jsdom has no PointerEvent, so pointer events would lose their fields.
if (!("PointerEvent" in window)) {
  class FakePointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? "mouse";
    }
  }
  Object.assign(window, { PointerEvent: FakePointerEvent });
}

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
    expect(screen.getByRole("button", { name: "Feed the fish" })).toBeTruthy();
    expect(
      screen
        .getByRole("radio", { name: "Original" })
        .getAttribute("aria-checked")
    ).toBe("false");
  });

  it("runs the real loop on a stand-in GPU and frees the context on unmount", async () => {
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

    fireEvent.click(screen.getByRole("button", { name: "Feed the fish" }));
    unmount();
    expect(log.buffersDeleted).toBe(log.buffersMade);
    expect(lose).toHaveBeenCalled();
  });

  it("Original is one of the themes, and picking another theme leaves it", () => {
    const { gl, log } = fakeGL();
    stubContext(gl);
    render(<Aquarium />);
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByRole("button", { name: "Original" })).toBeNull();
    const original = screen.getByRole("radio", { name: "Original" });
    fireEvent.click(original);
    expect(original.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(
      /original tank/
    );
    // the original tank keeps the reef's shark
    expect(screen.getByRole("switch", { name: "Shark" })).toBeTruthy();
    const kelp = screen.getByRole("radio", { name: "Kelp forest" });
    fireEvent.click(kelp);
    expect(kelp.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(/Garibaldi\./)).toBeTruthy();
    expect(original.getAttribute("aria-checked")).toBe("false");
    expect(log.badMatrix).toBe(0);
  });

  it("a drag turns the tank and a tap still drops food", async () => {
    const { gl, log } = fakeGL();
    stubContext(gl);
    render(<Aquarium />);
    const canvas = screen.getByRole("img");
    Object.defineProperty(canvas, "clientWidth", { value: 600 });
    canvas.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 600, height: 400 }) as DOMRect;
    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 300,
      clientY: 200,
      pointerType: "mouse",
    });
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      clientX: 450,
      clientY: 260,
      pointerType: "mouse",
    });
    fireEvent.pointerUp(canvas, {
      pointerId: 1,
      clientX: 450,
      clientY: 260,
      pointerType: "mouse",
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 120));
    });
    expect(screen.queryByText(/Food dropped/)).toBeNull();
    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 2,
      clientX: 300,
      clientY: 200,
      pointerType: "mouse",
    });
    fireEvent.pointerUp(canvas, {
      pointerId: 2,
      clientX: 302,
      clientY: 201,
      pointerType: "mouse",
    });
    expect(screen.getByText(/Food dropped/)).toBeTruthy();
    expect(log.badMatrix).toBe(0);
  });

  it("the deep sea has no shark, and each theme lists who lives there", () => {
    stubContext(null);
    render(<Aquarium />);
    expect(screen.getByRole("switch", { name: "Shark" })).toBeTruthy();
    expect(screen.getByText(/Clownfish\./)).toBeTruthy();
    expect(screen.getByText(/Blacktip reef shark\./)).toBeTruthy();
    act(() => {
      fireEvent.click(screen.getByRole("radio", { name: "Deep sea" }));
    });
    expect(screen.queryByRole("switch", { name: "Shark" })).toBeNull();
    expect(screen.getByText(/Anglerfish\./)).toBeTruthy();
    expect(screen.queryByText(/shark\./i)).toBeNull();
  });

  it("The math switch opens the live matrix card", () => {
    stubContext(null);
    render(<Aquarium />);
    act(() => {
      fireEvent.click(screen.getByRole("switch", { name: "The math" }));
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
