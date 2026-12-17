import type { Metadata } from "next";
import { Aquarium } from "@/features/aquarium";
import { ExperienceShell, HowItWorks } from "@/features/playground";

export const metadata: Metadata = {
  title: "Aquarium",
  description:
    "A 3D fish tank with a reef, a kelp forest and a deep sea, built from spheres, cones and a matrix stack. Tap the water to feed the fish.",
  alternates: { canonical: "/playground/aquarium" },
};

export default function AquariumPage() {
  return (
    <ExperienceShell
      slug="aquarium"
      source="https://github.com/nikzadkhani/Fish-Tank"
      lede={
        <p>
          A 3D fish tank built from spheres, cones and a matrix stack. Pick a
          reef, a kelp forest or a deep sea, drag to turn the tank, and tap the
          water to feed the fish.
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
            Each species has its own shape and its own way of moving, listed
            under the tank. Pick Original to draw every animal as the same plain
            fish in a bare tank.
          </p>
        </HowItWorks>
      }
    >
      <Aquarium />
    </ExperienceShell>
  );
}
