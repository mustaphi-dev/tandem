/** The reader is pinned only when the latest line is already on screen. */
export const feedPin = 32

/**
 * How far to follow a growing reply.
 * A new line stays in view. A sudden reflow does not throw the page.
 */
export function feedNudge(gap: number) {
  if (!(gap > 1) || gap > 160) return 0
  return gap
}

/** Which message is being read: the last one that starts above the reading line. */
export function currentTurn(tops: number[], line: number) {
  return Math.max(
    0,
    tops.findLastIndex((top) => top <= line),
  )
}
