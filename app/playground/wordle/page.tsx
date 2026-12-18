import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { SolverMath, WordleLab } from "@/features/wordle";
import bench from "@/generated/wordle-bench.json";
import { ANSWERS } from "@/lib/wordle/answers";
import type { Summary } from "@/lib/wordle/strategies";

export const metadata: Metadata = {
  title: "Wordle solvers",
  description:
    "Play a round of Wordle, then see how ten solving strategies did on the same word.",
  alternates: { canonical: "/playground/wordle" },
};

const summaries = {
  answerCount: bench.answerCount,
  bankCount: bench.bankCount,
  answers: bench.answers as Summary[],
  bank: (bench.bank as Summary[] | null) ?? null,
};

export default function WordlePage() {
  return (
    <ExperienceShell
      slug="wordle"
      source="https://github.com/nikzadkhani/WordleAnalysis"
      lede={
        <p>
          Guess the five-letter word in six tries. Green is the right letter in
          the right spot, and yellow is in the word somewhere else. Then see how
          ten solving strategies did on the same word.
        </p>
      }
      notes={
        <HowItWorks>
          <p>
            Every strategy starts from the same{" "}
            {bench.bankCount.toLocaleString()} allowed words and sees the same
            colours Wordle would show. After each guess it keeps the words that
            would have shown those colours, then scores its next guess. Random
            possible word plays any of them. Games keep going past six guesses,
            so every strategy gets a count.
          </p>
          <p>
            Pick a strategy below to see how it scores the next guess on a real
            word. Play its pick to take the next step, or score a word of your
            own to see where it ranks.
          </p>
          <SolverMath answers={ANSWERS} />
        </HowItWorks>
      }
    >
      <WordleLab
        summaries={summaries}
        gamesBytes={bench.gamesBytes}
        answers={ANSWERS}
      />
    </ExperienceShell>
  );
}
