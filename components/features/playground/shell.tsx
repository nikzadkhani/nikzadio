// The page frame every Playground experiment sits in: a way back, the title
// and a line about it, the experiment itself, notes, and the previous and
// next experiments. See DESIGN.md for what the frame owns.

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { motion } from "./primitives";
import {
  PLAYGROUND_HOME,
  experimentHref,
  findExperiment,
  neighbours,
  type Experiment,
} from "./registry";

export function ExperienceShell({
  slug,
  lede,
  children,
  notes,
  source,
  className,
}: {
  /** The experiment's slug in the registry. */
  slug: string;
  /** A sentence or two under the title. */
  lede: ReactNode;
  /** No longer shown. Kept so open experiment PRs still compile. */
  meta?: ReactNode;
  /** The experiment: usually a <Stage> followed by a <Dock>. */
  children: ReactNode;
  /** Notes below, usually <HowItWorks>. */
  notes?: ReactNode;
  /** Where the code lives on GitHub. Shown top right as "Code on GitHub". */
  source?: string;
  className?: string;
}) {
  const experiment = findExperiment(slug);
  if (!experiment) {
    throw new Error(`No Playground experiment with slug "${slug}"`);
  }
  const { prev, next } = neighbours(slug);

  return (
    <div
      className={cn(
        "playground-bleed scroll-mt-28 space-y-10 sm:scroll-mt-32 sm:space-y-12",
        className
      )}
    >
      <header className="enter-up space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <Link href={PLAYGROUND_HOME} className={cn(motion, smallLink)}>
            <span
              aria-hidden
              className={cn(nudge, "left-0 group-hover:-left-1")}
            >
              ←
            </span>
            Playground
          </Link>
          {source && (
            <a
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(motion, smallLink)}
            >
              Code on GitHub
              <span
                aria-hidden
                className={cn(
                  nudge,
                  "top-0 left-0 group-hover:-top-0.5 group-hover:left-0.5"
                )}
              >
                ↗
              </span>
            </a>
          )}
        </div>
        <h1 className="text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50">
          {experiment.title}
        </h1>
        <div className="max-w-2xl text-lg leading-relaxed text-stone-600 dark:text-stone-300">
          {lede}
        </div>
      </header>

      <div>{children}</div>

      {notes}

      {prev && next && (
        <nav
          aria-label="More experiments"
          className="grid grid-cols-2 gap-4 border-t border-stone-200 pt-6 dark:border-stone-800"
        >
          <Neighbour experiment={prev} direction="prev" />
          <Neighbour experiment={next} direction="next" />
        </nav>
      )}
    </div>
  );
}

// Arrows nudge with left and top, not transform. Safari puts a transformed
// element on its own layer, and when the page changes mid-nudge it can
// leave a sliver of the arrow behind on the next page.
const nudge =
  "relative inline-block transition-[left,top] duration-150 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none";

const smallLink =
  "group inline-flex items-baseline gap-1.5 text-sm text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100";

function Neighbour({
  experiment,
  direction,
}: {
  experiment: Experiment;
  direction: "prev" | "next";
}) {
  const isNext = direction === "next";
  return (
    <Link
      href={experimentHref(experiment.slug)}
      aria-label={`${isNext ? "Next" : "Previous"} experiment: ${experiment.title}`}
      className={cn("group block min-w-0", isNext && "text-right")}
    >
      <span className="block text-sm text-stone-500 dark:text-stone-400">
        {isNext ? "Next" : "Previous"}
      </span>
      <span className="text-lg font-semibold tracking-tight text-stone-900 decoration-1 underline-offset-4 group-hover:underline dark:text-stone-50">
        {!isNext && (
          <span
            aria-hidden
            className={cn(
              nudge,
              "left-0 mr-1.5 group-hover:-left-1 group-focus-visible:-left-1"
            )}
          >
            ←
          </span>
        )}
        {experiment.title}
        {isNext && (
          <span
            aria-hidden
            className={cn(
              nudge,
              "left-0 ml-1.5 group-hover:left-1 group-focus-visible:left-1"
            )}
          >
            →
          </span>
        )}
      </span>
    </Link>
  );
}
