/**
 * Turn a game into Maia's input: lc0's classical 112 planes from the side to move's view,
 * with the last 8 positions of history. Mirrors encode() in the training code exactly.
 */
import { POLICY_INDEX } from "./policy-index";

const PIECES = "pnbrqk";

/** Position identity used for repetition: placement, side to move, castling and en passant. */
export function positionKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

/**
 * @param fens every position of the game so far, oldest first, ending with the current one.
 * @param ratingPlane value for plane 110, which lc0 leaves at zero. The fine-tuned net reads
 *   my rating there as (rating - 1400) / 400, so a different rating nudges its style.
 */
export function encodePlanes(fens: string[], ratingPlane = 0): Float32Array {
  const planes = new Float32Array(112 * 64);
  const cur = fens[fens.length - 1].split(" ");
  const usWhite = cur[1] === "w";
  for (let h = 0; h < 8; h++) {
    const idx = Math.max(0, fens.length - 1 - h); // repeat the oldest position when history is short
    const placement = fens[idx].split(" ")[0];
    const rows = placement.split("/");
    for (let rr = 0; rr < 8; rr++) {
      let file = 0;
      const rank = 7 - rr; // FEN lists rank 8 first
      for (const ch of rows[rr]) {
        if (ch >= "1" && ch <= "8") {
          file += Number(ch);
          continue;
        }
        const white = ch === ch.toUpperCase();
        const type = PIECES.indexOf(ch.toLowerCase());
        const side = white === usWhite ? 0 : 1;
        const r = usWhite ? rank : 7 - rank;
        planes[(h * 13 + side * 6 + type) * 64 + r * 8 + file] = 1;
        file++;
      }
    }
    // Plane h*13+12 (repetition) stays empty: the training data never set it, so the model
    // expects zeros there. Repeated positions still show up through the history planes.
  }
  const castling = cur[2];
  const [usK, usQ, themK, themQ] = usWhite
    ? ["K", "Q", "k", "q"]
    : ["k", "q", "K", "Q"];
  const fill = (p: number, v: number) => planes.fill(v, p * 64, (p + 1) * 64);
  fill(104, castling.includes(usQ) ? 1 : 0);
  fill(105, castling.includes(usK) ? 1 : 0);
  fill(106, castling.includes(themQ) ? 1 : 0);
  fill(107, castling.includes(themK) ? 1 : 0);
  fill(108, usWhite ? 0 : 1);
  fill(109, Number(cur[4]) || 0);
  fill(110, ratingPlane);
  fill(111, 1);
  return planes;
}

const INDEX = new Map(POLICY_INDEX.map((m, i) => [m, i]));

/** lc0 policy index for a move given in UCI from the actual board (e.g. "e7e8q", "e1g1"). */
export function policyIndex(
  uci: string,
  whiteToMove: boolean,
  isCastle: boolean
): number {
  let u = uci;
  if (!whiteToMove) u = u.replace(/[1-8]/g, (d) => String(9 - Number(d)));
  if (u.length === 5 && u[4] === "n") u = u.slice(0, 4); // knight promotion has no suffix
  if (isCastle) u = u === "e1g1" ? "e1h1" : u === "e1c1" ? "e1a1" : u; // lc0 encodes castling as king takes rook
  const i = INDEX.get(u);
  if (i === undefined) throw new Error(`No policy index for ${uci}`);
  return i;
}
