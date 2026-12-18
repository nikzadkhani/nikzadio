"use client";

import { motion, useScroll, useMotionValueEvent } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "@/ui";

// Section links start with "/" so they also work from subpages like /playground.
const navItems: {
  name: string;
  path: string;
  narrowHide?: boolean;
  desktopOnly?: boolean;
  activePrefix?: string;
}[] = [
  { name: "Experience", path: "/#experience" },
  // Below 375px the full row is wider than the screen, so Skills goes first.
  { name: "Skills", path: "/#skills", narrowHide: true },
  { name: "Education", path: "/#education", desktopOnly: true },
  // The Playground is a section of the home page, and each game has its own
  // page under /playground, so the pill stays lit while a game is open.
  { name: "Playground", path: "/#playground", activePrefix: "/playground/" },
  { name: "Contact", path: "mailto:hello@nikzad.io", desktopOnly: true },
];

export function Header() {
  const pathname = usePathname();
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);

  useMotionValueEvent(scrollY, "change", (latest) => {
    const previous = scrollY.getPrevious() ?? 0;
    if (latest > previous && latest > 150) {
      setHidden(true);
    } else {
      setHidden(false);
    }
  });

  return (
    <motion.header
      variants={{
        visible: { y: 0, opacity: 1 },
        hidden: { y: -100, opacity: 0 },
      }}
      animate={hidden ? "hidden" : "visible"}
      transition={{ duration: 0.3, ease: "easeInOut" }}
      className="fixed inset-x-0 top-4 z-50 mx-auto w-max max-w-[calc(100vw-1rem)] sm:top-6"
    >
      <div
        data-name="site-nav"
        className="flex items-center gap-1 rounded-full border border-stone-800 bg-stone-900 p-1 shadow-2xl shadow-stone-900/40 dark:border-stone-200 dark:bg-stone-100 dark:shadow-stone-100/20"
      >
        {/* Home / Logo */}
        <Link
          href="/"
          aria-label="Home"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-800 text-stone-100 transition-transform hover:scale-105 sm:h-10 sm:w-10 dark:bg-stone-200 dark:text-stone-900"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden
          >
            <path d="M12 2L2 12h3v8h6v-6h2v6h6v-8h3L12 2z" />
          </svg>
        </Link>

        {/* Divider */}
        <div className="mx-0.5 h-6 w-px shrink-0 bg-stone-700 opacity-50 sm:mx-1 dark:bg-stone-300" />

        <nav className="flex items-center gap-1">
          {navItems.map((item) => {
            const active =
              item.activePrefix !== undefined &&
              (pathname?.startsWith(item.activePrefix) ?? false);
            return (
              <Link
                key={item.path}
                href={item.path}
                aria-current={active ? "page" : undefined}
                className={`${item.desktopOnly ? "hidden sm:inline-flex" : item.narrowHide ? "hidden min-[375px]:inline-flex" : "inline-flex"} ${active ? "bg-stone-800 text-stone-100 dark:bg-stone-200 dark:text-stone-900" : "text-stone-400 dark:text-stone-500"} rounded-full px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-all hover:bg-stone-800 hover:text-stone-100 sm:px-4 sm:text-sm dark:hover:bg-stone-200 dark:hover:text-stone-900`}
              >
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* Divider */}
        <div className="mx-0.5 h-6 w-px shrink-0 bg-stone-700 opacity-50 sm:mx-1 dark:bg-stone-300" />

        <div className="flex items-center pr-1 text-stone-400 hover:text-stone-100 dark:text-stone-500 dark:hover:text-stone-900">
          <ThemeToggle />
        </div>
      </div>
    </motion.header>
  );
}
