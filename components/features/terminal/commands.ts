// What the web terminal does with a line someone types. Kept free of React
// so it can be tested on its own.

export type Command =
  | { kind: "empty" }
  | { kind: "help" }
  | { kind: "clear" }
  /** Fetch a path on this site, e.g. "/" or "/wordle/crane". */
  | { kind: "fetch"; path: string }
  /** A bare five-letter word: the next Wordle guess. */
  | { kind: "guess"; word: string }
  | { kind: "error"; message: string };

const SITE_HOSTS =
  /^(https?:\/\/)?(www\.)?(nikzad\.io|localhost(:\d+)?|[a-z0-9-]+\.vercel\.app)$/i;

export function parseCommand(raw: string): Command {
  const line = raw.trim().replace(/^\$\s*/, "");
  if (!line) return { kind: "empty" };
  if (/^(help|\?|man curl)$/i.test(line)) return { kind: "help" };
  if (/^(clear|cls)$/i.test(line)) return { kind: "clear" };
  if (/^[a-z]{5}$/i.test(line))
    return { kind: "guess", word: line.toLowerCase() };

  const parts = line.split(/\s+/);
  if (!/^(curl|wget|http|xh)$/i.test(parts[0])) {
    return {
      kind: "error",
      message: `${parts[0]}: not found here. Try "curl nikzad.io" or type "help".`,
    };
  }
  const target = parts.slice(1).find((p) => !p.startsWith("-"));
  if (!target) {
    return {
      kind: "error",
      message: "curl: give it an address, like nikzad.io",
    };
  }

  const slash = target.replace(/^https?:\/\//i, "").indexOf("/");
  const bare = target.replace(/^https?:\/\//i, "");
  const host = slash === -1 ? bare : bare.slice(0, slash);
  const path = slash === -1 ? "/" : bare.slice(slash);
  if (!SITE_HOSTS.test(host)) {
    return {
      kind: "error",
      message:
        "This terminal only reaches nikzad.io. Your own terminal can reach the rest.",
    };
  }
  // Never let a typed path leave the site ("//other.host" is protocol-relative).
  if (path.startsWith("//") || path.includes("\\")) {
    return { kind: "error", message: "curl: that path doesn't look right." };
  }
  return { kind: "fetch", path: path || "/" };
}

/** The guesses in a /wordle/a,b,c path, or null for any other path. */
export function wordleGuesses(path: string): string[] | null {
  const m = /^\/wordle\/?([^?#]*)/i.exec(path);
  if (!m) return null;
  return decodeURIComponent(m[1])
    .toLowerCase()
    .split(/[,\s]+/)
    .filter(Boolean);
}

/** Which route on this site serves a path typed after "curl nikzad.io". */
export function routeFor(path: string): string {
  // `curl nikzad.io` gets the text version of the home page.
  if (path === "/" || path === "") return "/terminal";
  return path;
}
