// Building blocks every Playground experiment shares, so they look like one
// set: a stage card that holds the toy, a dark control dock that floats over
// the stage's bottom edge, small stat chips and a side card for explanations.
//
// None of these use hooks, so they work in server and client components.

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";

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
        "relative rounded-[28px] border border-stone-200 bg-stone-100 p-4 sm:p-6 dark:border-stone-800 dark:bg-[#141210]",
        className
      )}
    >
      {children}
    </section>
  );
}

/**
 * The control bar. Place it right after a <Stage>: it pulls itself up so it
 * sits across the stage's bottom edge. On small screens it wraps.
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
    <div className="relative z-10 -mt-7 flex justify-center px-2">
      <div
        role="toolbar"
        aria-label={label}
        data-name="pg-dock"
        className={cn(
          "flex max-w-full flex-wrap items-center justify-center gap-1 rounded-[22px] border border-stone-800 bg-stone-900 p-1.5 text-stone-300 shadow-xl shadow-stone-900/20 sm:rounded-full dark:border-stone-300 dark:bg-stone-100 dark:text-stone-600 dark:shadow-black/40",
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function DockDivider() {
  return (
    <span
      aria-hidden
      className="mx-1 hidden h-5 w-px bg-stone-700 sm:block dark:bg-stone-300"
    />
  );
}

type DockButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "default";
  /** For on/off controls. Sets aria-pressed and the pressed look. */
  pressed?: boolean;
};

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
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        variant === "primary"
          ? "bg-teal-700 text-white hover:bg-teal-600 dark:bg-teal-700 dark:text-white dark:hover:bg-teal-600"
          : pressed
            ? "bg-stone-700 text-white dark:bg-stone-300 dark:text-stone-900"
            : "hover:bg-stone-800 hover:text-white dark:hover:bg-stone-200 dark:hover:text-stone-900",
        className
      )}
      {...props}
    />
  );
}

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
      className={cn(
        "inline-flex items-baseline gap-1.5 rounded-full border px-3 py-1 text-xs backdrop-blur",
        tone === "good"
          ? "border-teal-700/30 bg-teal-50/90 text-teal-900 dark:border-teal-400/30 dark:bg-teal-950/70 dark:text-teal-100"
          : "border-stone-200 bg-white/85 text-stone-900 dark:border-stone-700 dark:bg-stone-900/80 dark:text-stone-100",
        className
      )}
    >
      <span className="font-mono text-[11px] tracking-wide text-stone-500 uppercase dark:text-stone-400">
        {label}
      </span>
      <span className="font-medium tabular-nums">{value}</span>
    </span>
  );
}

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
        "rounded-2xl border border-stone-200 bg-white p-5 text-sm leading-relaxed text-stone-600 dark:border-stone-800 dark:bg-stone-900/60 dark:text-stone-300",
        className
      )}
    >
      <h2 className="mb-2 text-sm font-semibold text-stone-900 dark:text-stone-50">
        {title}
      </h2>
      {children}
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
    <section className="max-w-2xl space-y-3 text-[15px] leading-relaxed text-stone-600 dark:text-stone-300 [&_a]:underline [&_a]:decoration-stone-300 [&_a]:underline-offset-4 hover:[&_a]:text-stone-900 dark:[&_a]:decoration-stone-700 dark:hover:[&_a]:text-stone-100">
      <h2 className="text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-50">
        {title}
      </h2>
      {children}
    </section>
  );
}
