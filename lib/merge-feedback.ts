export function partitionFeedback(
  existing: { id: string; text: string }[],
  incoming: { id: string; text: string }[],
) {
  const stored = new Map(existing.map((row) => [row.id, row.text]));
  const incomingIds = new Set(incoming.map((row) => row.id));
  return {
    keep: incoming.filter((row) => stored.get(row.id) === row.text).map((row) => row.id),
    replace: incoming.filter((row) => stored.has(row.id) && stored.get(row.id) !== row.text).map((row) => row.id),
    insert: incoming.filter((row) => !stored.has(row.id)).map((row) => row.id),
    remove: [...stored.keys()].filter((id) => !incomingIds.has(id)),
  };
}
