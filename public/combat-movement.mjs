import { MAX_MOVEMENT_WAYPOINTS } from './movement-planning.mjs';

export function movementPreviewQuery({ waypoints, plan, ...data }) {
  const query = new URLSearchParams(data);
  if (plan) query.set('plan', '1');
  for (const { x, y } of waypoints ?? []) query.append('waypoint', `${x},${y}`);
  return query;
}

export function createCombatMovement({ panel, planButton, rangeButton, rangeStatus, request, move, redraw }) {
  const storage = 'tablebound.reachableRange';
  let showRange = false;
  try { showRange = localStorage.getItem(storage) === 'on'; } catch { /* Session-only preference. */ }
  let scope, scopeKey, range, plan, planQuery, rangeQuery, busy, message;
  let active = false;
  let waypoints = [];
  const find = selector => panel.querySelector(selector);
  const form = find('form');
  const list = find('ol');
  const status = find('[role="status"]');
  const pointLabel = ({ x, y }) => `Column ${x + 1}, row ${y + 1}`;
  const ready = () => scope?.canMove && plan?.ownTurn && plan.status === 'ready' && plan.fitsBudget !== false && plan.cost <= plan.remaining && !plan.paused && !plan.immobile;

  function render() {
    panel.hidden = !active;
    planButton.hidden = rangeButton.hidden = !scope;
    planButton.setAttribute('aria-pressed', String(active));
    rangeButton.setAttribute('aria-pressed', String(showRange));
    rangeStatus.textContent = scope && showRange ? range?.error ? 'Reachable range unavailable' : range ? `Reachable range · ${range.remaining} ft ${range.ownTurn ? 'remaining' : 'estimated for your turn'}` : 'Checking reachable range…' : '';
    form.elements.column.max = scope?.width ?? 1;
    form.elements.row.max = scope?.height ?? 1;
    form.querySelector('button').disabled = Boolean(busy) || waypoints.length >= MAX_MOVEMENT_WAYPOINTS;
    find('[data-motion="clear"]').disabled = !waypoints.length || Boolean(busy);
    find('[data-motion="confirm"]').disabled = !ready() || Boolean(busy);
    if (!active) return;
    status.textContent = message || (plan?.status === 'here' || !plan ? 'Choose your first waypoint.'
      : plan.status !== 'ready' ? `Waypoint ${plan.invalidSegment} is unavailable. Remove it or clear the plan.`
        : plan.fitsBudget === false && plan.cost <= plan.remaining ? 'The route exceeds the movement available in one of its modes.'
        : plan.cost > plan.remaining ? `${plan.cost} ft planned · ${plan.cost - plan.remaining} ft over budget`
          : `${plan.cost} ft planned · ${plan.remaining - plan.cost} ft ${plan.ownTurn ? 'remaining' : 'left in estimate'}`);
    if (!scope?.canMove && !message) status.textContent += ' You can move on your turn.';
    status.dataset.error = String(Boolean(!busy && (message || plan?.invalidSegment || plan?.fitsBudget === false || plan?.cost > plan?.remaining)));
    const focusedIndex = document.activeElement?.dataset.removeWaypoint;
    list.replaceChildren(...waypoints.map((point, index) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      const cost = plan?.segments?.[index]?.cumulative;
      label.textContent = pointLabel(point) + (cost != null ? ` · ${cost} ft` : '');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'button ghost compact';
      remove.dataset.removeWaypoint = index;
      remove.disabled = Boolean(busy);
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove waypoint ${index + 1}`);
      li.append(label, remove);
      return li;
    }));
    if (focusedIndex != null) list.querySelector(`[data-remove-waypoint="${focusedIndex}"]`)?.focus({ preventScroll: true });
  }

  function clear() {
    planQuery?.abort();
    busy = null;
    waypoints = [];
    plan = message = undefined;
  }

  function close(restoreFocus = false) {
    clear();
    active = false;
    render();
    if (restoreFocus) planButton.focus({ preventScroll: true });
    redraw();
  }

  async function refreshRange() {
    rangeQuery?.abort();
    range = undefined;
    if (!scope || !showRange) return;
    const query = new AbortController();
    rangeQuery = query;
    const { actorId, revision } = scope;
    try {
      const result = await request('/api/movement-range?' + new URLSearchParams({ actorId }), query.signal);
      if (!query.signal.aborted && result.revision === revision) range = result;
    } catch {
      if (!query.signal.aborted) range = { error: true, tiles: [] };
    }
    if (!query.signal.aborted) {
      render();
      redraw();
    }
  }

  async function check(next, adding = false) {
    if (!scope || !active) return false;
    planQuery?.abort();
    const query = new AbortController();
    planQuery = busy = query;
    const { actorId, revision } = scope;
    message = adding ? `Checking ${pointLabel(next.at(-1))}…` : 'Checking route…';
    render();
    try {
      const result = await request('/api/movement-preview?' + movementPreviewQuery({ actorId, plan: true, waypoints: next }), query.signal);
      if (query.signal.aborted || !active) return false;
      if (result.revision !== revision) {
        message = 'The map changed. Check the route again.';
        return false;
      }
      if (adding && (result.status !== 'ready' || result.cost > result.remaining || result.fitsBudget === false || result.immobile)) {
        const why = result.status === 'unseen' ? 'That waypoint is out of sight.'
          : result.status !== 'ready' ? `Waypoint ${result.invalidSegment} has no known route.`
            : result.cost > result.remaining ? `That route uses ${result.cost} ft. Only ${result.remaining} ft remains.`
              : 'Movement is unavailable right now.';
        message = why;
        return false;
      }
      plan = result;
      waypoints = next;
      message = undefined;
      return true;
    } catch (error) {
      if (!query.signal.aborted) message = error.message;
      return false;
    } finally {
      if (busy === query) {
        busy = null;
        render();
        redraw();
      }
    }
  }

  async function add(tile) {
    if (!scope || busy) return false;
    if (!active) {
      active = true;
      redraw();
    }
    if (waypoints.length >= MAX_MOVEMENT_WAYPOINTS) {
      message = `Choose up to ${MAX_MOVEMENT_WAYPOINTS} waypoints.`;
      render();
      return false;
    }
    return check([...waypoints, tile], true);
  }

  planButton.addEventListener('click', event => {
    if (active) return close(true);
    if (!scope) return;
    active = true;
    render();
    if (event.detail === 0) form.elements.column.focus({ preventScroll: true });
    redraw();
  });
  rangeButton.addEventListener('click', () => {
    showRange = !showRange;
    try { localStorage.setItem(storage, showRange ? 'on' : 'off'); } catch { /* Session-only preference. */ }
    refreshRange();
    render();
    redraw();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const x = form.elements.column.valueAsNumber - 1;
    const y = form.elements.row.valueAsNumber - 1;
    if (await add({ x, y })) form.reset();
  });
  panel.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    const command = button.dataset.motion;
    if (command === 'cancel') return close(true);
    if (busy || !scope || !active) return;
    if (command === 'clear') {
      clear();
      render();
      redraw();
      return;
    }
    if (button.dataset.removeWaypoint != null) {
      const index = Number(button.dataset.removeWaypoint);
      waypoints = waypoints.filter((_, step) => step !== index);
      plan = undefined;
      if (waypoints.length) check(waypoints);
      else { clear(); render(); redraw(); }
      (list.querySelector(`[data-remove-waypoint="${index}"]`) ?? form.elements.column).focus({ preventScroll: true });
      return;
    }
    if (command !== 'confirm' || !ready()) return;
    const chosenScope = scopeKey;
    const current = scope;
    busy = true;
    render();
    const committed = await move({ actorId: current.actorId, waypoints, previewRevision: plan.revision, turnId: plan.turnId });
    if (scopeKey !== chosenScope || !active || busy !== true) return;
    busy = null;
    if (committed) close(true);
    else {
      message = 'The route could not be used. Review the plan or choose another route.';
      render();
    }
  });

  return {
    update(next) {
      const key = next && `${next.mapId}:${next.actorId}:${next.origin}`;
      const identityChanged = key !== scopeKey;
      const changed = identityChanged || next?.revision !== scope?.revision || next?.canMove !== scope?.canMove;
      scope = next;
      scopeKey = key;
      if (identityChanged) {
        clear();
        form.reset();
        active = false;
      }
      if (changed) {
        refreshRange();
        if (active && waypoints.length) {
          plan = undefined;
          check(waypoints);
        }
      }
      render();
    },
    get active() { return active; },
    get waypoints() { return waypoints; },
    get plan() { return plan; },
    get range() { return range; },
    add,
    close,
  };
}
