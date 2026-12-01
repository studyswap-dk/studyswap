// The list StickyList shows after the server sent a new list. An item the server still
// sends takes its new version, in its old place. An item the server no longer sends stays,
// as it was, in its old place: the moderator has just decided it, or another moderator
// did. New items come last, in the server's order. Kept items go away when the page is
// loaded again, because StickyList starts from the server's list.
export function mergeKept<T extends { id: string }>(
  previous: readonly T[],
  next: readonly T[],
): T[] {
  const nextById = new Map(next.map((item) => [item.id, item]));
  const previousIds = new Set(previous.map((item) => item.id));
  return [
    ...previous.map((item) => nextById.get(item.id) ?? item),
    ...next.filter((item) => !previousIds.has(item.id)),
  ];
}
