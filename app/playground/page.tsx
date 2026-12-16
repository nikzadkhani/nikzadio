import type { Metadata } from "next";
import { PlaygroundHub } from "@/features/playground";

export const metadata: Metadata = {
  title: "Playground",
  description:
    "Small things Nikzad Khani made for fun, like an agent that learns to cross a frozen lake and a booth that repaints your photo.",
  alternates: { canonical: "/playground" },
};

export default function PlaygroundPage() {
  return <PlaygroundHub />;
}
