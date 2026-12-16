// The Playground index: a numbered list, ruled like the Publications section
// on the home page. No cards or pictures; the experiments are the pictures.

import Link from "next/link";
import { cn } from "@/utils/cn";
import { motion } from "./primitives";
import {
  experimentHref,
  experimentNumber,
  liveExperiments,
  type Experiment,
} from "./registry";

export function PlaygroundHub({
  list = liveExperiments(),
}: {
  list?: Experiment[];
}) {
  return (
    <div className="playground-bleed space-y-10 sm:space-y-14">
      <header className="grid gap-4 sm:grid-cols-[1fr_minmax(0,22rem)] sm:items-end sm:gap-10">
        <h1 className="text-5xl font-semibold tracking-tight text-stone-900 sm:text-7xl dark:text-stone-50">
          Playground
        </h1>
        <p className="text-lg leading-relaxed text-stone-600 sm:pb-2 dark:text-stone-300">
          Side projects that run in your browser. Some are rebuilt from code I
          wrote years ago, some are new.
        </p>
      </header>

      {list.length > 0 ? (
        <ol className="border-t border-stone-900 dark:border-stone-100">
          {list.map((e) => (
            <li
              key={e.slug}
              className="border-b border-stone-200 dark:border-stone-800"
            >
              <Row experiment={e} number={experimentNumber(e.slug, list)} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="border-t border-stone-200 pt-6 text-stone-500 dark:border-stone-800 dark:text-stone-400">
          Nothing here yet.
        </p>
      )}
    </div>
  );
}

function Row({
  experiment,
  number,
}: {
  experiment: Experiment;
  number?: string;
}) {
  return (
    <Link
      href={experimentHref(experiment.slug)}
      className="group grid grid-cols-[2.25rem_1fr] gap-x-3 gap-y-2 py-6 sm:grid-cols-[4rem_1fr_15rem_1.5rem] sm:items-baseline sm:gap-x-6 sm:py-8"
    >
      <span
        aria-hidden
        className="font-mono text-sm text-stone-400 tabular-nums dark:text-stone-500"
      >
        {number}
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-semibold tracking-tight text-stone-900 decoration-1 underline-offset-[6px] group-hover:underline group-focus-visible:underline sm:text-3xl dark:text-stone-50">
          {experiment.title}
        </span>
        <span className="mt-2 block max-w-xl leading-relaxed text-stone-600 dark:text-stone-300">
          {experiment.blurb}
        </span>
      </span>
      <span className="col-start-2 text-sm text-stone-500 sm:col-start-auto sm:text-right dark:text-stone-400">
        {experiment.eyebrow}
      </span>
      <span
        aria-hidden
        className={cn(
          motion,
          "hidden text-lg text-stone-400 group-hover:translate-x-1 group-hover:text-stone-900 group-focus-visible:translate-x-1 sm:block dark:text-stone-500 dark:group-hover:text-stone-50"
        )}
      >
        →
      </span>
    </Link>
  );
}
