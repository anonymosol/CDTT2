export function reciprocalRankFusion<T extends { id: string }>(
  rankedLists: T[][],
  limit: number,
  rankConstant = 60,
): T[] {
  const scores = new Map<string, { item: T; score: number }>();

  for (const list of rankedLists) {
    list.forEach((item, index) => {
      const current = scores.get(item.id);
      if (current) {
        current.score += 1 / (rankConstant + index + 1);
      } else {
        scores.set(item.id, {
          item,
          score: 1 / (rankConstant + index + 1),
        });
      }
    });
  }

  return [...scores.values()]
    .sort((left, right) => right.score - left.score || left.item.id.localeCompare(right.item.id))
    .slice(0, limit)
    .map(({ item }) => item);
}
