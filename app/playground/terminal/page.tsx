import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { CurlReplay } from "@/features/terminal";
import { renderTerminal } from "@/lib/terminal";

export const metadata: Metadata = {
  title: "Terminal",
  description: "Run curl on nikzad.io and get the site as coloured text.",
  alternates: { canonical: "/playground/terminal" },
};

export default function TerminalPage() {
  return (
    <ExperienceShell
      slug="terminal"
      source="https://github.com/nikzadkhani/nikzadio/blob/main/lib/terminal.ts"
      lede={<p>Run curl on nikzad.io and you get the site as coloured text.</p>}
      notes={
        <HowItWorks>
          <p>
            The site looks at what&apos;s asking for the page. curl and wget get
            this coloured text, and browsers get the normal page. Add{" "}
            <code className="font-mono text-xs">-L</code> so curl follows
            nikzad.io on to www.nikzad.io.
          </p>
        </HowItWorks>
      }
    >
      <CurlReplay output={renderTerminal()} />
    </ExperienceShell>
  );
}
