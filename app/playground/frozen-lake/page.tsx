import type { Metadata } from "next";
import Link from "next/link";
import { FrozenLakePlayground } from "@/features/frozen-lake";

export const metadata: Metadata = {
  title: "Frozen Lake",
  description:
    "Draw holes on a frozen lake and watch a Q-learning agent learn its way across, live in your browser.",
  alternates: { canonical: "/playground/frozen-lake" },
};

export default function FrozenLakePage() {
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Link
          href="/"
          className="text-sm text-stone-500 transition-colors hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
        >
          ← nikzad.io
        </Link>
        <h1 className="font-serif text-4xl font-medium tracking-tight text-stone-900 dark:text-white">
          Frozen Lake
        </h1>
        <p className="max-w-xl leading-relaxed text-stone-600 dark:text-stone-300">
          In 2021 I wrote a Q-learning agent for Gym&apos;s Frozen Lake. This is
          that agent, running in your browser. Draw holes on the ice, press
          Train, and watch it learn its way from the start to the flag. The
          arrows show what it would do on each square right now, and the line
          shows the route they trace from the start.
        </p>
      </div>

      <FrozenLakePlayground />

      <div className="max-w-xl space-y-3 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
        <p>
          The agent gets no map. It only earns a reward when it reaches the
          flag, so early on it wanders, falls in holes, and slowly works out
          which moves lead somewhere good.
        </p>
        <p>
          It has two small changes from the original: its estimates start at 1
          instead of 0, and ties are broken at random. Without them it picks
          &ldquo;left&rdquo; every time on solid ice and never finds the goal.
          Switch the agent to &ldquo;2021 as written&rdquo; to see that happen.
        </p>
        <p>
          On slippery ice a move only goes where the agent meant a third of the
          time, so even a perfect agent can&apos;t always win. The page shows
          the best odds possible next to the agent&apos;s own.
        </p>
        <p>
          <a
            href="https://github.com/nikzadkhani/Q-Learning-with-Frozen-Lake"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-stone-300 underline-offset-4 hover:text-stone-900 dark:decoration-stone-700 dark:hover:text-stone-100"
          >
            The 2021 code on GitHub
          </a>
        </p>
      </div>
    </div>
  );
}
