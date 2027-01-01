/** Split text into natural spoken sentences, merging tiny fragments to avoid micro round trips. */
export function splitIntoSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const rawParts = cleaned.match(/[^.!?।\n]+(?:[.!?।]+|$)/g) || [cleaned];
  const merged: string[] = [];
  for (const part of rawParts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (merged.length > 0 && merged[merged.length - 1].length < 18) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${trimmed}`;
    } else {
      merged.push(trimmed);
    }
  }
  return merged;
}
