import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PlaygroundHub } from "./hub";
import type { Experiment } from "./registry";

const list: Experiment[] = [
  {
    slug: "one",
    title: "First thing",
    eyebrow: "Topic · 2021",
    blurb: "What the first thing is.",
    art: "lake",
    live: true,
  },
  {
    slug: "two",
    title: "Second thing",
    eyebrow: "Topic · 2026",
    blurb: "What the second thing is.",
    art: "tank",
    live: true,
  },
];

describe("PlaygroundHub", () => {
  it("shows each experiment as a picture, a name and a line, linking to its page", () => {
    render(<PlaygroundHub list={list} />);
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);

    const first = within(items[0]).getByRole("link");
    expect(first.getAttribute("href")).toBe("/playground/one");
    expect(first.textContent).toContain("First thing");
    expect(first.textContent).toContain("What the first thing is.");
    expect(first.textContent).not.toContain("Topic · 2021");
    expect(first.querySelector("img")?.getAttribute("src")).toContain(
      "previews%2Fone.jpg"
    );
  });

  it("says so when nothing is live yet", () => {
    render(<PlaygroundHub list={[]} />);
    expect(screen.getByText("Nothing here yet.")).toBeTruthy();
  });
});
