"use client";

import * as tf from "@tensorflow/tfjs-core";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";
import {
  ActionButton,
  Choice,
  ControlGroup,
  ControlRow,
  IconButton,
  PlayCard,
  Readouts,
  actionButtonClass,
  motion,
} from "@/features/playground";
import { SIZES, STYLE_SIZE, fitSize, stylize } from "./core";
import { initBackend, loadNets, netsProgress } from "./engine";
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

/**
 * What the booth is doing. Waits that report their own progress (the model
 * download) carry it; the rest carry a guess at how long they take, so the
 * bar can fill at about the right pace.
 */
type Status =
  | { kind: "idle" }
  | { kind: "opening"; what: "photo" | "style"; expectMs: number }
  | { kind: "camera" }
  | { kind: "loading"; progress: number }
  | { kind: "painting"; expectMs: number; job: number }
  | { kind: "error"; message: string; retry: boolean };

/** First guesses at how long a picture takes, replaced once one finishes. */
const FIRST_GUESS: Record<string, number> = {
  "style:fast": 2500,
  "style:sharp": 6000,
  colors: 400,
};

const jobKey = (mode: Mode, quality: keyof typeof SIZES) =>
  mode === "colors" ? "colors" : `style:${quality}`;

/** A rough time to open a photo of this many bytes. */
export const openGuess = (bytes: number) => Math.round(300 + bytes / 4000);

type Result = {
  photo: Picture;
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
  const previewRef = useRef<HTMLCanvasElement>(null);
  const guesses = useRef({ ...FIRST_GUESS });
  // How long to wait before redrawing after an input changes: sliders wait
  // for the hand to settle, buttons and new photos go at once.
  const delay = useRef(200);
  const jobs = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const styleCache = useRef(new Map<string, Picture>());
  // The photo's pixels at Colors size, kept while only the color count moves.
  const colorSource = useRef<{
    photo: Picture;
    canvas: HTMLCanvasElement;
    data: ImageData;
  } | null>(null);
  const busy = useRef(false);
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
      const expectMs = guesses.current[jobKey("style", quality)];
      const job = ++jobs.current;
      setStatus({ kind: "painting", expectMs, job });
      const stylePic = await getStyle(styleId);
      if (!stylePic) return null;

      const downloading = netsProgress() < 1;
      if (downloading) {
        setStatus({ kind: "loading", progress: netsProgress() });
      }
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
          retry: true,
        });
        return null;
      }
      setStatus({
        kind: "painting",
        expectMs,
        job: downloading ? ++jobs.current : job,
      });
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
      return { photo, mode: "style", ms, width, height };
    },
    [getStyle]
  );

  const paintColors = useCallback(
    async (photo: Picture): Promise<Result | null> => {
      const { colors } = latest.current;
      setStatus({
        kind: "painting",
        expectMs: guesses.current.colors,
        job: ++jobs.current,
      });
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
        photo,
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
        const { photo, mode, quality } = latest.current;
        if (!photo) return;
        const r =
          mode === "colors"
            ? await paintColors(photo)
            : await paintStyle(photo);
        if (!r) return;
        guesses.current[jobKey(r.mode, quality)] = Math.max(150, r.ms * 1.3);
        setResult(r);
        setStatus({ kind: "idle" });
      } while (again.current);
    } catch (e) {
      console.error(e);
      setStatus({
        kind: "error",
        message:
          "Something went wrong with this one. Try a smaller photo or reload.",
        retry: true,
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
    const t = setTimeout(run, delay.current);
    delay.current = 200;
    return () => clearTimeout(t);
  }, [photo, inputs, run]);

  /** Change an input that should redraw straight away. */
  const now =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      delay.current = 0;
      set(v);
    };

  // Show the photo itself, dimmed, while its first picture is being made.
  useEffect(() => {
    const c = previewRef.current;
    if (!photo || !c) return;
    const { width, height } = fitSize(photo.width, photo.height, 1024);
    c.width = width;
    c.height = height;
    try {
      c.getContext("2d")?.drawImage(photo.source, 0, 0, width, height);
    } catch {
      // Nothing to show until the first picture lands.
    }
  }, [photo]);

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
    setStatus({ kind: "camera" });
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
    } finally {
      setStatus({ kind: "idle" });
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
    delay.current = 0;
    setPhoto({ source: c, width: c.width, height: c.height });
    stopCamera();
  }

  async function openPhoto(source: File | string, expectMs: number) {
    setCameraError(null);
    setStatus({ kind: "opening", what: "photo", expectMs });
    // Start the model download while the photo opens.
    if (latest.current.mode === "style") loadNets().catch(() => {});
    try {
      const pic = await decode(source);
      delay.current = 0;
      setPhoto(pic);
    } catch {
      setStatus({
        kind: "error",
        retry: false,
        message:
          typeof source === "string"
            ? "The sample photo didn't load. Check your connection and try again."
            : openError(source),
      });
    }
  }

  function onPhotoFile(file?: File) {
    if (file) openPhoto(file, openGuess(file.size));
  }

  async function onStyleFile(file?: File) {
    if (!file) return;
    setStatus({
      kind: "opening",
      what: "style",
      expectMs: openGuess(file.size),
    });
    try {
      const pic = await decode(file);
      if (customStyle) URL.revokeObjectURL(customStyle.url);
      delay.current = 0;
      setCustomStyle({ pic, url: URL.createObjectURL(file) });
      setStyleId("custom");
      if (!photo) setStatus({ kind: "idle" });
    } catch {
      setStatus({ kind: "error", message: openError(file), retry: false });
    }
  }

  function loadSample() {
    openPhoto("/me.jpg", 400);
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

  const working =
    status.kind === "opening" ||
    status.kind === "camera" ||
    status.kind === "loading" ||
    status.kind === "painting";
  // The finished picture for this photo, even if a newer one is on its way.
  const showing = !!photo && result?.photo === photo && !camera;
  const aspect = camera
    ? 16 / 9
    : photo
      ? photo.width / photo.height
      : status.kind === "camera"
        ? 16 / 9
        : 4 / 3;
  const styleName =
    styleId === "custom"
      ? "your style"
      : (PRESETS.find((p) => p.id === styleId)?.name ?? "");
  const workingText =
    status.kind === "opening"
      ? status.what === "photo"
        ? "Opening your photo…"
        : "Opening the style picture…"
      : status.kind === "camera"
        ? "Starting the camera…"
        : status.kind === "loading"
          ? "Downloading the style model…"
          : mode === "colors"
            ? `Picking ${colors} colors…`
            : `Painting in ${styleName}…`;

  const uploadClass = cn(
    actionButtonClass({ variant: "secondary" }),
    "flex-1 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-700 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 dark:focus-within:outline-teal-400"
  );

  const holdHandlers = {
    onPointerDown: () => setComparing(true),
    onPointerUp: () => setComparing(false),
    onPointerLeave: () => setComparing(false),
    onPointerCancel: () => setComparing(false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setComparing(true);
      }
    },
    onKeyUp: () => setComparing(false),
    onBlur: () => setComparing(false),
  };

  const controls = (
    <>
      <ControlGroup title="Photo">
        {camera ? (
          <ControlRow>
            <ActionButton variant="primary" className="flex-1" onClick={snap}>
              Snap
            </ActionButton>
            <ActionButton onClick={stopCamera}>Cancel</ActionButton>
          </ControlRow>
        ) : (
          <>
            <ActionButton
              variant={photo ? "secondary" : "primary"}
              block
              onClick={loadSample}
              disabled={working}
            >
              Try it on me
            </ActionButton>
            <ControlRow className="flex-nowrap">
              <label className={uploadClass}>
                {icon.upload}
                Upload
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={working}
                  onChange={(e) => {
                    onPhotoFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <IconButton
                label="Take a photo"
                onClick={openCamera}
                disabled={working}
              >
                {icon.camera}
              </IconButton>
            </ControlRow>
          </>
        )}
        <p className="text-xs leading-snug text-stone-500 dark:text-stone-400">
          {cameraError ??
            "JPEG, PNG and WebP photos of any size work, and HEIC works in Safari. Big photos are scaled down to fit."}
        </p>
      </ControlGroup>

      <Choice
        label="Mode"
        value={mode}
        onChange={now(setMode)}
        options={[
          { value: "style", label: "Style", disabled: working },
          { value: "colors", label: "Colors", disabled: working },
        ]}
      />

      {mode === "style" ? (
        <>
          <ControlGroup title="Style">
            <div className="grid grid-cols-5 gap-1.5 lg:grid-cols-3">
              {PRESETS.map((p) => (
                <StyleTile
                  key={p.id}
                  name={p.name}
                  src={p.src}
                  selected={styleId === p.id}
                  disabled={working}
                  onClick={() => now(setStyleId)(p.id)}
                />
              ))}
              <label
                className={cn(
                  motion,
                  "relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-md border border-dashed text-center text-[11px] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-700 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 dark:focus-within:outline-teal-400",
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
                  disabled={working}
                  onChange={(e) => {
                    onStyleFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </ControlGroup>
          <Slider
            label="Strength"
            min={20}
            max={100}
            step={5}
            value={strength}
            onChange={setStrength}
            format={(v) => `${v}%`}
          />
          <Choice
            label="Quality"
            value={quality}
            onChange={now(setQuality)}
            options={[
              { value: "fast", label: "Fast", disabled: working },
              { value: "sharp", label: "Sharp", disabled: working },
            ]}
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

      <ControlGroup title="Your picture">
        <ControlRow className="flex-nowrap">
          <ActionButton
            className="flex-1"
            icon={icon.download}
            onClick={download}
            disabled={!showing || working}
          >
            Download
          </ActionButton>
          <IconButton
            label="Hold to see original"
            pressed={comparing}
            disabled={!showing || working}
            className="select-none"
            {...holdHandlers}
          >
            {icon.compare}
          </IconButton>
          {canShare && (
            <IconButton
              label="Share"
              onClick={share}
              disabled={!showing || working}
            >
              {icon.share}
            </IconButton>
          )}
        </ControlRow>
        {/* Readouts hold their place while a picture is on its way, so
            nothing below them moves. */}
        {photo && (
          <div
            className={cn(
              motion,
              "flex flex-col gap-2",
              (working || !showing) && "opacity-50"
            )}
          >
            <BoothReadouts
              mode={mode}
              result={result?.mode === mode ? result : null}
            />
          </div>
        )}
      </ControlGroup>
    </>
  );

  return (
    <div data-name="style-booth" aria-busy={working}>
      <PlayCard label="Style booth" controls={controls}>
        {/* Sized to the photo as soon as it opens, so nothing moves when the
            picture lands. */}
        <div
          data-name="style-booth-frame"
          style={{ aspectRatio: aspect }}
          className="relative mx-auto max-h-[70vh] w-full overflow-hidden rounded-lg bg-white dark:bg-stone-950"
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
            ref={previewRef}
            aria-hidden
            className={cn(
              "absolute inset-0 h-full w-full object-contain opacity-50",
              (!photo || showing || camera) && "hidden"
            )}
          />
          <canvas
            ref={outRef}
            aria-label={
              result?.mode === "colors"
                ? `Your photo redrawn in ${result.palette?.length ?? colors} colors`
                : `Your photo painted in the style of ${styleName}`
            }
            className={cn(
              motion,
              "absolute inset-0 h-full w-full object-contain",
              (!showing || comparing) && "hidden",
              working && "opacity-50"
            )}
          />
          <canvas
            ref={origRef}
            aria-label="Your original photo"
            className={cn(
              "absolute inset-0 h-full w-full object-contain",
              !(showing && comparing) && "hidden"
            )}
          />
          {!photo && !camera && (
            <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-stone-500 dark:text-stone-400">
              {!working && "Your picture shows up here."}
            </p>
          )}
        </div>

        {/* What the booth is doing right now, under the picture so it stays
            in view on a phone. The row keeps its height once a photo is in. */}
        {(photo || status.kind !== "idle") && (
          <div className="mt-3 flex min-h-5 items-center gap-3 text-xs text-stone-600 dark:text-stone-300">
            {working ? (
              <Progress
                key={status.kind === "painting" ? status.job : status.kind}
                status={status}
                label={workingText}
              />
            ) : status.kind === "error" ? (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-red-700 dark:text-red-300"
              >
                <span>{status.message}</span>
                {status.retry && photo && (
                  <button
                    type="button"
                    onClick={run}
                    className="font-medium underline underline-offset-4"
                  >
                    Try again
                  </button>
                )}
              </div>
            ) : null}
          </div>
        )}
      </PlayCard>
    </div>
  );
}

const svg = {
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const icon = {
  upload: (
    <svg {...svg}>
      <path d="M8 10.5V2.5M5 5.5l3-3 3 3M2.5 10.5v2a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2" />
    </svg>
  ),
  download: (
    <svg {...svg}>
      <path d="M8 2.5v8M5 7.5l3 3 3-3M2.5 10.5v2a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2" />
    </svg>
  ),
  camera: (
    <svg {...svg}>
      <path d="M2 5.5a1 1 0 0 1 1-1h2l1-1.5h4l1 1.5h2a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" />
      <circle cx="8" cy="8.5" r="2.25" />
    </svg>
  ),
  compare: (
    <svg {...svg}>
      <rect x="2" y="3" width="12" height="10" rx="1" />
      <path d="M8 3v10" />
      <path
        d="M8 3h5a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H8z"
        fill="currentColor"
        stroke="none"
        opacity=".35"
      />
    </svg>
  ),
  share: (
    <svg {...svg}>
      <path d="M8 9.5V2.5M5.5 5 8 2.5 10.5 5M4.5 7.5h-1a1 1 0 0 0-1 1V13a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V8.5a1 1 0 0 0-1-1h-1" />
    </svg>
  ),
};

/** A thin bar and a few words for the wait under way. */
function Progress({ status, label }: { status: Status; label: string }) {
  // Measured: the model download. Guessed: everything else, filling to 90%
  // over the time it usually takes and finishing when the work does.
  const measured = status.kind === "loading" ? status.progress : null;
  const expectMs =
    status.kind === "painting" || status.kind === "opening"
      ? status.expectMs
      : null;
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setStarted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const fill = measured ?? (expectMs && started ? 0.9 : 0.04);
  return (
    <div role="status" className="flex min-w-0 items-center gap-3">
      <div
        hidden={status.kind === "camera"}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={
          measured === null ? undefined : Math.round(measured * 100)
        }
        className="h-1 w-20 shrink-0 overflow-hidden rounded-full bg-stone-200 sm:w-28 dark:bg-stone-800"
      >
        {/* transform, so the bar keeps moving while the page is busy */}
        <div
          className="h-full w-full origin-left bg-stone-900 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none dark:bg-stone-100"
          style={{
            transform: `scaleX(${fill})`,
            transitionProperty: "transform",
            transitionDuration: `${measured === null ? (expectMs ?? 0) : 150}ms`,
          }}
        />
      </div>
      <span className="truncate">{label}</span>
      {measured !== null && (
        <span
          aria-hidden
          className="font-mono text-stone-900 tabular-nums dark:text-stone-100"
        >
          {Math.round(measured * 100)}%
        </span>
      )}
    </div>
  );
}

function BoothReadouts({
  mode,
  result,
}: {
  mode: Mode;
  result: Result | null;
}) {
  // Before the first picture the labels show with dashes, so the space is
  // already there when the numbers arrive.
  const dash = "–";
  const seconds = result
    ? `${(result.ms / 1000).toFixed(result.ms < 1000 ? 2 : 1)} s`
    : dash;
  const size = result ? `${result.width} × ${result.height}` : dash;
  if (mode === "style") {
    return (
      <Readouts
        items={[
          { label: "Painted in", value: seconds, tone: "good" },
          { label: "Size", value: size },
        ]}
      />
    );
  }
  const palette = result?.palette ?? [];
  const counts = result?.counts ?? [];
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return (
    <>
      <Readouts
        items={[
          { label: "Redrawn in", value: seconds, tone: "good" },
          { label: "Colors", value: result ? palette.length : dash },
          {
            label: "Bits per pixel",
            value: result ? bitsPerPixel(palette.length) : dash,
          },
          { label: "Size", value: size },
        ]}
      />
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
      <span className="mb-1.5 flex items-baseline justify-between text-xs font-medium text-stone-500 dark:text-stone-400">
        <span>{label}</span>
        <span className="font-mono text-[13px] text-stone-900 tabular-nums dark:text-stone-100">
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
        className="w-full accent-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 dark:accent-stone-100 dark:focus-visible:outline-teal-400"
      />
    </label>
  );
}

function StyleTile({
  name,
  src,
  selected,
  disabled,
  onClick,
}: {
  name: string;
  src: string;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={name}
      className={cn(
        motion,
        "relative aspect-square overflow-hidden rounded-md border text-[11px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:outline-teal-400",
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
      <span className="absolute inset-x-0 bottom-0 bg-black/55 px-1 py-0.5 leading-tight text-balance text-white">
        {name}
      </span>
    </button>
  );
}
