import { MODEL } from "../model";
import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { parseMaia, runMaia } from "../maia";
import { encodePlanes } from "../encode";
import { RATING_PLANE, gameFens, moveProbabilities, pickMove } from "../bot";
import { POLICY_INDEX } from "../policy-index";

const MODEL_PATH =
  process.env.MAIA_MODEL ??
  path.join(__dirname, "../../../public/chess", MODEL.file);
const buf = readFileSync(MODEL_PATH);
const net = parseMaia(
  buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
);
const fixtures: { moves: string[]; logits: number[]; planesum: number }[] =
  JSON.parse(readFileSync(path.join(__dirname, "fixtures.json"), "utf8"));

function play(moves: string[]) {
  const g = new Chess();
  for (const u of moves)
    g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return g;
}

describe("Maia engine matches the PyTorch reference", () => {
  for (const fx of fixtures) {
    it(`after ${fx.moves.length} moves`, () => {
      const planes = encodePlanes(gameFens(play(fx.moves)), RATING_PLANE);
      expect(planes.reduce((a, b) => a + b, 0)).toBeCloseTo(fx.planesum, 3);
      const lg = runMaia(net, planes);
      let maxDiff = 0;
      for (let i = 0; i < lg.length; i++)
        maxDiff = Math.max(maxDiff, Math.abs(lg[i] - fx.logits[i]));
      expect(maxDiff).toBeLessThan(0.05); // float16 weights
      const argmax = (a: ArrayLike<number>) =>
        Array.from(a).indexOf(Math.max(...Array.from(a)));
      expect(POLICY_INDEX[argmax(lg)]).toBe(POLICY_INDEX[argmax(fx.logits)]);
    });
  }
});

describe("bot moves", () => {
  it("only ever picks legal moves, including castling and promotion", () => {
    const positions = [
      "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1",
      "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b KQkq - 0 1",
      "8/P6k/8/8/8/8/6Kp/8 w - - 0 1",
      "8/P6k/8/8/8/8/6Kp/8 b - - 0 1",
      "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3",
    ];
    for (const fen of positions) {
      const g = new Chess(fen);
      const choices = moveProbabilities(net, g, 0.25);
      expect(choices.length).toBe(g.moves().length);
      expect(choices.reduce((a, c) => a + c.prob, 0)).toBeCloseTo(1, 5);
      const legal = new Set(g.moves());
      for (let k = 0; k < 20; k++)
        expect(legal.has(pickMove(choices).san)).toBe(true);
    }
  });

  it("finds an obvious mate in one", () => {
    const g = play("e2e4 e7e5 f1c4 b8c6 d1h5 g8f6".split(" "));
    expect(moveProbabilities(net, g, 0.25)[0].move.san).toBe("Qxf7#");
  });

  it("plays a full game against itself without errors", () => {
    const g = new Chess();
    let seed = 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    while (!g.isGameOver() && g.history().length < 300)
      g.move(pickMove(moveProbabilities(net, g, 1), rand).san);
    expect(g.history().length).toBeGreaterThan(10);
  });
});
