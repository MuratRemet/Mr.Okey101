import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { sniffImage } from "./image";

describe("afbeelding herkennen", () => {
  it("jpeg, png, webp met afmetingen", async () => {
    const base = sharp({ create: { width: 321, height: 123, channels: 3, background: "#f08c00" } });
    expect(sniffImage(await base.clone().jpeg().toBuffer())).toEqual({ mime: "image/jpeg", width: 321, height: 123 });
    expect(sniffImage(await base.clone().png().toBuffer())).toEqual({ mime: "image/png", width: 321, height: 123 });
    expect(sniffImage(await base.clone().webp().toBuffer())).toMatchObject({ mime: "image/webp", width: 321, height: 123 });
    expect(sniffImage(await base.clone().webp({ lossless: true }).toBuffer())).toMatchObject({ mime: "image/webp", width: 321, height: 123 });
  });
  it("geen afbeelding", () => {
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)></svg>                "))).toBeNull();
    expect(sniffImage(new Uint8Array(5))).toBeNull();
  });
});
