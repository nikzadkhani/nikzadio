// Building blocks every Playground experiment shares, so they read as one
// set. The rules behind them are in DESIGN.md: hairlines rather than cards,
// buttons that match the rest of the site, mono only for live numbers and
// code, and the same short transition everywhere.
//
// Only Segmented and Slider take a callback, and none use hooks, so they all work in
// server and client components.

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";

/**
 * The one transition every Playground control uses: 150ms, a quick ease-out,
 * and none at all when the visitor asks for reduced motion.
 */
export const motion =
  "transition-[color,background-color,border-color,opacity,transform] duration-150 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none";

/** The surface the experiment draws on. The only filled box in the frame. */
export function Stage({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  /** Names the region for screen readers, e.g. "Frozen Lake". */
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      data-name="pg-stage"
      className={cn(
        "relative rounded-xl border border-stone-200 bg-stone-50 p-3 sm:p-5 dark:border-stone-800 dark:bg-[#141210]",
        className
      )}
    >
      {children}
    </section>
  );
}

/**
 * The controls for an experiment: a plain row of buttons right under its
 * <Stage>, styled like the buttons on the home page. Wraps on small screens.
 *
 * @deprecated Put the game in a PlayCard with its controls in the rail
 * (controls.tsx). Kept until every page has moved.
 */
export function Dock({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      data-name="pg-dock"
      className={cn(
        "mt-4 flex flex-wrap items-center gap-2 text-sm text-stone-600 dark:text-stone-300",
        className
      )}
    >
      {children}
    </div>
  );
}

/** A little extra space between groups of buttons in a <Dock>. */
export function DockDivider() {
  return <span aria-hidden className="w-2" />;
}

type DockButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** One primary button per experiment: the thing to press first. */
  variant?: "primary" | "default";
  /** For on/off controls. Sets aria-pressed and the pressed look. */
  pressed?: boolean;
};

/** Class names for a Dock button, for labels and links that act as one. */
export function dockButtonClass({
  variant = "default",
  pressed,
}: { variant?: "primary" | "default"; pressed?: boolean } = {}) {
  return cn(
    motion,
    "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:outline-stone-100",
    variant === "primary"
      ? "border-stone-900 bg-stone-900 text-white hover:bg-stone-700 dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300"
      : pressed
        ? "border-stone-400 bg-stone-200 text-stone-900 dark:border-stone-500 dark:bg-stone-700 dark:text-stone-50"
        : "border-stone-200 bg-stone-100 text-stone-900 hover:border-stone-300 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:hover:border-stone-600"
  );
}

/** @deprecated Use ActionButton, IconButton or Toggle from controls.tsx. */
export function DockButton({
  variant = "default",
  pressed,
  className,
  type = "button",
  ...props
}: DockButtonProps) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      className={cn(dockButtonClass({ variant, pressed }), className)}
      {...props}
    />
  );
}

/**
 * A live number with its label, as plain text: "Episodes 120". Put a few in
 * a row with gap-x-5. `good` turns the number teal when something worked.
 */
export function StatChip({
  label,
  value,
  tone = "neutral",
  className,
}: {
  label: string;
  value: ReactNode;
  tone?: "neutral" | "good";
  className?: string;
}) {
  return (
    <span
      data-name="pg-stat"
      className={cn("inline-flex items-baseline gap-1.5 text-sm", className)}
    >
      <span className="text-stone-500 dark:text-stone-400">{label}</span>
      <span
        className={cn(
          "font-mono font-medium tabular-nums",
          tone === "good"
            ? "text-teal-700 dark:text-teal-400"
            : "text-stone-900 dark:text-stone-100"
        )}
      >
        {value}
      </span>
    </span>
  );
}

/** A short aside next to or under the stage, set off by a rule, not a box. */
export function InfoCard({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-name="pg-info"
      className={cn(
        "border-t border-stone-200 pt-3 text-sm leading-relaxed text-stone-600 dark:border-stone-800 dark:text-stone-300",
        className
      )}
    >
      <h2 className="mb-1.5 text-sm font-semibold text-stone-900 dark:text-stone-50">
        {title}
      </h2>
      {children}
    </div>
  );
}

/**
 * Pick one of a few options, like a lake size or a colour scheme. A radio
 * group, so arrow keys move between options.
 *
 * @deprecated Use Choice from controls.tsx, which fits the PlayCard rail.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
  hideLabel,
  className,
}: {
  label: string;
  value: T;
  options: { value: NoInfer<T>; label: string; disabled?: boolean }[];
  onChange: (value: NoInfer<T>) => void;
  hint?: string;
  /** Keep the label for screen readers only. */
  hideLabel?: boolean;
  className?: string;
}) {
  function move(from: number, step: number) {
    const enabled = options.filter((o) => !o.disabled);
    const at = enabled.findIndex((o) => o.value === options[from].value);
    const next = enabled[(at + step + enabled.length) % enabled.length];
    if (next) onChange(next.value);
    return next;
  }

  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {!hideLabel && (
        <div
          aria-hidden
          className="mb-1 text-xs font-medium text-stone-500 dark:text-stone-400"
        >
          {label}
        </div>
      )}
      <div className="flex rounded-full border border-stone-200 bg-white p-0.5 dark:border-stone-800 dark:bg-stone-900">
        {options.map((o, i) => {
          const checked = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              disabled={o.disabled}
              onClick={() => onChange(o.value)}
              onKeyDown={(e) => {
                const step =
                  e.key === "ArrowRight" || e.key === "ArrowDown"
                    ? 1
                    : e.key === "ArrowLeft" || e.key === "ArrowUp"
                      ? -1
                      : 0;
                if (!step) return;
                e.preventDefault();
                const next = move(i, step);
                const group = e.currentTarget.parentElement;
                const idx = next ? options.indexOf(next) : -1;
                const target = group?.children[idx];
                if (target instanceof HTMLElement) target.focus();
              }}
              className={cn(
                motion,
                "min-h-8 flex-1 rounded-full px-3 text-xs font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40",
                checked
                  ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                  : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white"
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {hint && (
        <p className="mt-1 text-xs leading-snug text-stone-500 dark:text-stone-400">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Pick a number along a range, like a chance or a size, with the value shown
 * beside the label. Arrow keys nudge it by one step.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format = String,
  hint,
  disabled,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** How the value reads next to the label, e.g. as a percentage. */
  format?: (value: number) => string;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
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
          disabled={disabled}
          aria-valuetext={format(value)}
          onChange={(e) => onChange(Number(e.target.value))}
          className="block w-full accent-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-40 dark:accent-stone-100 dark:focus-visible:outline-stone-100"
        />
      </label>
      {hint && (
        <div className="mt-1 text-xs leading-snug text-stone-500 dark:text-stone-400">
          {hint}
        </div>
      )}
    </div>
  );
}

/** Longer notes under the stage: how the experiment works, credits, code. */
export function HowItWorks({
  title = "How it works",
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-3 border-t border-stone-200 pt-6 sm:grid-cols-[10rem_1fr] sm:gap-8 dark:border-stone-800">
      <h2 className="text-base font-semibold tracking-tight text-stone-900 dark:text-stone-50">
        {title}
      </h2>
      <div className="max-w-2xl space-y-3 text-[15px] leading-relaxed text-stone-600 dark:text-stone-300 [&_a]:underline [&_a]:decoration-stone-300 [&_a]:underline-offset-4 hover:[&_a]:text-stone-900 dark:[&_a]:decoration-stone-700 dark:hover:[&_a]:text-stone-100">
        {children}
      </div>
    </section>
  );
}
