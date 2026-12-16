"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dock,
  DockButton,
  DockDivider,
  InfoCard,
  Stage,
} from "@/features/playground";
import { BG, parseAnsi, type Segment } from "./ansi";
import { parseCommand, routeFor, wordleGuesses } from "./commands";

type Entry = { id: number; command?: string; output: Segment[] };

const MAX_ENTRIES = 40;
const MAX_GUESSES = 6;

// Wordle tiles are coloured backgrounds, which a screen reader can't see.
// These words are read out after each tile instead.
const TILE_MEANING: Record<string, string> = {
  [BG[42]]: "right spot",
  [BG[43]]: "in the word",
  [BG[100]]: "not in the word",
};

const HELP = [
  "",
  "  curl nikzad.io                 the site as text",
  "  curl nikzad.io/wordle          today's Wordle duel",
  "  crane                          a bare word is your next guess",
  "  clear                          wipe the screen",
  "",
].join("\n");

export function WebTerminal() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const history = useRef<string[]>([]);
  const historyAt = useRef(-1);
  const nextId = useRef(0);
  const screenRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  const print = useCallback((output: Segment[], command?: string) => {
    setEntries((e) =>
      [...e, { id: nextId.current++, command, output }].slice(-MAX_ENTRIES)
    );
  }, []);

  const fetchPath = useCallback(
    async (path: string, command: string) => {
      const url = new URL(routeFor(path), window.location.origin);
      if (url.origin !== window.location.origin) {
        print(
          [{ text: "\n  curl: that address isn't on this site.\n" }],
          command
        );
        return;
      }
      setBusy(true);
      try {
        const res = await fetch(url, { headers: { accept: "text/plain" } });
        const type = res.headers.get("content-type") ?? "";
        if (!type.startsWith("text/plain")) {
          print(
            [
              {
                text: `\n  ${res.status === 404 ? "404, nothing here." : "That page is made for a browser, not a terminal."}\n`,
                dim: true,
              },
            ],
            command
          );
          return;
        }
        const body = await res.text();
        print(parseAnsi(body), command);

        const played = wordleGuesses(path);
        if (played !== null) {
          const finished =
            res.ok &&
            (played.length >= MAX_GUESSES ||
              /Solved in|Out of guesses/.test(body));
          if (finished || played.length === 0) setGuesses([]);
          else if (res.ok) setGuesses(played);
          // A 400 (not a word) keeps the guesses from before it.
        }
      } catch {
        print(
          [
            {
              text: "\n  curl: couldn't reach the site. Check your connection.\n",
            },
          ],
          command
        );
      } finally {
        setBusy(false);
      }
    },
    [print]
  );

  const run = useCallback(
    async (raw: string) => {
      const line = raw.trim();
      if (line) {
        history.current = [...history.current, line].slice(-50);
      }
      historyAt.current = -1;
      const cmd = parseCommand(line);
      switch (cmd.kind) {
        case "empty":
          return;
        case "help":
          print([{ text: HELP }], line);
          return;
        case "clear":
          setEntries([]);
          return;
        case "error":
          print([{ text: `\n  ${cmd.message}\n` }], line);
          return;
        case "fetch":
          await fetchPath(cmd.path, line);
          return;
        case "guess": {
          const next = [...guesses, cmd.word];
          await fetchPath(`/wordle/${next.join(",")}`, line);
          return;
        }
      }
    },
    [fetchPath, guesses, print]
  );

  // Show the site as text straight away, so the page isn't an empty box.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetchPath("/", "curl nikzad.io");
  }, [fetchPath]);

  // Keep the newest output in view.
  useEffect(() => {
    const el = screenRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const line = input;
    setInput("");
    run(line);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const h = history.current;
    if (e.key === "ArrowUp" && h.length) {
      e.preventDefault();
      historyAt.current =
        historyAt.current === -1
          ? h.length - 1
          : Math.max(0, historyAt.current - 1);
      setInput(h[historyAt.current]);
    } else if (e.key === "ArrowDown" && historyAt.current !== -1) {
      e.preventDefault();
      historyAt.current += 1;
      if (historyAt.current >= h.length) {
        historyAt.current = -1;
        setInput("");
      } else {
        setInput(h[historyAt.current]);
      }
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      setEntries([]);
    }
  }

  async function copyForTerminal() {
    const cmd =
      guesses.length > 0
        ? `curl -L nikzad.io/wordle/${guesses.join(",")}`
        : "curl -L nikzad.io/wordle";
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setInput(cmd);
      inputRef.current?.focus();
    }
  }

  const placeholder =
    guesses.length > 0
      ? `guess ${guesses.length + 1} of ${MAX_GUESSES}: type a word`
      : 'try "curl nikzad.io/wordle"';

  const sideCards = (
    <>
      <InfoCard title="Play it in your own terminal">
        <p>The same site answers plain curl, no browser needed:</p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-stone-100 px-3 py-2 font-mono text-xs text-stone-800 dark:bg-stone-950 dark:text-stone-200">
          curl -L nikzad.io{"\n"}curl -L nikzad.io/wordle
        </pre>
        <p className="mt-3">
          The whole Wordle game lives in the address, so each guess adds a word:{" "}
          <code className="font-mono text-xs">/wordle/crane,stair</code>.
        </p>
      </InfoCard>
      <InfoCard title="The duel">
        <p>
          When you finish, my 2022 Wordle solver plays the same word. Same word
          for everyone each day, new one at midnight UTC.
        </p>
      </InfoCard>
    </>
  );

  return (
    <div data-name="web-terminal">
      <Stage label="Terminal">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-6">
          <div
            className="overflow-hidden rounded-[20px] bg-[#0c0a09] text-[#e7e5e4] shadow-inner ring-1 ring-stone-900/10 dark:ring-stone-700/60"
            onClick={(e) => {
              // Click anywhere on the screen to type, unless selecting text.
              if (
                !window.getSelection()?.toString() &&
                e.target === e.currentTarget
              )
                inputRef.current?.focus();
            }}
          >
            <div className="flex items-center gap-1.5 border-b border-stone-800 px-4 py-3">
              <span className="h-3 w-3 rounded-full bg-[#ef4444]" />
              <span className="h-3 w-3 rounded-full bg-[#f59e0b]" />
              <span className="h-3 w-3 rounded-full bg-[#22c55e]" />
              <span className="ml-2 font-mono text-xs text-stone-500">
                ~ nikzad.io
              </span>
            </div>
            <div
              ref={screenRef}
              role="log"
              aria-live="polite"
              aria-label="Terminal output"
              tabIndex={0}
              className="h-[22rem] overflow-auto px-4 py-3 font-mono text-[12px] leading-[1.55] sm:h-[26rem] sm:text-[13px]"
              onClick={() => {
                if (!window.getSelection()?.toString())
                  inputRef.current?.focus();
              }}
            >
              {entries.map((entry) => (
                <div key={entry.id}>
                  {entry.command && (
                    <div className="mt-1">
                      <span className="text-teal-400">$</span> {entry.command}
                    </div>
                  )}
                  <pre className="font-mono [overflow-wrap:anywhere] whitespace-pre-wrap sm:[overflow-wrap:normal] sm:whitespace-pre">
                    {entry.output.map((s, i) => (
                      <span
                        key={i}
                        style={{
                          color: s.fg,
                          backgroundColor: s.bg,
                          fontWeight: s.bold ? 600 : undefined,
                          opacity: s.dim ? 0.6 : undefined,
                        }}
                      >
                        {s.text}
                        {s.bg && TILE_MEANING[s.bg] && (
                          <span className="sr-only">
                            {` ${TILE_MEANING[s.bg]}, `}
                          </span>
                        )}
                      </span>
                    ))}
                  </pre>
                </div>
              ))}
              {busy && <div className="text-stone-500">…</div>}
            </div>
            <form
              onSubmit={onSubmit}
              className="flex items-center gap-2 border-t border-stone-800 px-4 py-3 font-mono text-[16px] sm:text-[13px]"
            >
              <span aria-hidden className="text-teal-400">
                $
              </span>
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={placeholder}
                aria-label="Command"
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="go"
                className="min-w-0 flex-1 bg-transparent text-[#fafaf9] caret-teal-400 outline-none placeholder:text-stone-600"
              />
            </form>
          </div>

          <div className="hidden space-y-4 lg:block">{sideCards}</div>
        </div>
        <div className="h-6" />
      </Stage>

      <Dock label="Terminal shortcuts">
        <DockButton onClick={() => run("curl nikzad.io")} disabled={busy}>
          curl nikzad.io
        </DockButton>
        <DockButton
          variant="primary"
          onClick={() => {
            setGuesses([]);
            run("curl nikzad.io/wordle");
            inputRef.current?.focus();
          }}
          disabled={busy}
        >
          {guesses.length > 0 ? "Start over" : "Play today's Wordle"}
        </DockButton>
        <DockButton onClick={() => setEntries([])}>Clear</DockButton>
        <DockDivider />
        <DockButton onClick={copyForTerminal}>
          {copied ? "Copied" : "Copy for my terminal"}
        </DockButton>
      </Dock>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:hidden">
        {sideCards}
      </div>
    </div>
  );
}
