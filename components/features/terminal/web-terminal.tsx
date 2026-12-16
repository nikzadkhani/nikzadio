"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dock,
  DockButton,
  DockDivider,
  InfoCard,
  Stage,
} from "@/features/playground";
import { parseAnsi, type Segment } from "./ansi";
import { parseCommand, routeFor } from "./commands";

type Entry = { id: number; command?: string; output: Segment[] };

const MAX_ENTRIES = 40;

const HELP = [
  "",
  "  curl nikzad.io                 the site as text",
  "  clear                          wipe the screen",
  "",
].join("\n");

export function WebTerminal() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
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
      }
    },
    [fetchPath, print]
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
    const cmd = "curl -L nikzad.io";
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setInput(cmd);
      inputRef.current?.focus();
    }
  }

  const placeholder = 'try "curl nikzad.io" or "help"';

  const sideCards = (
    <>
      <InfoCard title="Try it in your own terminal">
        <p>The same site answers plain curl, no browser needed:</p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-stone-100 px-3 py-2 font-mono text-xs text-stone-800 dark:bg-stone-950 dark:text-stone-200">
          curl -L nikzad.io
        </pre>
        <p className="mt-3">
          The <code className="font-mono text-xs">-L</code> follows the redirect
          from nikzad.io to www.nikzad.io.
        </p>
      </InfoCard>
      <InfoCard title="How it knows">
        <p>
          curl, wget and similar tools say who they are and don&apos;t ask for
          HTML, so the home page answers them with text. Browsers ask for HTML
          and get the normal page.
        </p>
      </InfoCard>
    </>
  );

  return (
    <div data-name="web-terminal">
      <Stage label="Terminal">
        <div
          className="overflow-hidden rounded-lg bg-[#0c0a09] text-[#e7e5e4] ring-1 ring-stone-900/10 dark:ring-stone-700/60"
          onClick={(e) => {
            // Click anywhere on the screen to type, unless selecting text.
            if (
              !window.getSelection()?.toString() &&
              e.target === e.currentTarget
            )
              inputRef.current?.focus();
          }}
        >
          <div className="border-b border-stone-800 px-4 py-2.5 font-mono text-xs text-stone-500">
            ~ nikzad.io
          </div>
          <div
            ref={screenRef}
            role="log"
            aria-live="polite"
            aria-label="Terminal output"
            tabIndex={0}
            className="h-[22rem] overflow-auto px-4 py-3 font-mono text-[12px] leading-[1.55] sm:h-[26rem] sm:text-[13px]"
            onClick={() => {
              if (!window.getSelection()?.toString()) inputRef.current?.focus();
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
        <div className="h-5" />
      </Stage>

      <Dock label="Terminal shortcuts">
        <DockButton
          variant="primary"
          onClick={() => {
            run("curl nikzad.io");
            inputRef.current?.focus();
          }}
          disabled={busy}
        >
          curl nikzad.io
        </DockButton>
        <DockButton
          onClick={() => {
            run("help");
            inputRef.current?.focus();
          }}
        >
          Help
        </DockButton>
        <DockButton onClick={() => setEntries([])}>Clear</DockButton>
        <DockDivider />
        <DockButton onClick={copyForTerminal}>
          {copied ? "Copied" : "Copy for my terminal"}
        </DockButton>
      </Dock>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 sm:gap-10">
        {sideCards}
      </div>
    </div>
  );
}
