import type { Metadata } from "next";
import { PlaygroundHub } from "@/features/playground";

export const metadata: Metadata = {
  title: "Playground",
  description:
    "Small experiments by Nikzad Khani that run in your browser: a Q-learning agent, neural style transfer and more.",
  alternates: { canonical: "/playground" },
};

export default function PlaygroundPage() {
  return <PlaygroundHub />;
}
