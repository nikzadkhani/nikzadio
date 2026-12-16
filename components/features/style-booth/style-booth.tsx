"use client";

import * as tf from "@tensorflow/tfjs-core";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";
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
        const nets = await loadNets((p) =>
          setStatus({ kind: "loading", progress: p })
        );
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

  async function useSample() {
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

  async function share() {
    const blob = await toBlob();
    if (!blob) return;
    const file = new File([blob], `style-booth-${styleId}.png`, {
      type: "image/png",
    });
    await navigator.share({ files: [file] }).catch(() => {});
  }

  const working = status.kind === "loading" || status.kind === "painting";
  const hasResult = !!photo && (status.kind === "done" || working);

  return (
    <div className="space-y-10" data-name="style-booth">
      {/* 1. Photo */}
      <section className="space-y-4">
        <h2 className="font-mono text-xs tracking-widest text-stone-500 uppercase dark:text-stone-400">
          1. Your photo
        </h2>
        {camera ? (
          <div className="space-y-3">
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-video w-full -scale-x-100 rounded-2xl bg-stone-200 object-cover dark:bg-stone-900"
            />
            <div className="flex gap-2">
              <Button primary onClick={snap}>
                Snap
              </Button>
              <Button onClick={stopCamera}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button primary onClick={openCamera}>
              Take a photo
            </Button>
            <label className={buttonClass(false)}>
              Upload a photo
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => onPhotoFile(e.target.files?.[0])}
              />
            </label>
            <Button onClick={useSample}>Try it on me</Button>
          </div>
        )}
        {cameraError && (
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {cameraError}
          </p>
        )}
      </section>

      {/* 2. Style */}
      <section className="space-y-4">
        <h2 className="font-mono text-xs tracking-widest text-stone-500 uppercase dark:text-stone-400">
          2. Pick a style
        </h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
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
              "group relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed text-center text-xs transition-all",
              styleId === "custom"
                ? "border-stone-900 ring-2 ring-stone-900 dark:border-stone-100 dark:ring-stone-100"
                : "border-stone-300 hover:border-stone-500 dark:border-stone-700"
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
              <span className="px-2 text-stone-500 dark:text-stone-400">
                Any picture as a style
              </span>
            )}
            {customStyle && (
              <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-white">
                Yours
              </span>
            )}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => onStyleFile(e.target.files?.[0])}
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <label className="flex flex-1 items-center gap-3 text-sm text-stone-600 dark:text-stone-300">
            <span className="w-16 shrink-0">Strength</span>
            <input
              type="range"
              min={20}
              max={100}
              step={5}
              value={strength}
              onChange={(e) => setStrength(+e.target.value)}
              className="w-full accent-stone-900 dark:accent-stone-100"
            />
            <span className="w-10 text-right tabular-nums">{strength}%</span>
          </label>
          <div className="flex items-center gap-1 text-sm">
            {(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuality(q)}
                className={cn(
                  "rounded-full px-3 py-1.5 capitalize transition-colors",
                  quality === q
                    ? "bg-stone-900 text-stone-100 dark:bg-stone-100 dark:text-stone-900"
                    : "text-stone-500 hover:bg-stone-200 dark:hover:bg-stone-800"
                )}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Result */}
      <section className="space-y-4">
        <h2 className="font-mono text-xs tracking-widest text-stone-500 uppercase dark:text-stone-400">
          3. Your painting
        </h2>
        <div
          className={cn(
            "relative flex min-h-48 items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-stone-50 dark:border-stone-800 dark:bg-stone-950",
            !hasResult && "aspect-[4/3]"
          )}
        >
          <canvas
            ref={outRef}
            aria-label="Stylized photo"
            className={cn(
              "h-auto max-w-full",
              (!hasResult || comparing) && "hidden"
            )}
          />
          <canvas
            ref={origRef}
            aria-label="Original photo"
            className={cn(
              "h-auto max-w-full",
              !(hasResult && comparing) && "hidden"
            )}
          />
          {!photo && (
            <p className="px-6 text-center text-sm text-stone-500 dark:text-stone-400">
              Take or upload a photo and it shows up here.
            </p>
          )}
          {working && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-stone-50/70 backdrop-blur-sm dark:bg-stone-950/70">
              <div className="h-1 w-40 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
                <div
                  className={cn(
                    "h-full bg-stone-900 transition-all dark:bg-stone-100",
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
                  : "Painting"}
              </p>
            </div>
          )}
        </div>

        {status.kind === "error" && (
          <p className="text-sm text-red-600 dark:text-red-400">
            {status.message}
          </p>
        )}

        {status.kind === "done" && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onPointerDown={() => setComparing(true)}
              onPointerUp={() => setComparing(false)}
              onPointerLeave={() => setComparing(false)}
              onKeyDown={(e) => e.key === " " && setComparing(true)}
              onKeyUp={() => setComparing(false)}
            >
              Hold to see original
            </Button>
            <Button primary onClick={download}>
              Download
            </Button>
            {canShare && <Button onClick={share}>Share</Button>}
            <span className="ml-auto text-xs text-stone-500 tabular-nums dark:text-stone-400">
              Painted in {(status.ms / 1000).toFixed(1)} s on your device
            </span>
          </div>
        )}
      </section>
    </div>
  );
}

function buttonClass(primary: boolean) {
  return cn(
    "inline-flex cursor-pointer items-center rounded-full px-4 py-2 text-sm font-medium transition-colors select-none",
    primary
      ? "bg-stone-900 text-stone-100 hover:bg-stone-700 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300"
      : "border border-stone-300 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-900"
  );
}

function Button({
  primary = false,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      type="button"
      className={cn(buttonClass(primary), className)}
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
      className={cn(
        "relative aspect-square overflow-hidden rounded-xl border text-xs transition-all",
        selected
          ? "border-stone-900 ring-2 ring-stone-900 dark:border-stone-100 dark:ring-stone-100"
          : "border-stone-200 hover:border-stone-500 dark:border-stone-800"
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-white">
        {name}
      </span>
    </button>
  );
}
