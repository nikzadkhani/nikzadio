import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Athlete Card privacy policy",
  description: "How Athlete Card handles training and health data.",
  alternates: { canonical: "/privacy" },
};

const CONTACT_EMAIL = "hello@nikzad.io";
const EFFECTIVE_DATE = "December 18, 2026";
const GARMIN_PRIVACY_URL =
  "https://www.garmin.com/en-US/privacy/connect/policy/";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <article className="space-y-8 text-stone-600 dark:text-stone-300">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
          Athlete Card privacy policy
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Effective date: {EFFECTIVE_DATE}
        </p>
      </header>

      <p>
        Athlete Card is a personal training tool built and run by Nikzad Khani,
        an individual developer. It is used by one person, its developer. This
        page explains what data it handles and how.
      </p>

      <Section title="What data it collects">
        <p>
          When you connect a Garmin account, Athlete Card receives data from
          Garmin Connect: completed activities (time, distance, pace, heart
          rate, power and location where recorded), daily health summaries
          (steps, sleep, resting heart rate and heart rate variability), and
          planned workouts. It also stores the workouts, notes and ratings you
          enter in the app.
        </p>
      </Section>

      <Section title="How the data is used">
        <p>
          The data is used to show your training history, compare planned
          workouts with completed ones, and send planned workouts to your
          Garmin Connect calendar so they sync to your watch. It isn&apos;t
          sold, rented or used for advertising.
        </p>
      </Section>

      <Section title="AI processing">
        <p>
          Athlete Card connects to Claude, an AI assistant made by Anthropic,
          through a Model Context Protocol (MCP) server. When you ask Claude a
          question about your training, Claude can read your Athlete Card data,
          including data from Garmin, to answer it. Claude can also create or
          change planned workouts when you ask.
        </p>
        <p>
          This processing happens only at your request, through your own Claude
          account, and Anthropic handles that data under the terms of that
          account. Athlete Card doesn&apos;t use your data to train, fine-tune
          or evaluate any AI model. You&apos;re asked to agree to AI processing
          before Athlete Card makes your data available to Claude, and you can
          turn it off at any time in the app&apos;s settings.
        </p>
      </Section>

      <Section title="Who else handles the data">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Garmin, which provides the data under its own{" "}
            <a
              href={GARMIN_PRIVACY_URL}
              className="underline underline-offset-2 hover:text-stone-900 dark:hover:text-stone-100"
            >
              privacy policy
            </a>
          </li>
          <li>
            Anthropic, which runs Claude, when you use Claude with Athlete Card
          </li>
          <li>Vercel, which hosts the app</li>
          <li>Neon, which hosts the database</li>
        </ul>
        <p>No one else receives your data.</p>
      </Section>

      <Section title="Storage and security">
        <p>
          Data is stored in the United States. It moves over HTTPS, and the
          hosting providers encrypt it at rest. Only the developer can access
          the stored data.
        </p>
      </Section>

      <Section title="Keeping and deleting data">
        <p>
          Data is kept while your Garmin account is connected. You can
          disconnect Athlete Card at any time from Garmin Connect or from the
          app. When you disconnect, Athlete Card stops receiving Garmin data and
          deletes the Garmin data it holds within 30 days. You can ask for all
          your data to be deleted at any time by email.
        </p>
      </Section>

      <Section title="Children">
        <p>Athlete Card isn&apos;t meant for anyone under 16.</p>
      </Section>

      <Section title="Changes">
        <p>
          If this policy changes, the effective date at the top will change
          too.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions or deletion requests:{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="underline underline-offset-2 hover:text-stone-900 dark:hover:text-stone-100"
          >
            {CONTACT_EMAIL}
          </a>
        </p>
      </Section>
    </article>
  );
}
