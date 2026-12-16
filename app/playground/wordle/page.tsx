import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { WordleLab } from "@/features/wordle";
import bench from "@/generated/wordle-bench.json";
import { ANSWERS } from "@/lib/wordle/answers";
import type { Summary } from "@/lib/wordle/strategies";

export const metadata: Metadata = {
  title: "Wordle solvers",
  description:
    "Ten ways to solve Wordle, from Nikzad Khani's 2022 letter-frequency strategies to information gain and minimax, played on the same words.",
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
      lede={
        <p>
          In 2022 I wrote a Wordle solver to test a few statistical ways of
          picking the next word. Here my six strategies play the same{" "}
          {bench.answerCount} answers as three well-known ones, so you can see
          which ideas hold up.
        </p>
      }
      meta={
        <>
          <p>{summaries.answers.length} strategies</p>
          <p>
            {bench.answerCount} answers, {bench.bankCount.toLocaleString()}{" "}
            allowed guesses
          </p>
          <p>Every game played ahead of time</p>
        </>
      }
      notes={
        <HowItWorks>
          <p>
            My strategies score every word that could still be the answer and
            pick the highest or lowest score. One score adds up how common each
            letter is across those words. The other adds up how common each
            letter is in its spot, so an s at the start counts for more than an
            s in the middle. The coin flip versions play the top word half the
            time and a random possible word the rest.
          </p>
          <p>
            The baselines come from later work on Wordle. Information gain picks
            the guess whose colours split the possible words most evenly.
            Minimax picks the guess whose worst outcome leaves the fewest words.
            Both may guess any allowed word, even one that can&apos;t be the
            answer, so I also ran information gain limited to possible words,
            the same limit my strategies have.
          </p>
          <p>
            Every strategy starts from the same{" "}
            {bench.bankCount.toLocaleString()} allowed words, without knowing
            which ones are likely answers, and colours repeated letters the way
            Wordle does. The 2022 code got repeated letters wrong, so these
            numbers use the fixed scoring. Games keep going past six guesses so
            every strategy gets a count.
          </p>
          <p>
            <a
              href="https://github.com/nikzadkhani/WordleAnalysis"
              target="_blank"
              rel="noopener noreferrer"
            >
              The 2022 code on GitHub
            </a>
          </p>
        </HowItWorks>
      }
    >
      <WordleLab
        summaries={summaries}
        gamesBytes={bench.gamesBytes}
        answers={ANSWERS}
        initialAnswer="crane"
      />
    </ExperienceShell>
  );
}
