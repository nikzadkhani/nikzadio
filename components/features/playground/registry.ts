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
    slug: "chess",
    title: "Play me at chess",
    eyebrow: "Imitation learning · 13,979 games",
    blurb:
      "Play chess against a bot that plays like me, and keep a running count of your wins.",
    art: "chess",
    live: true,
  },
  {
    slug: "frozen-lake",
    title: "Frozen Lake",
    eyebrow: "Reinforcement learning",
    blurb:
      "Steer a penguin across a frozen lake to its igloo, then watch it learn the way itself.",
    art: "lake",
    live: true,
  },
  {
    slug: "style-booth",
    title: "Style booth",
    eyebrow: "Neural style transfer",
    blurb:
      "Repaint your photo in the style of a famous painting, or of any picture you like.",
    art: "paint",
    live: true,
  },
  {
    slug: "aquarium",
    title: "Aquarium",
    eyebrow: "3D graphics",
    blurb:
      "A 3D fish tank with a reef, a kelp forest and a deep sea. Tap the water to feed the fish.",
    art: "tank",
    live: true,
  },
  {
    slug: "wordle",
    title: "Wordle solvers",
    eyebrow: "Statistics",
    blurb: "Play a round of Wordle, then see how ten solvers did on your word.",
    art: "terminal",
    live: true,
  },
];

export const PLAYGROUND_PATH = "/playground";

/** Where the Playground lives on the site: a section of the home page. */
export const PLAYGROUND_SECTION_ID = "playground";
export const PLAYGROUND_HOME = `/#${PLAYGROUND_SECTION_ID}`;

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
