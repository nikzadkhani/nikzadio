import { handleMcpRequest, mcpPreflight } from "@/lib/mcp";

export const dynamic = "force-dynamic";

// The old address shown in the Connect to Claude popup. It now serves the
// same Streamable HTTP endpoint as /api/mcp, so configs that already point
// here keep working with clients that speak Streamable HTTP.
export const GET = handleMcpRequest;
export const POST = handleMcpRequest;
export const DELETE = handleMcpRequest;
export const OPTIONS = mcpPreflight;
