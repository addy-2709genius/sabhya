import { describe, expect, it } from "vitest";
import { seats } from "@/lib/seats";

describe("the seating plan", () => {
  it.each([1, 4, 12, 44])("gives %i people a seat each, from left to right, without overlaps", (n) => {
    const s = seats(n);
    expect(s).toHaveLength(n);
    expect(s.map((x) => x.angle)).toEqual(s.map((x) => x.angle).toSorted((a, b) => b - a));
    for (const [i, a] of s.entries()) for (const b of s.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.12);
  });
});
