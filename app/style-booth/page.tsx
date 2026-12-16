import type { Metadata } from "next";
import { StyleBooth } from "@/features/style-booth";

export const metadata: Metadata = {
  title: "Style booth",
  description:
    "Turn a photo into a painting with neural style transfer that runs entirely in your browser. Your photo never leaves your device.",
};

export default function StyleBoothPage() {
  return (
    <div className="space-y-12">
      <header className="space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50">
          Style booth
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-stone-600 dark:text-stone-300">
          Turn a photo into a painting. A small neural network runs right here
          in your browser, so your photo is never uploaded anywhere.
        </p>
      </header>

      <StyleBooth />

      <footer className="space-y-2 border-t border-stone-200 pt-6 text-xs leading-relaxed text-stone-500 dark:border-stone-800 dark:text-stone-400">
        <p>
          How it works: one network reads the style picture and boils it down to
          100 numbers; a second network repaints your photo with them. It is the
          model from{" "}
          <a
            className="underline underline-offset-2"
            href="https://github.com/nikzadkhani/style-transfer-streamlit"
          >
            my style transfer project
          </a>
          , now running on TensorFlow.js instead of a server.
        </p>
        <p>
          Model: arbitrary image stylization by Ghiasi et al. (Magenta), in the
          browser version by Reiichiro Nakano, Apache License 2.0 (
          <a
            className="underline underline-offset-2"
            href="/models/style-transfer/LICENSE.txt"
          >
            license and changes
          </a>
          ). Styles: The Starry Night by Vincent van Gogh (1889) and Udnie by
          Francis Picabia (1913), both public domain; Pencil and Neon were drawn
          for this page.
        </p>
      </footer>
    </div>
  );
}
