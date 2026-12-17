"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "@/utils/cn";
import {
  ActionButton,
  Choice,
  ControlGroup,
  ControlRow,
  IconButton,
  InfoCard,
  PlayCard,
  Readouts,
  Toggle,
} from "@/features/playground";
import { LOOKS } from "./looks";
import { createRenderer, type Renderer } from "./renderer";
import { createRenderer2D } from "./renderer2d";
import {
  SHARKS,
  SPECIES,
  THEMES,
  THEME_IDS,
  createWorld,
  feed,
  step,
  watchedFish,
  type ThemeId,
  type World,
} from "./sim";

const fmt = (v: number) => (v < 0 ? "" : " ") + v.toFixed(2);

/** The live model matrix of one fish, laid out like the math on paper. */
export function describeMatrix(m: Float32Array, world: World): string {
  const f = watchedFish(world);
  const rows = [0, 1, 2, 3].map(
    (r) => "[" + [0, 1, 2, 3].map((c) => fmt(m[c * 4 + r])).join(" ") + " ]"
  );
  if (!f) return rows.join("\n");
  return [
    ...rows,
    "",
    `T  = (${f.x.toFixed(2)}, ${f.y.toFixed(2)}, ${f.z.toFixed(2)})`,
    `Ry = ${f.ay.toFixed(0)}°  heading`,
    `Rx = ${f.ax.toFixed(0)}°  pitch`,
    `S  = ${f.s}`,
    `tail Ry = ${f.tailAy.toFixed(0)}°  (swings ±15°)`,
  ].join("\n");
}

const animalCount = (t: ThemeId) =>
  THEMES[t].animals.reduce((n, [, k]) => n + k, 0);

/** what the theme picker shows: one of the themes, or the original tank */
type View = ThemeId | "original";
const VIEWS: View[] = [...THEME_IDS, "original"];
const viewLabel = (v: View) =>
  v === "original" ? "Original" : THEMES[v].label;
/** the original tank swims the reef's animals, drawn the old way */
const worldTheme = (v: View): ThemeId => (v === "original" ? "reef" : v);

const icon = {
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
};

/** how far the tank turns when dragged, in degrees */
const YAW_LIMIT = 75;
const PITCH_MIN = -4;
const PITCH_MAX = 30;
const PITCH_REST = 7;

const REDUCED = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia?.(REDUCED);
  mq?.addEventListener?.("change", cb);
  return () => mq?.removeEventListener?.("change", cb);
}
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia?.(REDUCED)?.matches ?? false,
    () => false
  );
}

export function Aquarium({ seed }: { seed?: number } = {}) {
  const reducedMotion = usePrefersReducedMotion();

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World>(createWorld({ seed, theme: "reef" }));
  const rendererRef = useRef<Renderer | null>(null);

  const [view, setView] = useState<View>("reef");
  const [paused, setPaused] = useState(false);
  const [calm, setCalm] = useState(false);
  const [shark, setShark] = useState(true);
  const [showMath, setShowMath] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [simple, setSimple] = useState(false);
  const [stats, setStats] = useState({
    fish: animalCount("reef"),
    fed: 0,
    eaten: 0,
    caught: 0,
    fps: 0,
  });
  const [matrixText, setMatrixText] = useState("");
  const [announce, setAnnounce] = useState("");

  const original = view === "original";
  const theme = worldTheme(view);
  const newLook = theme;
  const hasShark = THEMES[theme].shark !== null;
  const sharkHunts = hasShark && SHARKS[THEMES[theme].shark!].hunts;
  const calmNow = calm || reducedMotion;

  // everything the frame loop reads, kept in a ref so the loop never restarts on a state change
  const live = useRef({
    original,
    newLook,
    paused,
    calm: calmNow,
    shark,
    showMath,
    yaw: 0,
    yawTarget: 0,
    pitch: PITCH_REST,
    pitchTarget: PITCH_REST,
    reducedMotion,
  });
  const wakeRef = useRef<() => void>(() => {});
  // a paused or hidden tank still redraws when a setting changes
  useLayoutEffect(() => {
    Object.assign(live.current, {
      original,
      newLook,
      paused,
      calm: calmNow,
      shark,
      showMath,
      reducedMotion,
    });
    wakeRef.current();
  }, [original, newLook, paused, calmNow, shark, showMath, reducedMotion]);

  // ---------- the WebGL loop ----------
  useEffect(() => {
    const canvas = canvasRef.current,
      wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = (canvas.getContext("webgl", {
        antialias: true,
        alpha: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      }) ??
        canvas.getContext(
          "experimental-webgl"
        )) as WebGLRenderingContext | null;
    } catch {
      gl = null;
    }
    // no WebGL (blocklisted driver, no GPU): draw the same tank on the CPU with Canvas 2D
    let ctx2d: CanvasRenderingContext2D | null = null;
    if (!gl) {
      try {
        ctx2d = canvas.getContext("2d", { alpha: false });
      } catch {
        ctx2d = null;
      }
    }
    if (!gl && !ctx2d) {
      // deferred: setting state straight inside an effect would render twice
      queueMicrotask(() =>
        setFailed("This browser can't draw the tank, so it can't run here.")
      );
      return;
    }
    const ctx = gl;
    queueMicrotask(() => setSimple(!gl));

    let renderer: Renderer | null = null;
    const build = () => {
      try {
        renderer = ctx
          ? createRenderer(canvas, ctx)
          : createRenderer2D(canvas, ctx2d!);
        rendererRef.current = renderer;
        setFailed(null);
      } catch (e) {
        renderer = null;
        rendererRef.current = null;
        if (!ctx?.isContextLost())
          setFailed("The tank couldn't start on this device's graphics.");
        void e;
      }
    };
    build();

    let raf = 0;
    let running = false;
    let visible = !document.hidden;
    let onScreen = true;
    let lost = false;
    let last = 0;
    let acc = 0;
    let time = 0;
    // the CPU fallback fills every triangle by hand, so it gets fewer pixels
    let dpr = Math.min(window.devicePixelRatio || 1, ctx ? 2 : 1);
    const minDpr = ctx ? 0.75 : 0.5;
    let cssW = 1,
      cssH = 1;
    const frameTimes: number[] = [];
    let statTimer = 0;
    let slowFrames = 0;

    const size = () => {
      if (!renderer) return;
      renderer.resize(cssW * dpr, cssH * dpr);
    };
    const measure = (w: number, h: number) => {
      cssW = Math.max(1, w);
      cssH = Math.max(1, h);
      size();
      drawOnce();
    };
    // older browsers without ResizeObserver fall back to window resize
    const onWinResize = () => measure(wrap.clientWidth, wrap.clientHeight);
    const ro =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver((entries) => {
            const r = entries[0]?.contentRect;
            if (r) measure(r.width, r.height);
          });
    if (ro) ro.observe(wrap);
    else {
      window.addEventListener("resize", onWinResize);
    }

    const draw = () => {
      const s = live.current;
      if (!renderer) return;
      const shown = LOOKS[s.original ? "2021" : s.newLook];
      const world = worldRef.current;
      renderer.render(world, {
        left: shown,
        right: shown,
        split: 1,
        time,
        yaw: s.yaw,
        pitch: s.pitch,
        highlight: s.showMath ? world.watchedId : -1,
      });
    };
    const drawOnce = () => {
      if (!running && !lost) requestAnimationFrame(() => !lost && draw());
    };

    const frame = (now: number) => {
      raf = 0;
      if (!running) return;
      const s = live.current;
      const world = worldRef.current;
      const dt = last ? Math.min(100, now - last) : 16;
      last = now;
      world.sharkOn = s.shark;
      world.calm = s.calm;
      // calm and reduced motion run the tank at a slower pace
      const pace = s.calm ? 0.55 : 1;
      time += (dt / 1000) * pace;
      acc += dt * pace;
      let n = 0;
      while (acc >= 1000 / 60 && n < 4) {
        step(world);
        acc -= 1000 / 60;
        n++;
      }
      if (n === 4) acc = 0; // a long stall: drop the backlog rather than fast-forward
      s.yaw += (s.yawTarget - s.yaw) * 0.2;
      s.pitch += (s.pitchTarget - s.pitch) * 0.2;
      draw();

      // adaptive resolution: a struggling GPU gets fewer pixels, never more again
      frameTimes.push(dt);
      if (frameTimes.length > 60) frameTimes.shift();
      if (frameTimes.length === 60) {
        const avg = frameTimes.reduce((a, b) => a + b, 0) / 60;
        slowFrames = avg > 26 ? slowFrames + 1 : 0;
        if (slowFrames > 45 && dpr > minDpr) {
          dpr = Math.max(minDpr, dpr * 0.8);
          size();
          slowFrames = 0;
          frameTimes.length = 0;
        }
      }
      statTimer += dt;
      if (statTimer > 500) {
        statTimer = 0;
        const avg = frameTimes.length
          ? frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length
          : 16;
        setStats({
          fish: world.fish.length,
          fed: world.stats.fed,
          eaten: world.stats.eaten,
          caught: world.stats.caught,
          fps: Math.round(1000 / avg),
        });
        wrap.dataset.fps = String(Math.round(1000 / avg));
        wrap.dataset.draws = String(renderer?.drawCalls ?? 0);
        wrap.dataset.dpr = dpr.toFixed(2);
        if (s.showMath && renderer?.watchedMatrix)
          setMatrixText(describeMatrix(renderer.watchedMatrix, world));
      }
      raf = requestAnimationFrame(frame);
    };

    const sync = () => {
      const should =
        visible && onScreen && !lost && !!renderer && !live.current.paused;
      if (should && !running) {
        running = true;
        last = 0;
        raf = requestAnimationFrame(frame);
      } else if (!should && running) {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        drawOnce();
      }
    };
    wakeRef.current = () => {
      sync();
      drawOnce();
    };

    const onVis = () => {
      visible = !document.hidden;
      sync();
    };
    document.addEventListener("visibilitychange", onVis);
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((e) => {
            onScreen = e[0]?.isIntersecting ?? true;
            sync();
          });
    io?.observe(wrap);

    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      renderer = null;
      rendererRef.current = null;
      sync();
    };
    const onRestored = () => {
      lost = false;
      build();
      size();
      sync();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    if (!ro) onWinResize();
    sync();

    return () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", onWinResize);
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      wakeRef.current = () => {};
      try {
        (renderer as Renderer | null)?.dispose();
      } catch {
        /* context may already be gone */
      }
      rendererRef.current = null;
      // free the GPU context now instead of waiting for garbage collection;
      // browsers cap live WebGL contexts, so leaking them breaks later pages
      ctx?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  // ---------- themes ----------
  const pickView = (next: View) => {
    if (next === view) return;
    const old = worldRef.current;
    let w = old;
    // the reef and the original share one tank, so switching between them keeps the fish
    if (worldTheme(next) !== old.theme) {
      w = createWorld({ seed, theme: worldTheme(next) });
      w.sharkOn = old.sharkOn;
      w.calm = old.calm;
      worldRef.current = w;
      setStats((s) => ({
        ...s,
        fish: w.fish.length,
        fed: 0,
        eaten: 0,
        caught: 0,
      }));
    }
    setView(next);
    setAnnounce(`${viewLabel(next)}. ${w.fish.length} animals in the tank.`);
  };

  // ---------- feeding ----------
  const dropAt = useCallback((x: number, y: number, z = 0) => {
    feed(worldRef.current, x, y, z);
    // count the feed now rather than at the next 500 ms stats tick
    const fed = worldRef.current.stats.fed;
    setStats((s) => ({ ...s, fed }));
    setAnnounce(
      `Food dropped. ${worldRef.current.fish.length} animals in the tank.`
    );
    if (live.current.paused) setPaused(false);
  }, []);

  const feedRandom = () => {
    const w = worldRef.current,
      r = Math.random;
    dropAt((r() - 0.5) * w.box.x * 1.4, w.box.y * (0.2 + r() * 0.6));
  };

  // a short tap drops food; a drag turns the tank
  const tap = useRef<{
    x: number;
    y: number;
    t: number;
    id: number;
    yaw: number;
    pitch: number;
    dragging: boolean;
  } | null>(null);
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    tap.current = {
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      id: e.pointerId,
      yaw: live.current.yawTarget,
      pitch: live.current.pitchTarget,
      dragging: false,
    };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const t = tap.current;
    if (!t || t.id !== e.pointerId) return;
    const dx = e.clientX - t.x,
      dy = e.clientY - t.y;
    if (!t.dragging) {
      if (Math.hypot(dx, dy) <= 10) return;
      t.dragging = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    const w = e.currentTarget.clientWidth || 1;
    const s = live.current;
    s.yawTarget = Math.max(
      -YAW_LIMIT,
      Math.min(YAW_LIMIT, t.yaw + (dx / w) * 180)
    );
    // a finger drags sideways only, so the page still scrolls up and down
    if (e.pointerType !== "touch")
      s.pitchTarget = Math.max(
        PITCH_MIN,
        Math.min(PITCH_MAX, t.pitch + (dy / w) * 120)
      );
    // with nothing animating, turn straight to the new angle
    if (s.reducedMotion || s.paused) {
      s.yaw = s.yawTarget;
      s.pitch = s.pitchTarget;
    }
    wakeRef.current();
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const t = tap.current;
    tap.current = null;
    if (!t || t.id !== e.pointerId) return;
    // a tap, not a scroll or a drag
    if (t.dragging || performance.now() - t.t > 700) return;
    const canvas = canvasRef.current,
      r = rendererRef.current;
    if (!canvas || !r) return;
    const rect = canvas.getBoundingClientRect();
    const hit = r.pick(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
    if (hit) dropAt(hit[0], hit[1], hit[2]);
  };
  const resetView = () => {
    const s = live.current;
    s.yawTarget = 0;
    s.pitchTarget = PITCH_REST;
    // with nothing animating, turn straight to the new angle
    if (s.reducedMotion || s.paused) {
      s.yaw = 0;
      s.pitch = PITCH_REST;
    }
    wakeRef.current();
  };

  const look = LOOKS[newLook];
  const shownId = original ? "2021" : newLook;
  const darkInk = LOOKS[shownId].ink === "dark";
  // A plain caption on the water, in sentence case: no pill (DESIGN.md).
  const label = (text: string) => (
    <span
      className={cn(
        "pointer-events-none text-xs font-medium",
        darkInk
          ? "text-stone-800 [text-shadow:0_1px_2px_rgb(255_255_255/0.7)]"
          : "text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.7)]"
      )}
    >
      {text}
    </span>
  );

  const toggleMath = (on: boolean) => {
    const m = rendererRef.current?.watchedMatrix;
    if (on && m) setMatrixText(describeMatrix(m, worldRef.current));
    setShowMath(on);
  };

  return (
    <div className="space-y-6">
      <div>
        <PlayCard
          label="Aquarium"
          controls={
            <>
              <ControlRow>
                <ActionButton
                  variant="primary"
                  className="flex-1"
                  onClick={feedRandom}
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
                value={view}
                options={VIEWS.map((id) => ({
                  value: id,
                  label: viewLabel(id),
                }))}
                onChange={pickView}
              />
              <ControlGroup title="Show">
                {hasShark && (
                  <Toggle label="Shark" checked={shark} onChange={setShark} />
                )}
                <Toggle
                  label="Calm water"
                  checked={calmNow}
                  disabled={reducedMotion}
                  hint={
                    reducedMotion
                      ? "On because your device asks for less motion"
                      : undefined
                  }
                  onChange={setCalm}
                />
                <Toggle
                  label="The math"
                  checked={showMath}
                  onChange={toggleMath}
                />
              </ControlGroup>
              <Readouts
                className="mt-auto border-t border-stone-200 pt-3 dark:border-stone-800"
                items={[
                  { label: "Animals", value: stats.fish },
                  {
                    label: "Fed",
                    value: stats.fed,
                    tone: stats.eaten > 0 ? "good" : "neutral",
                  },
                  ...(shark && sharkHunts
                    ? [{ label: "Caught", value: stats.caught }]
                    : []),
                ]}
              />
            </>
          }
        >
          <div
            ref={wrapRef}
            data-name="aquarium-tank"
            className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-black select-none sm:aspect-[16/9]"
          >
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`A 3D ${original ? "original" : look.label.toLowerCase()} tank. Drag to turn it. Tap the water, or press Feed the fish, to drop food.`}
              className="absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onDoubleClick={resetView}
              onPointerCancel={() => (tap.current = null)}
            />
            {failed && (
              <div className="absolute inset-0 grid place-items-center bg-stone-900 p-6 text-center text-sm text-stone-200">
                {failed}
              </div>
            )}
            {!failed && (
              <div className="absolute top-3 left-3">
                {label(original ? "Original" : look.label)}
              </div>
            )}
          </div>
          {simple && !failed && (
            <p className="mt-3 text-center text-xs text-stone-500 dark:text-stone-400">
              This browser has no WebGL, so the tank is drawn more simply here.
            </p>
          )}
        </PlayCard>
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {showMath ? (
          <InfoCard title="One fish's model matrix, live">
            <p className="mb-3">
              Each fish is placed with one matrix stack:{" "}
              <span className="font-mono text-xs">
                M = T · Ry · Rx · Rz · S
              </span>
              . The lit fish is the one shown. Its tail is a child of its body,
              so it adds its own Ry on top.
            </p>
            <pre className="overflow-x-auto rounded-lg bg-stone-100 p-3 font-mono text-[12px] leading-5 text-stone-800 dark:bg-stone-950 dark:text-stone-200">
              {matrixText || "Waiting for the next frame…"}
            </pre>
          </InfoCard>
        ) : (
          <InfoCard title="The math behind it">
            <p>
              Every body, fin, coral branch and kelp blade is a sphere or cone
              placed with push, translate, rotate, scale and pop, the way OpenGL
              1.x does it. Turn on <span className="font-medium">The math</span>{" "}
              to watch one fish&apos;s matrix change as it swims.
            </p>
          </InfoCard>
        )}
        <InfoCard title="Who lives here">
          <ul className="space-y-1.5">
            {original && (
              <li>
                <span className="font-medium">Fish.</span> Every animal is drawn
                as the same plain fish.
              </li>
            )}
            {!original &&
              THEMES[theme].animals.map(([id]) => (
                <li key={id}>
                  <span className="font-medium">{SPECIES[id].name}.</span>{" "}
                  {SPECIES[id].note}
                </li>
              ))}
            {hasShark && (
              <li>
                <span className="font-medium">
                  {original ? "Shark" : SHARKS[THEMES[theme].shark!].name}.
                </span>{" "}
                {SHARKS[THEMES[theme].shark!].note}
              </li>
            )}
          </ul>
        </InfoCard>
      </div>
    </div>
  );
}
