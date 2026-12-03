"use client";

import { useState } from "react";
import { ConnectionModal } from "@/features/connect";

export function ConnectButton() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setIsModalOpen(true)}
        className="group relative inline-flex w-fit items-center justify-start overflow-hidden text-sm font-medium text-stone-500 underline-offset-4 transition-colors hover:text-stone-900 hover:underline sm:justify-center sm:rounded-full sm:border sm:border-stone-200 sm:px-8 sm:py-4 sm:text-lg sm:no-underline sm:hover:border-stone-300 dark:text-stone-400 dark:hover:text-stone-100 sm:dark:border-stone-700 sm:dark:hover:border-stone-600"
      >
        <span className="relative flex items-center gap-2">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
          <span>Connect to Claude</span>
        </span>
      </button>

      <ConnectionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
}
