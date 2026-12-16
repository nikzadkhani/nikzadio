"use client";

import * as tf from "@tensorflow/tfjs-core";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";
import {
  Dock,
  DockButton,
  DockDivider,
  Stage,
  StatChip,
} from "@/features/playground";
import { SIZES, STYLE_SIZE, fitSize, stylize } from "./core";
import { initBackend, loadNets } from "./engine";

type Picture = { source: CanvasImageSource; width: number; height: number };

export const PRESETS = [
  {
    id: "starry-night",
    name: "Starry Night",
    src: "/style-booth/starry-night.jpg",
  },
  { id: "udnie", name: "Udnie", src: "/style-booth/udnie.jpg" },
  { id: "pencil", name: "Pencil", src: "/style-booth/pencil.jpg" },
  { id: "neon", name: "Neon", src: "/style-booth/neon.jpg" },
] as const;

type Status =
  | { kind: "idle" }
  | { kind: "loading"; progress: number }
  | { kind: "painting" }
  | { kind: "done"; ms: number; backend: string }
  | { kind: "error"; message: string };

async function decode(blobOrUrl: Blob | string): Promise<Picture> {
  const blob =
    typeof blobOrUrl === "string"
      ? await (await fetch(blobOrUrl)).blob()
      : blobOrUrl;
  try {
    const bmp = await createImageBitmap(blob, {
      imageOrientation: "from-image",
    });
    return { source: bmp, width: bmp.width, height: bmp.height };
  } catch {
    // Older Safari: let an <img> decode it (it applies EXIF rotation too).
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return {
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Draw `pic` into a canvas of the given size, center-cropping if `square`. */
function rasterize(pic: Picture, w: number, h: number, square = false) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  if (square) {
    const s = Math.min(pic.width, pic.height);
    const sx = (pic.width - s) / 2;
    const sy = (pic.height - s) / 2;
    ctx.drawImage(pic.source, sx, sy, s, s, 0, 0, w, h);
  } else {
    ctx.drawImage(pic.source, 0, 0, w, h);
  }
  return canvas;
}

function toTensor(canvas: HTMLCanvasElement) {
  return tf.tidy(() =>
    tf.div(tf.cast(tf.browser.fromPixels(canvas), "float32"), 255)
  ) as tf.Tensor3D;
}

/** Let React paint the "Painting" state before the main thread is busy. */
const nextPaint = () =>
  new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export function StyleBooth() {
  const [photo, setPhoto] = useState<Picture | null>(null);
  const [styleId, setStyleId] = useState<string>(PRESETS[0].id);
  const [customStyle, setCustomStyle] = useState<{
    pic: Picture;
    url: string;
  } | null>(null);
  const [strength, setStrength] = useState(100);
  const [quality, setQuality] = useState<keyof typeof SIZES>("fast");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);
  const [canShare, setCanShare] = useState(false);

  const outRef = useRef<HTMLCanvasElement>(null);
  const origRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const styleCache = useRef(new Map<string, Picture>());
  const busy = useRef(false);
  const loaded = useRef(false);
  const again = useRef(false);
  const latest = useRef({ photo, styleId, customStyle, strength, quality });
  latest.current = { photo, styleId, customStyle, strength, quality };

  // Start fetching the backend early; the model loads on first use.
  useEffect(() => {
    initBackend().catch(() => {});
  }, []);

  const getStyle = useCallback(async (id: string) => {
    if (id === "custom") return latest.current.customStyle?.pic ?? null;
    const cached = styleCache.current.get(id);
    if (cached) return cached;
    const preset = PRESETS.find((p) => p.id === id)!;
    const pic = await decode(preset.src);
    styleCache.current.set(id, pic);
    return pic;
  }, []);

  const run = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      do {
        again.current = false;
        const { photo, styleId, strength, quality } = latest.current;
        if (!photo) return;
        const stylePic = await getStyle(styleId);
        if (!stylePic) return;

        if (!loaded.current) setStatus({ kind: "loading", progress: 0 });
        let nets;
        try {
          nets = await loadNets((p) =>
            setStatus({ kind: "loading", progress: p })
          );
        } catch (e) {
          console.error(e);
          setStatus({
            kind: "error",
            message:
              "The painter didn't finish downloading. Check your connection and try again.",
          });
          return;
        }
        loaded.current = true;
        setStatus({ kind: "painting" });
        await nextPaint();

        const { width, height } = fitSize(
          photo.width,
          photo.height,
          SIZES[quality]
        );
        const contentCanvas = rasterize(photo, width, height);
        const content = toTensor(contentCanvas);
        const style = toTensor(
          rasterize(stylePic, STYLE_SIZE, STYLE_SIZE, true)
        );
        const t0 = performance.now();
        const out = stylize(nets, content, style, strength / 100);
        try {
          if (outRef.current) await tf.browser.toPixels(out, outRef.current);
        } finally {
          tf.dispose([out, content, style]);
        }
        const ms = performance.now() - t0;
        const orig = origRef.current;
        if (orig) {
          orig.width = width;
          orig.height = height;
          orig.getContext("2d")!.drawImage(contentCanvas, 0, 0);
        }
        setStatus({ kind: "done", ms, backend: tf.getBackend() });
      } while (again.current);
    } catch (e) {
      console.error(e);
      setStatus({
        kind: "error",
        message:
          "Something went wrong painting this one. Try a smaller photo or reload.",
      });
    } finally {
      busy.current = false;
    }
  }, [getStyle]);

  // Re-paint whenever an input changes (the slider is debounced).
  useEffect(() => {
    if (!photo) return;
    const t = setTimeout(run, 200);
    return () => clearTimeout(t);
  }, [photo, styleId, customStyle, strength, quality, run]);

  useEffect(() => {
    try {
      const probe = new File([new Uint8Array(1)], "x.png", {
        type: "image/png",
      });
      setCanShare(!!navigator.canShare?.({ files: [probe] }));
    } catch {
      setCanShare(false);
    }
  }, []);

  // Camera
  const stopCamera = useCallback(() => {
    setCamera((s) => {
      s?.getTracks().forEach((t) => t.stop());
      return null;
    });
  }, []);
  useEffect(() => () => camera?.getTracks().forEach((t) => t.stop()), [camera]);
  useEffect(() => {
    if (camera && videoRef.current) {
      videoRef.current.srcObject = camera;
      videoRef.current.play().catch(() => {});
    }
  }, [camera]);

  async function openCamera() {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 } },
        audio: false,
      });
      setCamera(stream);
    } catch {
      setCameraError(
        "Couldn't open the camera. You can upload a photo instead."
      );
    }
  }

  function snap() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext("2d")!;
    // Match the mirrored preview, like a selfie.
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0);
    setPhoto({ source: c, width: c.width, height: c.height });
    stopCamera();
  }

  async function onPhotoFile(file?: File) {
    if (!file) return;
    try {
      setPhoto(await decode(file));
    } catch {
      setStatus({
        kind: "error",
        message: "That file didn't open as a picture.",
      });
    }
  }

  async function onStyleFile(file?: File) {
    if (!file) return;
    try {
      const pic = await decode(file);
      if (customStyle) URL.revokeObjectURL(customStyle.url);
      setCustomStyle({ pic, url: URL.createObjectURL(file) });
      setStyleId("custom");
    } catch {
      setStatus({
        kind: "error",
        message: "That file didn't open as a picture.",
      });
    }
  }

  async function loadSample() {
    setPhoto(await decode("/me.jpg"));
  }

  function toBlob() {
    return new Promise<Blob | null>(
      (r) => outRef.current?.toBlob(r, "image/png") ?? r(null)
    );
  }

  async function download() {
    const blob = await toBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `style-booth-${styleId}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Safari only lets share() open the share sheet straight from a tap, and
  // turning the canvas into a PNG takes long enough to lose that tap. So the
  // PNG is made as soon as a painting finishes, and the tap just shares it.
  const shareFile = useRef<File | null>(null);
  const doneAt = status.kind === "done" ? status.ms : null;
  useEffect(() => {
    shareFile.current = null;
    if (doneAt === null || !canShare) return;
    let live = true;
    toBlob().then((blob) => {
      if (live && blob) {
        shareFile.current = new File([blob], `style-booth-${styleId}.png`, {
          type: "image/png",
        });
      }
    });
    return () => {
      live = false;
    };
  }, [doneAt, canShare, styleId]);

  async function share() {
    let file = shareFile.current;
    if (!file) {
      const blob = await toBlob();
      if (!blob) return;
      file = new File([blob], `style-booth-${styleId}.png`, {
        type: "image/png",
      });
    }
    await navigator.share({ files: [file] }).catch(() => {});
  }

  const working = status.kind === "loading" || status.kind === "painting";
  const hasResult = !!photo && (status.kind === "done" || working);
  const done = status.kind === "done";
  const styleName =
    styleId === "custom"
      ? "your style"
      : (PRESETS.find((p) => p.id === styleId)?.name ?? "");

  return (
    <div data-name="style-booth">
      <Stage label="Style booth">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-6">
          {/* The painting comes first: it is what people came for. */}
          <div
            className={cn(
              "relative flex min-h-64 items-center justify-center overflow-hidden rounded-lg bg-white dark:bg-stone-950",
              !hasResult && !camera && "aspect-[16/10]",
              camera && "aspect-video"
            )}
          >
            {camera && (
              <video
                ref={videoRef}
                playsInline
                muted
                aria-label="Camera preview"
                className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
              />
            )}
            <canvas
              ref={outRef}
              aria-label={`Your photo painted in the style of ${styleName}`}
              className={cn(
                "block h-auto max-h-[70vh] w-full object-contain",
                (!hasResult || comparing || camera) && "hidden"
              )}
            />
            <canvas
              ref={origRef}
              aria-label="Your original photo"
              className={cn(
                "block h-auto max-h-[70vh] w-full object-contain",
                !(hasResult && comparing) && "hidden"
              )}
            />

            {!photo && !camera && (
              <div className="flex flex-col items-center gap-4 px-6 text-center">
                <p className="max-w-xs text-stone-600 dark:text-stone-300">
                  Start with a photo. It stays on this device.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <StartButton primary onClick={loadSample}>
                    Try it on me
                  </StartButton>
                  <StartButton onClick={openCamera}>Take a photo</StartButton>
                  <label className={startClass(false)}>
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => onPhotoFile(e.target.files?.[0])}
                    />
                  </label>
                </div>
                {cameraError && (
                  <p className="text-sm text-stone-500 dark:text-stone-400">
                    {cameraError}
                  </p>
                )}
              </div>
            )}

            {done && !camera && (
              <>
                <div className="absolute top-3 left-3">
                  <StatChip
                    tone="good"
                    label="Painted"
                    value={`${(status.ms / 1000).toFixed(1)} s on your device`}
                  />
                </div>
                <button
                  type="button"
                  className="absolute bottom-3 left-3 rounded-full border border-stone-200 bg-white/85 px-3 py-1.5 text-xs font-medium text-stone-800 backdrop-blur select-none hover:bg-white dark:border-stone-700 dark:bg-stone-900/80 dark:text-stone-100 dark:hover:bg-stone-800"
                  onPointerDown={() => setComparing(true)}
                  onPointerUp={() => setComparing(false)}
                  onPointerLeave={() => setComparing(false)}
                  onPointerCancel={() => setComparing(false)}
                  onContextMenu={(e) => e.preventDefault()}
                  onKeyDown={(e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      setComparing(true);
                    }
                  }}
                  onKeyUp={() => setComparing(false)}
                  onBlur={() => setComparing(false)}
                  aria-pressed={comparing}
                >
                  {comparing ? "Showing original" : "Hold to see original"}
                </button>
              </>
            )}

            {status.kind === "error" && (
              <div
                role="alert"
                className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-red-50 px-3 py-2 text-center text-sm text-red-700 dark:bg-red-950/60 dark:text-red-300"
              >
                <span>{status.message}</span>
                <button
                  type="button"
                  onClick={run}
                  className="font-medium underline underline-offset-4"
                >
                  Try again
                </button>
              </div>
            )}

            {working && (
              <div
                role="status"
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/70 backdrop-blur-sm dark:bg-stone-950/70"
              >
                <div
                  role="progressbar"
                  aria-label={
                    status.kind === "loading"
                      ? "Downloading the painter"
                      : "Painting"
                  }
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={
                    status.kind === "loading"
                      ? Math.round(status.progress * 100)
                      : undefined
                  }
                  className="h-1 w-40 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800"
                >
                  <div
                    className={cn(
                      "h-full bg-teal-700 transition-all",
                      status.kind === "painting" && "w-full animate-pulse"
                    )}
                    style={
                      status.kind === "loading"
                        ? { width: `${Math.round(status.progress * 100)}%` }
                        : undefined
                    }
                  />
                </div>
                <p className="text-sm text-stone-600 dark:text-stone-300">
                  {status.kind === "loading"
                    ? "Loading the painter (6 MB, once)"
                    : `Painting in ${styleName}`}
                </p>
              </div>
            )}
          </div>

          {/* Styles */}
          <div className="space-y-3">
            <h2 className="text-sm font-medium text-stone-900 dark:text-stone-100">
              Style
            </h2>
            <div className="grid grid-cols-5 gap-2 lg:grid-cols-2 lg:gap-3">
              {PRESETS.map((p) => (
                <StyleTile
                  key={p.id}
                  name={p.name}
                  src={p.src}
                  selected={styleId === p.id}
                  onClick={() => setStyleId(p.id)}
                />
              ))}
              <label
                className={cn(
                  "group relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed text-center text-[11px] transition-[border-color,box-shadow] duration-150 focus-within:ring-2 focus-within:ring-stone-900 lg:col-span-2 lg:aspect-[3/1] lg:text-xs dark:focus-within:ring-stone-100",
                  styleId === "custom"
                    ? "border-stone-900 ring-2 ring-stone-900 dark:border-stone-100 dark:ring-stone-100"
                    : "border-stone-300 hover:border-stone-500 dark:border-stone-700 dark:hover:border-stone-500"
                )}
              >
                {customStyle ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={customStyle.url}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <span className="px-1 leading-tight text-stone-500 dark:text-stone-400">
                    <span className="lg:hidden">Yours</span>
                    <span className="hidden lg:inline">
                      Use any picture as the style
                    </span>
                  </span>
                )}
                {customStyle && (
                  <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-white lg:py-1">
                    Yours
                  </span>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label="Use any picture as the style"
                  onChange={(e) => onStyleFile(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
        </div>
        {/* Room for the dock that overlaps the stage's bottom edge. */}
        <div className="h-6" />
      </Stage>

      <Dock label="Style booth controls">
        {camera ? (
          <>
            <DockButton variant="primary" onClick={snap}>
              Snap
            </DockButton>
            <DockButton onClick={stopCamera}>Cancel</DockButton>
          </>
        ) : (
          <>
            <DockButton onClick={openCamera}>Take a photo</DockButton>
            <label className="inline-flex min-h-9 cursor-pointer items-center rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-within:ring-2 focus-within:ring-teal-500 hover:bg-stone-800 hover:text-white dark:hover:bg-stone-200 dark:hover:text-stone-900">
              Upload
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => onPhotoFile(e.target.files?.[0])}
              />
            </label>
            <DockDivider />
            <label className="inline-flex min-h-9 items-center gap-2 px-2 text-sm">
              <span>Strength</span>
              <input
                type="range"
                min={20}
                max={100}
                step={5}
                value={strength}
                onChange={(e) => setStrength(+e.target.value)}
                className="w-24 accent-teal-500 sm:w-28"
              />
              <span className="w-9 text-right text-xs tabular-nums">
                {strength}%
              </span>
            </label>
            <DockDivider />
            {(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((q) => (
              <DockButton
                key={q}
                pressed={quality === q}
                onClick={() => setQuality(q)}
                className="capitalize"
              >
                {q}
              </DockButton>
            ))}
            <DockDivider />
            <DockButton variant="primary" onClick={download} disabled={!done}>
              Download
            </DockButton>
            {canShare && (
              <DockButton onClick={share} disabled={!done}>
                Share
              </DockButton>
            )}
          </>
        )}
      </Dock>
    </div>
  );
}

function startClass(primary: boolean) {
  return cn(
    "inline-flex min-h-10 cursor-pointer items-center rounded-full px-4 text-sm font-medium transition-colors select-none focus-within:ring-2 focus-within:ring-teal-700",
    primary
      ? "bg-teal-700 text-white hover:bg-teal-600"
      : "border border-stone-300 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-900"
  );
}

function StartButton({
  primary = false,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      type="button"
      className={cn(startClass(primary), className)}
      {...props}
    />
  );
}

function StyleTile({
  name,
  src,
  selected,
  onClick,
}: {
  name: string;
  src: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={name}
      className={cn(
        "relative aspect-square overflow-hidden rounded-lg border text-[11px] transition-[border-color,box-shadow] duration-150 lg:text-xs",
        selected
          ? "border-stone-900 ring-2 ring-stone-900 dark:border-stone-100 dark:ring-stone-100"
          : "border-stone-200 hover:border-stone-500 dark:border-stone-800 dark:hover:border-stone-500"
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-white lg:py-1">
        {name}
      </span>
    </button>
  );
}
