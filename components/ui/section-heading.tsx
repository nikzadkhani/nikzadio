import type { ReactNode } from "react";

const STYLES = {
  label:
    "mb-6 ml-1 text-sm font-semibold tracking-widest text-stone-900 uppercase sm:mb-12 dark:text-stone-100",
  title: "text-fluid-h2 mb-12 text-stone-900 dark:text-stone-100",
} as const;

/**
 * A home page section heading. `label` is the small caps style, `title` the
 * large one Skills and Playground use.
 */
export function SectionHeading({
  children,
  variant = "label",
}: {
  children: ReactNode;
  variant?: keyof typeof STYLES;
}) {
  return <h2 className={STYLES[variant]}>{children}</h2>;
}
