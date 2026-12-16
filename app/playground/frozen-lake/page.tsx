import type { Metadata } from "next";
import { FrozenLakePlayground } from "@/features/frozen-lake";
import { ExperienceShell, HowItWorks } from "@/features/playground";

export const metadata: Metadata = {
  title: "Frozen Lake",
  description:
    "Help a penguin cross a frozen lake to its igloo, then watch it learn the way on its own.",
  alternates: { canonical: "/playground/frozen-lake" },
};

export default function FrozenLakePage() {
  return (
    <ExperienceShell
      slug="frozen-lake"
      source="https://github.com/nikzadkhani/Q-Learning-with-Frozen-Lake"
      lede={
        <p>
          A penguin wants to get home across a frozen lake full of holes. Steer
          it yourself first, then watch it learn the way on its own.
        </p>
      }
      notes={
        <HowItWorks>
          <p>
            The penguin gets no map. It only earns a reward when it reaches the
            igloo, so early on it wanders, falls in holes, and slowly works out
            which moves lead somewhere good. The arrows show what it would do on
            each square right now.
          </p>
          <p>
            It starts out hopeful: every move it hasn&apos;t tried yet looks
            worth trying, and when two moves look equally good it picks one at
            random. Pick Hopeless to watch a penguin that starts with no hope at
            all and walks into the left wall forever.
          </p>
          <p>
            On slippery ice a move goes where the penguin meant only a third of
            the time, so even a perfect penguin falls in sometimes. Next to its
            odds you can see the best odds any penguin could get on that lake.
          </p>
        </HowItWorks>
      }
    >
      <FrozenLakePlayground />
    </ExperienceShell>
  );
}
