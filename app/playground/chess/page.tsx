import type { Metadata } from "next";
import { ExperienceShell, HowItWorks, InfoCard } from "@/features/playground";
import { ChessGame } from "@/features/chess/chess-game";

export const metadata: Metadata = {
  title: "Play me at chess",
  description:
    "Play chess against a bot that learned from Nikzad Khani's chess.com games and plays like Nikzad, mistakes included.",
  alternates: { canonical: "/playground/chess" },
};

export default function ChessPage() {
  return (
    <ExperienceShell
      slug="chess"
      source="https://github.com/nikzadkhani/nikzadio/tree/main/lib/chess"
      lede={
        <p>
          A bot that learned from every chess.com game I&apos;ve played since
          2016. It plays the move I would, and it blunders about as often as I
          do.
        </p>
      }
      notes={
        <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
          <HowItWorks>
            <p>
              The bot starts from <a href="https://maiachess.com">Maia</a>, a
              small neural net from the University of Toronto&apos;s CSSLab that
              learned to predict the moves people actually play. I pulled my
              games from chess.com and kept training it on my own moves.
            </p>
            <p>
              The net also sees my rating in each game, so it picked up how my
              play changed as I improved. Here it plays as me at 1500.
            </p>
            <p>
              Each move is one quick look at the board, the way I play blitz.
              The bot picks from its top few moves with a little randomness, so
              every game comes out a bit different. Turn on{" "}
              <strong>My picks</strong> to see what I&apos;d play in your
              position.
            </p>
          </HowItWorks>
          <div className="space-y-4">
            <InfoCard title="Controls">
              Drag a piece, or tap it and then tap a highlighted square. You can
              also type moves like e4, Nf3 or O-O. Take back undoes your last
              move and my reply.
            </InfoCard>
            <InfoCard title="Credits">
              Base model: Maia by McIlroy-Young, Sen, Kleinberg and Anderson
              (GPL-3.0). Board: react-chessboard, with pieces by Colin M.L.
              Burnett. Rules: chess.js.
            </InfoCard>
          </div>
        </div>
      }
    >
      <ChessGame />
    </ExperienceShell>
  );
}
