import type { Metadata } from "next";
import { ExperienceShell, HowItWorks } from "@/features/playground";
import { WebTerminal } from "@/features/terminal";

export const metadata: Metadata = {
  title: "Terminal",
  description:
    "nikzad.io as coloured plain text for curl, built from the same résumé data as the site.",
  alternates: { canonical: "/playground/terminal" },
};

export default function TerminalPage() {
  return (
    <ExperienceShell
      slug="terminal"
      lede={
        <p>
          Point curl at nikzad.io and the site answers in text: my experience,
          skills and papers, coloured for a terminal. Try it here, then in your
          own.
        </p>
      }
      meta={
        <>
          <p>Needs only curl</p>
          <p>Built from the same data as the site</p>
          <p>No contact details in the text</p>
        </>
      }
      notes={
        <HowItWorks>
          <p>
            When a request comes from curl, wget or a similar tool and
            doesn&apos;t ask for HTML, the home page answers with a coloured
            text version built from the same résumé data as this site. Browsers
            still get the normal page.
          </p>
          <p>
            The text is made once when the site is built and cached like any
            static file, so it costs nothing to serve and never drifts from the
            web page.
          </p>
        </HowItWorks>
      }
    >
      <WebTerminal />
    </ExperienceShell>
  );
}
