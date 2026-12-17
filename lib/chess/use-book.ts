"use client";

import { useEffect, useState } from "react";
import { BOOK, BOOK_URL, parseBook, type Book } from "./book";
import { loadModelBytes } from "./model-cache";

export const BOOK_CACHE = "nikzad-chess-book";

/** Loads Nikzad's position stats once. Null until loaded, and stays null if loading fails. */
export function useBook(): Book | null {
  const [book, setBook] = useState<Book | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadModelBytes(BOOK_URL, {
      expectedBytes: BOOK.bytes,
      cacheName: BOOK_CACHE,
    })
      .then(({ bytes }) => !cancelled && setBook(parseBook(bytes)))
      .catch(() => {
        // The game works without it; the move notes just don't show.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return book;
}
