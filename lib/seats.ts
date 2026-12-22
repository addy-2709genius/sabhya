/** Places people in a half-circle, like seats in an assembly, in working order from left to right. */
const ROWS = [0.46, 0.64, 0.82, 1];

export function seats(count: number) {
  const total = ROWS.reduce((a, b) => a + b, 0);
  const perRow = ROWS.map((r) => Math.round((count * r) / total));
  perRow[ROWS.length - 1] += count - perRow.reduce((a, b) => a + b, 0);
  return ROWS.flatMap((r, row) =>
    Array.from({ length: Math.max(perRow[row], 0) }, (_, i) => {
      const angle = Math.PI * (perRow[row] === 1 ? 0.5 : 1 - i / (perRow[row] - 1));
      return { angle, row, x: Number((Math.cos(angle) * r).toFixed(4)), y: Number((-Math.sin(angle) * r).toFixed(4)) };
    }),
  ).sort((a, b) => b.angle - a.angle || b.row - a.row);
}
