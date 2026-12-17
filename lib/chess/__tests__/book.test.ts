import { createHash } from "crypto";
import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { BOOK, fnv1a, parseBook, positionKey } from "../book";

const bytes = readFileSync(
  path.join(__dirname, "../../../public/chess", BOOK.file)
);
const book = parseBook(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
);

function after(...moves: string[]) {
  const g = new Chess();
  moves.forEach((m) => g.move(m));
  return g;
}

describe("book", () => {
  it("matches the file name, size and hash", () => {
    expect(bytes.byteLength).toBe(BOOK.bytes);
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
    expect(BOOK.file).toBe(`khanini17-book-${hash}.bin`);
  });

  it("hashes like the build script", () => {
    // FNV-1a test vectors.
    expect(fnv1a("")).toBe(0x811c9dc5);
    expect(fnv1a("a")).toBe(0xe40c292c);
    expect(positionKey(new Chess())).toBe(
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq"
    );
  });

  // Counts from the build script's run over the same games.
  it("knows his first moves as white and his replies as black", () => {
    expect(book.moves(new Chess())!.slice(0, 2)).toEqual([
      { uci: "e2e4", times: 4239 },
      { uci: "d2d4", times: 2588 },
    ]);
    expect(book.moves(after("e4"))![0]).toEqual({ uci: "c7c5", times: 2136 });
    expect(book.moves(after("e4", "e5"))![0]).toEqual({
      uci: "f2f4",
      times: 745,
    });
    expect(book.moves(after("e4", "c5", "Nf3"))![0]).toEqual({
      uci: "e7e6",
      times: 963,
    });
  });

  it("tracks positions from his games and spots new ones", () => {
    expect(book.maxPly).toBe(20);
    expect(book.seen(new Chess())).toBe(true);
    expect(book.seen(after("e4", "c5", "Nf3", "e6"))).toBe(true);
    expect(book.seen(after("a4", "h5", "Ra3", "Rh6", "Rb3", "Rb6"))).toBe(
      false
    );
    expect(book.moves(after("a4", "h5", "Ra3", "Rh6"))).toBeNull();
  });

  it("has few false positives on positions he can't have had", () => {
    // Random walks of 12 plies almost never follow a real game.
    let hits = 0;
    let seed = 7;
    const rand = () =>
      (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32;
    for (let n = 0; n < 500; n++) {
      const g = new Chess();
      for (let p = 0; p < 12 && !g.isGameOver(); p++) {
        const legal = g.moves();
        g.move(legal[Math.floor(rand() * legal.length)]);
      }
      if (book.seen(g)) hits++;
    }
    expect(hits).toBeLessThan(15);
  });
});
