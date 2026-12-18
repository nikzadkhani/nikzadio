import { render, screen, within } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { PlaygroundSection } from "./hub";
import { PLAYGROUND_HOME, type Experiment } from "./registry";

// framer-motion's whileInView needs an IntersectionObserver, which jsdom lacks.
beforeAll(() => {
  globalThis.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
});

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

describe("PlaygroundSection", () => {
  it("shows each experiment as a picture, a name and a line, linking to its page", () => {
    render(<PlaygroundSection experiments={list} />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Playground" })
    ).toBeTruthy();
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
    render(<PlaygroundSection experiments={[]} />);
    expect(screen.getByText("Nothing here yet.")).toBeTruthy();
  });

  it("lives on the home page", () => {
    expect(PLAYGROUND_HOME).toBe("/#playground");
  });
});
