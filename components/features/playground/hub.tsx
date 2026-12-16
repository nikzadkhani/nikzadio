import Link from "next/link";
import { ExperimentArt } from "./art";
import { experimentHref, liveExperiments, type Experiment } from "./registry";

export function PlaygroundHub({
  list = liveExperiments(),
}: {
  list?: Experiment[];
}) {
  return (
    <div className="playground-bleed space-y-10 sm:space-y-12">
      <header className="max-w-2xl space-y-3">
        <p className="font-mono text-xs tracking-wide text-stone-500 uppercase dark:text-stone-400">
          Experiments · runs in your browser
        </p>
        <h1 className="text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50">
          Playground
        </h1>
        <p className="text-lg leading-relaxed text-stone-600 dark:text-stone-300">
          Small things I built to learn something, rebuilt so you can poke at
          them here. Pick one and play.
        </p>
      </header>

      {list.length > 0 ? (
        <ul className="grid gap-5 sm:grid-cols-2">
          {list.map((e) => (
            <li key={e.slug}>
              <HubCard experiment={e} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[28px] border border-dashed border-stone-300 p-10 text-center text-stone-500 dark:border-stone-700 dark:text-stone-400">
          The first experiments are on their way.
        </p>
      )}
    </div>
  );
}

function HubCard({ experiment }: { experiment: Experiment }) {
  return (
    <Link
      href={experimentHref(experiment.slug)}
      className="group block h-full rounded-[28px] border border-stone-200 bg-white p-3 transition duration-200 hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-lg hover:shadow-stone-900/5 focus-visible:-translate-y-0.5 focus-visible:border-stone-300 motion-reduce:transform-none dark:border-stone-800 dark:bg-stone-950 dark:hover:border-stone-700 dark:hover:shadow-black/40"
    >
      <div className="aspect-[16/10] overflow-hidden rounded-[20px] bg-stone-100 dark:bg-[#141210]">
        <ExperimentArt kind={experiment.art} />
      </div>
      <div className="space-y-1.5 px-2 pt-4 pb-2">
        <p className="font-mono text-[11px] tracking-wide text-stone-500 uppercase dark:text-stone-400">
          {experiment.eyebrow}
        </p>
        <h2 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
          {experiment.title}
        </h2>
        <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
          {experiment.blurb}
        </p>
        <p className="pt-1 text-sm font-medium text-teal-700 dark:text-teal-400">
          Open{" "}
          <span
            aria-hidden
            className="inline-block transition-transform group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5"
          >
            →
          </span>
        </p>
      </div>
    </Link>
  );
}
