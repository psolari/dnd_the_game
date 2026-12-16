import { isAirborne } from './flight.mjs';

export function createGroupRelocation(root, { request, run, activate, cancel, redraw, notice }) {
  root.innerHTML = `<details class="group-relocation">
    <summary>Group relocation</summary>
    <div class="form-stack">
      <p class="empty" data-group-help></p>
      <div class="group-relocation-list" role="group" aria-label="Creatures to relocate"></div>
      <div class="button-row">
        <button type="button" class="button ghost compact" data-group-pick>Pick destination on map</button>
        <button type="button" class="button ghost compact" data-group-cancel hidden>Cancel group placement</button>
      </div>
      <p class="empty" data-group-status role="status" aria-live="polite"></p>
      <ul class="group-relocation-results" hidden></ul>
      <label class="field check-field" data-group-mode hidden>
        <input type="checkbox"> Move only creatures that fit
      </label>
      <button type="button" class="button compact" data-group-confirm hidden>Relocate formation</button>
      <form class="form-stack" aria-label="Group tile offsets">
        <div class="form-grid">
          <label class="field">Horizontal tiles (+ east)<input type="number" name="dx" value="0" required></label>
          <label class="field">Vertical tiles (+ south)<input type="number" name="dy" value="0" required></label>
        </div>
        <button type="submit" class="button ghost compact">Preview offsets</button>
      </form>
    </div>
  </details>`;
  const find = selector => root.querySelector(selector);
  const details = find('details'), list = find('.group-relocation-list'), form = find('form');
  const help = find('[data-group-help]'), status = find('[data-group-status]'), results = find('ul');
  const pickButton = find('[data-group-pick]'), cancelButton = find('[data-group-cancel]');
  const mode = find('[data-group-mode]'), partial = mode.querySelector('input'), confirm = find('[data-group-confirm]');
  const selected = new Set();
  let scope, roster = [], rosterKey, plan, query, pending, busy = false, error = '';

  function ready() {
    return Boolean(scope && !scope.unavailable && selected.size >= 2 && selected.size <= 50);
  }

  function clearPreview() {
    pending?.abort();
    pending = query = plan = undefined;
    partial.checked = false;
    error = '';
  }

  function drawControls() {
    const anchor = roster.find(actor => actor.id === selected.values().next().value);
    help.textContent = scope?.unavailable || (anchor
      ? `${selected.size} selected · ${anchor.name} is the formation anchor.`
      : roster.length ? 'Select 2–50 living, grounded creatures. The first one selected anchors the formation.'
        : 'No living, grounded creatures are available on this scene.');
    pickButton.disabled = !ready() || busy;
    pickButton.hidden = Boolean(scope?.active);
    cancelButton.hidden = !scope?.active;
    cancelButton.disabled = busy;
    form.querySelector('button').disabled = !ready() || busy;
    for (const input of list.querySelectorAll('input')) input.disabled = busy || Boolean(scope?.unavailable) || (selected.size >= 50 && !input.checked);
    const blocked = plan?.members.some(member => member.blocked);
    const count = plan?.members.filter(member => member.canMove).length ?? 0;
    mode.hidden = !blocked || !count;
    partial.disabled = busy;
    confirm.hidden = !plan;
    confirm.disabled = busy || !count || (blocked && !partial.checked);
    confirm.textContent = partial.checked ? `Relocate ${count} of ${selected.size} creatures` : 'Relocate formation';
    const message = error || (pending ? 'Checking the formation’s destinations…' : plan
      ? blocked ? partial.checked ? `${count} of ${selected.size} can move. Review who stays behind.`
        : 'The full formation is blocked. Pick another tile or review a partial move.'
        : `All ${selected.size} destinations are clear.`
      : scope?.active ? 'Click the anchor’s destination tile or enter tile offsets.' : '');
    if (status.textContent !== message) status.textContent = message;
    results.hidden = !plan;
    results.replaceChildren(...(plan?.members ?? []).map(member => {
      const li = document.createElement('li');
      const blocked = member.blocked || (partial.checked && !member.canMove);
      const outcome = member.blocked ? 'Blocked' : blocked ? 'Stays · another creature occupies the destination' : 'Clear';
      li.dataset.blocked = String(blocked);
      li.textContent = `${member.name} · ${member.to.x + 1}, ${member.to.y + 1} · ${outcome}`;
      return li;
    }));
  }

  async function preview(destination, refresh = false) {
    if (!ready() || busy) return;
    if (!scope.active) activate();
    if (!scope?.active) return;
    if (!refresh) clearPreview();
    else {
      pending?.abort();
      plan = undefined;
      error = '';
    }
    query = { ...destination, mapId: scope.map.id, actorIds: [...selected] };
    const controller = pending = new AbortController();
    drawControls();
    redraw();
    try {
      const result = await request(query, controller.signal);
      if (pending === controller) plan = result;
    } catch (problem) {
      if (pending === controller) error = problem.message;
    } finally {
      if (pending === controller) {
        pending = undefined;
        if (!plan?.members.some(member => member.blocked)) partial.checked = false;
        drawControls();
        redraw();
      }
    }
  }

  list.addEventListener('change', event => {
    const input = event.target.closest('input[type="checkbox"]');
    if (!input) return;
    if (input.checked) selected.add(input.value);
    else selected.delete(input.value);
    clearPreview();
    drawControls();
    redraw();
  });
  pickButton.addEventListener('click', () => {
    if (!ready()) return;
    activate();
    cancelButton.focus();
  });
  cancelButton.addEventListener('click', () => { cancel(); pickButton.focus(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(form);
    preview({ dx: Number(fields.get('dx')), dy: Number(fields.get('dy')) });
  });
  partial.addEventListener('change', () => { drawControls(); redraw(); });
  confirm.addEventListener('click', async () => {
    if (!query || !plan || confirm.disabled) return;
    const { mapId } = query;
    const count = plan.members.filter(member => member.canMove).length;
    busy = true;
    drawControls();
    try {
      if (await run('relocateGroup', { ...query, previewKey: plan.key, partial: partial.checked })) {
        if (scope?.map.id !== mapId || !scope.active) return;
        cancel();
        notice(`${count} creature${count === 1 ? '' : 's'} relocated.`);
      }
    } finally {
      busy = false;
      if (scope?.active && scope.map.id === mapId && query) preview(query, true);
      else drawControls();
    }
  });
  details.addEventListener('toggle', () => { if (!details.open && scope?.active) cancel(); });

  return {
    update(next) {
      const previous = scope;
      if (next?.map.id !== previous?.map.id) {
        selected.clear();
        form.reset();
        clearPreview();
        details.open = false;
      }
      scope = next;
      root.hidden = !scope;
      if (!scope) return;
      roster = scope.actors.filter(actor => actor.kind !== 'player' && actor.hp > 0 && !isAirborne(actor));
      const eligible = new Set(roster.map(actor => actor.id));
      for (const id of selected) {
        if (eligible.has(id)) continue;
        selected.delete(id);
        clearPreview();
      }
      const key = JSON.stringify(roster.map(({ id, name, x, y, size, hidden }) => [id, name, x, y, size, hidden]));
      if (rosterKey !== key) {
        rosterKey = key;
        const focusId = list.contains(document.activeElement) ? document.activeElement.value : undefined;
        list.replaceChildren(...roster.map(actor => {
          const label = document.createElement('label');
          const input = document.createElement('input');
          label.className = 'check-field';
          input.type = 'checkbox';
          input.value = actor.id;
          input.checked = selected.has(actor.id);
          const text = document.createElement('span');
          text.textContent = `${actor.name}${actor.hidden ? ' (hidden)' : ''}`;
          const place = document.createElement('small');
          place.textContent = `${actor.size} · ${actor.x + 1}, ${actor.y + 1}`;
          label.append(input, text, place);
          return label;
        }));
        [...list.querySelectorAll('input')].find(input => input.value === focusId)?.focus({ preventScroll: true });
      }
      // The same saved scene can be revisited after the selection was cleared.
      for (const input of list.querySelectorAll('input')) input.checked = selected.has(input.value);
      for (const [name, limit] of [['dx', scope.map.width], ['dy', scope.map.height]]) {
        form.elements[name].min = -limit;
        form.elements[name].max = limit;
      }
      if (!scope.active || !ready()) clearPreview();
      drawControls();
      if (!busy && query && scope.revision !== previous?.revision) {
        const previousQuery = query;
        queueMicrotask(() => { if (scope?.active && query === previousQuery && !busy) preview(previousQuery, true); });
      }
    },
    overlay() {
      if (!scope?.active) return null;
      const sources = [...selected].map(id => roster.find(actor => actor.id === id)).filter(Boolean);
      return { sources, members: plan?.members, partial: partial.checked };
    },
    pick(tile) { return preview({ target: tile }); },
    focus() { pickButton.focus(); },
  };
}
