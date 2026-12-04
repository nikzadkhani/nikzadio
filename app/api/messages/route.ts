import { handleSingleMessage, mcpPreflight } from "@/lib/mcp";

export const dynamic = "force-dynamic";

// Used by the in-browser test client in the Connect to Claude popup.
export const POST = handleSingleMessage;
export const OPTIONS = mcpPreflight;
