import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { WordleLab } from "@/features/wordle";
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
            The frequency strategies score every word that could still be the
            answer and pick the highest or lowest score. Letter frequency adds
            up how common each letter is across those words. Position frequency
            adds up how common each letter is in its spot, so an s at the start
            counts for more than an s in the middle. The coin flip versions play
            the top word half the time and a random possible word the rest.
          </p>
          <p>
            Information gain picks the guess whose colours split the possible
            words most evenly. Minimax picks the guess whose worst outcome
            leaves the fewest words. Both may guess any allowed word, including
            ones that can&apos;t be the answer. The version limited to possible
            words plays by the same rule as the frequency strategies.
          </p>
          <p>
            Every strategy starts from the same{" "}
            {bench.bankCount.toLocaleString()} allowed words and sees the same
            colours Wordle would show. Games keep going past six guesses, so
            every strategy gets a count.
          </p>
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
