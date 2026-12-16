"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useTheme } from "next-themes";
import { cn } from "@/utils/cn";
import {
  Dock,
  DockButton,
  DockDivider,
  InfoCard,
  Stage,
  StatChip,
} from "@/features/playground";
import { LOOKS, NEW_LOOKS, type LookId } from "./looks";
import { createRenderer, type Renderer } from "./renderer";
import { createRenderer2D } from "./renderer2d";
import { createWorld, feed, step, watchedFish, type World } from "./sim";

export type ViewMode = "2021" | "compare" | "new";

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
  const { resolvedTheme } = useTheme();
  const reducedMotion = usePrefersReducedMotion();

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World>(createWorld({ seed }));
  const rendererRef = useRef<Renderer | null>(null);

  const [mode, setMode] = useState<ViewMode>("compare");
  const [pickedLook, setPickedLook] = useState<LookId | null>(null);
  const [split, setSplit] = useState(0.5);
  const [paused, setPaused] = useState(false);
  const [calm, setCalm] = useState(false);
  const [shark, setShark] = useState(true);
  const [showMath, setShowMath] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [simple, setSimple] = useState(false);
  const [stats, setStats] = useState({
    fish: 9,
    fed: 0,
    eaten: 0,
    caught: 0,
    fps: 0,
  });
  const [matrixText, setMatrixText] = useState("");
  const [announce, setAnnounce] = useState("");

  const newLook: LookId =
    pickedLook ?? (resolvedTheme === "dark" ? "abyss" : "lagoon");
  const calmNow = calm || reducedMotion;

  // everything the frame loop reads, kept in a ref so the loop never restarts on a state change
  const live = useRef({
    mode,
    newLook,
    split,
    paused,
    calm: calmNow,
    shark,
    showMath,
    yaw: 0,
    yawTarget: 0,
    reducedMotion,
  });
  const wakeRef = useRef<() => void>(() => {});
  // a paused or hidden tank still redraws when a setting changes
  useLayoutEffect(() => {
    Object.assign(live.current, {
      mode,
      newLook,
      split,
      paused,
      calm: calmNow,
      shark,
      showMath,
      reducedMotion,
    });
    wakeRef.current();
  }, [mode, newLook, split, paused, calmNow, shark, showMath, reducedMotion]);

  // ---------- the WebGL loop ----------
  useEffect(() => {
    const canvas = canvasRef.current,
      wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const world = worldRef.current;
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
      const left = LOOKS[s.mode === "new" ? s.newLook : "2021"];
      const right = LOOKS[s.mode === "2021" ? "2021" : s.newLook];
      renderer.render(world, {
        left,
        right,
        split: s.mode === "compare" ? s.split : 1,
        time,
        yaw: s.yaw,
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
      s.yaw += (s.yawTarget - s.yaw) * 0.04;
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

  // ---------- feeding ----------
  const dropAt = useCallback((x: number, y: number) => {
    feed(worldRef.current, x, y);
    // count the feed now rather than at the next 500 ms stats tick
    const fed = worldRef.current.stats.fed;
    setStats((s) => ({ ...s, fed }));
    setAnnounce(
      `Food dropped. ${worldRef.current.fish.length} fish in the tank.`
    );
    if (live.current.paused) setPaused(false);
  }, []);

  const feedRandom = () => {
    const w = worldRef.current,
      r = Math.random;
    dropAt((r() - 0.5) * w.box.x * 1.4, w.box.y * (0.2 + r() * 0.6));
  };

  const tap = useRef<{ x: number; y: number; t: number; id: number } | null>(
    null
  );
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    tap.current = {
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      id: e.pointerId,
    };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const t = tap.current;
    tap.current = null;
    if (!t || t.id !== e.pointerId) return;
    // a tap, not a scroll or a drag
    if (
      Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10 ||
      performance.now() - t.t > 700
    )
      return;
    const canvas = canvasRef.current,
      r = rendererRef.current;
    if (!canvas || !r) return;
    const rect = canvas.getBoundingClientRect();
    const hit = r.pick(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
    if (hit) dropAt(hit[0], hit[1]);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || live.current.reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    live.current.yawTarget = ((e.clientX - rect.left) / rect.width - 0.5) * 7;
  };
  const onPointerLeave = () => {
    live.current.yawTarget = 0;
  };

  // ---------- the compare divider ----------
  const dragging = useRef(false);
  const moveSplit = (clientX: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    setSplit(
      Math.min(0.97, Math.max(0.03, (clientX - rect.left) / rect.width))
    );
  };
  const onHandleKey = (e: React.KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowLeft: -0.05,
      ArrowDown: -0.05,
      ArrowRight: 0.05,
      ArrowUp: 0.05,
      PageDown: -0.2,
      PageUp: 0.2,
    };
    if (e.key in steps)
      setSplit((s) => Math.min(0.97, Math.max(0.03, s + steps[e.key])));
    else if (e.key === "Home") setSplit(0.03);
    else if (e.key === "End") setSplit(0.97);
    else return;
    e.preventDefault();
  };

  const look = LOOKS[newLook];
  const darkInk = (side: "left" | "right") => {
    const id =
      mode === "compare"
        ? side === "left"
          ? "2021"
          : newLook
        : mode === "2021"
          ? "2021"
          : newLook;
    return LOOKS[id].ink === "dark";
  };
  const label = (side: "left" | "right", text: string) => (
    <span
      className={cn(
        "pointer-events-none rounded-full px-2.5 py-1 font-mono text-[11px] tracking-wide uppercase backdrop-blur-sm",
        darkInk(side)
          ? "bg-white/70 text-stone-700"
          : "bg-black/35 text-white/90"
      )}
    >
      {text}
    </span>
  );

  return (
    <div className="space-y-6">
      <div>
        <Stage label="Aquarium" className="p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <div
              role="group"
              aria-label="Face-lift style"
              className="flex flex-wrap items-center gap-1.5"
            >
              <span className="mr-1 font-mono text-[11px] tracking-wide text-stone-500 uppercase dark:text-stone-400">
                Face-lift
              </span>
              {NEW_LOOKS.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={newLook === id}
                  onClick={() => {
                    setPickedLook(id);
                    if (mode === "2021") setMode("compare");
                  }}
                  className={cn(
                    "min-h-8 rounded-full border px-3 text-xs font-medium transition-colors",
                    newLook === id
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-stone-300 text-stone-700 hover:border-stone-500 dark:border-stone-700 dark:text-stone-300 dark:hover:border-stone-500"
                  )}
                >
                  {LOOKS[id].label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5" aria-live="off">
              <StatChip label="Fish" value={stats.fish} />
              <StatChip
                label="Fed"
                value={stats.fed}
                tone={stats.eaten > 0 ? "good" : "neutral"}
              />
              {shark && <StatChip label="Caught" value={stats.caught} />}
            </div>
          </div>

          <div
            ref={wrapRef}
            data-name="aquarium-tank"
            className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-black select-none sm:aspect-[16/9]"
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
          >
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`A 3D fish tank${mode === "compare" ? ", the 2021 version on the left and the " + look.label + " face-lift on the right" : ""}. Tap the water, or press Feed, to drop food.`}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-manipulation"
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerCancel={() => (tap.current = null)}
            />
            {failed && (
              <div className="absolute inset-0 grid place-items-center bg-stone-900 p-6 text-center text-sm text-stone-200">
                {failed}
              </div>
            )}
            {!failed && (
              <>
                {simple && (
                  <p className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-center text-[11px] text-white backdrop-blur-sm">
                    No WebGL here, so this is a simpler drawing
                  </p>
                )}
                <div className="absolute top-3 left-3">
                  {label("left", mode === "new" ? look.label : "2021")}
                </div>
                {mode === "compare" && (
                  <div className="absolute top-3 right-3">
                    {label("right", look.label)}
                  </div>
                )}
                {mode === "compare" && (
                  <div
                    className="absolute inset-y-0 z-10 -ml-5 w-10 cursor-ew-resize touch-none"
                    style={{ left: `${split * 100}%` }}
                    onPointerDown={(e) => {
                      dragging.current = true;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      e.stopPropagation();
                    }}
                    onPointerMove={(e) =>
                      dragging.current && moveSplit(e.clientX)
                    }
                    onPointerUp={() => (dragging.current = false)}
                    onPointerCancel={() => (dragging.current = false)}
                  >
                    <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/80 shadow-[0_0_0_1px_rgba(0,0,0,0.15)]" />
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label="Divider between the 2021 tank and the face-lift"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(split * 100)}
                      aria-valuetext={`${Math.round(split * 100)}% shows 2021`}
                      onKeyDown={onHandleKey}
                      className="absolute top-1/2 left-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-black/10 bg-white text-stone-700 shadow-lg outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                    >
                      <svg
                        aria-hidden
                        viewBox="0 0 20 20"
                        className="h-4 w-4"
                        fill="currentColor"
                      >
                        <path d="M7 5 2 10l5 5V5Zm6 0v10l5-5-5-5Z" />
                      </svg>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="h-8" aria-hidden />
        </Stage>
        <Dock label="Aquarium controls">
          <div role="group" aria-label="Which tank" className="flex gap-1">
            {(
              [
                ["2021", "2021"],
                ["compare", "Compare"],
                ["new", "New"],
              ] as const
            ).map(([m, text]) => (
              <DockButton
                key={m}
                pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {text}
              </DockButton>
            ))}
          </div>
          <DockDivider />
          <DockButton variant="primary" onClick={feedRandom}>
            Feed
          </DockButton>
          <DockButton pressed={paused} onClick={() => setPaused((p) => !p)}>
            {paused ? "Play" : "Pause"}
          </DockButton>
          <DockButton
            pressed={calmNow}
            disabled={reducedMotion}
            onClick={() => setCalm((c) => !c)}
            title={
              reducedMotion
                ? "On because your device asks for reduced motion"
                : undefined
            }
          >
            Calm
          </DockButton>
          <DockButton pressed={shark} onClick={() => setShark((s) => !s)}>
            Shark
          </DockButton>
          <DockButton
            pressed={showMath}
            onClick={() => {
              const m = rendererRef.current?.watchedMatrix;
              if (!showMath && m)
                setMatrixText(describeMatrix(m, worldRef.current));
              setShowMath(!showMath);
            }}
          >
            Math
          </DockButton>
        </Dock>
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {showMath ? (
          <InfoCard title="One fish's model matrix, live">
            <p className="mb-3">
              Each fish is placed with the 2021 matrix stack:{" "}
              <span className="font-mono text-xs">
                M = T · Ry · Rx · Rz · S
              </span>
              . The lit fish is the one shown. Its tail is a child of its body,
              so it adds its own Ry on top.
            </p>
            <pre className="overflow-x-auto rounded-xl bg-stone-100 p-3 font-mono text-[12px] leading-5 text-stone-800 dark:bg-stone-950 dark:text-stone-200">
              {matrixText || "Waiting for the next frame…"}
            </pre>
          </InfoCard>
        ) : (
          <InfoCard title="The math behind it">
            <p>
              Nothing here comes from a 3D library. Every fin and body is a
              sphere or cone placed with push, translate, rotate, scale and pop,
              the way the 2021 OpenGL code did it. Press{" "}
              <span className="font-medium">Math</span> to watch one fish&apos;s
              matrix change as it swims.
            </p>
          </InfoCard>
        )}
        <InfoCard title={`What the ${look.label} face-lift changes`}>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Soft sky and fill light in place of one flat light on black.
            </li>
            <li>
              Highlights, rim light and a paler belly, so the bodies read as
              round.
            </li>
            <li>
              {look.caustics > 0.3
                ? "Moving caustics, sun shafts and sand dunes."
                : look.id === "abyss"
                  ? "Fish and food that glow in deep water."
                  : "Soft shadows on a pale floor."}
            </li>
            <li>
              Eyes, sea grass and bubbles; the fish models and matrices are the
              same.
            </li>
          </ul>
        </InfoCard>
      </div>
    </div>
  );
}
