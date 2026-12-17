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
          This bot learned chess from every game I&apos;ve played on chess.com,
          so it plays like me, blunders and all. Make a move to start, or press
          Play as black and the bot opens. Your wins, draws and losses are kept
          in this browser.
        </p>
      }
      notes={
        <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
          <HowItWorks>
            <p>
              The bot starts from <a href="https://maiachess.com">Maia</a>, a
              small neural net from the University of Toronto&apos;s CSSLab that
              learned to predict the moves people actually play. It was then
              trained further on every move I&apos;ve made on chess.com.
            </p>
            <p>
              The net also sees the player&apos;s rating in each game, so it
              knows how a 1500 plays differently from a 1200. Here it plays as
              me at 1500.
            </p>
            <p>
              Each move is one quick look at the board, the way I play blitz.
              The bot picks from its top few moves with a little randomness, so
              every game comes out a bit different. Turn on{" "}
              <strong>Hints</strong> to see what I&apos;d play in your position.
            </p>
            <p>
              After each bot move, a line under the status says how often I
              played that move in that position, counted from the openings of
              all my games. Once the game reaches a position I never had, the
              move list marks the spot and the bot is on its own from there.
            </p>
          </HowItWorks>
          <div className="space-y-4">
            <InfoCard title="Controls">
              Drag a piece, or tap it and then tap a highlighted square. You can
              also type moves like e4, Nf3 or O-O. Take back undoes your last
              move and the bot&apos;s reply. The flag under the board resigns.
              The move list shows how long each move took, and Sound turns the
              move sounds on and off. A game counts toward your record when it
              ends in mate, a draw or a resignation.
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
