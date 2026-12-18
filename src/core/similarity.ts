/** Overlap of two token sets. One shared word scores 0 so a common word cannot glue topics together. */
export function titleSimilarity(left: readonly string[], right: readonly string[]): number {
  if (left.length === 0 || right.length === 0) return 0;
  const rightSet = new Set(right);
  let shared = 0;
  for (const token of new Set(left)) {
    if (rightSet.has(token)) shared += 1;
  }
  if (shared < 2) return 0;
  return shared / Math.min(new Set(left).size, rightSet.size);
}
