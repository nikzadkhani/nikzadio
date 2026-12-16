// The Playground index: a picture of each experiment, its name and one line
// about it. The pictures are real screenshots, so the hub shows what you get.

import Image from "next/image";
import Link from "next/link";
import {
  experimentHref,
  liveExperiments,
  previewSrc,
  type Experiment,
} from "./registry";

export function PlaygroundHub({
  list = liveExperiments(),
}: {
  list?: Experiment[];
}) {
  return (
    <div className="playground-bleed space-y-10 sm:space-y-14">
      <header className="max-w-2xl space-y-4">
        <h1 className="text-5xl font-semibold tracking-tight text-stone-900 sm:text-6xl dark:text-stone-50">
          Playground
        </h1>
        <p className="text-lg leading-relaxed text-stone-600 dark:text-stone-300">
          Some small things I made for fun. Click one to play with it.
        </p>
      </header>

      {list.length > 0 ? (
        <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2">
          {list.map((e, i) => (
            <li key={e.slug}>
              <Tile experiment={e} eager={i < 2} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-stone-500 dark:text-stone-400">Nothing here yet.</p>
      )}
    </div>
  );
}

function Tile({
  experiment,
  eager,
}: {
  experiment: Experiment;
  eager: boolean;
}) {
  return (
    <Link href={experimentHref(experiment.slug)} className="group block">
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-stone-800 dark:bg-stone-900">
        <Image
          src={previewSrc(experiment.slug)}
          alt=""
          width={1200}
          height={900}
          sizes="(min-width: 1024px) 31rem, (min-width: 640px) 50vw, 100vw"
          priority={eager}
          className="aspect-[4/3] w-full object-cover"
        />
      </div>
      <h2 className="mt-4 text-xl font-semibold tracking-tight text-stone-900 decoration-1 underline-offset-4 group-hover:underline group-focus-visible:underline dark:text-stone-50">
        {experiment.title}
      </h2>
      <p className="mt-1 leading-relaxed text-stone-600 dark:text-stone-300">
        {experiment.blurb}
      </p>
    </Link>
  );
}
