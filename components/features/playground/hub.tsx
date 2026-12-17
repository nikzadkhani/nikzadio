"use client";

// The Playground section of the home page: a picture of each experiment, its
// name and one line about it. The pictures are real screenshots, so the
// section shows what you get. Each picture opens the experiment's own page.

import { motion, type Variants } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import {
  experimentHref,
  liveExperiments,
  previewSrc,
  type Experiment,
} from "./registry";

const list: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08 } },
};

const tile: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.2, 0, 0, 1] },
  },
};

export function PlaygroundSection({
  experiments = liveExperiments(),
}: {
  experiments?: Experiment[];
}) {
  return (
    <section data-name="playground-section">
      <h2 className="mb-6 ml-1 text-sm font-semibold tracking-widest text-stone-900 uppercase sm:mb-8 dark:text-stone-100">
        Playground
      </h2>
      <p className="mb-8 ml-1 max-w-xl text-lg leading-relaxed text-stone-600 dark:text-stone-300">
        Some small things I made for fun. Click one to play with it.
      </p>

      {experiments.length > 0 ? (
        <motion.ul
          className="grid gap-x-6 gap-y-10 sm:grid-cols-2"
          variants={list}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
        >
          {experiments.map((e) => (
            <motion.li key={e.slug} variants={tile}>
              <Tile experiment={e} />
            </motion.li>
          ))}
        </motion.ul>
      ) : (
        <p className="ml-1 text-stone-500 dark:text-stone-400">
          Nothing here yet.
        </p>
      )}
    </section>
  );
}

function Tile({ experiment }: { experiment: Experiment }) {
  return (
    <Link href={experimentHref(experiment.slug)} className="group block">
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-stone-800 dark:bg-stone-900">
        <Image
          src={previewSrc(experiment.slug)}
          alt=""
          width={1200}
          height={900}
          sizes="(min-width: 768px) 22rem, 100vw"
          className="aspect-[4/3] w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.2,0,0,1)] group-hover:scale-[1.02] motion-reduce:transition-none"
        />
      </div>
      <h3 className="mt-4 text-xl font-semibold tracking-tight text-stone-900 decoration-1 underline-offset-4 group-hover:underline group-focus-visible:underline dark:text-stone-50">
        {experiment.title}
      </h3>
      <p className="mt-1 leading-relaxed text-stone-600 dark:text-stone-300">
        {experiment.blurb}
      </p>
    </Link>
  );
}
