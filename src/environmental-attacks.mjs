import { spaceTiles } from '../public/creature-size.mjs';
import { isAirborne } from '../public/flight.mjs';
import { pointCover } from './cover.mjs';
import { validateHazard } from './dm-effects.mjs';
import { elevationAt } from './maps.mjs';
import { canBeAffected } from './spell-area.mjs';

export function configureEnvironmentalAttack(input, requireGame, source) {
  requireGame(input && Number.isInteger(input.radius) && input.radius >= 0 && input.radius <= 20 && input.radius % 5 === 0,
    'Choose a radius from 0 to 20 ft in 5-ft steps.');
  const blast = input.style === 'blast';
  requireGame(input.style == null || input.style === 'impact' || blast, 'Choose an environmental attack style.');
  requireGame(!blast || (source?.type === 'barrel' && source.durability), 'Enable durability on a barrel before making it explosive.');
  requireGame(input.onBreak == null || blast && typeof input.onBreak === 'boolean', 'Choose whether the barrel explodes when broken.');
  return { ...validateHazard(input, requireGame), radius: input.radius,
    ...(blast ? { style: 'blast', onBreak: input.onBreak === true } : {}) };
}

export function environmentalAttackPlan(state, map, source) {
  const { x, y } = source;
  const origin = { x, y, seatedAt: source.id };
  const level = elevationAt(map, x, y);
  const radius = source.environmentAttack.radius / 5;
  const cells = [];
  for (let row = Math.max(0, y - radius); row <= Math.min(map.height - 1, y + radius); row++) {
    for (let column = Math.max(0, x - radius); column <= Math.min(map.width - 1, x + radius); column++) {
      if (Math.hypot(column - x, row - y) > radius || elevationAt(map, column, row) !== level
        || ['void', 'wall', 'tree'].includes(map.tiles[row][column])) continue;
      const cell = { x: column, y: row };
      if (pointCover(map, origin, cell, []) !== 'total') cells.push(cell);
    }
  }
  const footprint = new Set(cells.map(cell => cell.y * map.width + cell.x));
  const targets = state.actors.flatMap(actor => {
    if (actor.mapId !== map.id || !canBeAffected(actor) || isAirborne(actor)) return [];
    const tiles = spaceTiles(actor).filter(tile => footprint.has(tile.y * map.width + tile.x));
    if (!tiles.length) return [];
    const cover = pointCover(map, origin, actor, state.actors, { tiles });
    return cover === 'total' ? [] : [{ actor, cover }];
  });
  return { origin: { x, y }, cells, targets };
}
