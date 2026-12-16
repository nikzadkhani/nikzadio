import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { CurlReplay } from "@/features/terminal";
import { renderTerminal } from "@/lib/terminal";

export const metadata: Metadata = {
  title: "Terminal",
  description: "nikzad.io as coloured text, for curl.",
  alternates: { canonical: "/playground/terminal" },
};

export default function TerminalPage() {
  return (
    <ExperienceShell
      slug="terminal"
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
