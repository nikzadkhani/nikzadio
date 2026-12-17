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
            Every move it hasn&apos;t tried yet starts out looking worth trying,
            so it tries each one. When two moves look equally good, it picks one
            at random.
          </p>
          <p>
            Slip chance sets how often a step slides sideways instead of going
            where it was aimed, half the time to each side. A slide into the
            edge of the lake leaves the penguin where it was. On slippery ice
            even a perfect penguin falls in sometimes, so next to its odds you
            can see the best odds any penguin could get on that lake.
          </p>
        </HowItWorks>
      }
    >
      <FrozenLakePlayground />
    </ExperienceShell>
  );
}
