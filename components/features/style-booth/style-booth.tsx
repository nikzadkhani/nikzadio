"use client";

import * as tf from "@tensorflow/tfjs-core";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";
import {
  DockButton,
  Segmented,
  Stage,
  StatChip,
  dockButtonClass,
} from "@/features/playground";
import { SIZES, STYLE_SIZE, fitSize, stylize } from "./core";
import { initBackend, loadNets } from "./engine";
import { bitsPerPixel, quantize, toHex, type Rgb } from "./kmeans";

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

export type Mode = "style" | "colors";

/** Longest side a photo is redrawn at in Colors mode. */
export const COLORS_SIZE = 2048;
export const COLOR_RANGE = { min: 2, max: 64 } as const;

type Status =
  | { kind: "idle" }
  | { kind: "loading"; progress: number }
  | { kind: "painting" }
  | { kind: "error"; message: string };

type Result = {
  mode: Mode;
  ms: number;
  width: number;
  height: number;
  palette?: Rgb[];
  counts?: number[];
};

/** Longest side any photo is kept at once it is opened. */
export const PHOTO_MAX = COLORS_SIZE;

/**
 * Scale a big picture down to `max` on its longest side, so a 48MP phone
 * photo costs the same memory as a small one. Smaller pictures pass through.
 */
export function shrink(pic: Picture, max = PHOTO_MAX): Picture {
  if (Math.max(pic.width, pic.height) <= max) return pic;
  const { width, height } = fitSize(pic.width, pic.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pic.source, 0, 0, width, height);
  if ("close" in pic.source && typeof pic.source.close === "function") {
    pic.source.close();
  }
  return { source: canvas, width, height };
}

/** HEIC and HEIF are iPhone formats that only Safari can open. */
export function isHeic(file: File) {
  return /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

async function decode(blobOrUrl: Blob | string): Promise<Picture> {
  return shrink(await decodeFull(blobOrUrl));
}

async function decodeFull(blobOrUrl: Blob | string): Promise<Picture> {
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
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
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

function copyInto(target: HTMLCanvasElement | null, from: HTMLCanvasElement) {
  if (!target) return;
  target.width = from.width;
  target.height = from.height;
  target.getContext("2d")!.drawImage(from, 0, 0);
}

function openError(file: File) {
  return isHeic(file)
    ? "This browser can't open HEIC photos. Try Safari, or save the photo as a JPEG."
    : "That file didn't open as a picture. JPEG, PNG and WebP all work.";
}

/** Let React paint the "Painting" state before the main thread is busy. */
const nextPaint = () =>
  new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export function StyleBooth() {
  const [photo, setPhoto] = useState<Picture | null>(null);
  const [mode, setMode] = useState<Mode>("style");
  const [styleId, setStyleId] = useState<string>(PRESETS[0].id);
  const [customStyle, setCustomStyle] = useState<{
    pic: Picture;
    url: string;
  } | null>(null);
  const [strength, setStrength] = useState(100);
  const [quality, setQuality] = useState<keyof typeof SIZES>("fast");
  const [colors, setColors] = useState(8);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [result, setResult] = useState<Result | null>(null);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);
  const [canShare, setCanShare] = useState(false);

  const outRef = useRef<HTMLCanvasElement>(null);
  const origRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const styleCache = useRef(new Map<string, Picture>());
  // The photo's pixels at Colors size, kept while only the color count moves.
  const colorSource = useRef<{
    photo: Picture;
    canvas: HTMLCanvasElement;
    data: ImageData;
  } | null>(null);
  const busy = useRef(false);
  const loaded = useRef(false);
  const again = useRef(false);
  const latest = useRef({
    photo,
    mode,
    styleId,
    customStyle,
    strength,
    quality,
    colors,
  });
  latest.current = {
    photo,
    mode,
    styleId,
    customStyle,
    strength,
    quality,
    colors,
  };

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

  const paintStyle = useCallback(
    async (photo: Picture): Promise<Result | null> => {
      const { styleId, strength, quality } = latest.current;
      const stylePic = await getStyle(styleId);
      if (!stylePic) return null;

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
        return null;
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
      const style = toTensor(rasterize(stylePic, STYLE_SIZE, STYLE_SIZE, true));
      const t0 = performance.now();
      const out = stylize(nets, content, style, strength / 100);
      try {
        if (outRef.current) await tf.browser.toPixels(out, outRef.current);
      } finally {
        tf.dispose([out, content, style]);
      }
      const ms = performance.now() - t0;
      copyInto(origRef.current, contentCanvas);
      return { mode: "style", ms, width, height };
    },
    [getStyle]
  );

  const paintColors = useCallback(
    async (photo: Picture): Promise<Result | null> => {
      const { colors } = latest.current;
      setStatus({ kind: "painting" });
      await nextPaint();

      let src = colorSource.current;
      if (src?.photo !== photo) {
        const { width, height } = fitSize(
          photo.width,
          photo.height,
          COLORS_SIZE
        );
        const canvas = rasterize(photo, width, height);
        const data = canvas
          .getContext("2d", { willReadFrequently: true })!
          .getImageData(0, 0, width, height);
        src = colorSource.current = { photo, canvas, data };
      }
      const { width, height } = src.data;
      const t0 = performance.now();
      const q = quantize(src.data.data, colors);
      const ms = performance.now() - t0;
      const out = outRef.current;
      if (out) {
        out.width = width;
        out.height = height;
        out
          .getContext("2d")!
          .putImageData(new ImageData(q.pixels, width, height), 0, 0);
      }
      copyInto(origRef.current, src.canvas);
      return {
        mode: "colors",
        ms,
        width,
        height,
        palette: q.palette,
        counts: q.counts,
      };
    },
    []
  );

  const run = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      do {
        again.current = false;
        const { photo, mode } = latest.current;
        if (!photo) return;
        const r =
          mode === "colors"
            ? await paintColors(photo)
            : await paintStyle(photo);
        if (!r) return;
        setResult(r);
        setStatus({ kind: "idle" });
      } while (again.current);
    } catch (e) {
      console.error(e);
      setStatus({
        kind: "error",
        message:
          "Something went wrong with this one. Try a smaller photo or reload.",
      });
    } finally {
      busy.current = false;
    }
  }, [paintColors, paintStyle]);

  // Redraw whenever an input for the current mode changes (sliders are
  // debounced).
  const inputs =
    mode === "colors"
      ? `colors:${colors}`
      : `style:${styleId}:${strength}:${quality}:${customStyle?.url ?? ""}`;
  useEffect(() => {
    if (!photo) return;
    const t = setTimeout(run, 200);
    return () => clearTimeout(t);
  }, [photo, inputs, run]);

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
      setStatus({ kind: "error", message: openError(file) });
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
      setStatus({ kind: "error", message: openError(file) });
    }
  }

  async function loadSample() {
    setPhoto(await decode("/me.jpg"));
  }

  const fileName =
    result?.mode === "colors"
      ? `style-booth-${result.palette?.length ?? colors}-colors.png`
      : `style-booth-${styleId}.png`;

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
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Safari only lets share() open the share sheet straight from a tap, and
  // turning the canvas into a PNG takes long enough to lose that tap. So the
  // PNG is made as soon as a picture finishes, and the tap just shares it.
  const shareFile = useRef<File | null>(null);
  useEffect(() => {
    shareFile.current = null;
    if (!result || !canShare) return;
    let live = true;
    toBlob().then((blob) => {
      if (live && blob) {
        shareFile.current = new File([blob], fileName, { type: "image/png" });
      }
    });
    return () => {
      live = false;
    };
  }, [result, canShare, fileName]);

  async function share() {
    let file = shareFile.current;
    if (!file) {
      const blob = await toBlob();
      if (!blob) return;
      file = new File([blob], fileName, { type: "image/png" });
    }
    await navigator.share({ files: [file] }).catch(() => {});
  }

  const working = status.kind === "loading" || status.kind === "painting";
  const showing = !!photo && !!result;
  const styleName =
    styleId === "custom"
      ? "your style"
      : (PRESETS.find((p) => p.id === styleId)?.name ?? "");
  const workingText =
    status.kind === "loading"
      ? "Mixing the paints…"
      : mode === "colors"
        ? `Picking ${colors} colors`
        : `Painting in ${styleName}`;

  return (
    <div
      data-name="style-booth"
      className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-8"
    >
      {/* The picture: first on phones, the right-hand column on wide screens. */}
      <Stage
        label="Style booth"
        className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1"
      >
        <div
          className={cn(
            "relative flex items-center justify-center overflow-hidden rounded-lg bg-white dark:bg-stone-950",
            !showing && !camera && "aspect-[4/3]",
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
            aria-label={
              result?.mode === "colors"
                ? `Your photo redrawn in ${result.palette?.length ?? colors} colors`
                : `Your photo painted in the style of ${styleName}`
            }
            className={cn(
              "block h-auto max-h-[70vh] w-full object-contain transition-opacity duration-150 motion-reduce:transition-none",
              (!showing || comparing || camera) && "hidden",
              working && "opacity-60"
            )}
          />
          <canvas
            ref={origRef}
            aria-label="Your original photo"
            className={cn(
              "block h-auto max-h-[70vh] w-full object-contain",
              !(showing && comparing && !camera) && "hidden"
            )}
          />
          {!showing && !camera && (
            <p className="px-6 text-center text-sm text-stone-500 dark:text-stone-400">
              {photo && working ? workingText : "Your picture shows up here."}
            </p>
          )}
        </div>
      </Stage>

      {/* Controls and readouts: under the picture on phones, left on wide screens. */}
      <div className="space-y-6 lg:col-start-1 lg:row-start-1">
        <Field title="Photo">
          <div className="flex flex-wrap gap-2">
            {camera ? (
              <>
                <DockButton variant="primary" onClick={snap}>
                  Snap
                </DockButton>
                <DockButton onClick={stopCamera}>Cancel</DockButton>
              </>
            ) : (
              <>
                <DockButton
                  variant={photo ? "default" : "primary"}
                  onClick={loadSample}
                >
                  Try it on me
                </DockButton>
                <DockButton onClick={openCamera}>Take a photo</DockButton>
                <label
                  className={cn(
                    dockButtonClass(),
                    "cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-stone-900 dark:focus-within:outline-stone-100"
                  )}
                >
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => onPhotoFile(e.target.files?.[0])}
                  />
                </label>
              </>
            )}
          </div>
          {cameraError ? (
            <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">
              {cameraError}
            </p>
          ) : (
            !camera && (
              <p className="mt-2 text-xs leading-snug text-stone-500 dark:text-stone-400">
                JPEG, PNG and WebP photos of any size work, and HEIC works in
                Safari. Big photos are scaled down to fit.
              </p>
            )
          )}
        </Field>

        <Segmented
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "style", label: "Style" },
            { value: "colors", label: "Colors" },
          ]}
          className="max-w-xs"
        />

        {mode === "style" ? (
          <>
            <Field title="Style">
              <div className="grid grid-cols-5 gap-2">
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
                    "group relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed text-center text-[11px] transition-[border-color,box-shadow] duration-150 focus-within:ring-2 focus-within:ring-stone-900 dark:focus-within:ring-stone-100",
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
                      Yours
                    </span>
                  )}
                  {customStyle && (
                    <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-white">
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
            </Field>
            <Slider
              label="Strength"
              min={20}
              max={100}
              step={5}
              value={strength}
              onChange={setStrength}
              format={(v) => `${v}%`}
            />
            <Segmented
              label="Quality"
              value={quality}
              onChange={setQuality}
              options={[
                { value: "fast", label: "Fast" },
                { value: "sharp", label: "Sharp" },
              ]}
              className="max-w-xs"
            />
          </>
        ) : (
          <Slider
            label="Colors"
            min={COLOR_RANGE.min}
            max={COLOR_RANGE.max}
            step={1}
            value={colors}
            onChange={setColors}
            format={(v) => `${v}`}
          />
        )}

        {/* Readouts, kept off the picture. */}
        <div
          aria-live="polite"
          className={cn(
            "space-y-3 border-t border-stone-200 pt-4 dark:border-stone-800",
            !photo && status.kind !== "error" && "hidden"
          )}
        >
          {working ? (
            <div role="status" className="space-y-2">
              <div
                role="progressbar"
                aria-label={workingText}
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
                    "h-full bg-teal-700 transition-all dark:bg-teal-400",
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
                {workingText}
              </p>
            </div>
          ) : status.kind === "error" ? (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-red-700 dark:text-red-300"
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
          ) : result && photo ? (
            <Readout result={result} />
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!showing}
            className={cn(
              dockButtonClass({ pressed: comparing }),
              "select-none"
            )}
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
          <DockButton variant="primary" onClick={download} disabled={!showing}>
            Download
          </DockButton>
          {canShare && (
            <DockButton onClick={share} disabled={!showing}>
              Share
            </DockButton>
          )}
        </div>
      </div>
    </div>
  );
}

function Readout({ result }: { result: Result }) {
  const seconds = `${(result.ms / 1000).toFixed(result.ms < 1000 ? 2 : 1)} s`;
  const size = `${result.width} × ${result.height}`;
  if (result.mode === "style") {
    return (
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <StatChip tone="good" label="Painted in" value={seconds} />
        <StatChip label="Size" value={size} />
      </div>
    );
  }
  const palette = result.palette ?? [];
  const counts = result.counts ?? [];
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return (
    <>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <StatChip tone="good" label="Redrawn in" value={seconds} />
        <StatChip label="Colors" value={palette.length} />
        <StatChip label="Bits per pixel" value={bitsPerPixel(palette.length)} />
        <StatChip label="Size" value={size} />
      </div>
      <ul
        aria-label="Palette"
        className="flex h-6 w-full overflow-hidden rounded-md border border-stone-200 dark:border-stone-800"
      >
        {palette.map((c, i) => (
          <li
            key={i}
            title={toHex(c)}
            aria-label={`${toHex(c)}, ${Math.round((counts[i] / total) * 100)}%`}
            style={{
              backgroundColor: toHex(c),
              flexGrow: counts[i],
              flexBasis: 0,
              minWidth: 2,
            }}
          />
        ))}
      </ul>
    </>
  );
}

function Field({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className="mb-2 text-xs font-medium text-stone-500 dark:text-stone-400">
        {title}
      </h2>
      {children}
    </div>
  );
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  onChange,
  format,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between text-xs font-medium text-stone-500 dark:text-stone-400">
        <span>{label}</span>
        <span className="font-mono text-stone-900 tabular-nums dark:text-stone-100">
          {format(value)}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        className="w-full accent-teal-700 dark:accent-teal-400"
      />
    </label>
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
        "relative aspect-square overflow-hidden rounded-lg border text-[11px] transition-[border-color,box-shadow] duration-150",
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
      <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-white">
        {name}
      </span>
    </button>
  );
}
