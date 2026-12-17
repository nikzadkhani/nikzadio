import { describe, expect, it } from "vitest";
import { renderTerminal } from "./terminal";

describe("terminal mode", () => {
  const text = renderTerminal();

  it("shows the name and current role", () => {
    expect(text).toContain("Nikzad Khani");
    expect(text).toContain("Klaviyo");
  });

  it("keeps contact details out", () => {
    expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]/i); // email addresses
    expect(text).not.toMatch(/\+?\d[\d\s().-]{8,}\d/); // phone numbers
    expect(text).not.toContain("mailto");
  });

  it("fits an 80-column terminal", () => {
    const visible = text.replace(/\x1b\[[0-9;]*m/g, "");
    for (const line of visible.split("\n"))
      expect(line.length).toBeLessThanOrEqual(80);
  });
});
