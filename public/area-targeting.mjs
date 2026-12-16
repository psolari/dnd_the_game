import { COVER_BONUSES, COVER_LABELS } from './cover.mjs';

function coverNote(cover) {
  const bonus = COVER_BONUSES[cover];
  return bonus ? `<small class="area-cover-label">${COVER_LABELS[cover]} · +${bonus} DEX save</small>` : '';
}

export function createAreaTargeting(element, { request, cast, cancel, redraw, escape }) {
  let scope, point, result, controller, override, busy;
  function clearPoint() {
    controller?.abort();
    controller = point = result = override = undefined;
  }

  function render() {
    element.hidden = !scope;
    if (!scope) return;
    const { spell, director, actors } = scope;
    const { size, type, width, direction } = spell.area;
    const persistent = spell.type === 'persistent-area';
    const description = `${size} ft ${type}${width ? ` · ${width} ft wide` : ''}`;
    const aim = point ? `Column ${point.x + 1}, row ${point.y + 1}`
      : direction ? 'Click a tile to aim.' : type === 'square' ? 'Choose the northwest tile of the square.' : 'Click a tile to place the spell.';
    const range = direction ? 'From caster' : result?.distance != null ? `${result.distance} / ${result.range} ft` : `${spell.range} ft range`;
    const valid = result && !result.reason;
    const targets = valid ? result.targets : [];
    const blocked = valid ? result.blocked ?? [] : [];
    const list = targets.length || blocked.length ? `<ul class="area-target-list">${targets.map(({ name, friendly, cover }) =>
      `<li${friendly ? ' class="friendly"' : ''}>${escape(name)}${friendly ? ' · Friendly' : ''}${coverNote(cover)}</li>`).join('')}
      ${blocked.map(({ name }) => `<li>${escape(name)}<small class="area-cover-label">Total cover · Outside effect</small></li>`).join('')}</ul>`
      : valid ? '<p class="area-targets-empty">No visible creatures in the area.</p>' : '';
    element.innerHTML = `
      <div class="area-target-heading"><div><strong>${escape(spell.name)}</strong><small>${description} · ${range}</small></div>
      <button type="button" class="button ghost compact" data-area-action="cancel">Cancel</button></div>
      <p class="area-target-status${result?.reason ? ' error' : ''}" role="status">${escape(result?.reason ?? (point && !result ? 'Checking placement…' : aim))}</p>
      ${persistent ? '<p class="empty">Difficult terrain persists here after casting.</p>' : ''}
      ${director && valid && !persistent ? `<label class="area-override-toggle"><input type="checkbox" data-area-override ${override ? 'checked' : ''}> Override affected creatures</label>` : ''}
      ${override && valid ? `<fieldset class="area-target-list"><legend class="visually-hidden">Affected creatures</legend>${actors.map(actor =>
        `<label><input type="checkbox" value="${escape(actor.id)}" data-area-creature ${override.has(actor.id) ? 'checked' : ''}> ${escape(actor.name)}</label>`).join('')}</fieldset>` : list}
      <button type="button" class="button primary compact" data-area-action="confirm" ${!valid || busy ? 'disabled' : ''}>Confirm cast</button>`;
  }

  function check() {
    controller?.abort();
    override = result = undefined;
    if (!scope || !point) { render(); return; }
    const query = new AbortController();
    controller = query;
    const { actor, map, spell, revision, slotLevel } = scope;
    render();
    request({ actorId: actor.id, mapId: map.id, spellId: spell.id, slotLevel, ...point }, query.signal)
      .then(next => {
        if (query.signal.aborted) return;
        result = next.revision === revision ? next : { reason: 'The map changed. Choose the tile again.' };
      })
      .catch(error => { if (!query.signal.aborted) result = { reason: error.message }; })
      .finally(() => {
        if (query.signal.aborted) return;
        render();
        redraw();
      });
  }

  element.addEventListener('change', event => {
    const { target } = event;
    if (target.matches('[data-area-override]')) {
      override = target.checked ? new Set(result.targets.map(actor => actor.id)) : undefined;
      render();
      element.querySelector('[data-area-override]')?.focus();
    } else if (target.matches('[data-area-creature]')) {
      if (target.checked) override.add(target.value);
      else override.delete(target.value);
    } else return;
    redraw();
  });

  element.addEventListener('click', async event => {
    const command = event.target.closest('[data-area-action]')?.dataset.areaAction;
    if (command === 'cancel') return cancel();
    if (command !== 'confirm' || !scope || !point || !result || result.reason || busy) return;
    const { actor, map, spell, slotLevel } = scope;
    const payload = { actorId: actor.id, mapId: map.id, spellId: spell.id, slotLevel: slotLevel || undefined,
      point, confirmArea: true, previewRevision: result.revision };
    if (override) payload.targetOverrides = [...override];
    busy = true;
    render();
    try { await cast(payload); }
    finally { busy = false; render(); }
  });

  return {
    update(next) {
      const identity = value => value && `${value.map.id}:${value.actor.id}:${value.spell.id}`;
      const changed = identity(next) !== identity(scope);
      const refresh = next?.revision !== scope?.revision || next?.slotLevel !== scope?.slotLevel;
      if (changed) clearPoint();
      scope = next;
      if (!changed && refresh && point) check();
      else if (changed) render();
      return scope && { spell: scope.spell, caster: scope.actor, point, result, ids: override ? [...override] : result?.targets?.map(actor => actor.id) };
    },
    pick(tile) {
      if (!scope || busy) return;
      point = tile;
      check();
      redraw();
    },
  };
}
