"use client";

// The review page for the shared controls: the old button rows next to the
// new PlayCard, using the real control sets of three pages. The games are
// drawn as plain stand-ins. Only shown on preview builds.

import { useState } from "react";
import {
  ActionButton,
  Choice,
  ControlGroup,
  ControlRow,
  IconButton,
  PlayCard,
  Readouts,
  Toggle,
} from "./controls";
import { Dock, DockButton, Segmented, Stage, StatChip } from "./primitives";

const THEMES = [
  { value: "reef", label: "Reef" },
  { value: "kelp", label: "Kelp" },
  { value: "deep", label: "Deep sea" },
  { value: "original", label: "Original" },
] as const;
type Theme = (typeof THEMES)[number]["value"];

const icon = {
  flag: (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path
        d="M3.5 14.5v-12M3.5 2.5h8l-1.75 3 1.75 3h-8"
        strokeLinejoin="round"
      />
    </svg>
  ),
  pause: (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <rect x="4" y="3" width="2.5" height="10" rx="0.5" />
      <rect x="9.5" y="3" width="2.5" height="10" rx="0.5" />
    </svg>
  ),
  play: (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M5 3.2v9.6a.5.5 0 0 0 .77.42l7.2-4.8a.5.5 0 0 0 0-.84l-7.2-4.8A.5.5 0 0 0 5 3.2Z" />
    </svg>
  ),
  flip: (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path
        d="M5 2.5v11M5 13.5 2.5 11M11 13.5v-11M11 2.5 13.5 5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  undo: (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path
        d="M5.5 6.5H10a3 3 0 0 1 0 6H6M5.5 6.5 8 4M5.5 6.5 8 9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
};

function Tank({ theme }: { theme: Theme }) {
  const bg = {
    reef: "bg-[linear-gradient(#2a7ea8,#0f3f5c)]",
    kelp: "bg-[linear-gradient(#3c6e4c,#143222)]",
    deep: "bg-[linear-gradient(#0c1a33,#03060d)]",
    original: "bg-[linear-gradient(#5b9fd1,#2f6c9c)]",
  }[theme];
  return (
    <div
      className={`grid aspect-[16/9] w-full place-items-center rounded-lg text-xs text-white/70 ${bg}`}
    >
      The tank
    </div>
  );
}

function Board() {
  return (
    <div className="mx-auto grid aspect-square w-full max-w-[26rem] grid-cols-8 overflow-hidden rounded-md">
      {Array.from({ length: 64 }, (_, i) => (
        <div
          key={i}
          className={
            (Math.floor(i / 8) + i) % 2 === 0
              ? "bg-[#ebe4d3]"
              : "bg-[#9c8b6e] dark:bg-[#6f6350]"
          }
        />
      ))}
    </div>
  );
}

function Lake() {
  return (
    <div className="mx-auto grid aspect-square w-full max-w-[22rem] grid-cols-4 gap-1 rounded-lg bg-sky-100 p-1 dark:bg-sky-950">
      {Array.from({ length: 16 }, (_, i) => (
        <div
          key={i}
          className={
            [5, 7, 11, 12].includes(i)
              ? "rounded bg-sky-800/80"
              : "rounded bg-white/80 dark:bg-sky-100/20"
          }
        />
      ))}
    </div>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-50">
      {children}
    </h2>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 text-xs font-medium text-stone-500 dark:text-stone-400">
      {children}
    </p>
  );
}

export function ControlsDemo() {
  const [theme, setTheme] = useState<Theme>("reef");
  const [paused, setPaused] = useState(false);
  const [calm, setCalm] = useState(false);
  const [shark, setShark] = useState(true);
  const [original, setOriginal] = useState(false);
  const [math, setMath] = useState(false);
  const [fed, setFed] = useState(0);

  const [picks, setPicks] = useState(false);
  const [sounds, setSounds] = useState(true);
  const [pace, setPace] = useState<"quick" | "human">("human");

  const [mode, setMode] = useState<"play" | "learn">("play");
  const [size, setSize] = useState<"4" | "8">("4");

  return (
    <div className="playground-bleed space-y-14">
      <header className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
          Playground controls
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-stone-600 dark:text-stone-300">
          One set of controls for every game. Buttons do something once,
          switches turn a setting on or off, and a segmented pick chooses one
          option. They sit beside the game on a wide screen and under it on a
          phone. This page only exists on previews.
        </p>
      </header>

      <section className="space-y-6">
        <Heading>Aquarium</Heading>
        <div>
          <Label>Before</Label>
          <Stage label="Aquarium, before" className="p-3 sm:p-4">
            <Segmented
              label="Theme"
              value={theme === "original" ? "reef" : theme}
              options={THEMES.filter((t) => t.value !== "original").map(
                (t) => ({ ...t })
              )}
              onChange={(v) => setTheme(v as Theme)}
              className="mb-3 w-full max-w-sm sm:w-80"
            />
            <Tank theme={original ? "original" : theme} />
          </Stage>
          <Dock label="Aquarium controls, before">
            <DockButton variant="primary" onClick={() => setFed((f) => f + 1)}>
              Feed
            </DockButton>
            <DockButton pressed={paused} onClick={() => setPaused((p) => !p)}>
              {paused ? "Play" : "Pause"}
            </DockButton>
            <DockButton pressed={calm} onClick={() => setCalm((c) => !c)}>
              Calm
            </DockButton>
            <DockButton pressed={shark} onClick={() => setShark((s) => !s)}>
              Shark
            </DockButton>
            <DockButton
              pressed={original}
              onClick={() => setOriginal((o) => !o)}
            >
              Original
            </DockButton>
            <DockButton pressed={math} onClick={() => setMath((m) => !m)}>
              Math
            </DockButton>
          </Dock>
        </div>
        <div>
          <Label>After</Label>
          <PlayCard
            label="Aquarium"
            controls={
              <>
                <ControlRow>
                  <ActionButton
                    variant="primary"
                    className="flex-1"
                    onClick={() => setFed((f) => f + 1)}
                  >
                    Feed the fish
                  </ActionButton>
                  <IconButton
                    label={paused ? "Play" : "Pause"}
                    pressed={paused}
                    onClick={() => setPaused((p) => !p)}
                  >
                    {paused ? icon.play : icon.pause}
                  </IconButton>
                </ControlRow>
                <Choice
                  label="Theme"
                  value={theme}
                  options={THEMES.map((t) => ({ ...t }))}
                  onChange={setTheme}
                />
                <ControlGroup title="Show">
                  <Toggle label="Shark" checked={shark} onChange={setShark} />
                  <Toggle
                    label="Calm water"
                    checked={calm}
                    onChange={setCalm}
                  />
                  <Toggle label="The math" checked={math} onChange={setMath} />
                </ControlGroup>
                <Readouts
                  className="mt-auto border-t border-stone-200 pt-3 dark:border-stone-800"
                  items={[
                    { label: "Animals", value: 24 },
                    {
                      label: "Fed",
                      value: fed,
                      tone: fed ? "good" : "neutral",
                    },
                  ]}
                />
              </>
            }
          >
            <Tank theme={theme} />
          </PlayCard>
        </div>
      </section>

      <section className="space-y-6">
        <Heading>Chess</Heading>
        <div>
          <Label>Before</Label>
          <Stage label="Chess, before">
            <Board />
          </Stage>
          <Dock label="Game controls, before">
            <DockButton variant="primary">New game</DockButton>
            <DockButton>Play as black</DockButton>
            <DockButton>Take back</DockButton>
            <DockButton>Resign</DockButton>
            <DockButton>Flip board</DockButton>
            <DockButton pressed={picks} onClick={() => setPicks((v) => !v)}>
              Show its picks
            </DockButton>
          </Dock>
        </div>
        <div>
          <Label>After</Label>
          <PlayCard
            label="Chess"
            controls={
              <>
                <Readouts
                  items={[
                    { label: "You", value: 3, tone: "good" },
                    { label: "The bot", value: 5 },
                    { label: "Draws", value: 1 },
                  ]}
                />
                <ControlRow>
                  <ActionButton variant="primary" className="flex-1">
                    New game
                  </ActionButton>
                  <IconButton label="Take back a move">{icon.undo}</IconButton>
                  <IconButton label="Flip the board">{icon.flip}</IconButton>
                  <IconButton label="Resign">{icon.flag}</IconButton>
                </ControlRow>
                <Choice
                  label="Bot speed"
                  value={pace}
                  options={[
                    { value: "quick", label: "Quick" },
                    { value: "human", label: "Like a person" },
                  ]}
                  onChange={setPace}
                />
                <ControlGroup title="Show">
                  <Toggle
                    label="Its top picks"
                    checked={picks}
                    onChange={setPicks}
                  />
                  <Toggle
                    label="Sounds"
                    checked={sounds}
                    onChange={setSounds}
                  />
                </ControlGroup>
              </>
            }
          >
            <Board />
          </PlayCard>
        </div>
      </section>

      <section className="space-y-6">
        <Heading>Frozen Lake</Heading>
        <div>
          <Label>After</Label>
          <PlayCard
            label="Frozen Lake"
            controls={
              <>
                <Choice
                  label="Who walks"
                  value={mode}
                  options={[
                    { value: "play", label: "You" },
                    { value: "learn", label: "The penguin" },
                  ]}
                  onChange={setMode}
                />
                <Choice
                  label="Lake"
                  value={size}
                  options={[
                    { value: "4", label: "4 × 4" },
                    { value: "8", label: "8 × 8" },
                  ]}
                  onChange={setSize}
                />
                <ControlRow>
                  <ActionButton variant="primary" className="flex-1">
                    {mode === "play" ? "Start over" : "Train"}
                  </ActionButton>
                  <ActionButton>Random lake</ActionButton>
                </ControlRow>
                <Readouts
                  className="mt-auto border-t border-stone-200 pt-3 dark:border-stone-800"
                  items={[
                    { label: "Steps", value: 6 },
                    { label: "Slips", value: 2 },
                  ]}
                />
              </>
            }
          >
            <Lake />
          </PlayCard>
        </div>
      </section>

      <section className="space-y-3">
        <Heading>Also</Heading>
        <div className="flex flex-wrap items-center gap-3">
          <ActionButton variant="primary">Primary</ActionButton>
          <ActionButton>Secondary</ActionButton>
          <ActionButton variant="quiet">Quiet</ActionButton>
          <ActionButton disabled>Disabled</ActionButton>
          <IconButton label="Resign">{icon.flag}</IconButton>
        </div>
        <div className="max-w-60">
          <Toggle
            label="Calm water"
            checked
            onChange={() => {}}
            disabled
            hint="On because your device asks for less motion"
          />
        </div>
      </section>
    </div>
  );
}
