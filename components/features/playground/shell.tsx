// The page frame every Playground experiment sits in: a way back, the title
// and a line about it, the experiment itself, notes, and the previous and
// next experiments. See DESIGN.md for what the frame owns.

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { motion } from "./primitives";
import {
  PLAYGROUND_PATH,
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
  className?: string;
}) {
  const experiment = findExperiment(slug);
  if (!experiment) {
    throw new Error(`No Playground experiment with slug "${slug}"`);
  }
  const { prev, next } = neighbours(slug);

  return (
    <div className={cn("playground-bleed space-y-10 sm:space-y-12", className)}>
      <header className="space-y-4">
        <Link
          href={PLAYGROUND_PATH}
          className={cn(
            motion,
            "group inline-flex items-baseline gap-1.5 text-sm text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
          )}
        >
          <span
            aria-hidden
            className={cn(motion, "inline-block group-hover:-translate-x-1")}
          >
            ←
          </span>
          Playground
        </Link>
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
              motion,
              "mr-1.5 inline-block group-hover:-translate-x-1 group-focus-visible:-translate-x-1"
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
              motion,
              "ml-1.5 inline-block group-hover:translate-x-1 group-focus-visible:translate-x-1"
            )}
          >
            →
          </span>
        )}
      </span>
    </Link>
  );
}
