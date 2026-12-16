// Every Playground experiment has one entry here. The hub, the prev/next
// links in each experiment's header and the sitemap all read from this list.
//
// An experiment's own PR flips `live` to true when its page lands. Entries
// are kept several lines apart so two PRs that each flip a different entry
// merge without a conflict.

export type ArtKind = "lake" | "paint" | "terminal" | "tank" | "chess";

export type Experiment = {
  /** Path segment under /playground. */
  slug: string;
  title: string;
  /** No longer shown. Kept so open experiment PRs merge cleanly. */
  eyebrow: string;
  /** One sentence for the hub: what it is and what you do with it. */
  blurb: string;
  /** No longer drawn anywhere. Kept so open experiment PRs merge cleanly. */
  art: ArtKind;
  /** False until the experiment's page exists on this branch. */
  live: boolean;
};

export const experiments: Experiment[] = [
  {
    slug: "frozen-lake",
    title: "Frozen Lake",
    eyebrow: "Reinforcement learning · 2021",
    blurb:
      "Draw holes in the ice and watch an agent learn to walk across without falling in.",
    art: "lake",
    live: true,
  },

  {
    slug: "style-booth",
    title: "Style booth",
    eyebrow: "Neural style transfer · on device",
    blurb:
      "Repaint your photo in the style of a famous painting, or of any picture you like.",
    art: "paint",
    live: true,
  },

  {
    slug: "aquarium",
    title: "Aquarium",
    eyebrow: "Matrix math · 3D · 2021",
    blurb:
      "My 2021 OpenGL fish tank next to a reef, a kelp forest and a deep sea. Tap the water to feed them.",
    art: "tank",
    live: true,
  },

  {
    slug: "terminal",
    title: "Terminal",
    eyebrow: "curl nikzad.io · 2026",
    blurb:
      "Run curl nikzad.io in a terminal and the site prints out as coloured text.",
    art: "terminal",
    live: true,
  },

  {
    slug: "chess",
    title: "Play me at chess",
    eyebrow: "Imitation learning · 13,979 games",
    blurb:
      "Play chess against a bot that learned from my chess.com games and plays the way I do.",
    art: "chess",
    live: true,
  },

  {
    slug: "wordle",
    title: "Wordle solvers",
    eyebrow: "Statistics · 2022",
    blurb:
      "Pick a word and watch my 2022 Wordle strategies and three well-known solvers try to guess it.",
    art: "terminal",
    live: true,
  },
];

export const PLAYGROUND_PATH = "/playground";

export function experimentHref(slug: string): string {
  return `${PLAYGROUND_PATH}/${slug}`;
}

/** The screenshot the hub shows for an experiment, in public/. */
export function previewSrc(slug: string): string {
  return `${PLAYGROUND_PATH}/previews/${slug}.jpg`;
}

export function liveExperiments(
  list: Experiment[] = experiments
): Experiment[] {
  return list.filter((e) => e.live);
}

export function findExperiment(
  slug: string,
  list: Experiment[] = experiments
): Experiment | undefined {
  return list.find((e) => e.slug === slug);
}

/**
 * The live experiments before and after `slug`, wrapping around. Both are
 * undefined when `slug` is the only live experiment, or isn't live.
 */
export function neighbours(
  slug: string,
  list: Experiment[] = experiments
): { prev?: Experiment; next?: Experiment } {
  const live = liveExperiments(list);
  const i = live.findIndex((e) => e.slug === slug);
  if (i === -1 || live.length < 2) return {};
  return {
    prev: live[(i - 1 + live.length) % live.length],
    next: live[(i + 1) % live.length],
  };
}

/** "01", "02"… an experiment's place in the hub's list of live ones. */
export function experimentNumber(
  slug: string,
  list: Experiment[] = experiments
): string | undefined {
  const i = liveExperiments(list).findIndex((e) => e.slug === slug);
  return i === -1 ? undefined : String(i + 1).padStart(2, "0");
}
