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
  /** What it is and when, e.g. "Reinforcement learning · 2021". */
  eyebrow: string;
  /** One sentence for the hub card. */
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
      "Draw holes on the ice and watch a Q-learning agent work out the safest way across.",
    art: "lake",
    live: false,
  },

  {
    slug: "style-booth",
    title: "Style booth",
    eyebrow: "Neural style transfer · on device",
    blurb:
      "Repaint a photo as Starry Night or a pencil sketch, on your device, in about a second.",
    art: "paint",
    live: false,
  },

  {
    slug: "aquarium",
    title: "Aquarium",
    eyebrow: "Matrix math · 3D",
    blurb:
      "A calm 3D tank of fish that school and chase food, all moved by matrix math.",
    art: "tank",
    live: false,
  },

  {
    slug: "terminal",
    title: "Terminal & Wordle",
    eyebrow: "curl nikzad.io · 2026",
    blurb:
      "The site as plain text in your terminal, plus a Wordle you play with curl against a solver.",
    art: "terminal",
    live: false,
  },

  {
    slug: "chess",
    title: "Play me at chess",
    eyebrow: "Imitation learning · 13,979 games",
    blurb:
      "A bot trained on every chess.com game I've played. It plays the move I would, blunders included.",
    art: "chess",
    live: true,
  },
];

export const PLAYGROUND_PATH = "/playground";

export function experimentHref(slug: string): string {
  return `${PLAYGROUND_PATH}/${slug}`;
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
