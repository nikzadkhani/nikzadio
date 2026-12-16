import type { Metadata } from "next";
import { ExperienceShell, HowItWorks, InfoCard } from "@/features/playground";
import { ChessGame } from "@/features/chess/chess-game";

export const metadata: Metadata = {
  title: "Play me at chess",
  description:
    "A chess bot trained on Nikzad Khani's 13,979 chess.com games that plays the moves Nikzad would, mistakes included. It runs in your browser.",
  alternates: { canonical: "/playground/chess" },
};

export default function ChessPage() {
  return (
    <ExperienceShell
      slug="chess"
      lede={
        <p>
          A bot that learned from every chess.com game I&apos;ve played since
          2016. It isn&apos;t trying to win. It&apos;s trying to play the move I
          would, and it blunders about as often as I do.
        </p>
      }
      meta={
        <>
          <p>13,979 games · 436k of my moves</p>
          <p>56% my exact move · 83% in its top 3</p>
          <p>1.2 MB · runs on your device</p>
        </>
      }
      notes={
        <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
          <HowItWorks>
            <p>
              The bot starts from <a href="https://maiachess.com">Maia</a>, a
              small neural net from the University of Toronto&apos;s CSSLab that
              was trained to predict what human players do, not what&apos;s
              best. I pulled my games from chess.com&apos;s public API, kept my
              own moves, and fine-tuned the 1500-rated Maia on everything except
              my newest 1,000 games.
            </p>
            <p>
              The net also sees my rating in each game, so it learned how my
              play changed as I improved. Here it plays as me at 1500. On the
              held-out games it picks my exact move 56% of the time, up from 50%
              for stock Maia, and my move is in its top three 83% of the time.
              That sounds low, but people don&apos;t play the same move in the
              same position every time, and the mid-50s are what personalized
              models like this get on one player.
            </p>
            <p>
              The net has six residual blocks and about 600,000 weights. Your
              browser downloads it once (1.2 MB) and runs it right in the page,
              so nothing you play leaves your device. It doesn&apos;t search
              ahead at all: each move is one look at the board, the way I play
              blitz.
            </p>
            <p>
              Turn on <strong>My picks</strong> to see what I&apos;d play in
              your position. The bot samples from its top choices with a little
              randomness, which in a Stockfish check kept its blunder rate close
              to mine.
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
