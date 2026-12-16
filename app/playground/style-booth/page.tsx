import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { StyleBooth } from "@/features/style-booth";

export const metadata: Metadata = {
  title: "Style booth",
  description:
    "Turn a photo into a painting with neural style transfer that runs entirely in your browser. Your photo never leaves your device.",
  alternates: { canonical: "/playground/style-booth" },
};

export default function StyleBoothPage() {
  return (
    <ExperienceShell
      slug="style-booth"
      lede={
        <p>
          Turn a photo into a painting. A small neural network runs right here
          in your browser, so your photo is never uploaded anywhere.
        </p>
      }
      meta={
        <>
          <p>A 6 MB model, downloaded once</p>
          <p>Runs on your device</p>
          <p>Four styles, or any picture</p>
        </>
      }
      notes={
        <HowItWorks>
          <p>
            One network reads the style picture and boils it down to 100
            numbers. A second network repaints your photo with them. Strength
            blends those numbers with your photo&apos;s own, so lower values
            keep more of the original. It is the model from{" "}
            <a href="https://github.com/nikzadkhani/style-transfer-streamlit">
              my style transfer project
            </a>
            , now running on TensorFlow.js instead of a server.
          </p>
          <p className="text-xs leading-relaxed text-stone-500 dark:text-stone-400">
            Model: arbitrary image stylization by Ghiasi et al. (Magenta), in
            the browser version by Reiichiro Nakano, Apache License 2.0 (
            <a href="/models/style-transfer/LICENSE.txt">license and changes</a>
            ). Styles: The Starry Night by Vincent van Gogh (1889) and Udnie by
            Francis Picabia (1913), both public domain; Pencil and Neon were
            drawn for this page.
          </p>
        </HowItWorks>
      }
    >
      <StyleBooth />
    </ExperienceShell>
  );
}
