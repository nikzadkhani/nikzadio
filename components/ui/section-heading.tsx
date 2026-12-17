import type { ReactNode } from "react";

/** The heading every home page section uses, so they all look the same. */
export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-6 ml-1 text-sm font-semibold tracking-widest text-stone-900 uppercase sm:mb-12 dark:text-stone-100">
      {children}
    </h2>
  );
}
