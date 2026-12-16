import type { Metadata } from "next";
import { FrozenLakePlayground } from "@/features/frozen-lake";
import { ExperienceShell, HowItWorks } from "@/features/playground";

export const metadata: Metadata = {
  title: "Frozen Lake",
  description:
    "Draw holes on a frozen lake and watch a Q-learning agent learn its way across, live in your browser.",
  alternates: { canonical: "/playground/frozen-lake" },
};

export default function FrozenLakePage() {
  return (
    <ExperienceShell
      slug="frozen-lake"
      lede={
        <p>
          In 2021 I wrote a Q-learning agent for Gym&apos;s Frozen Lake. This is
          that agent, running in your browser. Draw holes on the ice, press
          Train, and watch it learn its way from the start to the flag.
        </p>
      }
      meta={
        <>
          Tabular Q-learning
          <br />
          Runs in your browser
        </>
      }
      notes={
        <HowItWorks>
          <p>
            The agent gets no map. It only earns a reward when it reaches the
            flag, so early on it wanders, falls in holes, and slowly works out
            which moves lead somewhere good. The arrows show what it would do on
            each square right now.
          </p>
          <p>
            It has two small changes from the original: its estimates start at 1
            instead of 0, and ties are broken at random. Without them it picks
            &ldquo;left&rdquo; every time on solid ice and never finds the goal.
            Switch the agent to &ldquo;2021 as written&rdquo; to see that
            happen.
          </p>
          <p>
            On slippery ice a move only goes where the agent meant a third of
            the time, so even a perfect agent can&apos;t always win. The page
            works out the best odds possible exactly and shows them next to the
            agent&apos;s own.
          </p>
          <p>
            <a
              href="https://github.com/nikzadkhani/Q-Learning-with-Frozen-Lake"
              target="_blank"
              rel="noopener noreferrer"
            >
              The 2021 code on GitHub
            </a>
          </p>
        </HowItWorks>
      }
    >
      <FrozenLakePlayground />
    </ExperienceShell>
  );
}
