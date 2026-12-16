import type { Metadata } from "next";
import { Aquarium } from "@/features/aquarium";
import { ExperienceShell, HowItWorks } from "@/features/playground";

export const metadata: Metadata = {
  title: "Aquarium",
  description:
    "My 2021 OpenGL fish tank next to a reef, a kelp forest and a deep sea. Drag the divider to compare them and tap the water to feed the fish.",
  alternates: { canonical: "/playground/aquarium" },
};

export default function AquariumPage() {
  return (
    <ExperienceShell
      slug="aquarium"
      source="https://github.com/nikzadkhani/Fish-Tank"
      lede={
        <p>
          In 2021 I built a fish tank in Java and OpenGL to learn matrix math.
          Here it is next to three new tanks built the same way: a reef, a kelp
          forest and a deep sea. Pick one, drag the divider to compare, and tap
          the water to feed the fish.
        </p>
      }
      notes={
        <HowItWorks>
          <p>
            Every animal, coral branch and kelp blade is a few spheres and cones
            put in place with a matrix stack: push, translate, rotate, scale,
            draw, pop. A tail is a child of the body, so it swings on top of
            wherever the body already is. A kelp stalk is a chain of short
            segments, each bent a little from the one below.
          </p>
          <p>
            The left side of the divider draws every animal as the 2021 fish.
            The right side gives each species its own shape and its own way of
            moving, listed under the tank.
          </p>
        </HowItWorks>
      }
    >
      <Aquarium />
    </ExperienceShell>
  );
}
