import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Choice,
  IconButton,
  PlayCard,
  Toggle,
  isControlKeyTarget,
} from "./controls";

function Switch() {
  const [on, setOn] = useState(false);
  return <Toggle label="Shark" checked={on} onChange={setOn} />;
}

describe("Toggle", () => {
  it("is a switch that flips on click", () => {
    render(<Switch />);
    const s = screen.getByRole("switch", { name: "Shark" });
    expect(s.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(s);
    expect(s.getAttribute("aria-checked")).toBe("true");
  });

  it("ignores arrow keys", () => {
    render(<Switch />);
    const s = screen.getByRole("switch", { name: "Shark" });
    fireEvent.keyDown(s, { key: "ArrowRight" });
    expect(s.getAttribute("aria-checked")).toBe("false");
  });
});

describe("Choice", () => {
  it("keeps its arrow keys from reaching the page", () => {
    const pageKeys = vi.fn();
    function Picker() {
      const [v, setV] = useState<"a" | "b">("a");
      return (
        <div onKeyDown={pageKeys}>
          <Choice
            label="Theme"
            value={v}
            onChange={setV}
            options={[
              { value: "a", label: "Reef" },
              { value: "b", label: "Kelp" },
            ]}
          />
        </div>
      );
    }
    render(<Picker />);
    const reef = screen.getByRole("radio", { name: "Reef" });
    fireEvent.keyDown(reef, { key: "ArrowRight" });
    expect(
      screen.getByRole("radio", { name: "Kelp" }).getAttribute("aria-checked")
    ).toBe("true");
    expect(pageKeys).not.toHaveBeenCalled();
  });
});

describe("IconButton", () => {
  it("is named by its label", () => {
    render(<IconButton label="Resign">⚑</IconButton>);
    const b = screen.getByRole("button", { name: "Resign" });
    expect(b.getAttribute("title")).toBe("Resign");
  });
});

describe("PlayCard and isControlKeyTarget", () => {
  it("marks the rail so game keys can skip it", () => {
    render(
      <PlayCard
        label="Lake"
        controls={<button type="button">Random lake</button>}
      >
        <div tabIndex={0}>board</div>
      </PlayCard>
    );
    expect(screen.getByRole("group", { name: "Lake controls" })).toBeTruthy();
    expect(
      isControlKeyTarget(screen.getByRole("button", { name: "Random lake" }))
    ).toBe(true);
    expect(isControlKeyTarget(screen.getByText("board"))).toBe(false);
    expect(isControlKeyTarget(null)).toBe(false);
  });
});
