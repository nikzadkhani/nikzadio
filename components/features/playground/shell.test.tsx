import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("./registry", async (orig) => {
  const actual = await orig<typeof import("./registry")>();
  const list = [
    {
      slug: "one",
      title: "One",
      blurb: "First.",
      eyebrow: "",
      art: "lake",
      live: true,
    },
    {
      slug: "two",
      title: "Two",
      blurb: "Second.",
      eyebrow: "",
      art: "lake",
      live: true,
    },
  ];
  return {
    ...actual,
    findExperiment: (slug: string) => list.find((e) => e.slug === slug),
    neighbours: () => ({ prev: list[1], next: list[1] }),
  };
});

import { ExperienceShell } from "./shell";

describe("ExperienceShell", () => {
  it("links the code on GitHub in a new tab when given a source", () => {
    render(
      <ExperienceShell
        slug="one"
        lede={<p>Hi.</p>}
        source="https://github.com/example/one"
      >
        <div />
      </ExperienceShell>
    );
    const link = screen.getByRole("link", { name: /code on github/i });
    expect(link.getAttribute("href")).toBe("https://github.com/example/one");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("shows no code link without a source", () => {
    render(
      <ExperienceShell slug="one" lede={<p>Hi.</p>}>
        <div />
      </ExperienceShell>
    );
    expect(screen.queryByRole("link", { name: /code on github/i })).toBeNull();
    expect(screen.getByRole("link", { name: /playground/i })).toBeTruthy();
  });

  it("takes you back to the Playground section of the home page", () => {
    render(
      <ExperienceShell slug="one" lede={<p>Hi.</p>}>
        <div />
      </ExperienceShell>
    );
    const back = screen.getByRole("link", { name: /^playground$/i });
    expect(back.getAttribute("href")).toBe("/#playground");
  });
});
