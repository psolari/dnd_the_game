import { guardianCells } from './damaging-spell-areas.mjs';
import { randomUUID } from 'node:crypto';
import { gridWidth } from '../public/creature-size.mjs';
import { isAirborne, actorLevel } from '../public/flight.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { obscurementSurface } from './spell-obscurement.mjs';
import { hasSpellSurface, spellObscurement } from '../public/spell-area.mjs';
import { removeEffect } from './dm-effects.mjs';
import { spellCellPosition } from './web-area.mjs';
import { encounterAt } from './encounters.mjs';

const onSurface = (map, cell) => hasSpellSurface(map, cell.x, cell.y) && elevationAt(map, cell.x, cell.y) === cell.elevation;
const openCell = (map, cell, area) => area.spellId === 'web' && cell.elevation > elevationAt(map, cell.x, cell.y)
  ? Boolean(map.tiles[cell.y]?.[cell.x] && !['wall', 'tree', 'void', 'unseen'].includes(map.tiles[cell.y][cell.x]))
  : onSurface(map, cell);
const concentrationConditions = ['incapacitated', 'stunned', 'paralyzed', 'petrified', 'unconscious'];
export const MAX_SPELL_AREAS = 128;

export function endConcentration(state, actor) {
  const id = actor.concentrationId;
  delete actor.concentration;
  delete actor.concentrationId;
  delete actor.spellRitual;
  if (!id) return;
  for (const area of state.spellAreas ?? []) {
    if (area.sourceId === actor.id && area.concentrationId === id) removeSpellArea(state, area);
  }
  for (const row of state.timedConditions ?? []) {
    if (row.duration === 'spell' && row.sourceId === actor.id && row.concentrationId === id) removeEffect(state, row.id);
  }
}

export function beginConcentration(state, actor, name) {
  endConcentration(state, actor);
  actor.concentration = name;
  return actor.concentrationId = randomUUID();
}

export function addSpellArea(state, map, source, spell, cells, prepared, collapse, obscurement, damageArea) {
  const area = {
    id: randomUUID(), mapId: map.id, sourceId: source.id, spellId: spell.id,
    saveDc: prepared.saveDc, slot: prepared.slot,
    remaining: collapse ? 1 : spell.durationRounds,
    cells: cells.map(cell => ({ ...cell, elevation: cell.elevation ?? elevationAt(map, cell.x, cell.y) })),
    ...(obscurement ? { obscurement } : {}),
    ...damageArea,
  };
  if (spell.custom) {
    const { condition, difficult } = spell.ongoing;
    area.custom = { name: spell.name, difficult, animation: spell.animation, school: spell.school,
      ...(condition ? { condition, save: spell.save } : {}) };
  }
  if (spell.concentration) area.concentrationId = beginConcentration(state, source, spell.name);
  (state.spellAreas ??= []).push(area);
  return area;
}

export const spellAreaDifficult = area => area.custom?.difficult ?? !(area.obscurement || area.wall || area.guardians);
export const spellAreaName = area => area.custom?.name ?? ({ 'wall-of-fire': 'Wall of Fire', 'spirit-guardians': 'Spirit Guardians' }[area.spellId])
  ?? spellObscurement(area.spellId)?.name ?? (area.spellId === 'web' ? 'Web' : 'Grease');

function activeArea(state, area) {
  if (area.remaining <= 0) return false;
  if (!area.concentrationId) return true;
  const source = state.actors.find(actor => actor.id === area.sourceId);
  return source?.hp > 0 && source.concentration && source.concentrationId === area.concentrationId
    && (!(area.custom || area.guardians) || source.mapId === area.mapId)
    && !source.conditions?.some(condition => concentrationConditions.includes(condition));
}

export function removeSpellArea(state, area) {
  state.spellAreas = state.spellAreas.filter(other => other !== area);
  for (const effect of state.timedConditions ?? []) if (effect.spellAreaId === area.id) removeEffect(state, effect.id);
  const source = state.actors.find(actor => actor.id === area.sourceId)
    ?? state.outOfPlay?.find(actor => actor.id === area.sourceId)
    ?? Object.values(state.playerAccounts ?? {}).flatMap(account => account.inactiveCharacters ?? [])
      .find(actor => actor.id === area.sourceId);
  if (area.concentrationId && source?.concentrationId === area.concentrationId
    && !state.spellAreas.some(other => other.sourceId === source.id && other.concentrationId === area.concentrationId)
    && !state.timedConditions?.some(other => other.sourceId === source.id && other.concentrationId === area.concentrationId)) {
    delete source.concentration;
    delete source.concentrationId;
  }
}

export function spellAreasFor(state, map) {
  return (state.spellAreas ?? []).filter(area => area.mapId === map.id && activeArea(state, area));
}

export function projectSpellAreas(state, maps, { full, canSee, canSeeVeil }) {
  const projection = [];
  for (const map of maps) {
    for (const area of spellAreasFor(state, map)) {
      const cells = area.guardians ? guardianCells(map, state.actors.find(actor => actor.id === area.sourceId))
        .filter(cell => full || canSee(spellCellPosition(map, cell)))
        : area.obscurement
        ? obscurementSurface(map, area).filter(cell => full || canSee(spellCellPosition(map, cell))
          || canSeeVeil?.(spellCellPosition(map, cell), area.id))
        : area.cells.filter(cell => openCell(map, cell, area) && (full || canSee(spellCellPosition(map, cell))
          || area.wall && canSeeVeil?.(spellCellPosition(map, cell), area.id)));
      if (!cells.length) continue;
      const { id, mapId, spellId, remaining, sourceId, saveDc } = area;
      projection.push({ id, mapId, spellId, cells: cells.map(({ fire, ...cell }) => fire ? { ...cell, burning: true } : cell),
        ...(area.wall || area.guardians ? { name: spellAreaName(area), difficult: false,
          ...(area.guardians ? { damageType: area.guardians.damageType } : {}) } : {}),
        ...(area.obscurement ? { name: spellAreaName(area), difficult: false,
          ...(full ? { radius: area.obscurement.radius, center: { x: area.obscurement.x, y: area.obscurement.y } } : {}) } : {}),
        ...(area.custom ? { name: area.custom.name, difficult: area.custom.difficult, animation: area.custom.animation, school: area.custom.school,
          ...(full && area.custom.condition ? { condition: area.custom.condition, save: area.custom.save } : {}) } : {}),
        ...(full ? { remaining, sourceId, saveDc } : {}) });
    }
  }
  return projection;
}

export function difficultSpellTiles(state, map, canSee, altitude) {
  const difficulty = new Set();
  for (const area of spellAreasFor(state, map)) {
    if (!spellAreaDifficult(area)) continue;
    for (const cell of area.cells) {
      const level = altitude ?? elevationAt(map, cell.x, cell.y);
      if (cell.elevation === level && openCell(map, cell, area) && (!canSee || canSee(spellCellPosition(map, cell)))) {
        difficulty.add(cell.y * map.width + cell.x);
      }
    }
  }
  return difficulty;
}

export function atSpellArea(map, position, area) {
  if (isAirborne(position) && area.spellId === 'grease') return false;
  const span = gridWidth(position);
  return area.cells.some(cell => cell.x >= position.x && cell.x < position.x + span
    && cell.y >= position.y && cell.y < position.y + span && openCell(map, cell, area)
    && cell.elevation === actorLevel(map, { ...cell, altitude: position.altitude }));
}

export function greaseAt(state, map, actor, { from, only } = {}) {
  const areas = only ? [only] : spellAreasFor(state, map);
  return areas.filter(area => area.spellId === 'grease' && atSpellArea(map, actor, area)
    && (!from || !atSpellArea(map, { ...from, size: actor.size }, area)))
    .sort((a, b) => b.saveDc - a.saveDc)[0];
}

export function tickSpellAreas(state, mapId, applies, count = 1) {
  for (const area of state.spellAreas ?? []) {
    if (area.mapId !== mapId || !applies(area)) continue;
    area.remaining -= count;
    if (area.remaining <= 0) removeSpellArea(state, area);
  }
}

export function igniteWeb(state, map, touches) {
  const anchorId = encounterAt(state, map.id)?.activeId ?? null;
  let ignited = false;
  for (const area of spellAreasFor(state, map)) {
    if (area.spellId !== 'web') continue;
    for (const cell of area.cells) {
      if (cell.fire || !touches(cell, area)) continue;
      cell.fire = { anchorId };
      ignited = true;
    }
  }
  return ignited;
}

export function advanceWebFire(state, map, expires, onlyId) {
  for (const area of spellAreasFor(state, map)) {
    if (area.spellId !== 'web' || (onlyId && area.id !== onlyId)) continue;
    area.cells = area.cells.filter(cell => !cell.fire || !expires(cell.fire));
    if (!area.cells.length) removeSpellArea(state, area);
  }
}

export function releaseExitedSpellAreas(state, map, actor) {
  const areas = spellAreasFor(state, map);
  for (const effect of state.timedConditions ?? []) {
    if (effect.targetId !== actor.id || !effect.spellAreaId) continue;
    if (!areas.some(area => area.id === effect.spellAreaId && atSpellArea(map, actor, area))) removeEffect(state, effect.id);
  }
}

export function cleanSpellAreas(state) {
  if (!state.spellAreas?.length) return;
  const maps = new Map(state.maps.map(map => [map.id, map]));
  for (const area of state.spellAreas) {
    const map = maps.get(area.mapId);
    if (area.guardians) {
      if (!map || !activeArea(state, area)) removeSpellArea(state, area);
      continue;
    }
    if (area.obscurement) {
      const { x, y } = area.obscurement;
      const tile = map?.tiles[y]?.[x];
      if (!tile || ['wall', 'tree', 'void', 'unseen'].includes(tile) || !activeArea(state, area)) removeSpellArea(state, area);
      continue;
    }
    if (map) area.cells = area.cells.filter(cell => openCell(map, cell, area));
    if (!map || !area.cells.length || !activeArea(state, area)) removeSpellArea(state, area);
  }
  const areas = new Map(state.spellAreas.map(area => [area.id, area]));
  for (const effect of state.timedConditions ?? []) {
    if (!effect.spellAreaId) continue;
    const area = areas.get(effect.spellAreaId);
    const target = state.actors.find(actor => actor.id === effect.targetId);
    if (!area || target?.mapId !== area.mapId || !atSpellArea(maps.get(area.mapId), target, area)) removeEffect(state, effect.id);
  }
}
