import type { Chess, Move } from "chess.js";

/**
 * What Nikzad did in positions from his chess.com games, built by scripts/chess/build_book.py.
 * The page uses it to say how often he played the bot's move, and to notice when a game
 * reaches a position he never had.
 */
export const BOOK = { file: "khanini17-book-cdb3bb59a1.bin", bytes: 293_987 };
export const BOOK_URL = `/chess/${BOOK.file}`;

export type MoveCount = { uci: string; times: number };
export type Book = {
  /** Positions are only tracked this many plies into a game. */
  maxPly: number;
  /** Whether the position came up in his games. False positives are rare (about 1 in 100). */
  seen(game: Chess): boolean;
  /** His moves here, most played first, or null if he had the position in fewer than two games. */
  moves(game: Chess): MoveCount[] | null;
};

/** 32-bit FNV-1a over an ASCII string. */
export function fnv1a(s: string, h = 0x811c9dc5): number {
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** FEN without en passant square or move clocks. */
export function positionKey(game: Chess): string {
  return game.fen().split(" ").slice(0, 3).join(" ");
}

const SQ = (i: number) => "abcdefgh"[i & 7] + (1 + (i >> 3));
const PROMO = ["", "n", "b", "r", "q"];

export function moveUci(m: Pick<Move, "from" | "to" | "promotion">): string {
  return m.from + m.to + (m.promotion ?? "");
}

export function parseBook(buf: ArrayBuffer): Book {
  const v = new DataView(buf);
  const head = new Uint8Array(buf, 0, 4);
  const magic = String.fromCharCode(head[0], head[1], head[2], head[3]);
  if (magic !== "NKB1") throw new Error("Not a book file");
  const m = v.getUint32(4, true);
  const k = v.getUint8(8);
  const maxPly = v.getUint8(9);
  const entries = v.getUint32(10, true);
  const bits = new Uint8Array(buf, 14, m / 8);
  const table = new Map<number, MoveCount[]>();
  let off = 14 + m / 8;
  for (let e = 0; e < entries; e++) {
    const hash = v.getUint32(off, true);
    const n = v.getUint8(off + 4);
    off += 5;
    const list: MoveCount[] = [];
    for (let i = 0; i < n; i++) {
      const code = v.getUint16(off, true);
      list.push({
        uci: SQ(code & 63) + SQ((code >> 6) & 63) + PROMO[code >> 12],
        times: v.getUint16(off + 2, true),
      });
      off += 4;
    }
    table.set(hash, list);
  }
  return {
    maxPly,
    seen(game) {
      const key = positionKey(game);
      const h1 = fnv1a(key);
      const h2 = (fnv1a(key, 0x050c5d1f) | 1) >>> 0;
      for (let i = 0; i < k; i++) {
        const j = ((h1 + Math.imul(i, h2)) >>> 0) % m;
        if (!(bits[j >> 3] & (1 << (j & 7)))) return false;
      }
      return true;
    },
    moves(game) {
      return table.get(fnv1a(positionKey(game))) ?? null;
    },
  };
}
