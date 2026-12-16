import { describe, it, expect, vi, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FrozenLakePlayground } from "./frozen-lake-playground";

describe("FrozenLakePlayground", () => {
  it("starts on Gym's classic 8x8 lake", () => {
    render(<FrozenLakePlayground />);
    expect(screen.getAllByRole("gridcell")).toHaveLength(64);
    expect(screen.getAllByLabelText("Hole")).toHaveLength(10);
    expect(screen.getByText(/Draw holes on the ice/)).toBeDefined();
  });

  it("toggles a hole with the keyboard", () => {
    render(<FrozenLakePlayground />);
    const cell = screen.getAllByRole("gridcell")[1];
    fireEvent.keyDown(cell, { key: "Enter" });
    expect(screen.getAllByLabelText("Hole")).toHaveLength(11);
    fireEvent.keyDown(screen.getAllByRole("gridcell")[1], { key: " " });
    expect(screen.getAllByLabelText("Hole")).toHaveLength(10);
  });

  it("won't train when holes wall off the goal", () => {
    render(<FrozenLakePlayground />);
    fireEvent.click(screen.getByRole("radio", { name: "4" }));
    const cells = () => screen.getAllByRole("gridcell");
    // Wall in the start square on the 4x4 map.
    fireEvent.keyDown(cells()[1], { key: "Enter" });
    expect(screen.queryByText(/No way from start to goal/)).toBeNull();
    fireEvent.keyDown(cells()[4], { key: "Enter" });
    expect(screen.getByText(/No way from start to goal/)).toBeDefined();
    expect(
      (screen.getByRole("button", { name: "Train" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("only offers slippery ice on 8x8 and smaller", () => {
    render(<FrozenLakePlayground />);
    fireEvent.click(screen.getByRole("radio", { name: "12" }));
    expect(
      (screen.getByRole("radio", { name: "Slippery" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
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
      render(<FrozenLakePlayground />);
      fireEvent.click(screen.getByRole("button", { name: "Fast" }));
      fireEvent.click(screen.getByRole("button", { name: "Train" }));
      expect(screen.getByRole("button", { name: "Pause" })).toBeDefined();
      for (let i = 0; i < 60 * 30 && !screen.queryByText(/Learned it/); i++) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
      }
      expect(
        screen.getByText(
          /Learned it in [\d,]+ episodes\. Its route takes 14 moves, the fewest possible\./
        )
      ).toBeDefined();
      expect(screen.getByRole("button", { name: "Train" })).toBeDefined();
      expect(screen.getByText("14 moves")).toBeDefined();
      // Nothing keeps training after it stops: the episode count matches.
      const learned = screen.getByText(/Learned it in/).textContent ?? "";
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
        screen.getAllByText(/runs downhill to the flag/).length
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
      render(<FrozenLakePlayground />);
      fireEvent.click(screen.getByRole("radio", { name: "4" }));
      fireEvent.click(screen.getByRole("radio", { name: "Slippery" }));
      expect(screen.getByText("Why these arrows")).toBeDefined();
      // No odds to show before it has trained.
      expect(screen.getByText("Odds now").nextElementSibling?.textContent).toBe(
        "–"
      );
      fireEvent.click(screen.getByRole("button", { name: "Fast" }));
      fireEvent.click(screen.getByRole("button", { name: "Train" }));
      for (
        let i = 0;
        i < 60 * 60 && !screen.queryByText(/Learned it|Stopped after/);
        i++
      ) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
      }
      expect(
        screen.getByText(
          /Learned it in [\d,]+ episodes\. Following the arrows wins \d+% of the time, and the best possible is \d+%\./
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
      render(<FrozenLakePlayground />);
      fireEvent.click(screen.getByRole("button", { name: "Step by step" }));
      fireEvent.click(screen.getByRole("button", { name: "Train" }));
      for (let i = 0; i < 60; i++) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
      }
      // About one second at 8 moves a second: some squares now carry arrows.
      expect(
        screen.getAllByLabelText(/Ice, agent goes/).length
      ).toBeGreaterThan(0);
      fireEvent.click(screen.getByRole("button", { name: "Pause" }));
      expect(screen.getByText("Paused.")).toBeDefined();
    });

    it("shows the 2021 agent never winning, and stops exactly at the cap", () => {
      vi.useFakeTimers({
        toFake: [
          "requestAnimationFrame",
          "cancelAnimationFrame",
          "performance",
        ],
      });
      render(<FrozenLakePlayground />);
      fireEvent.click(screen.getByRole("radio", { name: "2021 as written" }));
      expect(screen.getByText(/pushes left into the wall/)).toBeDefined();
      fireEvent.click(screen.getByRole("button", { name: "Fast" }));
      fireEvent.click(screen.getByRole("button", { name: "Train" }));
      for (let i = 0; i < 60 * 30 && !screen.queryByText(/Still no win/); i++) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
      }
      expect(
        screen.getByText("Still no win after 2,000 episodes.")
      ).toBeDefined();
      expect(screen.getByText("Episodes").nextElementSibling?.textContent).toBe(
        "2,000"
      );
    });
  });
});
