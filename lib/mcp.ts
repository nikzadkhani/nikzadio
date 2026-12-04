import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import resume from "../generated/resume.json";

const SERVER_INFO = { name: "Nikzad's Resume Agent", version: "1.1.0" };

const asText = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});

const TOOLS: { name: string; description: string; data: () => unknown }[] = [
  {
    name: "get_bio",
    description: "Get Nikzad Khani's bio, name, and current title.",
    data: () => ({ name: resume.name, title: resume.title, bio: resume.bio }),
  },
  {
    name: "get_jobs",
    description: "Get Nikzad Khani's work experience and job history.",
    data: () => resume.jobs,
  },
  {
    name: "get_education",
    description: "Get Nikzad Khani's educational background.",
    data: () => resume.education,
  },
  {
    name: "get_skills",
    description: "Get Nikzad Khani's technical skills organized by category.",
    data: () => resume.skills,
  },
  {
    name: "get_publications",
    description: "Get Nikzad Khani's research publications and papers.",
    data: () => resume.publications,
  },
];

export function createResumeServer() {
  const server = new McpServer(SERVER_INFO);
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async () => asText(tool.data())
    );
  }
  return server;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Accept, Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function withCors(response: Response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Streamable HTTP MCP endpoint. Stateless so it works on serverless:
 * every request gets its own server and transport, and the reply comes
 * back as JSON in the same HTTP response.
 */
export async function handleMcpRequest(req: Request) {
  // Stateless: there's no server-to-client stream to open, so GET is not
  // supported (the spec allows 405 here, and clients fall back cleanly).
  if (req.method === "GET") {
    return withCors(
      new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "POST, DELETE, OPTIONS" },
      })
    );
  }

  const server = createResumeServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return withCors(await transport.handleRequest(req));
  } finally {
    await transport.close();
    await server.close();
  }
}

export function mcpPreflight() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * One JSON-RPC message in, JSON out. Used by the in-browser test client.
 */
export async function handleSingleMessage(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return withCors(new Response("Invalid JSON", { status: 400 }));
  }

  const forwarded = new Request(req.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify(body),
  });
  return handleMcpRequest(forwarded);
}
