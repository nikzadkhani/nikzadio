import type { ReactNode } from "react";

/**
 * The heading every home page section uses. It sits one step above the
 * company and school names inside the sections, and below the hero name.
 */
export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-6 text-[1.75rem] leading-tight font-semibold tracking-tight text-stone-900 sm:mb-10 sm:text-4xl dark:text-stone-100">
      {children}
    </h2>
  );
}
