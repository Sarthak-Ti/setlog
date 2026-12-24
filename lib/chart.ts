/** Three to six round axis values that contain every point, never below zero. */
export function axisTicks(values: number[]): number[] {
  let low = Math.min(...values),
    high = Math.max(...values);
  if (low === high) {
    const pad = Math.max(high * 0.1, 1);
    low = Math.max(0, low - pad);
    high += pad;
  }
  const raw = (high - low) / 3,
    power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(n => n * power).find(n => n >= raw)!;
  const first = Math.floor(low / step),
    last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, i) => Math.round((first + i) * step * 1e6) / 1e6);
}
