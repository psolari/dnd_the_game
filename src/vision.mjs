import { inLightCone, lightSourcesForScene } from '../public/light-sources.mjs';
import { spaceTiles } from '../public/creature-size.mjs';
import { actorLevel, isAirborne } from '../public/flight.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { propOccludes, propTiles, propType } from '../public/prop-catalog.mjs';
import { describeAirspace } from './airspace.mjs';
import { hasLineOfSight } from './maps.mjs';
import { catalog } from './rules.mjs';
import { spellAreasFor } from './persistent-spell-areas.mjs';
import { prepareObscurement } from './spell-obscurement.mjs';

export const LIGHT_LEVELS = ['bright', 'dim', 'darkness'];
export const SIGHT = Object.freeze({ unseen: 0, remembered: 1, darkvision: 2, dim: 3, bright: 4 });
const visibilityCache = new WeakMap();
const motionLight = new Map();
const ancestries = new Map(catalog.ancestries.map(ancestry => [ancestry.id, ancestry]));
const index = (map, x, y) => y * map.width + x;
const keyAt = (x, y) => `${x},${y}`;

export function sceneVision(map) {
  const options = map?.vision;
  const ambient = LIGHT_LEVELS.includes(options?.ambient) ? options.ambient
    : map?.lighting === 'night' ? 'darkness' : map?.lighting === 'dusk' ? 'dim' : 'bright';
  return { enabled: options?.enabled === true, remember: options?.remember !== false, ambient };
}

export function visionActive(state, map) {
  return Boolean(map && (sceneVision(map).enabled || spellAreasFor(state, map).some(area => area.obscurement || area.wall)));
}

function senseRange(text, sense) {
  if (typeof text !== 'string') return undefined;
  if (sense === 'darkvision' && /\bno\s+darkvision\b/i.test(text)) return 0;
  const match = text.match(new RegExp(`\\b${sense}\\s*[:(]?\\s*(\\d{1,4})\\s*(?:ft\\b|feet\\b|[’'])?`, 'i'));
  return match ? Math.min(999, Number(match[1])) : undefined;
}

export function characterVision(actor) {
  const species = ancestries.get(actor.ancestryId) ?? (actor.ancestryId === 'high-elf' ? ancestries.get('elf')
    : actor.ancestryId === 'hill-dwarf' ? ancestries.get('dwarf') : null);
  const senses = [actor.senses, species?.traits?.join(', ')];
  const baseDarkvision = actor.lineageId === 'elven-lineage-drow' ? 120 : senseRange(senses[1], 'darkvision') ?? 0;
  return {
    darkvision: Math.max(senseRange(senses[0], 'darkvision') ?? baseDarkvision, actor.darkvision ?? 0),
    blindsight: senseRange(senses[0], 'blindsight') ?? 0,
    truesight: senseRange(senses[0], 'truesight') ?? 0,
    devilSight: senseRange(senses[0], "devil[’']s sight") ?? 0,
    blinded: actor.conditions?.includes('blinded') ?? false,
    unconscious: actor.hp === 0 || actor.conditions?.includes('unconscious') === true,
  };
}

function rangeBetween(map, from, to) {
  const rise = actorLevel(map, from) - actorLevel(map, to);
  return 5 * Math.hypot(from.x - to.x, from.y - to.y, rise);
}

function within(map, x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < map.width && y < map.height;
}

function trace(map, obstacles, from, to, airspace) {
  return hasLineOfSight(map, from, to, { fromSeat: true, allowOpaqueTarget: true, obstacles, airspace });
}

function lightField(map, sources, ambient, obstacles, airspace) {
  const light = new Uint8Array(map.width * map.height).fill(ambient);
  const revealing = new Uint8Array(light.length);
  for (const source of sources) {
    if (!within(map, source.x, source.y)) continue;
    if (ambient === SIGHT.bright && !source.revealsInvisible) continue;
    const radius = Math.ceil(source.dim / 5);
    for (let y = Math.max(0, source.y - radius); y <= Math.min(map.height - 1, source.y + radius); y++) {
      for (let x = Math.max(0, source.x - radius); x <= Math.min(map.width - 1, source.x + radius); x++) {
        const at = index(map, x, y);
        if (light[at] === SIGHT.bright && (!source.revealsInvisible || revealing[at])) continue;
        const distance = rangeBetween(map, source, { x, y });
        if (distance > source.dim || !inLightCone(source, x, y) || !trace(map, obstacles, source, { x, y }, airspace)) continue;
        const bright = source.bright > 0 && distance <= source.bright;
        light[at] = Math.max(light[at], bright ? SIGHT.bright : SIGHT.dim);
        if (bright && source.revealsInvisible) revealing[at] = 1;
      }
    }
  }
  return { light, revealing };
}

function spellOcclusion(veil, sight, from, target, distance) {
  if (!veil || sight.blindsight > 0 && distance <= sight.blindsight) return;
  const throughDarkness = !sight.blinded && Math.max(sight.truesight, sight.devilSight) >= distance
    && (sight.truesight > 0 || sight.devilSight > 0);
  return veil.first(from, target, { throughDarkness });
}

function prepareSight(map, actors, spellAreas = []) {
  const options = sceneVision(map);
  const obstacles = new Set((map.objects ?? []).filter(propOccludes).flatMap(propTiles)
    .map(({ x, y }) => index(map, x, y)));
  const sources = lightSourcesForScene(map, actors);
  const ambient = options.ambient === 'bright' ? SIGHT.bright : options.ambient === 'dim' ? SIGHT.dim : SIGHT.unseen;
  const airspace = actors.some(isAirborne) ? describeAirspace(map) : undefined;
  return { options, obstacles, sources, ambient, airspace, veil: prepareObscurement(map, spellAreas), ...lightField(map, sources, ambient, obstacles, airspace) };
}

// Stealth uses physical lighting even when the DM shows the full board.
export function creaturePerception(map, actors, lightlyObscured = () => false, spellAreas = []) {
  const { light, ambient, obstacles, revealing, sources, veil } = prepareSight(map, actors, spellAreas);
  const airspace = describeAirspace(map);
  return {
    obscured(actor) {
      return spaceTiles(actor).every(tile => {
        const point = { ...tile, altitude: actor.altitude };
        if (veil?.first(point, point)) return true;
        if (!isAirborne(actor)) return light[index(map, tile.x, tile.y)] === SIGHT.unseen;
        return ambient === SIGHT.unseen && !sources.some(source => source.dim > 0
          && rangeBetween(map, source, point) <= source.dim && inLightCone(source, tile.x, tile.y)
          && trace(map, obstacles, source, point, airspace));
      });
    },
    observe(observer, actor) {
      const sight = characterVision(observer);
      if (sight.unconscious) return SIGHT.unseen;
      let best = SIGHT.unseen;
      for (const tile of spaceTiles(actor)) {
        if (!within(map, tile.x, tile.y)) continue;
        const target = { ...tile, altitude: actor.altitude };
        let reach = Infinity;
        for (const origin of spaceTiles(observer)) {
          const from = { ...origin, altitude: observer.altitude, seatedAt: observer.seatedAt };
          const distance = rangeBetween(map, from, target);
          if (distance < reach && trace(map, obstacles, from, target, airspace)
            && !spellOcclusion(veil, sight, from, target, distance)) reach = distance;
        }
        if (!Number.isFinite(reach)) continue;
        if (sight.blindsight > 0 && reach <= sight.blindsight) return SIGHT.bright;
        const obscured = lightlyObscured(target);
        if (!sight.blinded && sight.truesight > 0 && reach <= sight.truesight) {
          best = Math.max(best, obscured ? SIGHT.dim : SIGHT.bright);
          if (best === SIGHT.bright) break;
          continue;
        }
        if (sight.blinded) continue;
        const at = index(map, tile.x, tile.y);
        let illumination = light[at], exposed = revealing[at];
        if (isAirborne(actor)) {
          illumination = ambient;
          exposed = false;
          for (const source of sources) {
            const distance = rangeBetween(map, source, target);
            if (distance > source.dim || !inLightCone(source, tile.x, tile.y) || !trace(map, obstacles, source, target, airspace)) continue;
            const bright = distance <= source.bright && source.bright > 0;
            illumination = Math.max(illumination, bright ? SIGHT.bright : SIGHT.dim);
            exposed ||= bright && source.revealsInvisible;
          }
        }
        if (actor.conditions?.includes('invisible') && !exposed) continue;
        const darkvision = sight.darkvision > 0 && reach <= sight.darkvision;
        const devilSight = sight.devilSight > 0 && reach <= sight.devilSight;
        const lit = devilSight ? SIGHT.bright : darkvision ? (illumination ? SIGHT.bright : SIGHT.dim) : illumination;
        const quality = obscured ? Math.min(lit, SIGHT.dim) : lit;
        best = Math.max(best, quality);
        if (best === SIGHT.bright) break;
      }
      return best;
    },
  };
}

export function computeVisibility(map, actor, actors = [], scene = prepareSight(map, actors)) {
  const { options, obstacles, light, revealing, sources, ambient, veil } = scene;
  const levels = new Uint8Array(map.width * map.height);
  const invisible = new Uint8Array(levels.length);
  const sight = actor && characterVision(actor);
  const origins = actor ? spaceTiles(actor).filter(({ x, y }) => within(map, x, y)).map(tile => ({ ...tile, altitude: actor.altitude })) : [];
  let airspace = scene.airspace;
  function visibleRange(position) {
    let nearest = Infinity;
    for (const origin of origins) {
      const distance = rangeBetween(map, origin, position);
      if (distance < nearest && (!options.enabled || distance === 0 || trace(map, obstacles, origin, position, airspace))
        && !spellOcclusion(veil, sight, origin, position, distance)) nearest = distance;
    }
    return nearest;
  }
  if (!options.enabled && !veil) levels.fill(SIGHT.bright);
  else if (sight && !sight.unconscious && within(map, actor.x, actor.y)) {
    if (isAirborne(actor)) airspace ??= describeAirspace(map);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const distance = visibleRange({ x, y });
        if (!Number.isFinite(distance)) continue;
        const at = index(map, x, y);
        if (sight.blindsight > 0 && distance <= sight.blindsight) {
          levels[at] = SIGHT.darkvision;
          invisible[at] = 1;
        }
        if (sight.blinded) continue;
        if (sight.truesight > 0 && distance <= sight.truesight) {
          levels[at] = SIGHT.bright;
          invisible[at] = 1;
        } else {
          const darkvision = sight.darkvision > 0 && distance <= sight.darkvision;
          const devilSight = sight.devilSight > 0 && distance <= sight.devilSight;
          const visible = devilSight || !options.enabled ? SIGHT.bright
            : darkvision ? light[at] === SIGHT.unseen ? SIGHT.darkvision : SIGHT.bright : light[at];
          levels[at] = Math.max(levels[at], visible);
          if (visible && revealing[at]) invisible[at] = 1;
        }
      }
    }
  }

  function canSeeAirborne(position) {
    if (!sight || sight.unconscious || !within(map, actor.x, actor.y) || !within(map, position.x, position.y)) return false;
    airspace ??= describeAirspace(map);
    const distance = visibleRange(position);
    if (!Number.isFinite(distance)) return false;
    if (sight.blindsight > 0 && distance <= sight.blindsight) return true;
    if (sight.blinded) return false;
    if (sight.truesight > 0 && distance <= sight.truesight) return true;
    const concealed = position.conditions?.includes('invisible');
    if (!concealed && (!options.enabled || ambient > SIGHT.unseen
      || Math.max(sight.darkvision, sight.devilSight) > 0 && distance <= Math.max(sight.darkvision, sight.devilSight))) return true;
    return sources.some(source => {
      if (concealed && !source.revealsInvisible) return false;
      const reach = concealed ? source.bright : source.dim;
      return reach > 0 && rangeBetween(map, source, position) <= reach
        && inLightCone(source, position.x, position.y) && trace(map, obstacles, source, position, airspace);
    });
  }

  const inside = origins.find(origin => spellOcclusion(veil, sight, origin, origin, 0));
  const localVeil = inside && spellOcclusion(veil, sight, inside, inside, 0)?.spellId;
  return {
    levels,
    sight,
    localVeil,
    spellBlocks(position) {
      if (!veil || !origins.length) return false;
      return spaceTiles(position).every(tile => {
        const target = { ...tile, altitude: position.altitude };
        return origins.every(origin => Boolean(spellOcclusion(veil, sight, origin, target,
          rangeBetween(map, origin, target))));
      });
    },
    canSeeVeil(position, areaId) {
      if (!veil || !sight || sight.unconscious || sight.blinded) return false;
      return origins.some(origin => {
        if (!trace(map, obstacles, origin, position, airspace)) return false;
        const edge = veil.first(origin, position);
        // Only expose the face of the cloud from this viewer's direction. A
        // player inside receives their local atmosphere, not its unseen outline.
        return edge?.id === areaId && edge.distance > 0
          && rangeBetween(map, origin, position) / 5 - edge.distance <= .9;
      });
    },
    at(x, y) {
      return within(map, x, y) ? levels[index(map, x, y)] : SIGHT.unseen;
    },
    canSee(position) {
      if (!options.enabled && !veil) return true;
      if (isAirborne(position)) return spaceTiles(position).some(tile => canSeeAirborne({ ...position, ...tile }));
      const points = position.type && propType(position.type) ? propTiles(position) : spaceTiles(position);
      return points.some(({ x, y }) => within(map, x, y) && levels[index(map, x, y)] >= SIGHT.darkvision
        && (!position.conditions?.includes('invisible') || invisible[index(map, x, y)]));
    },
  };
}

export function visibleTo(state, map, actor) {
  if (!map) return null;
  const cached = visibilityCache.get(state)?.get(map.id);
  if (cached?.map === map && cached.actors.has(actor?.id)) return cached.actors.get(actor?.id);
  const actors = state.actors.filter(entry => entry.mapId === map.id);
  return computeVisibility(map, actor, actors, prepareSight(map, actors, spellAreasFor(state, map)));
}

export function playerCanSee(state, session, map, position) {
  if (session.role === 'dm' || !visionActive(state, map) || position.id === session.characterId) return true;
  const viewer = state.actors.find(actor => actor.id === session.characterId && actor.mapId === map.id);
  return Boolean(viewer && visibleTo(state, map, viewer).canSee(position));
}

function memoryKey(map) {
  // Every paused stretch of a procedural route has different terrain at the same grid coordinates.
  return map.travel ? `${map.id}:${map.travel.distance ?? 0}` : map.id;
}

function memoryFor(state, actor, map) {
  return state.exploration?.[actor.id]?.[memoryKey(map)];
}

function rememberCells(memory, map, field) {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (field.at(x, y) >= SIGHT.darkvision) {
        const key = keyAt(x, y);
        memory[key] = [map.tiles[y][x], elevationAt(map, x, y), map.roofOverrides?.[key]];
      }
    }
  }
}

export function refreshExploration(state, movedActors = []) {
  const movedIds = new Set(Array.isArray(movedActors) ? movedActors : [movedActors]);
  const now = Date.now();
  for (const [id, trail] of motionLight) if (trail.expires <= now) motionLight.delete(id);
  const cache = new Map();
  visibilityCache.set(state, cache);
  for (const map of state.maps) {
    const options = sceneVision(map);
    const areas = spellAreasFor(state, map);
    if (!options.enabled && !areas.some(area => area.obscurement || area.wall)) continue;
    const actors = state.actors.filter(actor => actor.mapId === map.id);
    const viewers = actors.filter(actor => actor.kind === 'player');
    if (!viewers.length) continue;
    const scene = prepareSight(map, actors, areas);
    const fields = new Map();
    cache.set(map.id, { map, actors: fields });
    for (const actor of viewers) {
      const field = computeVisibility(map, actor, actors, scene);
      fields.set(actor.id, field);
      if (!options.enabled || map.travel?.startedAt != null) continue;
      const moved = movedIds.has(actor.id) && actor.lastMove?.id;
      const temporary = !options.remember && moved && actor.light?.lit && options.ambient === 'darkness';
      if (!options.remember && !temporary) continue;
      const terrain = {};
      if (moved) {
        const traveled = [actor.lastMove?.from, ...(actor.lastMove?.path ?? []).slice(0, -1)].filter(Boolean);
        const roster = actors.slice();
        const actorIndex = roster.indexOf(actor);
        for (const point of traveled) {
          const position = { ...actor, ...point, altitude: point.altitude };
          roster[actorIndex] = position;
          const waypoint = actor.light?.lit ? computeVisibility(map, position, roster, prepareSight(map, roster, areas)) : computeVisibility(map, position, actors, scene);
          rememberCells(terrain, map, waypoint);
        }
      }
      if (temporary) {
        motionLight.set(moved, { terrain, expires: now + 15000 });
        continue;
      }
      const known = (state.exploration ??= {});
      const visited = (known[actor.id] ??= {});
      const id = memoryKey(map);
      if (map.travel) {
        for (const key of Object.keys(visited)) if (key !== id && key.startsWith(`${map.id}:`)) delete visited[key];
      }
      const memory = (visited[id] ??= {});
      Object.assign(memory, terrain);
      rememberCells(memory, map, field);
    }
  }
}

export function resetVisibilityCache(state) {
  visibilityCache.delete(state);
}

export function projectVision(state, map, actor, field) {
  const options = sceneVision(map);
  if (!field) return { ...map, vision: options };
  const memory = actor && options.enabled && options.remember && map.travel?.startedAt == null ? memoryFor(state, actor, map) : undefined;
  const trail = !options.remember && actor?.light?.lit && options.ambient === 'darkness' ? motionLight.get(actor.lastMove?.id) : undefined;
  const tiles = [];
  const visibility = [];
  const elevations = {};
  const roofOverrides = {};
  for (let y = 0; y < map.height; y++) {
    const row = [];
    const shades = [];
    for (let x = 0; x < map.width; x++) {
      const key = keyAt(x, y);
      const current = field.at(x, y);
      const remembered = current ? undefined : memory?.[key];
      const [tile, height, roof] = current ? [map.tiles[y][x], elevationAt(map, x, y), map.roofOverrides?.[key]]
        : remembered ?? ['unseen', actor?.x === x && actor?.y === y ? elevationAt(map, x, y) : 0];
      row.push(tile);
      shades.push(remembered ? SIGHT.remembered : current);
      if (height) elevations[key] = height;
      if (roof) roofOverrides[key] = roof;
    }
    tiles.push(row);
    visibility.push(shades);
  }
  const elevationLinks = {};
  for (const [link, type] of Object.entries(map.elevationLinks ?? {})) {
    const endpoints = link.split(':').map(key => key.split(',').map(Number));
    if (endpoints.every(([x, y]) => field.at(x, y) >= SIGHT.darkvision)) elevationLinks[link] = type;
  }
  return { ...map, tiles, visibility, vision: options, ...(field.localVeil ? { obscuredBy: field.localVeil } : {}), elevations, elevationLinks, roofOverrides,
    ...(trail && trail.expires > Date.now() ? { lightTrail: { moveId: actor.lastMove.id, terrain: trail.terrain } } : {}) };
}
