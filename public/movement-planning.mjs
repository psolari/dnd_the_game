export const MAX_MOVEMENT_WAYPOINTS = 8;

export function movementBoundary(tiles, heightAt) {
  const keys = new Set(tiles.map(tile => `${tile.x},${tile.y},${heightAt(tile)}`));
  return tiles.flatMap(tile => {
    const level = heightAt(tile);
    const { x, y } = tile;
    return [
      [x, y - 1, [x, y], [x + 1, y]],
      [x + 1, y, [x + 1, y], [x + 1, y + 1]],
      [x, y + 1, [x + 1, y + 1], [x, y + 1]],
      [x - 1, y, [x, y + 1], [x, y]],
    ].filter(([nx, ny]) => !keys.has(`${nx},${ny},${level}`))
      .map(([, , from, to]) => ({ tile, level, from, to }));
  });
}
