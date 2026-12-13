export const SIZE_CATEGORIES = Object.freeze(['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']);

export function sizeCategory(value) {
  return typeof value === 'string' ? SIZE_CATEGORIES.find(size => size.toLowerCase() === value.trim().toLowerCase()) : undefined;
}

export function speciesSizes(value) {
  return String(value).includes(' or ') ? ['Small', 'Medium'] : [sizeCategory(value) ?? 'Medium'];
}

export function spaceWidth({ size } = {}) {
  switch (size) {
    case 'Tiny': return .5;
    case 'Large': return 2;
    case 'Huge': return 3;
    case 'Gargantuan': return 4;
    default: return 1;
  }
}

export const gridWidth = point => Math.max(1, spaceWidth(point));
export const sizeModelScale = size => ({ Tiny: .50, Small: .79, Medium: 1, Large: 1.45, Huge: 1.85, Gargantuan: 2.30 })[size] ?? 1;
export const sizeLabel = size => `${size} · ${spaceWidth({ size }) * 5} ft square`;

// Map coordinates identify the north-west square of a creature's space.
export function spaceTiles(point) {
  const width = gridWidth(point);
  const tiles = [];
  for (let dy = 0; dy < width; dy++) {
    for (let dx = 0; dx < width; dx++) tiles.push({ x: point.x + dx, y: point.y + dy });
  }
  return tiles;
}

export function spaceContains(point, x, y) {
  const width = gridWidth(point);
  return x >= point.x && y >= point.y && x < point.x + width && y < point.y + width;
}

export function spaceGap(a, b) {
  const aw = gridWidth(a) - 1, bw = gridWidth(b) - 1;
  return [Math.max(0, b.x - a.x - aw, a.x - b.x - bw), Math.max(0, b.y - a.y - aw, a.y - b.y - bw)];
}

export function spacesOverlap(a, b) {
  const [x, y] = spaceGap(a, b);
  return x === 0 && y === 0;
}
