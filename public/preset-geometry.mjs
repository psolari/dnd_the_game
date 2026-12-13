import { gridWidth } from './creature-size.mjs';

export const MAX_PIECE_SIZE = 24;
export const MAX_GROUP_MEMBERS = 24;

export function presetSize(width, height, rotation) {
  return rotation % 2 ? { width: height, height: width } : { width, height };
}

export function rotatePresetPoint({ x, y }, width, height, rotation) {
  if (rotation === 1) return { x: height - 1 - y, y: x };
  if (rotation === 2) return { x: width - 1 - x, y: height - 1 - y };
  if (rotation === 3) return { x: y, y: width - 1 - x };
  return { x, y };
}

export function rotatePresetCreature(member, width, height, rotation) {
  const far = gridWidth(member) - 1;
  return rotatePresetPoint({ x: member.x + (rotation >= 2 ? far : 0),
    y: member.y + (rotation === 1 || rotation === 2 ? far : 0) }, width, height, rotation);
}

export function selectionBounds(first, second = first) {
  const x = Math.min(first.x, second.x);
  const y = Math.min(first.y, second.y);
  return { x, y, width: Math.abs(first.x - second.x) + 1, height: Math.abs(first.y - second.y) + 1 };
}
