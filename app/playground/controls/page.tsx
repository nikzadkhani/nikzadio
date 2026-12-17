import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ControlsDemo } from "@/features/playground/controls-demo";

// A review page for the shared controls. It only exists on preview builds,
// so the live site never shows it.
export const metadata: Metadata = {
  title: "Playground controls",
  robots: { index: false, follow: false },
};

export default function ControlsPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <ControlsDemo />;
}
