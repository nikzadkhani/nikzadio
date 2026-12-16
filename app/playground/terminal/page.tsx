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
      meta={<p>Works in any terminal</p>}
      notes={
        <HowItWorks>
          <p>
            curl and wget get this text. Browsers get the normal page. Use{" "}
            <code className="font-mono text-xs">-L</code> because nikzad.io
            redirects to www.nikzad.io.
          </p>
        </HowItWorks>
      }
    >
      <CurlReplay output={renderTerminal()} />
    </ExperienceShell>
  );
}
