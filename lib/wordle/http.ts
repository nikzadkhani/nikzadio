import { dayNumber, introText, play, type Style } from "./game";

// Browsers (Accept: text/html) get emoji squares; terminals get ANSI colors.
function styleFor(req: Request): Style {
  return (req.headers.get("accept") ?? "").includes("text/html")
    ? "plain"
    : "ansi";
}

function text(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      // The answer changes daily and the body depends on Accept, so never cache.
      "cache-control": "no-store",
    },
  });
}

export function wordleIntro(req: Request): Response {
  const host = new URL(req.url).host;
  return text(introText(host, dayNumber(), styleFor(req)));
}

export function wordlePlay(req: Request, guesses: string): Response {
  const host = new URL(req.url).host;
  const { status, body } = play(guesses, host, dayNumber(), styleFor(req));
  return text(body, status);
}
