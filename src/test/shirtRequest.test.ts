import { describe, expect, it } from "vitest";
import { validateRequestPhoto } from "@/lib/shirtRequest";

describe("missing shirt request photos", () => {
  it("requires a shirt photo", () => {
    expect(validateRequestPhoto(null)).not.toBeNull();
    expect(validateRequestPhoto({ type: "image/jpeg", size: 0 })).not.toBeNull();
  });
  it("accepts JPG, PNG and WebP but rejects unsupported files", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) expect(validateRequestPhoto({ type, size: 100 })).toBeNull();
    expect(validateRequestPhoto({ type: "image/svg+xml", size: 100 })).not.toBeNull();
  });
  it("limits photos to five MB", () => {
    expect(validateRequestPhoto({ type: "image/png", size: 5 * 1024 * 1024 })).toBeNull();
    expect(validateRequestPhoto({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).not.toBeNull();
  });
});
