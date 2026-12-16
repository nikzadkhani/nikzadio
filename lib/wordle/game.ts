// Daily Wordle duel played over curl: you vs the 2022 WordleAnalysis solver.
// Stateless: the whole game lives in the URL, e.g. /wordle/crane,stair,shake.

import { ANSWERS } from "./answers";
import { BANK } from "./bank";
import { score, solve } from "./solver";

export const MAX_GUESSES = 6;
const DAY_MS = 86_400_000;
// 2026-12-16 UTC is puzzle #1.
const LAUNCH_DAY = Math.floor(Date.UTC(2026, 11, 16) / DAY_MS);

const BANK_SET = new Set(BANK);

export function dayNumber(now: number = Date.now()): number {
  return Math.floor(now / DAY_MS);
}

export function puzzleNumber(day: number): number {
  return day - LAUNCH_DAY + 1;
}

/** Same word for everyone on a given UTC day. 2654435761 is prime, so the
 * answers cycle through the whole list before any repeats. */
export function answerForDay(day: number): string {
  return ANSWERS[(day * 2654435761) % ANSWERS.length];
}

export function isWord(w: string): boolean {
  return BANK_SET.has(w);
}

// ---------- rendering ----------

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const GREEN = "\x1b[32m";
const TILE_BG = ["\x1b[100m", "\x1b[43m", "\x1b[42m"]; // grey, yellow, green
const EMOJI = ["⬜", "🟨", "🟩"];

export type Style = "ansi" | "plain";

function row(word: string, answer: string, style: Style): string {
  const s = score(answer, word);
  if (style === "plain") {
    const letters = word.toUpperCase().split("").join(" ");
    const squares = s
      .split("")
      .map((d) => EMOJI[+d])
      .join("");
    return `  ${letters}   ${squares}`;
  }
  const tiles = word
    .split("")
    .map(
      (c, i) => `${TILE_BG[+s[i]]}\x1b[30m${BOLD} ${c.toUpperCase()} ${RESET}`
    )
    .join(" ");
  return `  ${tiles}`;
}

function c(style: Style, code: string, text: string): string {
  return style === "ansi" ? `${code}${text}${RESET}` : text;
}

export function introText(host: string, day: number, style: Style): string {
  return [
    "",
    `  ${c(style, BOLD, `nikzad.io wordle #${puzzleNumber(day)}`)}  ${c(style, DIM, "a duel against my 2022 Wordle solver")}`,
    "",
    "  Guess today's five-letter word in six tries. The whole game lives in",
    "  the URL, so add each new guess to the end, separated by commas:",
    "",
    `    curl ${host}/wordle/crane`,
    `    curl ${host}/wordle/crane,stair`,
    "",
    "  When you finish, you'll see how my solver did on the same word.",
    `  ${c(style, DIM, "New word every day at 00:00 UTC.")}`,
    "",
  ].join("\n");
}

export type PlayResult = { status: number; body: string };

export function play(
  path: string,
  host: string,
  day: number,
  style: Style
): PlayResult {
  const answer = answerForDay(day);
  const guesses = decodeURIComponent(path)
    .toLowerCase()
    .split(/[,\s]+/)
    .filter(Boolean);

  const head = `\n  ${c(style, BOLD, `nikzad.io wordle #${puzzleNumber(day)}`)}\n\n`;

  if (guesses.length > MAX_GUESSES) {
    return {
      status: 400,
      body: `${head}  That's more than ${MAX_GUESSES} guesses.\n\n`,
    };
  }
  for (const g of guesses) {
    if (!/^[a-z]{5}$/.test(g) || !isWord(g)) {
      return {
        status: 400,
        body: `${head}  "${g.slice(0, 20)}" isn't in the word list. Try another word.\n\n`,
      };
    }
  }

  const lines = [
    head + guesses.map((g) => row(g, answer, style)).join("\n"),
    "",
  ];
  const solvedAt = guesses.indexOf(answer);
  const done = solvedAt >= 0 || guesses.length === MAX_GUESSES;

  if (!done) {
    const left = MAX_GUESSES - guesses.length;
    lines.push(
      `  ${left} ${left === 1 ? "guess" : "guesses"} left. Add your next one:`,
      "",
      `    curl ${host}/wordle/${guesses.join(",")},${c(style, DIM, "<guess>")}`,
      ""
    );
    return { status: 200, body: lines.join("\n") };
  }

  const you = solvedAt >= 0 ? solvedAt + 1 : null;
  const botGuesses = solve(answer, BANK, MAX_GUESSES);
  const bot =
    botGuesses[botGuesses.length - 1] === answer ? botGuesses.length : null;

  lines.push(
    you
      ? `  ${c(style, GREEN, `Solved in ${you}!`)}`
      : `  Out of guesses. The word was ${c(style, BOLD, answer.toUpperCase())}.`,
    "",
    "  My solver's game:",
    "",
    botGuesses.map((g) => row(g, answer, style)).join("\n"),
    ""
  );

  const fmt = (n: number | null) => (n === null ? "X" : String(n));
  let verdict: string;
  if (you === null && bot === null) verdict = "nobody got it";
  else if (bot === null || (you !== null && you < bot)) verdict = "you win";
  else if (you === null || bot < you) verdict = "the bot wins";
  else verdict = "it's a tie";

  lines.push(
    `  ${c(style, BOLD, `you ${fmt(you)}/6 · bot ${fmt(bot)}/6 · ${verdict}`)}`,
    ""
  );
  return { status: 200, body: lines.join("\n") };
}
