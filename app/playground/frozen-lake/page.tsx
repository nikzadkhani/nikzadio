import type { Metadata } from "next";
import { FrozenLakePlayground } from "@/features/frozen-lake";
import { ExperienceShell, HowItWorks } from "@/features/playground";

export const metadata: Metadata = {
  title: "Frozen Lake",
  description:
    "Draw holes on a frozen lake and watch an agent learn its way across.",
  alternates: { canonical: "/playground/frozen-lake" },
};

export default function FrozenLakePage() {
  return (
    <ExperienceShell
      slug="frozen-lake"
      lede={
        <p>
          In 2021 I wrote an agent that learns to cross a frozen lake. Draw some
          holes in the ice, press Train, and watch it figure out a way from the
          start to the flag.
        </p>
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
            It starts out hopeful: every move it hasn&apos;t tried yet looks
            worth trying, and when two moves look equally good it picks one at
            random. Pick the 2021 original to watch an agent that starts with no
            hope at all and walks into the left wall forever.
          </p>
          <p>
            On slippery ice a move goes where the agent meant only a third of
            the time, so even a perfect agent loses sometimes. Next to its odds
            you can see the best odds any agent could get on that lake.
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
