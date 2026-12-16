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
import { ChessGame, exampleMoves, outcomeOf } from "./chess-game";

const MODEL_BYTES = readFileSync(
  path.join(__dirname, "../../../public/chess", MODEL.file)
);

function serveModel(ok = true) {
  const f = vi.fn(async () =>
    ok ? new Response(MODEL_BYTES) : new Response("nope", { status: 500 })
  );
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
  await waitFor(() => expect(screen.getByText("On device")).toBeTruthy(), {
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
    serveModel();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lets you move by tapping and then replies", async () => {
    const { container } = render(<ChessGame />);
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
    const { container } = render(<ChessGame />);
    await ready();
    tap(container, "e2", "e5");
    await expectPiece(container, "e2", "wP");
    tap(container, "e7", "e5");
    await expectPiece(container, "e7", "bP");
  });

  it("takes typed moves in several spellings and rejects bad ones", async () => {
    const { container } = render(<ChessGame />);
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
      <ChessGame initialFen="8/P6k/8/8/8/8/6K1/8 w - - 0 1" />
    );
    await ready();
    tap(container, "a7", "a8");
    await expectPiece(container, "a7", "wP");
    fireEvent.click(screen.getByRole("button", { name: "Knight" }));
    await expectPiece(container, "a8", "wN");
  });

  it("can cancel a promotion", async () => {
    const { container } = render(
      <ChessGame initialFen="8/P6k/8/8/8/8/6K1/8 w - - 0 1" />
    );
    await ready();
    tap(container, "a7", "a8");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await expectPiece(container, "a7", "wP");
  });

  it("castles by tapping the king's destination", async () => {
    const { container } = render(
      <ChessGame initialFen="r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1" />
    );
    await ready();
    tap(container, "e1", "g1");
    await expectPiece(container, "g1", "wK");
    await expectPiece(container, "f1", "wR");
  });

  it("captures en passant", async () => {
    const { container } = render(
      <ChessGame initialFen="rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3" />
    );
    await ready();
    tap(container, "e5", "f6");
    await expectPiece(container, "f6", "wP");
    expect(pieceOn(container, "f5")).toBeNull();
  });

  it("knows when you checkmate it", async () => {
    render(<ChessGame initialFen="6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1" />);
    await ready();
    typeMove("Ra8");
    await statusIs("Checkmate. You beat me.");
    expect(
      (screen.getByRole("button", { name: "Resign" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("knows a stalemate is a draw", async () => {
    render(<ChessGame initialFen="7k/8/6Q1/8/8/8/8/6K1 w - - 0 1" />);
    await ready();
    typeMove("Kf2");
    await statusIs("Stalemate. It's a draw.");
  });

  it("knows bare kings are a draw", async () => {
    render(<ChessGame initialFen="7k/8/8/8/8/8/6q1/5K2 w - - 0 1" />);
    await ready();
    typeMove("Kxg2");
    await statusIs("Not enough pieces left to mate. It's a draw.");
  });

  it("knows fifty quiet moves are a draw", async () => {
    render(<ChessGame initialFen="8/8/8/8/8/5k2/8/R3K3 w - - 99 80" />);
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
      <ChessGame initialFen="8/P6k/8/8/8/8/6K1/8 w - - 0 1" />
    );
    await ready();
    tap(container, "a7", "a8");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("doesn't move after you resign mid-think, and makes you wait your turn", async () => {
    const { container } = render(<ChessGame />);
    await ready();
    tap(container, "e2", "e4");
    typeMove("d4");
    expect(screen.getByRole("alert").textContent).toBe("Wait for your turn.");
    fireEvent.click(screen.getByRole("button", { name: "Resign" }));
    await statusIs("You resigned. Good game.");
    await new Promise((r) => setTimeout(r, 1200));
    expect(container.querySelector("ol li")!.textContent).toBe("1.e4");
  });

  it("takes back your move and its reply", async () => {
    const { container } = render(<ChessGame />);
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
    const { container } = render(<ChessGame />);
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
    const { container } = render(<ChessGame />);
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
    render(<ChessGame />);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "My picks" }));
    await waitFor(() =>
      expect(
        screen
          .getByText("What I'd play here")
          .parentElement!.querySelectorAll("li").length
      ).toBe(3)
    );
  });

  it("shows download progress with real numbers while the model loads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {}))
    );
    render(<ChessGame />);
    expect(
      screen.getByText("Downloading my brain, 0.0 of 1.2 MB")
    ).toBeTruthy();
    await statusIs("Your move."); // you can move first while it loads
  });

  it("explains a failed model download and recovers on retry", async () => {
    const f = serveModel(false);
    render(<ChessGame />);
    await statusIs("I couldn't load my brain.");
    serveModel(true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await ready();
    expect(f).toHaveBeenCalled();
  });

  it("names pieces for screen readers", async () => {
    render(<ChessGame />);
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
});
