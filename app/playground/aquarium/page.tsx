import type { Metadata } from "next";
import { Aquarium } from "@/features/aquarium";
import { ExperienceShell, HowItWorks } from "@/features/playground";

export const metadata: Metadata = {
  title: "Aquarium",
  description:
    "My 2021 OpenGL fish tank next to a face-lifted version: the same fish, the same matrix stack, drawn in WebGL in your browser.",
  alternates: { canonical: "/playground/aquarium" },
};

export default function AquariumPage() {
  return (
    <ExperienceShell
      slug="aquarium"
      lede={
        <p>
          In 2021 I built a fish tank in Java and OpenGL to learn matrix math.
          Here it is beside a face-lifted version of itself. Drag the divider to
          compare, and tap the water to feed the fish.
        </p>
      }
      meta={
        <>
          <div>WebGL 1 · no 3D library</div>
          <div>2021 models, 2026 lighting</div>
        </>
      }
      notes={
        <HowItWorks>
          <p>
            Every fish is a few spheres and cones put in place with a matrix
            stack: push, translate, rotate, scale, draw, pop. The tail is a
            child of the body, so it swings on top of wherever the body already
            is. Both tanks run the same code and the same fish; only the
            lighting and the scenery differ.
          </p>
          <p>
            Fish follow the 2021 rules: they drift, and a Gaussian push moves
            them away from the shark. Two things are new. Fish now see food from
            across the tank and swim to it, and the shark hunts in short bursts,
            then rests.
          </p>
          <p>
            Moving the code to the web turned up three bugs in the 2021 version.
            Turning around rolled fish belly-up, because the body rotated about
            X before Y. The shark&apos;s fins faced forward like plates, and its
            tail fin lay flat. Both tanks here have the fixes.
          </p>
          <p>
            <a
              href="https://github.com/nikzadkhani/Fish-Tank"
              target="_blank"
              rel="noopener noreferrer"
            >
              The 2021 code on GitHub
            </a>
          </p>
        </HowItWorks>
      }
    >
      <Aquarium />
    </ExperienceShell>
  );
}
