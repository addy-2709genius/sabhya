import { expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";

it("only follows links that stay on this site", () => {
  expect(safeNext("/reset")).toBe("/reset");
  expect(safeNext("/business/details?first=1")).toBe("/business/details?first=1");
  for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/%09/evil", "/a:b"]) expect(safeNext(bad), String(bad)).toBe("/home");
});
