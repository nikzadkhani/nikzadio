import { NextRequest, NextResponse } from "next/server";

// `curl nikzad.io` gets a colored text version of the site instead of HTML.
// Browsers, and any client that asks for HTML, get the normal page.
const CLI = /^(curl|wget|httpie|xh|powershell)\b/i;

export function proxy(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  const accept = req.headers.get("accept") ?? "";
  if (CLI.test(ua) && !accept.includes("text/html")) {
    return NextResponse.rewrite(new URL("/terminal", req.url));
  }
}

// Only the home page. API routes, MCP and everything else are untouched.
export const config = { matcher: ["/"] };
