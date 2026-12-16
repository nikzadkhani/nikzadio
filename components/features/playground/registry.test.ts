import { describe, expect, it } from "vitest";
import {
  experimentHref,
  experiments,
  liveExperiments,
  neighbours,
  type Experiment,
} from "./registry";

const make = (slug: string, live = true): Experiment => ({
  slug,
  title: slug,
  eyebrow: "",
  blurb: "",
  art: "lake",
  live,
});

describe("playground registry", () => {
  it("has unique, url-safe slugs", () => {
    const slugs = experiments.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/);
  });

  it("builds hrefs under /playground", () => {
    expect(experimentHref("frozen-lake")).toBe("/playground/frozen-lake");
  });

  it("only lists live experiments", () => {
    const list = [make("a"), make("b", false), make("c")];
    expect(liveExperiments(list).map((e) => e.slug)).toEqual(["a", "c"]);
  });

  it("wraps prev and next around the live list, skipping drafts", () => {
    const list = [make("a"), make("b", false), make("c"), make("d")];
    expect(neighbours("a", list)).toEqual({ prev: list[3], next: list[2] });
    expect(neighbours("d", list)).toEqual({ prev: list[2], next: list[0] });
  });

  it("gives no neighbours for a lone or unknown experiment", () => {
    expect(neighbours("a", [make("a")])).toEqual({});
    expect(neighbours("zzz", [make("a"), make("b")])).toEqual({});
    expect(neighbours("b", [make("a"), make("b", false)])).toEqual({});
  });
});
