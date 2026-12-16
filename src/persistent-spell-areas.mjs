import { randomUUID } from 'node:crypto';
import { gridWidth } from '../public/creature-size.mjs';
import { isAirborne } from '../public/flight.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { hasSpellSurface } from '../public/spell-area.mjs';

const onSurface = (map, cell) => hasSpellSurface(map, cell.x, cell.y) && elevationAt(map, cell.x, cell.y) === cell.elevation;
export const MAX_SPELL_AREAS = 128;

export function addSpellArea(state, map, source, spell, cells, saveDc) {
  const area = {
    id: randomUUID(), mapId: map.id, sourceId: source.id, spellId: spell.id, saveDc,
    remaining: spell.durationRounds,
    cells: cells.map(cell => ({ ...cell, elevation: elevationAt(map, cell.x, cell.y) })),
  };
  (state.spellAreas ??= []).push(area);
  return area;
}

export function spellAreasFor(state, map) {
  return (state.spellAreas ?? []).filter(area => area.mapId === map.id && area.remaining > 0);
}

export function projectSpellAreas(state, maps, { full, canSee }) {
  const projection = [];
  for (const map of maps) {
    for (const area of spellAreasFor(state, map)) {
      const cells = area.cells.filter(cell => onSurface(map, cell) && (full || canSee(cell)));
      if (!cells.length) continue;
      const { id, mapId, spellId, remaining, sourceId, saveDc } = area;
      projection.push({ id, mapId, spellId, cells,
        ...(full ? { remaining, sourceId, saveDc } : {}) });
    }
  }
  return projection;
}

export function difficultSpellTiles(state, map, canSee) {
  const difficulty = new Set();
  for (const area of spellAreasFor(state, map)) {
    if (area.spellId !== 'grease') continue;
    for (const cell of area.cells) {
      if (onSurface(map, cell) && (!canSee || canSee(cell))) difficulty.add(cell.y * map.width + cell.x);
    }
  }
  return difficulty;
}

function atArea(map, position, area) {
  if (isAirborne(position)) return false;
  const span = gridWidth(position);
  return area.cells.some(cell => cell.x >= position.x && cell.x < position.x + span
    && cell.y >= position.y && cell.y < position.y + span && onSurface(map, cell));
}

export function greaseAt(state, map, actor, { from, only } = {}) {
  const areas = only ? [only] : spellAreasFor(state, map);
  return areas.filter(area => area.spellId === 'grease' && atArea(map, actor, area)
    && (!from || !atArea(map, { ...from, size: actor.size }, area)))
    .sort((a, b) => b.saveDc - a.saveDc)[0];
}

export function tickSpellAreas(state, mapId, applies) {
  if (!state.spellAreas) return;
  state.spellAreas = state.spellAreas.filter(area => {
    if (area.mapId === mapId && applies(area)) area.remaining--;
    return area.remaining > 0;
  });
}

export function cleanSpellAreas(state) {
  if (!state.spellAreas?.length) return;
  const maps = new Map(state.maps.map(map => [map.id, map]));
  state.spellAreas = state.spellAreas.filter(area => {
    const map = maps.get(area.mapId);
    if (!map) return false;
    area.cells = area.cells.filter(cell => onSurface(map, cell));
    return area.cells.length > 0 && area.remaining > 0;
  });
}
