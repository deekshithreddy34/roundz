import { describe, expect, it } from "vitest";
import { isPreviewHost } from "../src/theme";

describe("isPreviewHost", () => {
  it("treats Vercel branch previews as previews", () => {
    expect(isPreviewHost("roundz-git-design-evening-ui-deekshithreddy34s-projects.vercel.app")).toBe(true);
  });

  it("keeps the server's theme on production, localhost and the phone app", () => {
    expect(isPreviewHost("roundz-murex.vercel.app")).toBe(false);
    expect(isPreviewHost("localhost")).toBe(false);
  });

  it("trusts Vercel's own environment name when it is set", () => {
    expect(isPreviewHost("roundz-murex.vercel.app", "preview")).toBe(true);
    expect(isPreviewHost("roundz-git-main-x.vercel.app", "production")).toBe(false);
  });
});
