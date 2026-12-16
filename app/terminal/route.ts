import { renderTerminal } from "@/lib/terminal";

// Built once at deploy time from generated/resume.json, so it updates
// whenever the resume data does.
export const dynamic = "force-static";

export function GET() {
  return new Response(renderTerminal(), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
