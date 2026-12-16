import type { Metadata } from "next";
import { Aquarium } from "@/features/aquarium";
import { ExperienceShell, HowItWorks } from "@/features/playground";

export const metadata: Metadata = {
  title: "Aquarium",
  description:
    "My 2021 OpenGL fish tank next to a reef, a kelp forest and a deep sea built the same way, drawn in WebGL in your browser.",
  alternates: { canonical: "/playground/aquarium" },
};

export default function AquariumPage() {
  return (
    <ExperienceShell
      slug="aquarium"
      lede={
        <p>
          In 2021 I built a fish tank in Java and OpenGL to learn matrix math.
          Here it is next to a reef, a kelp forest and a deep sea built the same
          way. Pick a theme, drag the divider to compare, and tap the water to
          feed.
        </p>
      }
      meta={
        <>
          <p>WebGL 1, no 3D library</p>
          <p>Reef, kelp forest, deep sea</p>
        </>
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
            moving. Clownfish keep to their anemone, tangs row with their side
            fins, topsmelt swim as a school, and jellyfish pulse their bells to
            rise. The blacktip shark hunts now and then, and the leopard shark
            leaves the fish alone.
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
