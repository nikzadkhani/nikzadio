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
  it("redraws the photo in a few colors without the painter", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Blob(["x"], { type: "image/jpeg" })))
    );
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 40, height: 30 }))
    );
    // jsdom has no canvas, so hand back a small striped picture.
    vi.stubGlobal(
      "ImageData",
      class {
        constructor(
          public data: Uint8ClampedArray,
          public width: number,
          public height: number
        ) {}
      }
    );
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation(
        () =>
          ({
            drawImage() {},
            putImageData() {},
            getImageData: (_x: number, _y: number, w: number, h: number) => {
              const data = new Uint8ClampedArray(w * h * 4);
              for (let i = 0; i < w * h; i++)
                data.set(
                  i % w < w / 2 ? [250, 20, 20, 255] : [20, 20, 250, 255],
                  i * 4
                );
              return { data, width: w, height: h };
            },
          }) as never
      );

    render(<StyleBooth />);
    fireEvent.click(screen.getByRole("radio", { name: "Colors" }));
    fireEvent.click(screen.getByText("Try it on me"));

    const palette = await screen.findByRole(
      "list",
      { name: "Palette" },
      { timeout: 2000 }
    );
    expect(palette.children).toHaveLength(2);
    expect(screen.getByText("Bits per pixel")).toBeTruthy();
    expect(loadNets).not.toHaveBeenCalled();
    getContext.mockRestore();
  });

  it("keeps the photo buttons in a row that wraps", () => {
    render(<StyleBooth />);
    const upload = screen.getByText("Upload");
    expect(upload.parentElement?.className).toMatch(/flex-wrap/);
  });
});
