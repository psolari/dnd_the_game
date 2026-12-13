export const storeyOf = map => map.storey ?? { rootId: map.id, level: 0 };

export function storeyLabel(level) {
  if (level === 0) return 'Ground floor';
  return level < 0 ? `Basement ${-level}` : `Floor ${level + 1}`;
}

export function storeysOf(maps, map) {
  const { rootId } = storeyOf(map);
  return maps.filter(candidate => storeyOf(candidate).rootId === rootId)
    .sort((a, b) => storeyOf(a).level - storeyOf(b).level);
}
