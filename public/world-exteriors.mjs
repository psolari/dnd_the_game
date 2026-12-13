import { CARDINAL_DIRECTIONS, elevationAt, elevationKey } from './map-geometry.mjs';

const STOREY_HEIGHT = 1.78;
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const PLASTER = [[.47, .40, .32], [.50, .43, .34], [.43, .37, .31]];
const TIMBER = [.27, .21, .17];
const FASCIA = [.35, .27, .21];

function foundationHeight(map, layout, sections) {
  const wallHeights = new Map();
  const groundHeights = new Map();
  for (const section of sections) {
    if (section.level !== sections[0].level) break;
    for (const [x, y] of section.cells) {
      const tile = map.tiles[y]?.[x];
      if (!tile || tile === 'void' || tile === 'unseen') continue;
      const height = elevationAt(map, x, y);
      groundHeights.set(height, (groundHeights.get(height) ?? 0) + 1);
      if (layout.roomAt(x, y) || layout.boundaries[y * map.width + x]) {
        wallHeights.set(height, (wallHeights.get(height) ?? 0) + 1);
      }
    }
  }
  const candidates = wallHeights.size ? wallHeights : groundHeights;
  return [...candidates].sort(([a, countA], [b, countB]) => countB - countA || b - a)[0]?.[0] ?? 0;
}

export function describeExteriors(map, layout) {
  const sections = map.storeyExterior ?? [];
  const parents = sections.map((_, index) => index);
  const atTile = new Map();
  function root(index) {
    while (parents[index] !== index) {
      parents[index] = parents[parents[index]];
      index = parents[index];
    }
    return index;
  }
  sections.forEach(({ cells }, index) => {
    for (const [x, y] of cells) {
      const key = elevationKey(x, y);
      if (atTile.has(key)) {
        const parent = root(atTile.get(key));
        const current = root(index);
        if (parent !== current) parents[current] = parent;
      } else atTile.set(key, index);
    }
  });

  const groups = new Map();
  sections.forEach((section, index) => {
    const groupId = root(index);
    if (!groups.has(groupId)) groups.set(groupId, { id: groupId, sections: [], rooms: new Set(), cells: new Set() });
    const group = groups.get(groupId);
    for (const [x, y] of section.cells) {
      group.cells.add(elevationKey(x, y));
      const room = layout.roomAt(x, y);
      if (room) group.rooms.add(room);
    }
    group.sections.push(section);
  });
  return [...groups.values()].map(group => {
    const foundation = foundationHeight(map, layout, group.sections);
    const levels = new Map();
    const sectionPlans = group.sections.map(section => {
      const level = levels.get(section.level) ?? new Set();
      levels.set(section.level, level);
      for (const [x, y] of section.cells) level.add(elevationKey(x, y));
      return { ...section, floor: foundation + section.level * STOREY_HEIGHT };
    });
    return { ...group, levels, sections: sectionPlans };
  });
}

function panel(addFace, x, y, edge, left, right, bottom, top, tint, inset = .025) {
  const [ax, az] = CORNERS[edge];
  const [bx, bz] = CORNERS[(edge + 1) % CORNERS.length];
  const [dx, dz] = CARDINAL_DIRECTIONS[edge];
  const point = (along, height) => [x + ax + along * (bx - ax) - dx * inset,
    height, y + az + along * (bz - az) - dz * inset];
  addFace([point(left, bottom), point(left, top), point(right, top), point(right, bottom)], tint);
}

function facade(addFace, x, y, edge, floor, enclosed, level) {
  panel(addFace, x, y, edge, 0, 1, floor - .02, floor + .14, TIMBER, .019);
  panel(addFace, x, y, edge, 0, 1, floor + .14, floor + .21, FASCIA, .013);
  if (!enclosed) return;
  const eaves = floor + STOREY_HEIGHT;
  const plaster = PLASTER[(x + 2 * y + level) % PLASTER.length];
  panel(addFace, x, y, edge, 0, 1, floor + .21, eaves - .105, plaster);
  panel(addFace, x, y, edge, 0, 1, eaves - .105, eaves, TIMBER, .019);
  panel(addFace, x, y, edge, .02, .095, floor + .21, eaves - .105, TIMBER, .019);
  panel(addFace, x, y, edge, .905, .98, floor + .21, eaves - .105, TIMBER, .019);
  if ((x + y + edge + level) % 3 === 0) return;
  panel(addFace, x, y, edge, .28, .72, floor + .58, floor + 1.36, TIMBER, .017);
  panel(addFace, x, y, edge, .34, .66, floor + .65, floor + 1.30, [.12, .15, .17], .011);
  panel(addFace, x, y, edge, .48, .52, floor + .65, floor + 1.30, FASCIA, .007);
  panel(addFace, x, y, edge, .34, .66, floor + .94, floor + 1.0, FASCIA, .007);
}

export function exteriorFaces(map, layout, groups, addFace) {
  for (const { sections } of groups) {
    for (const { level, floor, enclosed, cells } of sections) {
      for (const [x, y, edges] of cells) {
        if (!enclosed) {
          const deck = floor + .21;
          addFace([[x, deck, y], [x, deck, y + 1], [x + 1, deck, y + 1], [x + 1, deck, y]], PLASTER[1]);
        }
        for (let edge = 0; edge < CORNERS.length; edge++) {
          if (!(edges & 1 << edge)) continue;
          if (level === 1 && layout.boundaries[y * map.width + x]) {
            const ground = elevationAt(map, x, y) + (map.tiles[y][x] === 'wall' ? .76 : 1.50);
            if (ground < floor) panel(addFace, x, y, edge, 0, 1, ground, floor, PLASTER[2], .12);
          }
          facade(addFace, x, y, edge, floor, enclosed, level);
        }
      }
    }
  }
}

export function exteriorRoofSurfaces(groups) {
  const surfaces = [];
  for (const { sections, levels } of groups) {
    for (const { level, floor, enclosed, cells } of sections) {
      if (!enclosed) continue;
      const above = levels.get(level + 1);
      const exposed = cells.filter(([x, y]) => !above?.has(elevationKey(x, y)));
      if (!exposed.length) continue;
      surfaces.push({
        eaves: floor + STOREY_HEIGHT,
        cells: exposed,
        footprint: new Set(cells.map(([x, y]) => elevationKey(x, y))),
        bounds: [
          Math.min(...cells.map(([x]) => x)),
          Math.min(...cells.map(([, y]) => y)),
          Math.max(...cells.map(([x]) => x + 1)),
          Math.max(...cells.map(([, y]) => y + 1)),
        ],
      });
    }
  }
  return surfaces;
}
