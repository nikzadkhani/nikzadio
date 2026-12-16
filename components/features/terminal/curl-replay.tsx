"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dock, DockButton, DockDivider, Stage } from "@/features/playground";
import { parseAnsi, stripAnsi, type Segment } from "./ansi";

export const COMMAND = "curl -L nikzad.io";

const KEY_MS = 70;
const PAUSE_MS = 450;
const OUTPUT_MS = 4500;

type Frame = { typed: number; shown: number };

function slice(segments: Segment[], count: number): Segment[] {
  const out: Segment[] = [];
  let left = count;
  for (const s of segments) {
    if (left <= 0) break;
    if (s.text.length <= left) {
      out.push(s);
      left -= s.text.length;
    } else {
      out.push({ ...s, text: s.text.slice(0, left) });
      left = 0;
    }
  }
  return out;
}

export function CurlReplay({ output }: { output: string }) {
  const segments = useMemo(() => parseAnsi(output), [output]);
  const total = useMemo(() => stripAnsi(output).length, [output]);
  const done: Frame = useMemo(
    () => ({ typed: COMMAND.length, shown: total }),
    [total]
  );

  const [frame, setFrame] = useState<Frame>({ typed: 0, shown: 0 });
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const raf = useRef(0);
  const screenRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const started = useRef(false);

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    cancelAnimationFrame(raf.current);
    follow.current = true;
    if (screenRef.current) screenRef.current.scrollTop = 0;
    setPlaying(true);
    const typingEnd = COMMAND.length * KEY_MS;
    const outputStart = typingEnd + PAUSE_MS;
    let t0 = 0;
    const tick = (now: number) => {
      if (!t0) t0 = now;
      const t = now - t0;
      const typed = Math.min(COMMAND.length, Math.floor(t / KEY_MS));
      const shown =
        t < outputStart
          ? 0
          : Math.min(total, Math.ceil(((t - outputStart) / OUTPUT_MS) * total));
      setFrame({ typed, shown });
      if (shown < total) raf.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(tick);
  }, [total]);

  const skip = useCallback(() => {
    stop();
    setFrame(done);
  }, [done, stop]);

  // Play once when the terminal first comes into view. With reduced motion,
  // show the finished output and let Replay run it on request.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      follow.current = false;
      raf.current = requestAnimationFrame(() => setFrame(done));
      return;
    }
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      raf.current = requestAnimationFrame(() => play());
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          play();
        }
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [done, play]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // Keep the newest line in view while it types, unless the reader scrolled up.
  useEffect(() => {
    const el = screenRef.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [frame]);

  function onScroll() {
    const el = screenRef.current;
    if (!el || !playing) return;
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(COMMAND);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the command is on screen to copy by hand.
    }
  }

  const finished = frame.shown >= total;
  const visible = slice(segments, frame.shown);

  return (
    <div data-name="curl-replay" ref={stageRef}>
      <Stage label="Terminal">
        <div
          className="overflow-hidden rounded-lg bg-[#0c0a09] text-[#e7e5e4] ring-1 ring-stone-900/10 dark:ring-stone-700/60"
          style={{ containerType: "inline-size" }}
        >
          <div className="border-b border-stone-800 px-4 py-2.5 font-mono text-xs text-stone-500">
            ~
          </div>
          <div
            ref={screenRef}
            onScroll={onScroll}
            tabIndex={0}
            aria-label="Output of curl -L nikzad.io"
            className="h-[24rem] overflow-auto px-4 py-3 font-mono leading-[1.55] sm:h-[28rem]"
            style={{
              fontSize: "max(9px, min(13px, calc((100cqw - 2rem) / 49)))",
            }}
          >
            <pre className="sr-only">{stripAnsi(output)}</pre>
            <div aria-hidden>
              <div>
                <span className="text-teal-400">$</span>{" "}
                {COMMAND.slice(0, frame.typed)}
                {frame.shown === 0 && <Cursor />}
              </div>
              <pre className="font-mono whitespace-pre">
                {visible.map((s, i) => (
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
                {frame.shown > 0 && !finished && <Cursor />}
              </pre>
              {finished && (
                <div>
                  <span className="text-teal-400">$</span> <Cursor />
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="h-5" />
      </Stage>

      <Dock label="Terminal controls">
        {playing ? (
          <DockButton variant="primary" onClick={skip}>
            Skip to the end
          </DockButton>
        ) : (
          <DockButton variant="primary" onClick={play}>
            Replay
          </DockButton>
        )}
        <DockDivider />
        <DockButton onClick={copy}>
          {copied ? "Copied" : `Copy ${COMMAND}`}
        </DockButton>
      </Dock>
    </div>
  );
}

function Cursor() {
  return (
    <span className="inline-block h-[1.1em] w-[0.6em] translate-y-[0.15em] animate-pulse bg-stone-300 motion-reduce:animate-none" />
  );
}
