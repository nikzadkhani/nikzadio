import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { WebTerminal } from "@/features/terminal";

export const metadata: Metadata = {
  title: "Terminal & Wordle",
  description:
    "nikzad.io as plain text for curl, plus a daily Wordle duel against a solver that you play from your terminal.",
  alternates: { canonical: "/playground/terminal" },
};

export default function TerminalPage() {
  return (
    <ExperienceShell
      slug="terminal"
      lede={
        <p>
          Point curl at nikzad.io and you get the site as text. Add{" "}
          <code className="font-mono text-base">/wordle</code> and you get a
          daily Wordle duel against the solver I wrote in 2022. Try it here,
          then in your own terminal.
        </p>
      }
      meta={
        <>
          <p>needs · curl, nothing else</p>
          <p>game state · lives in the URL</p>
          <p>new word · 00:00 UTC</p>
        </>
      }
      notes={
        <HowItWorks>
          <p>
            When a request comes from curl, wget or a similar tool and
            doesn&apos;t ask for HTML, the home page answers with a coloured
            text version built from the same résumé data as this site. Browsers
            still get the normal page.
          </p>
          <p>
            Wordle keeps no state on the server. Every guess so far is in the
            address, so <code>/wordle/crane,stair</code> scores both words
            against today&apos;s answer. When the game ends, the solver plays
            the same word: it picks the guess whose letters are most likely in
            each position among the words still possible.
          </p>
          <p>
            <a
              href="https://github.com/nikzadkhani/WordleAnalysis"
              target="_blank"
              rel="noopener noreferrer"
            >
              The 2022 solver on GitHub
            </a>
          </p>
        </HowItWorks>
      }
    >
      <WebTerminal />
    </ExperienceShell>
  );
}
