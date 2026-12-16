// The page frame every Playground experiment sits in: a breadcrumb with
// prev/next links, the title block, the experiment itself, optional notes,
// and a way back to the hub.

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import {
  PLAYGROUND_PATH,
  experimentHref,
  findExperiment,
  neighbours,
  type Experiment,
} from "./registry";

const crumbLink =
  "rounded-sm transition-colors hover:text-stone-900 dark:hover:text-stone-100";

const pill =
  "inline-flex min-h-9 items-center gap-1 rounded-full border border-stone-200 px-3 text-sm text-stone-600 transition-colors hover:border-stone-400 hover:text-stone-900 dark:border-stone-800 dark:text-stone-300 dark:hover:border-stone-600 dark:hover:text-stone-50";

export function ExperienceShell({
  slug,
  lede,
  meta,
  children,
  notes,
  className,
}: {
  /** The experiment's slug in the registry. */
  slug: string;
  /** A sentence or two under the title. */
  lede: ReactNode;
  /** Small mono facts shown to the right of the title on wide screens. */
  meta?: ReactNode;
  /** The experiment: usually a <Stage> followed by a <Dock>. */
  children: ReactNode;
  /** Optional notes below, usually <HowItWorks>. */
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-stone-500 dark:text-stone-400">
            <li>
              <Link href="/" className={crumbLink}>
                nikzad.io
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href={PLAYGROUND_PATH} className={crumbLink}>
                Playground
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li
              aria-current="page"
              className="text-stone-900 dark:text-stone-100"
            >
              {experiment.title}
            </li>
          </ol>
        </nav>
        {(prev || next) && (
          <div className="flex gap-2">
            {prev && (
              <Link
                href={experimentHref(prev.slug)}
                className={pill}
                aria-label={`Previous experiment: ${prev.title}`}
              >
                <span aria-hidden>←</span>
                <span className="hidden sm:inline">{prev.title}</span>
              </Link>
            )}
            {next && (
              <Link
                href={experimentHref(next.slug)}
                className={pill}
                aria-label={`Next experiment: ${next.title}`}
              >
                <span className="hidden sm:inline">{next.title}</span>
                <span aria-hidden>→</span>
              </Link>
            )}
          </div>
        )}
      </div>

      <header className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-3">
          <p className="font-mono text-xs tracking-wide text-stone-500 uppercase dark:text-stone-400">
            {experiment.eyebrow}
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50">
            {experiment.title}
          </h1>
          <div className="max-w-xl text-lg leading-relaxed text-stone-600 dark:text-stone-300">
            {lede}
          </div>
        </div>
        {meta && (
          <div className="hidden font-mono text-xs leading-6 text-stone-500 sm:block sm:text-right dark:text-stone-400">
            {meta}
          </div>
        )}
      </header>

      <div>{children}</div>

      {notes}

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-6 text-sm dark:border-stone-800">
        <Link href={PLAYGROUND_PATH} className={pill}>
          All Playground experiments <span aria-hidden>→</span>
        </Link>
        {next && <NextUp experiment={next} />}
      </footer>
    </div>
  );
}

function NextUp({ experiment }: { experiment: Experiment }) {
  return (
    <Link
      href={experimentHref(experiment.slug)}
      className="group text-right text-stone-500 dark:text-stone-400"
    >
      <span className="block font-mono text-xs">Next up</span>
      <span className="font-medium text-stone-900 group-hover:underline group-hover:underline-offset-4 dark:text-stone-100">
        {experiment.title} →
      </span>
    </Link>
  );
}
