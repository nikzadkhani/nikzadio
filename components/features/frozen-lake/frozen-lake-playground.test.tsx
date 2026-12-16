import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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
});
