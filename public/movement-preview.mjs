const HOVER_DELAY = 110;
const STORAGE_KEY = 'tablebound.movementPreview';

export function movementPreviewEnabled(value) {
  try {
    if (value !== undefined) localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off');
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return value ?? true;
  }
}

export function movementTone(preview) {
  if (preview.status !== 'ready' || preview.paused) return 'muted';
  if (preview.immobile || preview.fitsBudget === false || (preview.remaining !== null && preview.cost > preview.remaining)) return 'over';
  return preview.remaining === null ? 'muted' : 'ready';
}

export function createMovementPreview(element, request, redraw) {
  const tooltip = document.createElement('div');
  tooltip.className = 'movement-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;
  tooltip.innerHTML = `<div class="movement-tooltip-heading"><span data-move-label></span><strong data-move-cost></strong></div>
    <p data-move-status></p><p data-move-details></p>`;
  const label = tooltip.querySelector('[data-move-label]');
  const cost = tooltip.querySelector('[data-move-cost]');
  const status = tooltip.querySelector('[data-move-status]');
  const details = tooltip.querySelector('[data-move-details]');
  element.append(tooltip);

  let scope, scopeKey, hoverKey, pointer, preview, controller, timer;
  const cache = new Map();

  function clear() {
    clearTimeout(timer);
    controller?.abort();
    controller = undefined;
    hoverKey = undefined;
    preview = undefined;
    tooltip.hidden = true;
  }

  function position() {
    if (tooltip.hidden || !pointer) return;
    const { x, y, width, height } = pointer;
    const offset = 15;
    const { offsetWidth: w, offsetHeight: h } = tooltip;
    const left = x + w + offset <= width - 8 ? x + offset : x - w - offset;
    const top = y + h + offset <= height - 8 ? y + offset : y - h - offset;
    tooltip.style.transform = `translate3d(${Math.max(8, Math.min(width - w - 8, left))}px,${Math.max(8, top)}px,0)`;
  }

  function show(result) {
    preview = result;
    tooltip.dataset.tone = movementTone(result);
    label.textContent = result.flying ? 'Flying movement' : 'Movement';
    cost.textContent = result.cost == null ? '' : `${result.cost} ft`;
    if (result.invalidSegment) status.textContent = result.status === 'unseen'
      ? `Waypoint ${result.invalidSegment} is out of sight` : `No known route to waypoint ${result.invalidSegment}`;
    else if (result.status === 'here') status.textContent = 'Current square';
    else if (result.status === 'unseen') status.textContent = 'Square is out of sight';
    else if (result.status === 'blocked') status.textContent = 'No known route';
    else if (result.status === 'uncertain') status.textContent = 'Exact route unavailable';
    else if (result.paused) status.textContent = 'Waiting for a reaction';
    else if (result.immobile) status.textContent = 'You can’t move right now';
    else if (result.remaining === null) status.textContent = 'Plan for your turn';
    else if (result.fitsBudget === false && result.cost <= result.remaining) status.textContent = 'A portion exceeds your movement in that mode';
    else if (result.cost > result.remaining) status.textContent = `${result.cost - result.remaining} ft over your remaining movement`;
    else status.textContent = `${result.remaining - result.cost} ft left after moving`;
    details.textContent = [
      ['Difficult terrain', result.difficult], ['Climbing', result.climbing], ['Elevation', result.elevation], ['Crawling', result.crawling], ['Swimming', result.swimming], ['Dragging', result.dragging],
    ].filter(([, feet]) => feet > 0).map(([reason, feet]) => `${reason} +${feet} ft`)
      .concat(result.staggering && result.status === 'ready' ? ['Tipsy footing may shift the route'] : []).join(' · ');
    tooltip.hidden = false;
    position();
  }

  return {
    setScope(next) {
      const key = next && `${next.mapId}:${next.actorId}:${next.revision}:${next.plan}:${JSON.stringify(next.waypoints)}`;
      if (scopeKey === key) return;
      scope = next;
      scopeKey = key;
      clear();
      cache.clear();
    },
    get enabled() { return Boolean(scope); },
    track(tile, cursor) {
      const key = scope && tile ? `${tile.x},${tile.y}` : undefined;
      const moved = cursor?.x !== pointer?.x || cursor?.y !== pointer?.y || cursor?.width !== pointer?.width || cursor?.height !== pointer?.height;
      pointer = cursor;
      if (key === hoverKey) {
        if (moved) position();
        return preview;
      }
      clear();
      if (!key) return;
      hoverKey = key;
      if (cache.has(key)) {
        show(cache.get(key));
        return preview;
      }
      const query = new AbortController();
      controller = query;
      const { actorId, revision, plan, waypoints } = scope;
      timer = setTimeout(async () => {
        try {
          const result = await request({ actorId, x: tile.x, y: tile.y, plan, waypoints }, query.signal);
          if (query.signal.aborted || result.revision !== revision) return;
          if (!result.staggering) cache.set(key, result);
          show(result);
          redraw();
        } catch {
          // Hover queries are optional. Moving and the other controls still use the normal action API.
        }
      }, HOVER_DELAY);
    },
    clear,
  };
}
