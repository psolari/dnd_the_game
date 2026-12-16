import { COVER_BONUSES, COVER_LABELS } from './cover.mjs';

export function createSelectedSpellTargeting(element, { request, cast, cancel, redraw, escape }) {
  let scope, result, controller, busy, message;
  let chosen = new Set();

  function render() {
    element.hidden = !scope;
    if (!scope) return;
    const focused = document.activeElement?.dataset.spellTarget;
    const scroll = element.querySelector('.area-target-list')?.scrollTop ?? 0;
    const { spell, readyId } = scope;
    const targets = result?.targets ?? [];
    const warning = targets.some(target => target.warn && chosen.has(target.id));
    const label = readyId ? 'Release spell' : 'Confirm cast';
    const status = message || (result ? `${chosen.size} of ${spell.targetCount} targets selected` : 'Checking visible targets…');
    element.innerHTML = `
      <div class="area-target-heading"><div><strong>${escape(spell.name)}</strong><small>Up to ${spell.targetCount} creatures · ${spell.range} ft range</small></div>
        <button type="button" class="button ghost compact" data-spell-target-action="cancel">Cancel</button></div>
      <p class="area-target-status" role="status">${escape(status)}</p>
      ${targets.length ? `<fieldset class="area-target-list"><legend class="visually-hidden">Spell targets</legend>
        ${targets.map(target => {
          const bonus = COVER_BONUSES[target.cover];
          const note = [`${target.feet} ft`, target.issue || (bonus ? `${COVER_LABELS[target.cover]} (+${bonus})` : ''), target.warn ? 'Friendly or neutral' : ''].filter(Boolean).join(' · ');
          return `<label${target.warn ? ' class="friendly"' : ''}><input type="checkbox" data-spell-target="${escape(target.id)}"
            ${chosen.has(target.id) ? 'checked' : ''} ${target.issue || busy ? 'disabled' : ''}>
            <span>${escape(target.name)}<small class="area-cover-label">${escape(note)}</small></span></label>`;
        }).join('')}</fieldset>` : ''}
      ${warning ? '<p class="area-target-status friendly">This spell can harm a friendly or neutral creature.</p>' : ''}
      <button type="button" class="button primary compact" data-spell-target-action="confirm" ${!result || !chosen.size || busy ? 'disabled' : ''}>${label}</button>`;
    const list = element.querySelector('.area-target-list');
    if (list) list.scrollTop = scroll;
    if (focused) [...element.querySelectorAll('[data-spell-target]')].find(input => input.dataset.spellTarget === focused)?.focus({ preventScroll: true });
  }

  async function check() {
    controller?.abort();
    result = message = undefined;
    render();
    if (!scope) return;
    const query = new AbortController();
    controller = query;
    const { actorId, spell, readyId, revision, ritualId } = scope;
    try {
      const data = await request({ actorId, spellId: spell.id, ...(readyId ? { readyId } : {}), ...(ritualId ? { ritualId } : {}) }, query.signal);
      if (query.signal.aborted) return;
      if (data.revision !== revision) {
        message = 'The scene changed. Waiting for the updated table.';
        return;
      }
      result = data;
      const eligible = new Set(data.targets.filter(target => !target.issue).map(target => target.id));
      chosen = new Set([...chosen].filter(id => eligible.has(id)).slice(0, spell.targetCount));
    } catch (error) {
      if (!query.signal.aborted) message = error.message;
    } finally {
      if (!query.signal.aborted) { render(); redraw(); }
    }
  }

  function pick(id) {
    if (!scope || busy) return;
    const target = result?.targets.find(entry => entry.id === id);
    if (!target || target.issue) message = target?.issue || 'Choose an eligible creature.';
    else if (chosen.delete(id)) message = undefined;
    else if (chosen.size >= scope.spell.targetCount) message = 'Remove a selected creature to choose another.';
    else {
      chosen.add(id);
      message = undefined;
    }
    render();
    redraw();
  }

  element.addEventListener('change', event => {
    if (event.target.dataset.spellTarget) pick(event.target.dataset.spellTarget);
  });
  element.addEventListener('click', async event => {
    const command = event.target.closest('[data-spell-target-action]')?.dataset.spellTargetAction;
    if (command === 'cancel') return cancel();
    if (command !== 'confirm' || busy || !result || !scope || !chosen.size) return;
    const key = identity(scope);
    const { actorId, spell, readyId, ritualId } = scope;
    const targetIds = [...chosen];
    const friends = result.targets.filter(target => target.warn && chosen.has(target.id)).map(target => target.name);
    const payload = { actorId, spellId: spell.id, targetIds, ...(ritualId ? { ritualId } : {}), previewRevision: result.revision };
    busy = true;
    render();
    try { await cast(payload, { readyId, friends, key, spellName: spell.name }); }
    finally { busy = false; render(); }
  });

  const identity = next => next && `${next.mapId}:${next.actorId}:${next.spell.id}:${next.readyId ?? ''}:${next.ritualId ?? ''}`;
  return {
    update(next) {
      const changed = identity(next) !== identity(scope);
      const refresh = changed || next?.revision !== scope?.revision;
      scope = next;
      if (changed) chosen.clear();
      if (refresh) check();
      return scope && { ids: [...chosen] };
    },
    current(key, revision) { return identity(scope) === key && scope?.revision === revision; },
    pick,
  };
}
