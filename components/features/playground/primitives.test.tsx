import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Segmented } from "./primitives";

function Picker() {
  const [v, setV] = useState<"s" | "m" | "l">("s");
  return (
    <Segmented
      label="Size"
      value={v}
      onChange={setV}
      options={[
        { value: "s", label: "Small" },
        { value: "m", label: "Medium", disabled: true },
        { value: "l", label: "Large" },
      ]}
    />
  );
}

describe("Segmented", () => {
  it("is a radio group with one tab stop", () => {
    render(<Picker />);
    expect(screen.getByRole("radiogroup", { name: "Size" })).toBeTruthy();
    const small = screen.getByRole("radio", { name: "Small" });
    expect(small.getAttribute("aria-checked")).toBe("true");
    expect(small.tabIndex).toBe(0);
    expect(screen.getByRole("radio", { name: "Large" }).tabIndex).toBe(-1);
  });

  it("moves with the arrow keys and skips disabled options", () => {
    render(<Picker />);
    const small = screen.getByRole("radio", { name: "Small" });
    small.focus();
    fireEvent.keyDown(small, { key: "ArrowRight" });
    const large = screen.getByRole("radio", { name: "Large" });
    expect(large.getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(large);
    fireEvent.keyDown(large, { key: "ArrowRight" });
    expect(small.getAttribute("aria-checked")).toBe("true");
  });
});
