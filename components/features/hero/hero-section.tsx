"use client";

import { motion, Variants } from "framer-motion";
import { ConnectButton } from "@/ui";

export function HeroSection() {
  const container: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1, delayChildren: 0.3 },
    },
  };

  const item: Variants = {
    hidden: { y: 50, opacity: 0 },
    show: {
      y: 0,
      opacity: 1,
      transition: { type: "spring", stiffness: 60, damping: 20 },
    },
  };

  return (
    <section className="mb-12 flex flex-col justify-center sm:mb-24 sm:min-h-[70vh]">
      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="space-y-6 sm:space-y-8"
      >
        <div>
          <motion.h1
            variants={item}
            className="text-fluid-h1 text-stone-900 dark:text-stone-50"
          >
            Nikzad Khani
          </motion.h1>
          <motion.h2
            variants={item}
            className="text-fluid-h2 mt-2 text-stone-500 dark:text-stone-400"
          >
            Senior Software Engineer.
          </motion.h2>
        </div>

        <motion.p
          variants={item}
          className="max-w-xl text-xl leading-relaxed text-stone-600 md:text-2xl dark:text-stone-300"
        >
          Building recommendation systems and the data pipelines behind them
          with{" "}
          <span className="font-semibold text-stone-900 dark:text-stone-100">
            Go
          </span>{" "}
          and{" "}
          <span className="font-semibold text-stone-900 dark:text-stone-100">
            Python
          </span>
          .
        </motion.p>

        <motion.p
          variants={item}
          className="max-w-xl text-base leading-relaxed text-stone-500 md:text-lg dark:text-stone-400"
        >
          Now a Senior Software Engineer at{" "}
          <span className="font-semibold text-stone-900 dark:text-stone-100">
            Klaviyo
          </span>
          , serving personalized product recommendations to brands in their
          emails and on their sites.
        </motion.p>

        <motion.div
          variants={item}
          className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:pt-4"
        >
          <div className="flex gap-3">
            <a
              href="#experience"
              className="group relative inline-flex flex-1 items-center justify-center overflow-hidden rounded-full bg-stone-900 px-5 py-2.5 text-sm font-medium whitespace-nowrap text-white transition-transform active:scale-95 sm:flex-none sm:px-8 sm:py-4 sm:text-lg dark:bg-stone-100 dark:text-stone-900"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-1000 ease-out group-hover:translate-x-full" />
              <span className="relative">View Experience</span>
            </a>
            <a
              href="mailto:hello@nikzad.io"
              className="group relative inline-flex flex-1 items-center justify-center overflow-hidden rounded-full border border-stone-200 bg-stone-100 px-5 py-2.5 text-sm font-medium whitespace-nowrap text-stone-900 transition-all hover:border-stone-300 active:scale-95 sm:flex-none sm:px-8 sm:py-4 sm:text-lg dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:hover:border-stone-600"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-stone-200/40 to-transparent transition-transform duration-1000 ease-out group-hover:translate-x-full dark:via-stone-600/40" />
              <span className="relative">Contact Me</span>
            </a>
          </div>
          <ConnectButton />
        </motion.div>
      </motion.div>
    </section>
  );
}
