import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { StyleBooth } from "@/features/style-booth";

export const metadata: Metadata = {
  title: "Style booth",
  description:
    "Repaint a photo in the style of a famous painting or any picture you choose, or redraw it in a few colors.",
  alternates: { canonical: "/playground/style-booth" },
};

export default function StyleBoothPage() {
  return (
    <ExperienceShell
      slug="style-booth"
      source="https://github.com/nikzadkhani/style-transfer-streamlit"
      lede={
        <p>
          Pick a photo and a style, and a small neural network repaints the
          photo to match. Switch to Colors to redraw it with as few colors as
          you like. No photo handy? Try it on me.
        </p>
      }
      notes={
        <HowItWorks>
          <p>
            One network reads the style picture and boils it down to 100
            numbers. A second network repaints your photo with them. Strength
            blends those numbers with your photo&apos;s own, so lower values
            keep more of the original. It all runs in your browser with
            TensorFlow.js.
          </p>
          <p>
            Colors uses k-means clustering. It starts with a few colors picked
            from the photo, sorts every pixel to the closest one, moves each
            color to the average of its pixels, and repeats until they settle.
            Then each pixel is redrawn in its color. A photo normally stores 24
            bits for every pixel. With 8 colors, each pixel only has to say
            which of the 8 it is, which takes 3 bits, so the picture shrinks to
            about an eighth of its size. That is the idea behind image
            compression by color quantization.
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
