import { project } from './world-mesh.mjs';

export function createMapCoordinateGuides(labels) {
  const layer = document.createElement('div');
  layer.className = 'map-coordinate-guides';
  layer.hidden = true;
  const readout = document.createElement('span');
  readout.className = 'map-coordinate-readout';
  layer.append(readout);
  labels.prepend(layer);
  const ticks = { column: [], row: [] };

  function paintAxis(axis, count, active, anchor, camera, width, height) {
    const nodes = ticks[axis];
    while (nodes.length < count) {
      const node = document.createElement('span');
      node.className = 'map-coordinate-tick';
      node.dataset.axis = axis;
      node.textContent = String(nodes.length + 1);
      node.hidden = true;
      nodes.push(node);
      layer.append(node);
    }
    const points = Array.from({ length: count }, (_, index) => project(camera, anchor(index), width, height));
    const activePoint = points[active];
    let previous;
    for (const [index, node] of nodes.entries()) {
      const point = points[index];
      const highlighted = index === active;
      const near = other => other && point && Math.hypot(point.x - other.x, point.y - other.y) < 19;
      const clipped = !point || point.x < 8 || point.y < 8 || point.x > width - 8 || point.y > height - 8;
      node.hidden = clipped || (!highlighted && Boolean(near(previous) || near(activePoint)));
      if (node.hidden) continue;
      node.classList.toggle('current', highlighted);
      node.style.left = point.x + 'px';
      node.style.top = point.y + 'px';
      previous = point;
    }
  }

  return {
    hide() { layer.hidden = true; },
    draw({ map, focus, camera, width, height, floorAt }) {
      layer.hidden = false;
      readout.hidden = !focus;
      if (focus) {
        const label = 'Col ' + (focus.x + 1) + ' · Row ' + (focus.y + 1);
        if (label !== readout.textContent) readout.textContent = label;
      }
      paintAxis('column', map.width, focus?.x, x => [x + .5, floorAt(x, 0), -.34], camera, width, height);
      paintAxis('row', map.height, focus?.y, y => [-.34, floorAt(0, y), y + .5], camera, width, height);
    },
  };
}
