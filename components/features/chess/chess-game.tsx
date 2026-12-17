"use client";

import { Chess, type Move, type Square } from "chess.js";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Chessboard,
  defaultPieces,
  type PieceDropHandlerArgs,
  type SquareHandlerArgs,
} from "react-chessboard";
import { DockButton, Stage, StatChip, motion } from "@/features/playground";
import {
  BOT_TEMPERATURE,
  choicesFromLogits,
  gamePlanes,
  pickMove,
  type MoveChoice,
} from "@/lib/chess/bot";
import { moveUci, type Book } from "@/lib/chess/book";
import { playSound, unlockSound } from "@/lib/chess/sounds";
import { useBook } from "@/lib/chess/use-book";
import { useMaia } from "@/lib/chess/use-maia";
import { cn } from "@/utils/cn";

type Color = "w" | "b";
type Outcome = { text: string; result: "win" | "loss" | "draw" };

const PIECE_NAMES: Record<string, string> = {
  P: "pawn",
  N: "knight",
  B: "bishop",
  R: "rook",
  Q: "queen",
  K: "king",
};

// The default pieces, named for screen readers ("White knight on g1"),
// since the board's piece buttons otherwise have no accessible name.
const NAMED_PIECES: typeof defaultPieces = {};
Object.keys(defaultPieces).forEach((key) => {
  const render = defaultPieces[key];
  const color = key[0] === "w" ? "White" : "Black";
  NAMED_PIECES[key] = (props) => (
    <div
      role="img"
      aria-label={`${color} ${PIECE_NAMES[key[1]]}${props?.square ? ` on ${props.square}` : ""}`}
      style={{ width: "100%", height: "100%" }}
    >
      {render(props)}
    </div>
  );
});

/** A few legal moves to suggest after a typo, mixing pieces and pawns. */
export function exampleMoves(game: Chess): string[] {
  const legal = game.moves();
  const pieces = legal.filter((m) => /^[NBRQK]/.test(m));
  const pawns = legal.filter((m) => /^[a-h]/.test(m));
  const castles = legal.filter((m) => m.startsWith("O-O"));
  return [...pawns.slice(0, 1), ...pieces.slice(0, 1), ...castles.slice(0, 1)]
    .concat(legal)
    .filter((m, i, all) => all.indexOf(m) === i)
    .slice(0, 3);
}

function orList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

export type GameRecord = { wins: number; draws: number; losses: number };
export const RECORD_KEY = "nikzad-chess-record";
const EMPTY_RECORD: GameRecord = { wins: 0, draws: 0, losses: 0 };

/** The visitor's record against the bot, kept in this browser. Zeros if none or unreadable. */
export function readRecord(): GameRecord {
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return EMPTY_RECORD;
    const r = JSON.parse(raw) as Partial<GameRecord>;
    const n = (v: unknown) =>
      typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
    return { wins: n(r.wins), draws: n(r.draws), losses: n(r.losses) };
  } catch {
    return EMPTY_RECORD;
  }
}

function saveRecord(r: GameRecord) {
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(r));
  } catch {
    // Private mode or storage off: the count still works until reload.
  }
}

export function addResult(
  r: GameRecord,
  result: Outcome["result"]
): GameRecord {
  return {
    wins: r.wins + (result === "win" ? 1 : 0),
    draws: r.draws + (result === "draw" ? 1 : 0),
    losses: r.losses + (result === "loss" ? 1 : 0),
  };
}

/** How long the bot takes over a move: a second or two, like a person glancing at the board. */
const humanPace = () => 900 + Math.random() * 900;
const SOUND_KEY = "nikzad-chess-sound";
const START_FEN = new Chess().fen();

/** "2.4s" under ten seconds, "14s" under a minute, then "1:05". */
export function formatMoveTime(ms: number): string {
  const s = ms / 1000;
  if (s < 10) return `${Math.max(0.1, s).toFixed(1)}s`;
  if (s < 60) return `${Math.round(s)}s`;
  const whole = Math.round(s);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

const count = (n: number) => n.toLocaleString("en-US");
const timesWord = (n: number) =>
  n === 1 ? "once" : n === 2 ? "twice" : `${count(n)} times`;

/**
 * What Nikzad did in the position the bot just moved from: how often he played the same
 * move, or what he played instead. Null when he had the position in fewer than two games.
 */
export function bookNote(
  book: Book,
  before: Chess,
  played: Pick<Move, "from" | "to" | "promotion" | "san">
): string | null {
  const counts = book.moves(before);
  if (!counts) return null;
  const total = counts.reduce((sum, c) => sum + c.times, 0);
  const hit = counts.find((c) => c.uci === moveUci(played));
  if (hit) {
    return hit.times === total
      ? `Nikzad played ${played.san} here every time, ${timesWord(total)}.`
      : `Nikzad played ${played.san} here ${count(hit.times)} out of ${count(total)} times.`;
  }
  const top = counts[0];
  let topSan = top.uci;
  try {
    topSan = new Chess(before.fen()).move({
      from: top.uci.slice(0, 2),
      to: top.uci.slice(2, 4),
      promotion: top.uci[4],
    }).san;
  } catch {
    // keep the coordinates
  }
  return `Nikzad never played ${played.san} here. He went ${topSan} ${count(top.times)} out of ${count(total)} times.`;
}

/**
 * Replays the game against the book. Returns the ply where the game first reached a position
 * Nikzad never had (counting from 1), and a note on the bot's latest move.
 */
export function readBook(
  book: Book | null,
  moves: Move[],
  botColor: Color,
  fromStart: boolean
): { newAt: number | null; note: string | null } {
  if (!book || !fromStart) return { newAt: null, note: null };
  const g = new Chess();
  let newAt: number | null = null;
  let note: string | null = null;
  moves.forEach((m, i) => {
    const before =
      newAt === null && m.color === botColor ? new Chess(g.fen()) : null;
    g.move(m.san);
    if (m.color === botColor) note = before ? bookNote(book, before, m) : null;
    if (newAt === null && i + 1 <= book.maxPly && !book.seen(g)) newAt = i + 1;
  });
  return { newAt, note };
}
const PROMOTIONS = [
  { p: "q", name: "Queen" },
  { p: "r", name: "Rook" },
  { p: "b", name: "Bishop" },
  { p: "n", name: "Knight" },
] as const;

const LIGHT = "#e7e5e4"; // stone-200
const DARK = "#a8a29e"; // stone-400
const TEAL = "rgba(15, 118, 110, 0.38)"; // teal-700
const TEAL_SOFT = "rgba(15, 118, 110, 0.22)";

export function outcomeOf(game: Chess, player: Color): Outcome | null {
  if (game.isCheckmate()) {
    const loser = game.turn();
    return loser === player
      ? { text: "Checkmate. The bot wins this one.", result: "loss" }
      : { text: "Checkmate. You win.", result: "win" };
  }
  if (game.isStalemate())
    return { text: "Stalemate. It's a draw.", result: "draw" };
  if (game.isThreefoldRepetition())
    return { text: "Same position three times. It's a draw.", result: "draw" };
  if (game.isInsufficientMaterial())
    return {
      text: "Not enough pieces left to mate. It's a draw.",
      result: "draw",
    };
  if (game.isDraw())
    return {
      text: "Fifty moves without a capture or pawn move. It's a draw.",
      result: "draw",
    };
  return null;
}

/** Play a typed move: SAN (e4, Nf3, O-O, 0-0, nf3) or coordinates (e2e4, e7e8q). Null if illegal. */
export function parseTypedMove(game: Chess, raw: string): Move | null {
  const text = raw.trim().replace(/0-0-0/g, "O-O-O").replace(/0-0/g, "O-O");
  const coord = /^([a-h][1-8])-?([a-h][1-8])=?([qrbn])?$/i.exec(text);
  const attempts: (
    | string
    | { from: string; to: string; promotion?: string }
  )[] = coord
    ? [
        {
          from: coord[1].toLowerCase(),
          to: coord[2].toLowerCase(),
          promotion: (coord[3] ?? "q").toLowerCase(),
        },
      ]
    : [text, text.charAt(0).toUpperCase() + text.slice(1)];
  for (const a of attempts) {
    try {
      return game.move(a);
    } catch {
      // try the next reading
    }
  }
  return null;
}

/** True when the visitor asks for reduced motion. False on the server and first paint. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

function kingSquare(game: Chess, color: Color): Square | null {
  for (const row of game.board())
    for (const sq of row)
      if (sq && sq.type === "k" && sq.color === color) return sq.square;
  return null;
}

export function ChessGame({
  initialFen,
  pace = humanPace,
}: {
  initialFen?: string;
  /** Milliseconds the bot takes per move. */
  pace?: () => number;
} = {}) {
  const { status: modelStatus, evaluate, retry, loaded, total } = useMaia();
  const book = useBook();
  const reducedMotion = useReducedMotion();
  const gameRef = useRef(new Chess(initialFen));
  const [fen, setFen] = useState(gameRef.current.fen()); // re-render trigger; the game lives in the ref
  const [player, setPlayer] = useState<Color>("w");
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [resigned, setResigned] = useState(false);
  const [showPicks, setShowPicks] = useState(false);
  const [picks, setPicks] = useState<MoveChoice[]>([]);
  const [announce, setAnnounce] = useState("");
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");
  const [botFailed, setBotFailed] = useState(false);
  const gameId = useRef(0); // bumps on new game / take back so stale bot replies are dropped
  const [record, setRecord] = useState<GameRecord>(EMPTY_RECORD);
  const round = useRef(0); // bumps on new game only; each round counts toward the record once
  const counted = useRef(-1);
  const [moveTimes, setMoveTimes] = useState<number[]>([]);
  const turnStart = useRef(0);
  const [sound, setSound] = useState(true);

  const game = gameRef.current;
  const outcome = useMemo(
    () => (resigned ? null : outcomeOf(game, player)),
    [fen, resigned, player]
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const over = resigned || outcome !== null;
  const myTurn = !over && game.turn() === player;
  const history = useMemo(() => game.history({ verbose: true }), [fen]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastMove = history[history.length - 1];
  const botColor: Color = player === "w" ? "b" : "w";
  const fromStart = !initialFen || initialFen === START_FEN;
  const { newAt, note } = useMemo(
    () => readBook(book, history, botColor, fromStart),
    [book, history, botColor, fromStart]
  );

  // Load the record after mount, so the server render and first paint match.
  useEffect(() => setRecord(readRecord()), []);

  // Count a finished game once. A take back after the end doesn't count it again.
  useEffect(() => {
    const result = resigned ? "loss" : outcome?.result;
    if (!result || counted.current === round.current) return;
    counted.current = round.current;
    // Read storage fresh so a second open tab doesn't overwrite this one's count.
    const next = addResult(readRecord(), result);
    saveRecord(next);
    setRecord(next);
  }, [outcome, resigned]);

  // Sound preference, kept in this browser.
  useEffect(() => {
    try {
      setSound(window.localStorage.getItem(SOUND_KEY) !== "off");
    } catch {
      // storage off: keep the default
    }
  }, []);
  const toggleSound = useCallback(() => {
    setSound((on) => {
      try {
        window.localStorage.setItem(SOUND_KEY, on ? "off" : "on");
      } catch {
        // storage off
      }
      if (!on) unlockSound();
      return !on;
    });
  }, []);

  // A sound for each new move, and one when the game ends.
  const heard = useRef(history.length);
  useEffect(() => {
    const grew = history.length > heard.current;
    heard.current = history.length;
    if (!grew || !sound || !lastMove) return;
    if (outcome) playSound("end");
    else if (lastMove.san.includes("+")) playSound("check");
    else if (lastMove.captured) playSound("capture");
    else playSound("move");
  }, [history, sound, lastMove, outcome]);

  // Time spent on each move: the clock restarts whenever a move is made or undone.
  const stampMove = useCallback(() => {
    const now = performance.now();
    const spent = now - turnStart.current;
    turnStart.current = now;
    const ply = gameRef.current.history().length;
    setMoveTimes((t) => [...t.slice(0, ply - 1), spent]);
  }, []);
  useEffect(() => {
    turnStart.current = performance.now();
  }, []);

  // Say once when the game reaches a position Nikzad never had.
  const announcedNew = useRef<number | null>(null);
  useEffect(() => {
    if (newAt !== null && announcedNew.current === null) {
      announcedNew.current = newAt;
      setAnnounce("This position never came up in Nikzad's games.");
    }
    if (newAt === null) announcedNew.current = null;
  }, [newAt]);

  const resetRecord = useCallback(() => {
    saveRecord(EMPTY_RECORD);
    setRecord(EMPTY_RECORD);
  }, []);

  const sync = useCallback(() => {
    setFen(gameRef.current.fen());
    setSelected(null);
  }, []);

  // The bot's turn: ask the net, then play a move sampled from its picks.
  useEffect(() => {
    if (
      over ||
      game.turn() === player ||
      modelStatus !== "ready" ||
      thinking ||
      botFailed
    )
      return;
    const id = gameId.current;
    setThinking(true);
    const started = performance.now();
    evaluate(gamePlanes(game), 220)
      .then(async (logits) => {
        const wait = pace() - (performance.now() - started);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (id !== gameId.current) return;
        const move = pickMove(
          choicesFromLogits(logits, gameRef.current, BOT_TEMPERATURE)
        );
        const played = gameRef.current.move(move.san);
        setAnnounce(`The bot played ${played.san}.`);
        stampMove();
        sync();
      })
      .catch(() => {
        // Shouldn't happen once the model is ready. Stop rather than retry in a loop.
        if (id === gameId.current) setBotFailed(true);
      })
      .finally(() => {
        if (id === gameId.current) setThinking(false);
      });
  }, [
    fen,
    player,
    modelStatus,
    over,
    thinking,
    botFailed,
    evaluate,
    game,
    sync,
    pace,
    stampMove,
  ]);

  // Hints: the net's top picks for your side, on your turn.
  useEffect(() => {
    if (!showPicks || !myTurn || modelStatus !== "ready") {
      setPicks([]);
      return;
    }
    let live = true;
    evaluate(gamePlanes(game), 250)
      .then(
        (logits) =>
          live &&
          setPicks(choicesFromLogits(logits, gameRef.current, 1).slice(0, 3))
      )
      .catch(() => live && setPicks([]));
    return () => {
      live = false;
    };
  }, [fen, showPicks, myTurn, modelStatus, evaluate, game]);

  const tryMove = useCallback(
    (from: Square, to: Square, promo?: string): boolean => {
      if (!myTurn || thinking) return false;
      const legal = gameRef.current
        .moves({ square: from, verbose: true })
        .filter((m) => m.to === to);
      if (legal.length === 0) return false;
      if (!promo && legal.some((m) => m.promotion)) {
        setPromotion({ from, to });
        return false;
      }
      try {
        const m = gameRef.current.move({ from, to, promotion: promo });
        setAnnounce(`You played ${m.san}.`);
      } catch {
        return false;
      }
      unlockSound();
      stampMove();
      setPromotion(null);
      sync();
      return true;
    },
    [myTurn, thinking, sync, stampMove]
  );

  const targets = useMemo(
    () =>
      selected
        ? game.moves({ square: selected, verbose: true }).map((m: Move) => m.to)
        : [],
    [selected, fen] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const onSquareClick = useCallback(
    ({ square, piece }: SquareHandlerArgs) => {
      const sq = square as Square;
      if (promotion) return;
      if (selected && targets.includes(sq)) {
        tryMove(selected, sq);
        return;
      }
      const own = piece && piece.pieceType[0] === player && myTurn;
      setSelected(own && sq !== selected ? sq : null);
    },
    [selected, targets, tryMove, player, myTurn, promotion]
  );

  const onPieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
      if (!targetSquare || sourceSquare === targetSquare) return false;
      return tryMove(sourceSquare as Square, targetSquare as Square);
    },
    [tryMove]
  );

  const newGame = useCallback(
    (as: Color = player) => {
      gameId.current++;
      round.current++;
      gameRef.current = new Chess();
      turnStart.current = performance.now();
      setMoveTimes([]);
      heard.current = 0;
      setPlayer(as);
      setOrientation(as === "w" ? "white" : "black");
      setResigned(false);
      setPromotion(null);
      setThinking(false);
      setBotFailed(false);
      setTyped("");
      setTypedError("");
      setAnnounce(
        as === "w"
          ? "New game. You have white."
          : "New game. You have black, so the bot moves first."
      );
      sync();
    },
    [player, sync]
  );

  const takeBack = useCallback(() => {
    gameId.current++;
    const g = gameRef.current;
    // Undo the bot's reply (if any) and your last move, so it's your turn again.
    if (g.history().length && g.turn() === player) g.undo();
    if (g.history().length && g.turn() !== player) g.undo();
    turnStart.current = performance.now();
    setMoveTimes((t) => t.slice(0, g.history().length));
    heard.current = g.history().length;
    setThinking(false);
    setBotFailed(false);
    setResigned(false);
    setPromotion(null);
    setAnnounce("Took back your last move.");
    sync();
  }, [player, sync]);

  const resign = useCallback(() => {
    gameId.current++; // drop a reply that's still on its way
    setThinking(false);
    setPromotion(null);
    setSelected(null);
    setResigned(true);
  }, []);

  const onTyped = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const text = typed.trim();
      if (!text) return;
      if (!myTurn || thinking) {
        setTypedError("Wait for your turn.");
        return;
      }
      const m = parseTypedMove(gameRef.current, text);
      if (m) {
        unlockSound();
        stampMove();
        setAnnounce(`You played ${m.san}.`);
        setTyped("");
        setTypedError("");
        setPromotion(null);
        sync();
      } else {
        const examples = exampleMoves(gameRef.current);
        setTypedError(
          `"${text}" isn't a legal move here.` +
            (examples.length ? ` Try something like ${orList(examples)}.` : "")
        );
      }
    },
    [typed, myTurn, thinking, sync, stampMove]
  );

  // Square highlights: last move, check, selection and legal targets.
  const squareStyles = useMemo(() => {
    const s: Record<string, CSSProperties> = {};
    if (lastMove) {
      s[lastMove.from] = { background: TEAL_SOFT };
      s[lastMove.to] = { background: TEAL_SOFT };
    }
    if (game.inCheck()) {
      const k = kingSquare(game, game.turn());
      if (k)
        s[k] = {
          background:
            "radial-gradient(circle, rgba(220,38,38,0.75) 0%, rgba(220,38,38,0.25) 60%, transparent 75%)",
        };
    }
    if (selected) s[selected] = { ...s[selected], background: TEAL };
    for (const t of targets) {
      const capture = game.get(t as Square);
      s[t] = {
        ...s[t],
        backgroundImage: capture
          ? "radial-gradient(circle, transparent 58%, rgba(15,118,110,0.55) 60%)"
          : "radial-gradient(circle, rgba(15,118,110,0.55) 18%, transparent 20%)",
      };
    }
    return s;
  }, [fen, selected, targets, lastMove]); // eslint-disable-line react-hooks/exhaustive-deps

  const arrows = useMemo(
    () =>
      showPicks && picks[0]
        ? [
            {
              startSquare: picks[0].move.from,
              endSquare: picks[0].move.to,
              color: "rgba(15,118,110,0.75)",
            },
          ]
        : [],
    [showPicks, picks]
  );

  const status = over
    ? resigned
      ? "You resigned. Good game."
      : outcome!.text
    : modelStatus === "error"
      ? "The bot couldn't load."
      : botFailed
        ? "The bot hit an error. Try a new game."
        : thinking || (!myTurn && modelStatus === "loading")
          ? modelStatus === "loading"
            ? "Getting ready…"
            : "Thinking…"
          : game.inCheck()
            ? "Check. Your move."
            : "Your move.";

  type Cell = { san: string; time?: number } | undefined;
  const cell = (i: number): Cell =>
    history[i] && { san: history[i].san, time: moveTimes[i] };
  const movePairs: [Cell, Cell][] = [];
  for (let i = 0; i < history.length; i += 2)
    movePairs.push([cell(i), cell(i + 1)]);
  // The move list row after which the game left Nikzad's positions.
  const newRow = newAt === null ? -1 : Math.floor((newAt - 1) / 2);

  return (
    <div>
      <Stage label="Chess board">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="relative mx-auto w-full max-w-[min(36rem,max(18rem,calc(100svh-12rem)))]">
            <div className="overflow-hidden rounded-lg">
              <Chessboard
                options={{
                  id: "play-nikzad",
                  position: fen,
                  boardOrientation: orientation,
                  onPieceDrop,
                  onSquareClick,
                  canDragPiece: ({ piece }) =>
                    myTurn &&
                    !thinking &&
                    !promotion &&
                    piece.pieceType[0] === player,
                  squareStyles,
                  arrows,
                  allowDrawingArrows: false,
                  lightSquareStyle: { backgroundColor: LIGHT },
                  darkSquareStyle: { backgroundColor: DARK },
                  lightSquareNotationStyle: { color: "#78716c" },
                  darkSquareNotationStyle: { color: "#f5f5f4" },
                  dropSquareStyle: {
                    boxShadow: "inset 0 0 0 3px rgba(15,118,110,0.8)",
                  },
                  pieces: NAMED_PIECES,
                  animationDurationInMs: reducedMotion ? 0 : 150,
                  boardStyle: { touchAction: "none" },
                }}
              />
            </div>
            {promotion && (
              <div
                role="dialog"
                aria-label="Promote your pawn"
                onKeyDown={(e) => e.key === "Escape" && setPromotion(null)}
                className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-stone-900/50"
              >
                <div className="rounded-lg border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-900">
                  <p className="mb-2 px-1 text-sm font-medium text-stone-900 dark:text-stone-50">
                    Promote to
                  </p>
                  <div className="flex gap-2">
                    {PROMOTIONS.map(({ p, name }) => (
                      <button
                        key={p}
                        type="button"
                        autoFocus={p === "q"}
                        aria-label={name}
                        onClick={() => tryMove(promotion.from, promotion.to, p)}
                        className={cn(
                          motion,
                          "flex size-14 items-center justify-center rounded-lg border border-stone-200 bg-stone-100 p-1 hover:border-stone-900 dark:border-stone-700 dark:bg-stone-300 dark:hover:border-stone-50"
                        )}
                      >
                        <span aria-hidden className="block size-full">
                          {defaultPieces[`${player}${p.toUpperCase()}`]()}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPromotion(null)}
                    className={cn(
                      motion,
                      "mt-2 w-full rounded-lg py-1.5 text-sm text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
                    )}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            <div
              role="toolbar"
              aria-label="Board controls"
              data-name="chess-toolbar"
              className="mt-2 flex items-center justify-between gap-1"
            >
              <div className="flex items-center gap-1">
                <ToolButton
                  label="Take back"
                  icon={<UndoIcon />}
                  onClick={takeBack}
                  disabled={
                    (player === "w"
                      ? Math.ceil(history.length / 2)
                      : Math.floor(history.length / 2)) === 0
                  }
                />
                <ToolButton
                  label="Flip"
                  icon={<FlipIcon />}
                  onClick={() =>
                    setOrientation((o) => (o === "white" ? "black" : "white"))
                  }
                />
                <ToolButton
                  label="Hints"
                  icon={<HintIcon />}
                  pressed={showPicks}
                  onClick={() => setShowPicks((v) => !v)}
                />
                <ToolButton
                  label="Sound"
                  icon={sound ? <SoundIcon /> : <MuteIcon />}
                  pressed={sound}
                  onClick={toggleSound}
                />
              </div>
              <ToolButton
                label="Resign"
                icon={<FlagIcon />}
                onClick={resign}
                disabled={over || history.length === 0}
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4 pb-6 lg:pb-8">
            <div>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                {over
                  ? "Game over"
                  : `You're ${player === "w" ? "white" : "black"}`}
              </p>
              <p
                data-name="chess-status"
                className={cn(
                  "mt-1 text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-50",
                  outcome?.result === "win" &&
                    "text-teal-700 dark:text-teal-400"
                )}
              >
                {status}
              </p>
              {note && !over && (
                <p
                  data-name="chess-note"
                  className="mt-1.5 text-sm text-stone-600 dark:text-stone-300"
                >
                  {note}
                </p>
              )}
              {modelStatus === "error" && (
                <button
                  type="button"
                  onClick={retry}
                  className={cn(
                    motion,
                    "mt-2 rounded-full bg-teal-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-teal-600"
                  )}
                >
                  Try again
                </button>
              )}
              {modelStatus === "loading" && (
                <div className="mt-2 space-y-1">
                  <div className="h-0.5 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
                    <div
                      className="h-full bg-stone-900 dark:bg-stone-100"
                      style={{
                        width: `${Math.min(100, (loaded / total) * 100)}%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
                    Downloading the bot, {(loaded / 1e6).toFixed(1)} of{" "}
                    {(total / 1e6).toFixed(1)} MB
                  </p>
                </div>
              )}
            </div>

            <div
              data-name="chess-game-buttons"
              className="flex flex-wrap gap-2"
            >
              <DockButton variant="primary" onClick={() => newGame()}>
                New game
              </DockButton>
              <DockButton onClick={() => newGame(player === "w" ? "b" : "w")}>
                Play as {player === "w" ? "black" : "white"}
              </DockButton>
            </div>

            <div className="border-t border-stone-200 pt-3 dark:border-stone-800">
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-stone-900 dark:text-stone-50">
                  Your record
                </p>
                {record.wins + record.draws + record.losses > 0 && (
                  <button
                    type="button"
                    onClick={resetRecord}
                    className={cn(
                      motion,
                      "text-xs text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
                    )}
                  >
                    Reset
                  </button>
                )}
              </div>
              <div
                data-name="chess-record"
                className="flex flex-wrap gap-x-5 gap-y-1"
              >
                <StatChip
                  label="Wins"
                  value={record.wins}
                  tone={record.wins > 0 ? "good" : "neutral"}
                />
                <StatChip label="Draws" value={record.draws} />
                <StatChip label="Losses" value={record.losses} />
              </div>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <StatChip label="Moves" value={Math.ceil(history.length / 2)} />
              <StatChip
                label="Bot"
                value={
                  modelStatus === "ready"
                    ? "Ready"
                    : modelStatus === "error"
                      ? "Offline"
                      : "Waking up"
                }
                tone={modelStatus === "ready" ? "good" : "neutral"}
              />
            </div>

            {showPicks && (
              <div className="border-t border-stone-200 pt-3 dark:border-stone-800">
                <p className="mb-2 text-sm font-semibold text-stone-900 dark:text-stone-50">
                  What Nikzad would play
                </p>
                {myTurn && picks.length > 0 ? (
                  <ul className="space-y-1.5">
                    {picks.map((c) => (
                      <li
                        key={c.move.san}
                        className="flex items-center gap-2 text-sm"
                      >
                        <span className="w-14 font-mono text-stone-900 dark:text-stone-100">
                          {c.move.san}
                        </span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
                          <span
                            className="block h-full rounded-full bg-teal-700"
                            style={{ width: `${Math.max(2, c.prob * 100)}%` }}
                          />
                        </span>
                        <span className="w-10 text-right font-mono text-xs text-stone-500 tabular-nums dark:text-stone-400">
                          {Math.round(c.prob * 100)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-stone-500 dark:text-stone-400">
                    Shows on your turn.
                  </p>
                )}
              </div>
            )}

            <div className="min-h-0 flex-1">
              <p className="mb-1.5 text-sm text-stone-500 dark:text-stone-400">
                Moves
              </p>
              {movePairs.length === 0 ? (
                <p className="text-sm text-stone-500 dark:text-stone-400">
                  {player === "w"
                    ? "Drag a piece or tap it, then tap where it goes."
                    : "The bot has white, so it moves first."}
                </p>
              ) : (
                <ol
                  data-name="chess-moves"
                  className="max-h-40 overflow-y-auto font-mono text-sm text-stone-700 lg:max-h-64 dark:text-stone-300"
                >
                  {movePairs.map(([w, b], i) => (
                    <li key={i} className="py-0.5">
                      <div className="grid grid-cols-[2rem_1fr_1fr] gap-1">
                        <span className="text-stone-400 dark:text-stone-500">
                          {i + 1}.
                        </span>
                        <MoveCell move={w} />
                        <MoveCell move={b} />
                      </div>
                      {i === newRow && (
                        <p
                          data-name="chess-new-position"
                          className="mt-1 mb-0.5 border-l-2 border-teal-700 pl-2 font-sans text-xs text-teal-700 dark:border-teal-400 dark:text-teal-400"
                        >
                          New position: it never came up in Nikzad&apos;s games.
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <form onSubmit={onTyped} className="space-y-1">
              <label
                htmlFor="typed-move"
                className="text-sm text-stone-500 dark:text-stone-400"
              >
                Or type a move
              </label>
              <div className="flex gap-2">
                <input
                  id="typed-move"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={player === "w" ? "e4, Nf3, O-O" : "e5, Nf6, O-O"}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-describedby={typedError ? "typed-move-error" : undefined}
                  disabled={over}
                  className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-mono text-base text-stone-900 placeholder:text-stone-400 focus:border-teal-700 focus:outline-none sm:text-sm dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
                <button
                  type="submit"
                  disabled={over || !typed.trim()}
                  className={cn(
                    motion,
                    "rounded-full bg-stone-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-40 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300"
                  )}
                >
                  Play
                </button>
              </div>
              {typedError && (
                <p
                  id="typed-move-error"
                  role="alert"
                  className="text-sm text-red-700 dark:text-red-400"
                >
                  {typedError}
                </p>
              )}
            </form>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {announce} {status}
        </p>
      </Stage>
    </div>
  );
}

function MoveCell({ move }: { move?: { san: string; time?: number } }) {
  if (!move) return <span />;
  return (
    <span className="flex items-baseline justify-between gap-1 pr-2">
      <span>{move.san}</span>
      {move.time !== undefined && (
        <span className="text-xs text-stone-400 tabular-nums dark:text-stone-500">
          {formatMoveTime(move.time)}
        </span>
      )}
    </span>
  );
}

/** A small icon button for the toolbar under the board. The label shows from sm up. */
function ToolButton({
  label,
  icon,
  pressed,
  onClick,
  disabled,
}: {
  label: string;
  icon: ReactNode;
  pressed?: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        motion,
        "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:outline-stone-100",
        pressed
          ? "bg-stone-200 text-stone-900 dark:bg-stone-700 dark:text-stone-50"
          : "text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-50"
      )}
    >
      <span aria-hidden className="size-4">
        {icon}
      </span>
      <span aria-hidden className="hidden sm:inline">
        {label}
      </span>
    </button>
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      {children}
    </svg>
  );
}

const UndoIcon = () => (
  <Icon>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </Icon>
);
const FlipIcon = () => (
  <Icon>
    <path d="M7 4v16" />
    <path d="m3 8 4-4 4 4" />
    <path d="M17 20V4" />
    <path d="m21 16-4 4-4-4" />
  </Icon>
);
const HintIcon = () => (
  <Icon>
    <path d="M9 18h6" />
    <path d="M10 22h4" />
    <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z" />
  </Icon>
);
const SoundIcon = () => (
  <Icon>
    <path d="M11 5 6 9H2v6h4l5 4V5z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M19 5a10 10 0 0 1 0 14" />
  </Icon>
);
const MuteIcon = () => (
  <Icon>
    <path d="M11 5 6 9H2v6h4l5 4V5z" />
    <path d="m22 9-6 6" />
    <path d="m16 9 6 6" />
  </Icon>
);
const FlagIcon = () => (
  <Icon>
    <path d="M4 22V4" />
    <path d="M4 4c5-3 9 3 16 0v10c-7 3-11-3-16 0" />
  </Icon>
);
