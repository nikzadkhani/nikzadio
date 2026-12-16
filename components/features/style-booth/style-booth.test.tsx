import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const loadNets = vi.fn();
vi.mock("./engine", () => ({
  initBackend: () => Promise.resolve(),
  loadNets: (...args: unknown[]) => loadNets(...args),
}));

import { StyleBooth } from "./style-booth";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  loadNets.mockReset();
});

describe("StyleBooth", () => {
  it("says the download failed and offers a retry on a dropped connection", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Blob(["x"], { type: "image/jpeg" })))
    );
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 10, height: 10 }))
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    loadNets.mockRejectedValue(new Error("network"));

    render(<StyleBooth />);
    fireEvent.click(screen.getByText("Try it on me"));

    const alert = await screen.findByRole("alert", {}, { timeout: 2000 });
    expect(alert.textContent).toMatch(/didn't finish downloading/);
    expect(loadNets).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(loadNets).toHaveBeenCalledTimes(2));
  });
});
