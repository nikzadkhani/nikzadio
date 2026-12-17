import { describe, it, expect, vi, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FrozenLakePlayground } from "./frozen-lake-playground";

/** Render, then switch from Try it yourself to Watch it learn. */
function renderLearning() {
  render(<FrozenLakePlayground />);
  fireEvent.click(screen.getByRole("radio", { name: "Watch it learn" }));
}

// jsdom has no PointerEvent, so pointer events would lose their coordinates.
if (!("PointerEvent" in window)) {
  Object.assign(window, { PointerEvent: class extends MouseEvent {} });
}

const penguin = () => screen.getByTestId("penguin");
const setSlip = (percent: number) =>
  fireEvent.change(screen.getByRole("slider", { name: /Slip chance/ }), {
    target: { value: String(percent) },
  });
const setSize = (n: number) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Lake size" }), {
    target: { value: String(n) },
  });
const press = (key: string) =>
  fireEvent.keyDown(screen.getByRole("grid"), { key });

describe("FrozenLakePlayground", () => {
  it("starts on Gym's classic 8x8 lake, with the penguin to steer", () => {
    render(<FrozenLakePlayground />);
    expect(screen.getAllByRole("gridcell")).toHaveLength(64);
    expect(screen.getAllByLabelText("Hole")).toHaveLength(10);
    expect(screen.getByText(/Get the penguin home to its igloo/)).toBeDefined();
    expect(
      screen
        .getByRole("radio", { name: "Try it yourself" })
        .getAttribute("aria-checked")
    ).toBe("true");
    expect(penguin().getAttribute("data-at")).toBe("0");
  });

  describe("try it yourself", () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.useRealTimers();
    });

    it("steers with arrow keys and bumps into the edge", () => {
      render(<FrozenLakePlayground />);
      press("ArrowRight");
      expect(penguin().getAttribute("data-at")).toBe("1");
      expect(screen.getByText("Moves").nextElementSibling?.textContent).toBe(
        "1"
      );
      press("ArrowLeft");
      press("ArrowLeft");
      expect(penguin().getAttribute("data-at")).toBe("0");
      expect(penguin().getAttribute("data-mood")).toBe("bump");
      expect(screen.getByText(/Bonk/)).toBeDefined();
    });

    it("listens for arrow keys on the page without clicking in first", () => {
      render(<FrozenLakePlayground />);
      fireEvent.keyDown(document.body, { key: "ArrowDown" });
      expect(penguin().getAttribute("data-at")).toBe("8");
    });

    it("moves with the on-screen buttons and with a swipe", () => {
      render(<FrozenLakePlayground />);
      fireEvent.click(screen.getByRole("button", { name: "Move down" }));
      expect(penguin().getAttribute("data-at")).toBe("8");
      const grid = screen.getByRole("grid");
      fireEvent.pointerDown(grid, { clientX: 100, clientY: 100 });
      fireEvent.pointerUp(grid, { clientX: 160, clientY: 104 });
      expect(penguin().getAttribute("data-at")).toBe("9");
    });

    it("splashes into a hole, then climbs out at the start", () => {
      vi.useFakeTimers();
      render(<FrozenLakePlayground />);
      setSize(4);
      press("ArrowDown");
      press("ArrowRight");
      expect(penguin().getAttribute("data-mood")).toBe("splash");
      expect(screen.getByText(/Splash!/)).toBeDefined();
      expect(screen.getByText("Splashes").nextElementSibling?.textContent).toBe(
        "1"
      );
      // Keys do nothing while it is in the water.
      press("ArrowUp");
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(penguin().getAttribute("data-at")).toBe("0");
      expect(penguin().getAttribute("data-mood")).toBe("idle");
    });

    it("cheers at the igloo, then sets off again", () => {
      render(<FrozenLakePlayground />);
      setSize(4);
      for (const key of [
        "ArrowDown",
        "ArrowDown",
        "ArrowRight",
        "ArrowDown",
        "ArrowRight",
        "ArrowRight",
      ])
        press(key);
      expect(penguin().getAttribute("data-mood")).toBe("home");
      expect(
        screen.getByText(/Home in 6 moves, the fewest possible!/)
      ).toBeDefined();
      expect(
        screen.getByText("Made it home").nextElementSibling?.textContent
      ).toBe("1");
      press("ArrowRight");
      expect(penguin().getAttribute("data-at")).toBe("1");
      expect(screen.getByText("Moves").nextElementSibling?.textContent).toBe(
        "1"
      );
    });

    it("slides sideways on slippery ice", () => {
      render(<FrozenLakePlayground />);
      setSize(4);
      setSlip(40);
      expect(
        screen.getByText(/a step slides sideways 40% of the time/)
      ).toBeDefined();
      // The first of the three outcomes: a slide to the right of where it aimed.
      vi.spyOn(Math, "random").mockReturnValue(0);
      press("ArrowRight");
      expect(penguin().getAttribute("data-at")).toBe("4");
      expect(penguin().getAttribute("data-mood")).toBe("slid");
      expect(screen.getByText("Whee! It slid down instead.")).toBeDefined();
    });

    it("explains what the slip chance does", () => {
      render(<FrozenLakePlayground />);
      expect(screen.getByTestId("slip-odds").textContent).toMatch(
        /Every step goes where you aim/
      );
      setSlip(30);
      expect(screen.getByTestId("slip-odds").textContent).toBe(
        "Aim up and it goes up 70% of the time. It slides left 15% and right 15% of the time."
      );
      // One penguin, with no second kind to pick.
      expect(screen.queryByRole("radio", { name: "Hopeless" })).toBeNull();
    });

    it("steers from the move pad, and leaves the controls their own keys", () => {
      render(<FrozenLakePlayground />);
      // Keyboard on the move pad steers.
      fireEvent.keyDown(screen.getByRole("button", { name: "Move right" }), {
        key: "ArrowRight",
      });
      expect(penguin().getAttribute("data-at")).toBe("1");
      // Arrow keys on a control beside the lake leave the penguin alone.
      fireEvent.keyDown(screen.getByRole("button", { name: "Start over" }), {
        key: "ArrowRight",
      });
      fireEvent.keyDown(screen.getByRole("combobox", { name: "Lake size" }), {
        key: "ArrowDown",
      });
      fireEvent.keyDown(screen.getByRole("slider", { name: /Slip chance/ }), {
        key: "ArrowRight",
      });
      // And on the mode switch, they move the switch.
      fireEvent.keyDown(
        screen.getByRole("radio", { name: "Try it yourself" }),
        {
          key: "ArrowLeft",
        }
      );
      expect(
        screen
          .getByRole("radio", { name: "Watch it learn" })
          .getAttribute("aria-checked")
      ).toBe("true");
      fireEvent.click(screen.getByRole("radio", { name: "Try it yourself" }));
      expect(penguin().getAttribute("data-at")).toBe("1");
    });

    it("hands focus back to the lake after a control is clicked", () => {
      vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
      render(<FrozenLakePlayground />);
      fireEvent.click(screen.getByRole("button", { name: "Random lake" }), {
        detail: 1,
      });
      act(() => {
        vi.advanceTimersByTime(20);
      });
      expect(document.activeElement).toBe(screen.getByRole("grid"));
      // A size picked with the mouse hands focus back too.
      screen.getByRole("combobox", { name: "Lake size" }).focus();
      fireEvent.pointerDown(
        screen.getByRole("combobox", { name: "Lake size" })
      );
      setSize(4);
      act(() => {
        vi.advanceTimersByTime(20);
      });
      vi.useRealTimers();
      expect(document.activeElement).toBe(screen.getByRole("grid"));
      expect(screen.getAllByRole("gridcell")).toHaveLength(16);
    });

    it("hides the move buttons while it learns on its own", () => {
      render(<FrozenLakePlayground />);
      expect(
        screen.getByRole("group", { name: "Move the penguin" })
      ).toBeDefined();
      fireEvent.click(screen.getByRole("radio", { name: "Watch it learn" }));
      expect(
        screen.queryByRole("group", { name: "Move the penguin" })
      ).toBeNull();
      expect(screen.getByText(/Press Train and watch it learn/)).toBeDefined();
    });
  });

  it("toggles a hole with the keyboard", () => {
    renderLearning();
    const cell = screen.getAllByRole("gridcell")[1];
    fireEvent.keyDown(cell, { key: "Enter" });
    expect(screen.getAllByLabelText("Hole")).toHaveLength(11);
    fireEvent.keyDown(screen.getAllByRole("gridcell")[1], { key: " " });
    expect(screen.getAllByLabelText("Hole")).toHaveLength(10);
  });

  it("won't train when holes wall off the goal", () => {
    renderLearning();
    setSize(4);
    const cells = () => screen.getAllByRole("gridcell");
    // Wall in the start square on the 4x4 map.
    fireEvent.keyDown(cells()[1], { key: "Enter" });
    expect(screen.queryByText(/No way home/)).toBeNull();
    fireEvent.keyDown(cells()[4], { key: "Enter" });
    expect(screen.getByText(/No way home/)).toBeDefined();
    expect(
      (screen.getByRole("button", { name: "Train" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("only offers slippery ice on 8x8 and smaller", () => {
    renderLearning();
    setSlip(20);
    setSize(12);
    const slider = screen.getByRole("slider", {
      name: /Slip chance/,
    }) as HTMLInputElement;
    expect(slider.disabled).toBe(true);
    expect(slider.value).toBe("0");
    expect(screen.getAllByRole("gridcell")).toHaveLength(144);
  });

  describe("training loop", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("trains until it masters the lake, then pauses itself", () => {
      vi.useFakeTimers({
        toFake: [
          "requestAnimationFrame",
          "cancelAnimationFrame",
          "performance",
        ],
      });
      renderLearning();
      fireEvent.click(screen.getByRole("radio", { name: "Fast" }));
      fireEvent.click(screen.getByRole("button", { name: "Train" }));
      expect(screen.getByRole("button", { name: "Pause" })).toBeDefined();
      for (
        let i = 0;
        i < 60 * 30 && !screen.queryByText(/learned the way home/);
        i++
      ) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
      }
      expect(
        screen.getByText(
          /It learned the way home in [\d,]+ episodes\. Its route takes 14 moves, the fewest possible\./
        )
      ).toBeDefined();
      expect(screen.getByRole("button", { name: "Train" })).toBeDefined();
      expect(screen.getByText("14 moves")).toBeDefined();
      // Nothing keeps training after it stops: the episode count matches.
      const learned =
        screen.getByText(/learned the way home in/).textContent ?? "";
      const episodes = learned.match(/in ([\d,]+) episodes/)![1];
      expect(screen.getAllByText(episodes).length).toBeGreaterThan(0);
      for (let i = 0; i < 30; i++) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
      }
      expect(screen.getAllByText(episodes).length).toBeGreaterThan(0);
      expect(screen.getByTestId("route").getAttribute("data-reaches")).toBe(
        "true"
      );

      // Focusing or hovering a square on the route shows what each move is worth, and
      // the move its arrow takes is worth the most.
      const start = screen.getByLabelText("Start");
      fireEvent.focus(start);
      expect(screen.getByText(/what each move is worth/)).toBeDefined();
      const values = [0, 1, 2, 3].map((a) => {
        const text = screen.getByTestId(`move-${a}`).textContent ?? "";
        return text.includes("untried") ? -1 : Number(text.split(" ")[1]);
      });
      // From the start, right and down both lie on shortest routes.
      expect(Math.max(values[1], values[2])).toBe(Math.max(...values));
      fireEvent.blur(start);
      expect(
        screen.getByText(/Point at a square it has visited/)
      ).toBeDefined();
      expect(
        screen.getAllByText(/runs downhill to the igloo/).length
      ).toBeGreaterThan(0);
    });

    it("explains slippery ice by odds, with no route line", () => {
      vi.useFakeTimers({
        toFake: [
          "requestAnimationFrame",
          "cancelAnimationFrame",
          "performance",
        ],
      });
      renderLearning();
      setSize(4);
      setSlip(60);
      expect(screen.getByText("Why these arrows")).toBeDefined();
      expect(
        screen.getByText(/a move goes the way it aims 40% of the time/)
      ).toBeDefined();
      // No odds to show before it has trained.
      expect(screen.getByText("Odds now").nextElementSibling?.textContent).toBe(
        "–"
      );
      fireEvent.click(screen.getByRole("radio", { name: "Fast" }));
      fireEvent.click(screen.getByRole("button", { name: "Train" }));
      for (
        let i = 0;
        i < 60 * 60 &&
        !screen.queryByText(/learned the way home|Stopped after/);
        i++
      ) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
      }
      expect(
        screen.getByText(
          /It learned the way home in [\d,]+ episodes\. Following the arrows wins \d+% of the time, and the best possible is \d+%\./
        )
      ).toBeDefined();
      expect(screen.queryByTestId("route")).toBeNull();
      expect(screen.getByText(/It gives up speed for safety/)).toBeDefined();
    });

    it("moves one square at a time in step-by-step mode", () => {
      vi.useFakeTimers({
        toFake: [
          "requestAnimationFrame",
          "cancelAnimationFrame",
          "performance",
        ],
      });
      renderLearning();
      fireEvent.click(screen.getByRole("radio", { name: "Step by step" }));
      fireEvent.click(screen.getByRole("button", { name: "Train" }));
      for (let i = 0; i < 60; i++) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
      }
      // About one second at 8 moves a second: some squares now carry arrows.
      expect(
        screen.getAllByLabelText(/Ice, penguin goes/).length
      ).toBeGreaterThan(0);
      fireEvent.click(screen.getByRole("button", { name: "Pause" }));
      expect(screen.getByText("Paused.")).toBeDefined();
    });
  });
});
