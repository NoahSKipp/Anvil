/** The part of a video that is kept, in seconds. */
export interface Range {
  start: number;
  end: number;
}

export const SHORTEST = 1;
const between = (n: number, low: number, high: number) => Math.min(Math.max(low, high), Math.max(low, n));

export const firstRange = (length: number, longest: number): Range => ({ start: 0, end: Math.min(length, longest) });

/** Moves one end. It pushes the other one along instead of making the part too long or too short. */
export function moveEnd(r: Range, which: "start" | "end", to: number, length: number, longest: number): Range {
  const least = Math.min(SHORTEST, length);
  if (which === "start") {
    const start = between(to, 0, length - least);
    return { start, end: between(r.end, start + least, Math.min(length, start + longest)) };
  }
  const end = between(to, least, length);
  return { start: between(r.start, Math.max(0, end - longest), end - least), end };
}

/** Moves the whole part without changing how long it is. */
export function slide(r: Range, to: number, length: number): Range {
  const size = r.end - r.start;
  const start = between(to, 0, length - size);
  return { start, end: start + size };
}

/** Seconds the strip shows at once. In a long video 30 seconds would be too narrow to grab. */
export const stripSpan = (length: number, longest: number) => Math.min(length, longest * 2);
