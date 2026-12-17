// The controls every Playground page uses, and the card they live in. The
// rules are in DESIGN.md under "Controls". In short:
//
// - PlayCard holds the game and its controls in one surface. The controls sit
//   in a rail beside the game on wide screens and under it on narrow ones.
// - Three kinds of control, each with its own look:
//     ActionButton / IconButton  do something once (Feed, New game, Resign)
//     Toggle                     a setting that is on or off (Shark, Math)
//     Choice / ChoiceSelect      pick one of a few (theme, mode, lake size)
// - Readouts are plain text in a Readouts list.
//
// None of these use hooks, so they work anywhere a callback can be passed.

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";
import { motion } from "./primitives";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 dark:focus-visible:outline-teal-400";

/**
 * The game and its controls in one card. `children` is the game itself;
 * `controls` is a column of ControlGroups. On wide screens the controls sit
 * in a rail to the right, on narrow ones under the game.
 */
export function PlayCard({
  label,
  children,
  controls,
  controlsLabel,
  className,
}: {
  /** Names the card for screen readers, e.g. "Aquarium". */
  label: string;
  children: ReactNode;
  controls?: ReactNode;
  /** Names the controls for screen readers. Defaults to "<label> controls". */
  controlsLabel?: string;
  className?: string;
}) {
  return (
    <section
      aria-label={label}
      data-name="pg-playcard"
      className={cn(
        "overflow-hidden rounded-xl border border-stone-200 bg-stone-50 dark:border-stone-800 dark:bg-[#141210]",
        controls && "lg:grid lg:grid-cols-[minmax(0,1fr)_15rem]",
        className
      )}
    >
      <div className="min-w-0 p-3 sm:p-4">{children}</div>
      {controls && (
        <div
          role="group"
          aria-label={controlsLabel ?? `${label} controls`}
          data-pg-controls=""
          className="flex flex-col gap-5 border-t border-stone-200 p-4 text-sm lg:border-t-0 lg:border-l dark:border-stone-800"
        >
          {controls}
        </div>
      )}
    </section>
  );
}

/** A titled set of controls in the rail: "Theme", "Show", "Game". */
export function ControlGroup({
  title,
  children,
  className,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {title && (
        <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

/** Buttons side by side inside a ControlGroup. */
export function ControlRow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {children}
    </div>
  );
}

type ActionVariant = "primary" | "secondary" | "quiet";

/** Class names for an ActionButton, for links and labels that act as one. */
export function actionButtonClass({
  variant = "secondary",
  block,
}: { variant?: ActionVariant; block?: boolean } = {}) {
  return cn(
    motion,
    focusRing,
    "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-medium whitespace-nowrap select-none disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
    block && "w-full",
    variant === "primary" &&
      "bg-stone-900 text-white hover:bg-stone-700 active:bg-stone-800 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300",
    variant === "secondary" &&
      "border border-stone-300 bg-transparent text-stone-800 hover:border-stone-400 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-100 dark:hover:border-stone-600 dark:hover:bg-stone-800",
    variant === "quiet" &&
      "px-2 text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100"
  );
}

/**
 * A button that does something once: Feed, New game, Download. Use
 * `primary` for the one thing to press first on the page, `secondary` for
 * the rest, `quiet` for small undo-like actions.
 */
export function ActionButton({
  variant = "secondary",
  block,
  icon,
  className,
  children,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ActionVariant;
  /** Fill the width of the rail. */
  block?: boolean;
  /** An icon before the text. */
  icon?: ReactNode;
}) {
  return (
    <button
      type={type}
      className={cn(actionButtonClass({ variant, block }), className)}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}

/**
 * A square button with only an icon, for actions people know by their
 * symbol: resign (flag), pause, flip the board. `label` is read aloud and
 * shown as a tooltip.
 */
export function IconButton({
  label,
  children,
  pressed,
  className,
  type = "button",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & {
  label: string;
  /** Only for icons that stay on, like a pause button while paused. */
  pressed?: boolean;
}) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        motion,
        focusRing,
        "inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-stone-300 text-stone-700 hover:border-stone-400 hover:bg-stone-100 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-stone-700 dark:text-stone-300 dark:hover:border-stone-600 dark:hover:bg-stone-800 dark:hover:text-stone-100 [&_svg]:size-4",
        pressed &&
          "border-stone-400 bg-stone-200 text-stone-900 dark:border-stone-500 dark:bg-stone-700 dark:text-stone-50",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/**
 * A setting that is on or off, drawn as a switch with its name beside it.
 * Arrow keys don't change it, so it never fights a game's own keys.
 */
export function Toggle({
  label,
  checked,
  onChange,
  hint,
  disabled,
  className,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** A short line under the label, e.g. why it's locked on. */
  hint?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        motion,
        focusRing,
        "group flex w-full items-center justify-between gap-3 rounded-md py-1 text-left disabled:cursor-not-allowed",
        className
      )}
    >
      <span className="flex flex-col">
        <span
          className={cn(
            "text-[13px] font-medium text-stone-800 dark:text-stone-100",
            disabled && "opacity-50"
          )}
        >
          {label}
        </span>
        {hint && (
          <span className="text-xs leading-snug text-stone-500 dark:text-stone-400">
            {hint}
          </span>
        )}
      </span>
      <span
        aria-hidden
        className={cn(
          motion,
          "relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full",
          checked
            ? "bg-stone-900 dark:bg-stone-100"
            : "bg-stone-300 group-hover:bg-stone-400 dark:bg-stone-700 dark:group-hover:bg-stone-600",
          disabled && "opacity-50"
        )}
      >
        <span
          className={cn(
            "absolute top-[3px] size-3 rounded-full bg-white shadow-sm transition-[left] duration-150 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none dark:bg-stone-900",
            checked ? "left-[17px]" : "left-[3px]",
            !checked && "dark:bg-stone-300"
          )}
        />
      </span>
    </button>
  );
}

/**
 * Pick one of two to four short options: a theme, a mode, a lake size.
 * Four options sit two by two. A radio group, so arrow keys move between
 * options while it has focus.
 * For five or more options, or long names, use ChoiceSelect.
 */
export function Choice<T extends string>({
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
  /** Keep the label for screen readers only, e.g. under a ControlGroup title. */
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
          className="mb-1.5 text-xs font-medium text-stone-500 dark:text-stone-400"
        >
          {label}
        </div>
      )}
      <div
        className={cn(
          "rounded-md bg-stone-200/70 p-0.5 dark:bg-stone-800/80",
          // Four options don't fit one row of a 15rem rail, so they go two by two.
          options.length > 3 ? "grid grid-cols-2 gap-0.5" : "flex"
        )}
      >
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
                e.stopPropagation();
                const next = move(i, step);
                const group = e.currentTarget.parentElement;
                const idx = next ? options.indexOf(next) : -1;
                const target = group?.children[idx];
                if (target instanceof HTMLElement) target.focus();
              }}
              className={cn(
                motion,
                focusRing,
                "h-7 min-w-0 flex-1 truncate rounded-[5px] px-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40",
                checked
                  ? "bg-white text-stone-900 shadow-[0_1px_2px_rgb(0_0_0/0.08)] dark:bg-stone-600 dark:text-white"
                  : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white"
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {hint && (
        <p className="mt-1.5 text-xs leading-snug text-stone-500 dark:text-stone-400">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Pick one of many options from a native dropdown. */
export function ChoiceSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
  className,
}: {
  label: string;
  value: T;
  options: { value: NoInfer<T>; label: string; disabled?: boolean }[];
  onChange: (value: NoInfer<T>) => void;
  hideLabel?: boolean;
  className?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span
        className={cn(
          "text-xs font-medium text-stone-500 dark:text-stone-400",
          hideLabel && "sr-only"
        )}
      >
        {label}
      </span>
      <span className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className={cn(
            motion,
            focusRing,
            "h-8 w-full appearance-none rounded-md border border-stone-300 bg-transparent pr-8 pl-2.5 text-[13px] font-medium text-stone-800 hover:border-stone-400 dark:border-stone-700 dark:bg-[#141210] dark:text-stone-100 dark:hover:border-stone-600"
          )}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-stone-500"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </span>
    </label>
  );
}

/** Live numbers in the rail, one per line: "Fed  12". */
export function Readouts({
  items,
  className,
}: {
  items: {
    label: string;
    value: ReactNode;
    tone?: "neutral" | "good";
  }[];
  className?: string;
}) {
  return (
    <dl
      data-name="pg-readouts"
      className={cn("grid grid-cols-[1fr_auto] gap-x-3 gap-y-1", className)}
    >
      {items.map((it) => (
        <div key={it.label} className="contents">
          <dt className="text-[13px] text-stone-500 dark:text-stone-400">
            {it.label}
          </dt>
          <dd
            className={cn(
              "text-right font-mono text-[13px] font-medium tabular-nums",
              it.tone === "good"
                ? "text-teal-700 dark:text-teal-400"
                : "text-stone-900 dark:text-stone-100"
            )}
          >
            {it.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * True when a key press belongs to a control, a form field or anything else
 * that handles its own keys. Call it first in a game's keydown handler and
 * return early, so the arrow keys that steer a penguin don't also flip a
 * theme, and the other way round.
 */
export function isControlKeyTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="radio"], [role="switch"], [role="slider"], [role="menuitem"], [data-pg-controls]'
    )
  );
}
