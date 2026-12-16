// The same step graph serves a single destination and the whole affordable
// range. A goal uses the caller's lower bound, whereas range uses Dijkstra.
export function searchMovement(map, from, goal, { neighbors, estimate = () => 0, budget = Infinity }) {
  const keyOf = ({ x, y }) => y * map.width + x;
  const start = keyOf(from);
  const end = goal && keyOf(goal);
  const costs = new Map([[start, 0]]);
  const previous = new Map();
  const frontier = [{ ...from, key: start, cost: 0, priority: estimate(from) }];

  while (frontier.length) {
    let best = 0;
    for (let index = 1; index < frontier.length; index++) {
      if (frontier[index].priority < frontier[best].priority) best = index;
    }
    const [current] = frontier.splice(best, 1);
    if (current.cost !== costs.get(current.key)) continue;
    if (current.key === end) break;
    if (current.cost >= budget) continue;
    for (const { point, cost: step } of neighbors(current)) {
      const key = keyOf(point);
      const cost = current.cost + step;
      if (cost > budget || cost >= (costs.get(key) ?? Infinity)) continue;
      costs.set(key, cost);
      previous.set(key, current.key);
      frontier.push({ ...point, key, cost, priority: cost + estimate(point) });
    }
  }

  const pointFor = key => ({ x: key % map.width, y: Math.floor(key / map.width),
    ...(from.altitude != null ? { altitude: from.altitude } : {}) });
  if (!goal) return [...costs].map(([key, cost]) => ({ ...pointFor(key), cost }));
  if (!previous.has(end)) return [];
  const path = [];
  for (let key = end; key !== start; key = previous.get(key)) path.push(pointFor(key));
  return path.reverse();
}
