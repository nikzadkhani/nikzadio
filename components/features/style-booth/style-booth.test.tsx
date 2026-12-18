import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";

const loadNets = vi.fn();
vi.mock("./engine", () => ({
  initBackend: () => Promise.resolve(),
  loadNets: (...args: unknown[]) => loadNets(...args),
  netsProgress: () => 0,
}));

import { StyleBooth, isHeic, shrink } from "./style-booth";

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
    // Once to start the download while the photo opens, once to paint.
    const calls = loadNets.mock.calls.length;
    expect(calls).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(loadNets).toHaveBeenCalledTimes(calls + 1));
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
    await vi.waitFor(() => expect(palette.children).toHaveLength(2));
    expect(screen.getByText("Bits per pixel")).toBeTruthy();
    expect(loadNets).not.toHaveBeenCalled();
    getContext.mockRestore();
  });

  it("shows the model download and holds the controls while it runs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Blob(["x"], { type: "image/jpeg" })))
    );
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 40, height: 30 }))
    );
    let report: (f: number) => void = () => {};
    loadNets.mockImplementation((onProgress?: (f: number) => void) => {
      if (onProgress) report = onProgress;
      return new Promise(() => {});
    });

    render(<StyleBooth />);
    fireEvent.click(screen.getByText("Try it on me"));

    const bar = await screen.findByRole(
      "progressbar",
      { name: "Downloading the style model…" },
      { timeout: 2000 }
    );
    act(() => report(0.42));
    expect(bar.getAttribute("aria-valuenow")).toBe("42");
    expect(screen.getByText("42%")).toBeTruthy();

    // The frame already has the photo's shape, so nothing moves later.
    const frame = document.querySelector(
      '[data-name="style-booth-frame"]'
    ) as HTMLElement;
    expect(frame.style.aspectRatio).toBe(String(40 / 30));

    for (const name of ["Try it on me", "Take a photo", "Download"]) {
      expect(
        (screen.getByRole("button", { name }) as HTMLButtonElement).disabled
      ).toBe(true);
    }
    expect(
      (screen.getByRole("radio", { name: "Colors" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Udnie" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect((screen.getByLabelText("Upload") as HTMLInputElement).disabled).toBe(
      true
    );
  });

  it("says when the sample photo doesn't load, without a retry that does nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      })
    );
    loadNets.mockReturnValue(new Promise(() => {}));
    render(<StyleBooth />);
    fireEvent.click(screen.getByText("Try it on me"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/sample photo didn't load/);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(
      (
        screen.getByRole("button", {
          name: "Try it on me",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
  });

  it("keeps Upload stretched beside the camera button", () => {
    render(<StyleBooth />);
    const upload = screen.getByText("Upload").closest("label");
    expect(upload?.className).toMatch(/flex-1/);
    expect(
      upload?.parentElement?.contains(
        screen.getByRole("button", { name: "Take a photo" })
      )
    ).toBe(true);
  });

  it("sits in the shared play card with its controls in the rail", () => {
    const { container } = render(<StyleBooth />);
    const card = container.querySelector('[data-name="pg-playcard"]');
    expect(card).not.toBeNull();
    expect(card?.contains(screen.getByRole("radio", { name: "Colors" }))).toBe(
      true
    );
    expect(
      card?.contains(container.querySelector('[data-name="style-booth-frame"]'))
    ).toBe(true);
  });
});

describe("shrink", () => {
  it("scales a 48MP photo down to 2048 on its long side and frees it", () => {
    const drawImage = vi.fn();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation(() => ({ drawImage }) as never);
    const close = vi.fn();
    const pic = shrink({
      source: { close } as unknown as ImageBitmap,
      width: 8064,
      height: 6048,
    });
    expect([pic.width, pic.height]).toEqual([2048, 1536]);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2048, 1536);
    expect(close).toHaveBeenCalled();
    getContext.mockRestore();
  });

  it("leaves a small photo alone", () => {
    const pic = { source: {} as ImageBitmap, width: 1200, height: 900 };
    expect(shrink(pic)).toBe(pic);
  });
});

describe("isHeic", () => {
  it("spots iPhone photos by type or name", () => {
    expect(isHeic(new File([], "a.HEIC"))).toBe(true);
    expect(isHeic(new File([], "a", { type: "image/heif" }))).toBe(true);
    expect(isHeic(new File([], "a.jpg", { type: "image/jpeg" }))).toBe(false);
  });
});
