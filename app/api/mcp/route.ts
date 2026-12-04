import { handleMcpRequest, mcpPreflight } from "@/lib/mcp";

export const dynamic = "force-dynamic";

// Streamable HTTP MCP endpoint: https://www.nikzad.io/api/mcp
export const GET = handleMcpRequest;
export const POST = handleMcpRequest;
export const DELETE = handleMcpRequest;
export const OPTIONS = mcpPreflight;
