import { BOOK, parseBook } from "@/lib/chess/book";
import { MODEL } from "@/lib/chess/model";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { readFileSync } from "fs";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Chess } from "chess.js";
import {
  ChessGame,
  RECORD_KEY,
  addResult,
  bookNote,
  exampleMoves,
  formatMoveTime,
  outcomeOf,
  readBook,
  readRecord,
} from "./chess-game";

const MODEL_BYTES = readFileSync(
  path.join(__dirname, "../../../public/chess", MODEL.file)
);

const BOOK_BYTES = readFileSync(
  path.join(__dirname, "../../../public/chess", BOOK.file)
);
const book = parseBook(
  BOOK_BYTES.buffer.slice(
    BOOK_BYTES.byteOffset,
    BOOK_BYTES.byteOffset + BOOK_BYTES.byteLength
  )
);
/** The bot waits a little before it moves; tests keep that short. */
const fast = () => 30;

function serveModel(ok = true) {
  const f = vi.fn(async (url: RequestInfo | URL) => {
    if (!ok) return new Response("nope", { status: 500 });
    return new Response(
      String(url).includes(BOOK.file) ? BOOK_BYTES : MODEL_BYTES
    );
  });
  vi.stubGlobal("fetch", f);
  return f;
}

const sq = (c: HTMLElement, s: string) =>
  c.querySelector(`[data-square="${s}"]`) as HTMLElement;
const pieceOn = (c: HTMLElement, s: string) =>
  sq(c, s).querySelector("[data-piece]")?.getAttribute("data-piece") ?? null;
const statusText = () =>
  document.querySelector('[data-name="chess-status"]')?.textContent ?? "";
async function statusIs(text: string, timeout = 4000) {
  await waitFor(() => expect(statusText()).toBe(text), { timeout });
}
/** Wait out the board's move animation before reading a square. */
async function expectPiece(c: HTMLElement, s: string, piece: string | null) {
  await waitFor(() => expect(pieceOn(c, s)).toBe(piece));
}
async function ready() {
  await waitFor(() => expect(screen.getByText("Ready")).toBeTruthy(), {
    timeout: 4000,
  });
}
function tap(c: HTMLElement, from: string, to: string) {
  act(() => {
    fireEvent.click(sq(c, from));
  });
  act(() => {
    fireEvent.click(sq(c, to));
  });
}
function typeMove(text: string) {
  fireEvent.change(screen.getByLabelText("Or type a move"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
}

describe("ChessGame", () => {
  beforeEach(() => {
    window.localStorage.clear();
    serveModel();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lets you move by tapping and then replies", async () => {
    const { container } = render(<ChessGame pace={fast} />);
    await ready();
    await statusIs("Your move.");
    tap(container, "e2", "e4");
    await expectPiece(container, "e4", "wP");
    expect(pieceOn(container, "e2")).toBeNull();
    // "Thinking…" shows for at least 450 ms, but a busy test machine can skip past it, so wait for the reply.
    await waitFor(
      () =>
        expect(container.querySelector("ol li")?.textContent ?? "").toMatch(
          /^1\.e4\S+/
        ),
      { timeout: 4000 }
    );
    await statusIs("Your move.");
    const black = Array.from(
      container.querySelectorAll("[data-piece^='b']")
    ).length;
    expect(black).toBe(16);
    expect(container.querySelectorAll("ol li").length).toBe(1);
    expect(container.querySelector("ol li")!.textContent).toMatch(/^1\.e4\S+/);
  });

  it("ignores illegal taps and taps on the bot's pieces", async () => {
    const { container } = render(<ChessGame pace={fast} />);
    await ready();
    tap(container, "e2", "e5");
    await expectPiece(container, "e2", "wP");
    tap(container, "e7", "e5");
    await expectPiece(container, "e7", "bP");
  });

  it("takes typed moves in several spellings and rejects bad ones", async () => {
    const { container } = render(<ChessGame pace={fast} />);
    await ready();
    typeMove("nf3");
    await expectPiece(container, "f3", "wN");
    await statusIs("Your move.");
    typeMove("Qh8");
    expect(screen.getByRole("alert").textContent).toContain(
      "isn't a legal move"
    );
    typeMove("e2e4");
    await expectPiece(container, "e4", "wP");
  });

  it("asks what to promote to and promotes", async () => {
    const { container } = render(
      <ChessGame pace={fast} initialFen="8/P6k/8/8/8/8/6K1/8 w - - 0 1" />
    );
    await ready();
    tap(container, "a7", "a8");
    await expectPiece(container, "a7", "wP");
    fireEvent.click(screen.getByRole("button", { name: "Knight" }));
    await expectPiece(container, "a8", "wN");
  });

  it("can cancel a promotion", async () => {
    const { container } = render(
      <ChessGame pace={fast} initialFen="8/P6k/8/8/8/8/6K1/8 w - - 0 1" />
    );
    await ready();
    tap(container, "a7", "a8");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await expectPiece(container, "a7", "wP");
  });

  it("castles by tapping the king's destination", async () => {
    const { container } = render(
      <ChessGame
        pace={fast}
        initialFen="r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1"
      />
    );
    await ready();
    tap(container, "e1", "g1");
    await expectPiece(container, "g1", "wK");
    await expectPiece(container, "f1", "wR");
  });

  it("captures en passant", async () => {
    const { container } = render(
      <ChessGame
        pace={fast}
        initialFen="rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3"
      />
    );
    await ready();
    tap(container, "e5", "f6");
    await expectPiece(container, "f6", "wP");
    expect(pieceOn(container, "f5")).toBeNull();
  });

  it("knows when you checkmate it", async () => {
    render(
      <ChessGame pace={fast} initialFen="6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1" />
    );
    await ready();
    typeMove("Ra8");
    await statusIs("Checkmate. You win.");
    expect(
      (screen.getByRole("button", { name: "Resign" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("knows a stalemate is a draw", async () => {
    render(
      <ChessGame pace={fast} initialFen="7k/8/6Q1/8/8/8/8/6K1 w - - 0 1" />
    );
    await ready();
    typeMove("Kf2");
    await statusIs("Stalemate. It's a draw.");
  });

  it("knows bare kings are a draw", async () => {
    render(
      <ChessGame pace={fast} initialFen="7k/8/8/8/8/8/6q1/5K2 w - - 0 1" />
    );
    await ready();
    typeMove("Kxg2");
    await statusIs("Not enough pieces left to mate. It's a draw.");
  });

  it("knows fifty quiet moves are a draw", async () => {
    render(
      <ChessGame pace={fast} initialFen="8/8/8/8/8/5k2/8/R3K3 w - - 99 80" />
    );
    await ready();
    typeMove("Ra2");
    await statusIs("Fifty moves without a capture or pawn move. It's a draw.");
  });

  it("knows the same position three times is a draw", () => {
    const g = new Chess();
    for (const m of ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1"])
      g.move(m);
    expect(outcomeOf(g, "w")).toBeNull();
    g.move("Ng8");
    expect(outcomeOf(g, "w")).toEqual({
      text: "Same position three times. It's a draw.",
      result: "draw",
    });
  });

  it("closes the promotion picker with Escape", async () => {
    const { container } = render(
      <ChessGame pace={fast} initialFen="8/P6k/8/8/8/8/6K1/8 w - - 0 1" />
    );
    await ready();
    tap(container, "a7", "a8");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("doesn't move after you resign mid-think, and makes you wait your turn", async () => {
    const { container } = render(<ChessGame pace={fast} />);
    await ready();
    tap(container, "e2", "e4");
    typeMove("d4");
    expect(screen.getByRole("alert").textContent).toBe("Wait for your turn.");
    fireEvent.click(screen.getByRole("button", { name: "Resign" }));
    await statusIs("You resigned. Good game.");
    await new Promise((r) => setTimeout(r, 1200));
    // One move each way would add a second move and its time to this row.
    expect(container.querySelector("ol li")!.textContent).toMatch(
      /^1\.e4\d+\.\ds$/
    );
  });

  it("takes back your move and its reply", async () => {
    const { container } = render(<ChessGame pace={fast} />);
    await ready();
    tap(container, "d2", "d4");
    await statusIs("Your move.");
    await waitFor(() =>
      expect(container.querySelectorAll("[data-piece^='b']").length).toBe(16)
    );
    fireEvent.click(screen.getByRole("button", { name: "Take back" }));
    await expectPiece(container, "d2", "wP");
    expect(container.querySelectorAll("ol li").length).toBe(0);
    expect(
      (screen.getByRole("button", { name: "Take back" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("moves first when you play black, and flips the board", async () => {
    const { container } = render(<ChessGame pace={fast} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Play as black" }));
    await waitFor(
      () => expect(container.querySelectorAll("ol li").length).toBe(1),
      { timeout: 4000 }
    );
    await statusIs("Your move.");
    const first = container
      .querySelector("[data-square]")!
      .getAttribute("data-square");
    expect(first).toBe("h1"); // black at the bottom
    expect(screen.getByRole("button", { name: "Play as white" })).toBeTruthy();
  });

  it("resigns", async () => {
    const { container } = render(<ChessGame pace={fast} />);
    await ready();
    tap(container, "e2", "e4");
    await statusIs("Your move.");
    fireEvent.click(screen.getByRole("button", { name: "Resign" }));
    await statusIs("You resigned. Good game.");
    fireEvent.click(screen.getByRole("button", { name: "New game" }));
    await statusIs("Your move.");
    await expectPiece(container, "e2", "wP");
  });

  it("shows its top picks for your move", async () => {
    render(<ChessGame pace={fast} />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Hints" }));
    await waitFor(() =>
      expect(
        screen
          .getByText("What Nikzad would play")
          .parentElement!.querySelectorAll("li").length
      ).toBe(3)
    );
  });

  it("shows download progress with real numbers while the model loads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {}))
    );
    render(<ChessGame pace={fast} />);
    expect(screen.getByText("Downloading the bot, 0.0 of 1.2 MB")).toBeTruthy();
    await statusIs("Your move."); // you can move first while it loads
  });

  it("explains a failed model download and recovers on retry", async () => {
    const f = serveModel(false);
    render(<ChessGame pace={fast} />);
    await statusIs("The bot couldn't load.");
    serveModel(true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await ready();
    expect(f).toHaveBeenCalled();
  });

  const recordChip = (label: string) =>
    document
      .querySelector('[data-name="chess-record"]')!
      .textContent!.match(new RegExp(`${label}(\\d+)`))?.[1];

  it("counts a win once, keeps it after a reload, and resets", async () => {
    const { unmount } = render(
      <ChessGame pace={fast} initialFen="6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1" />
    );
    await ready();
    expect(recordChip("Wins")).toBe("0");
    typeMove("Ra8");
    await statusIs("Checkmate. You win.");
    await waitFor(() => expect(recordChip("Wins")).toBe("1"));
    // A take back after the end doesn't count the same game twice.
    fireEvent.click(screen.getByRole("button", { name: "Take back" }));
    typeMove("Ra8");
    await statusIs("Checkmate. You win.");
    expect(recordChip("Wins")).toBe("1");
    expect(JSON.parse(window.localStorage.getItem(RECORD_KEY)!)).toEqual({
      wins: 1,
      draws: 0,
      losses: 0,
    });
    unmount();
    render(<ChessGame pace={fast} />);
    await waitFor(() => expect(recordChip("Wins")).toBe("1"));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(recordChip("Wins")).toBe("0");
    expect(readRecord()).toEqual({ wins: 0, draws: 0, losses: 0 });
  });

  it("counts a resignation as a loss and a stalemate as a draw", async () => {
    const { container, unmount } = render(<ChessGame pace={fast} />);
    await ready();
    tap(container, "e2", "e4");
    await statusIs("Your move.");
    fireEvent.click(screen.getByRole("button", { name: "Resign" }));
    await waitFor(() => expect(recordChip("Losses")).toBe("1"));
    unmount();
    render(
      <ChessGame pace={fast} initialFen="7k/8/6Q1/8/8/8/8/6K1 w - - 0 1" />
    );
    await ready();
    typeMove("Kf2");
    await statusIs("Stalemate. It's a draw.");
    await waitFor(() => expect(recordChip("Draws")).toBe("1"));
    expect(recordChip("Losses")).toBe("1");
  });

  it("reads a damaged record as zeros", () => {
    window.localStorage.setItem(RECORD_KEY, "{not json");
    expect(readRecord()).toEqual({ wins: 0, draws: 0, losses: 0 });
    window.localStorage.setItem(
      RECORD_KEY,
      JSON.stringify({ wins: -2, draws: "3", losses: 4.7 })
    );
    expect(readRecord()).toEqual({ wins: 0, draws: 0, losses: 4 });
    expect(addResult({ wins: 1, draws: 0, losses: 0 }, "draw")).toEqual({
      wins: 1,
      draws: 1,
      losses: 0,
    });
  });

  it("names pieces for screen readers", async () => {
    render(<ChessGame pace={fast} />);
    await ready();
    expect(
      screen.getByRole("img", { name: "White knight on g1" })
    ).toBeTruthy();
    expect(screen.getByRole("img", { name: "Black queen on d8" })).toBeTruthy();
  });

  it("suggests moves that are legal for the side to move", () => {
    const g = new Chess();
    g.move("e4");
    const examples = exampleMoves(g);
    expect(examples.length).toBe(3);
    examples.forEach((m) => expect(g.moves()).toContain(m));
    expect(examples).not.toContain("e4");
    const mated = new Chess("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1");
    expect(exampleMoves(mated)).toEqual([]);
  });

  it("formats move times the way a chess clock does", () => {
    expect(formatMoveTime(2400)).toBe("2.4s");
    expect(formatMoveTime(0)).toBe("0.1s");
    expect(formatMoveTime(14_200)).toBe("14s");
    expect(formatMoveTime(83_000)).toBe("1:23");
    expect(formatMoveTime(600_000)).toBe("10:00");
  });

  it("says how often Nikzad played the bot's move in that position", () => {
    const g = new Chess();
    g.move("e4");
    const before = new Chess(g.fen());
    const c5 = g.move("c5");
    expect(bookNote(book, before, c5)).toBe(
      "Nikzad played c5 here 2,136 out of " +
        book
          .moves(before)!
          .reduce((n, m) => n + m.times, 0)
          .toLocaleString("en-US") +
        " times."
    );
    const g2 = new Chess(before.fen());
    const a5 = g2.move("a5");
    expect(bookNote(book, before, a5)).toMatch(
      /^Nikzad never played a5 here\. He went c5 2,136 out of [\d,]+ times\.$/
    );
    const odd = new Chess();
    "a4 h5 Ra3 Rh6".split(" ").forEach((m) => odd.move(m));
    const oddBefore = new Chess(odd.fen());
    expect(bookNote(book, oddBefore, odd.move("Rb3"))).toBeNull();
  });

  it("finds where a game leaves Nikzad's positions", () => {
    const g = new Chess();
    g.move("e4");
    g.move("c5");
    let r = readBook(book, g.history({ verbose: true }), "b", true);
    expect(r.newAt).toBeNull();
    expect(r.note).toMatch(/^Nikzad played c5 here/);
    const odd = new Chess();
    "a4 h5 Ra3 Rh6 Rb3 Rb6".split(" ").forEach((m) => odd.move(m));
    r = readBook(book, odd.history({ verbose: true }), "b", true);
    expect(r.newAt).not.toBeNull();
    expect(r.newAt!).toBeLessThanOrEqual(6);
    expect(r.note).toBeNull();
    // A game set up from a custom position has nothing to compare with.
    r = readBook(book, g.history({ verbose: true }), "b", false);
    expect(r).toEqual({ newAt: null, note: null });
  });

  it("shows the time spent on each move and marks a new position once", async () => {
    const { container } = render(<ChessGame pace={fast} />);
    await ready();
    tap(container, "a2", "a4");
    await statusIs("Your move.");
    const moves = () =>
      document.querySelector('[data-name="chess-moves"]')?.textContent ?? "";
    expect(moves()).toMatch(/a4\d+\.\ds/);
    // Keep going with odd moves until the game leaves known positions.
    for (const [from, to] of [
      ["a1", "a3"],
      ["a3", "b3"],
      ["h2", "h4"],
      ["h1", "h3"],
    ]) {
      if (document.querySelector('[data-name="chess-new-position"]')) break;
      if (!pieceOn(container, from)) continue;
      tap(container, from, to);
      await statusIs("Your move.").catch(() => {});
    }
    await waitFor(() =>
      expect(
        document.querySelectorAll('[data-name="chess-new-position"]').length
      ).toBe(1)
    );
  });

  it("remembers when the sound is off", async () => {
    const { unmount } = render(<ChessGame pace={fast} />);
    const button = screen.getByRole("button", { name: "Sound" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    unmount();
    render(<ChessGame pace={fast} />);
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Sound" })
          .getAttribute("aria-pressed")
      ).toBe("false")
    );
  });

  it("waits the time its pace asks for before it moves", async () => {
    const pace = vi.fn(() => 400);
    const { container } = render(<ChessGame pace={pace} />);
    await ready();
    tap(container, "e2", "e4");
    await new Promise((r) => setTimeout(r, 150));
    expect(statusText()).not.toBe("Your move.");
    await statusIs("Your move.");
    expect(pace).toHaveBeenCalled();
  });

  it("keeps the board controls on the board and the game buttons beside it", () => {
    render(<ChessGame pace={fast} />);
    const toolbar = screen.getByRole("toolbar", { name: "Board controls" });
    for (const name of ["Take back", "Flip", "Hints", "Sound", "Resign"])
      expect(toolbar.contains(screen.getByRole("button", { name }))).toBe(true);
    const side = document.querySelector('[data-name="chess-game-buttons"]')!;
    expect(
      side.contains(screen.getByRole("button", { name: "New game" }))
    ).toBe(true);
    expect(
      side.contains(screen.getByRole("button", { name: "Play as black" }))
    ).toBe(true);
  });
});
