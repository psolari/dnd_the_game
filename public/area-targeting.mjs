import { COVER_BONUSES, COVER_LABELS } from './cover.mjs';
import { obscurementRadius, spellObscurement, WEB_PLACEMENTS } from './spell-area.mjs';

function coverNote(cover) {
  const bonus = COVER_BONUSES[cover];
  return bonus ? `<small class="area-cover-label">${COVER_LABELS[cover]} · +${bonus} DEX save</small>` : '';
}

export function createAreaTargeting(element, { request, cast, cancel, redraw, escape }) {
  let scope, point, result, controller, override, busy, areaId;
  let webPlacement = 'floor', webHeight = 0;
  const wallDefaults = () => ({ form: 'line', direction: 'east', side: 'left', length: 30 });
  let wall = wallDefaults(), guardianDamage = 'radiant', exempt = new Set();
  function clearPoint() {
    controller?.abort();
    controller = point = result = override = areaId = undefined;
  }

  function render() {
    element.hidden = !scope;
    if (!scope) return;
    const { spell, director, actors, actor, slotLevel } = scope;
    const { size, type, width, direction } = spell.area;
    const persistent = spell.type === 'persistent-area';
    const dispel = spell.type === 'dispel-area';
    const web = spell.id === 'web';
    const fireWall = spell.id === 'wall-of-fire';
    const guardians = spell.id === 'spirit-guardians';
    const picker = (label, key, value, choices) => `<label class="field">${label}<select data-persistent-option="${key}">${choices.map(([id, name]) =>
      `<option value="${id}" ${String(id) === String(value) ? 'selected' : ''}>${name}</option>`).join('')}</select></label>`;
    const obscure = spellObscurement(spell.id);
    const slot = slotLevel === 'pact' ? actor.pactMagic?.level : Number(slotLevel) || spell.level;
    const radius = result?.radius ?? obscurementRadius(spell.id, slot);
    const dimension = obscure || spell.custom && type === 'sphere' ? `${radius ?? size} ft radius` : `${size} ft`;
    const description = dispel ? 'Target a spell area' : `${dimension} ${web ? webPlacement === 'cube' ? 'cube' : 'layer' : type}${width ? ` · ${width} ft wide` : ''}`;
    const aim = guardians ? 'Centered on the caster.' : point ? `Column ${point.x + 1}, row ${point.y + 1}`
      : dispel ? 'Click a visible spell area.' : direction ? 'Click a tile to aim.'
        : type === 'square' || web ? 'Choose the northwest tile of the footprint.' : 'Click a tile to place the spell.';
    const range = direction ? 'From caster' : result?.distance != null ? `${result.distance} / ${result.range} ft` : `${spell.range} ft range`;
    const valid = result && !result.reason;
    const targets = valid ? result.targets.filter(target => !guardians || !exempt.has(target.id)) : [];
    const blocked = valid ? result.blocked ?? [] : [];
    const list = targets.length || blocked.length ? `<ul class="area-target-list">${targets.map(({ name, friendly, cover }) =>
      `<li${friendly ? ' class="friendly"' : ''}>${escape(name)}${friendly ? ' · Friendly' : ''}${coverNote(cover)}</li>`).join('')}
      ${blocked.map(({ name }) => `<li>${escape(name)}<small class="area-cover-label">Total cover · Outside effect</small></li>`).join('')}</ul>`
      : valid && !obscure ? '<p class="area-targets-empty">No visible creatures in the area.</p>' : '';
    element.innerHTML = `
      <div class="area-target-heading"><div><strong>${escape(spell.name)}</strong><small>${description} · ${range}</small></div>
      <button type="button" class="button ghost compact" data-area-action="cancel">Cancel</button></div>
      ${fireWall ? `<div class="form-grid">
        ${picker('Shape', 'form', wall.form, [['line', 'Straight wall'], ['ring', 'Ring wall']])}
        ${picker(wall.form === 'line' ? 'Length' : 'Diameter', 'length', wall.length,
          Array.from({ length: wall.form === 'line' ? 12 : 3 }, (_, i) => { const feet = (i + (wall.form === 'line' ? 1 : 2)) * 5; return [feet, feet + ' ft']; }))}
        ${wall.form === 'line' ? picker('Direction', 'direction', wall.direction, [['east', 'East'], ['south', 'South'], ['west', 'West'], ['north', 'North']]) : ''}
        ${picker('Hot side', 'side', wall.side, wall.form === 'line' ? [['left', 'Left of direction'], ['right', 'Right of direction']]
          : [['inside', 'Inside ring'], ['outside', 'Outside ring']])}</div>` : ''}
      ${guardians ? picker('Damage type', 'guardianDamage', guardianDamage, [['radiant', 'Radiant'], ['necrotic', 'Necrotic']])
        + `<fieldset class="area-target-list"><legend>Spare creatures</legend>${actors.filter(other => other.id !== actor.id).map(other =>
          `<label><input type="checkbox" data-guardian-exempt value="${escape(other.id)}" ${exempt.has(other.id) ? 'checked' : ''}> ${escape(other.name)}</label>`).join('')}</fieldset>` : ''}
      ${web ? `<label class="field">Placement<select data-web-placement>${WEB_PLACEMENTS.map(([value, label]) =>
        `<option value="${value}" ${webPlacement === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
        ${webPlacement === 'cube' ? `<label class="field">Height above the selected tile<select data-web-height>
          ${Array.from({ length: 13 }, (_, level) => `<option value="${level}" ${webHeight === level ? 'selected' : ''}>${level * 5} ft</option>`).join('')}</select></label>` : ''}` : ''}
      <p class="area-target-status${result?.reason ? ' error' : ''}" role="status">${escape(result?.reason ?? (point && !result ? 'Checking placement…' : aim))}</p>
      ${result?.collapse ? '<p class="empty">Without supports on opposite sides, the cube collapses at the start of your next turn.</p>' : ''}
      ${obscure ? `<p class="empty">${spell.id === 'darkness'
        ? 'Magical darkness blocks ordinary sight and darkvision.' : 'Heavy fog blocks sight, including truesight.'}</p>`
        : fireWall ? '<p class="empty">Click the start of the wall or the center of the ring. Orange tiles mark the hot side.</p>'
        : guardians ? '<p class="empty">The spirits follow the caster and halve the Speed of creatures you leave unprotected.</p>'
        : persistent ? spell.custom
        ? `<p class="empty">Persists for ${spell.durationRounds} rounds.${spell.ongoing.difficult ? ' Difficult terrain.' : ''}${spell.ongoing.condition
          ? ` Creatures inside save against ${escape(spell.ongoing.condition)}.` : ''}</p>`
        : '<p class="empty">Difficult terrain persists here after casting.</p>' : ''}
      ${valid && dispel ? `<label class="field">Area to dispel<select data-dispel-area>${result.choices.map((choice, index) =>
        `<option value="${escape(choice.id)}" ${areaId === choice.id ? 'selected' : ''}>${escape(choice.name)}${result.choices.length > 1
          ? ` · ${index + 1} of ${result.choices.length}` : ''} · elevation ${choice.level * 5} ft</option>`).join('')}</select></label>` : ''}
      ${director && valid && !persistent && !dispel ? `<label class="area-override-toggle"><input type="checkbox" data-area-override ${override ? 'checked' : ''}> Override affected creatures</label>` : ''}
      ${dispel ? '' : override && valid ? `<fieldset class="area-target-list"><legend class="visually-hidden">Affected creatures</legend>${actors.map(actor =>
        `<label><input type="checkbox" value="${escape(actor.id)}" data-area-creature ${override.has(actor.id) ? 'checked' : ''}> ${escape(actor.name)}</label>`).join('')}</fieldset>` : list}
      <button type="button" class="button primary compact" data-area-action="confirm" ${!valid || busy ? 'disabled' : ''}>Confirm cast</button>`;
  }

  function check() {
    controller?.abort();
    override = result = undefined;
    if (!scope || !point) { render(); return; }
    const query = new AbortController();
    controller = query;
    const { actor, map, spell, revision, slotLevel, ritualId } = scope;
    render();
    const placement = spell.id === 'web' ? { webPlacement, webHeight } : spell.id === 'wall-of-fire'
      ? { wallForm: wall.form, wallDirection: wall.direction, wallSide: wall.side, wallLength: wall.length } : {};
    request({ actorId: actor.id, mapId: map.id, spellId: spell.id, slotLevel, ...(ritualId ? { ritualId } : {}), ...point, ...placement }, query.signal)
      .then(next => {
        if (query.signal.aborted) return;
        result = next.revision === revision ? next : { reason: 'The map changed. Choose the tile again.' };
        if (!result.choices?.some(choice => choice.id === areaId)) areaId = result.choices?.[0]?.id;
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
    if (target.matches('[data-guardian-exempt]')) {
      if (target.checked) exempt.add(target.value); else exempt.delete(target.value);
      const id = target.value;
      render();
      [...element.querySelectorAll('[data-guardian-exempt]')].find(input => input.value === id)?.focus();
      redraw();
      return;
    }
    const option = target.dataset.persistentOption;
    if (option) {
      if (option === 'guardianDamage') { guardianDamage = target.value; return; }
      if (option === 'form') wall = target.value === 'line' ? wallDefaults()
        : { ...wallDefaults(), form: 'ring', side: 'inside', length: 20 };
      else wall[option] = option === 'length' ? Number(target.value) : target.value;
      check();
      element.querySelector(`[data-persistent-option="${option}"]`)?.focus();
      redraw();
      return;
    }
    if (target.matches('[data-dispel-area]')) {
      areaId = target.value;
      redraw();
      return;
    }
    if (target.matches('[data-web-placement], [data-web-height]')) {
      const selector = target.matches('[data-web-placement]') ? '[data-web-placement]' : '[data-web-height]';
      if (selector === '[data-web-placement]') webPlacement = target.value;
      else webHeight = Number(target.value);
      check();
      element.querySelector(selector)?.focus();
      redraw();
      return;
    }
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
    const { actor, map, spell, slotLevel, ritualId } = scope;
    const payload = { actorId: actor.id, mapId: map.id, spellId: spell.id, slotLevel: slotLevel || undefined,
      point, ...(ritualId ? { ritualId } : {}), confirmArea: true, previewRevision: result.revision };
    if (override) payload.targetOverrides = [...override];
    if (spell.type === 'dispel-area') payload.areaId = areaId;
    if (spell.id === 'web') Object.assign(payload, { webPlacement, webHeight });
    if (spell.id === 'wall-of-fire') payload.wall = wall;
    if (spell.id === 'spirit-guardians') {
      payload.guardianDamage = guardianDamage;
      payload.guardianExempt = [...exempt].filter(id => scope.actors.some(actor => actor.id === id));
    }
    busy = true;
    render();
    try { await cast(payload); }
    finally { busy = false; render(); }
  });

  return {
    update(next) {
      const identity = value => value && `${value.map.id}:${value.actor.id}:${value.spell.id}:${value.ritualId ?? ''}`;
      const changed = identity(next) !== identity(scope);
      const refresh = next?.revision !== scope?.revision || next?.slotLevel !== scope?.slotLevel;
      if (changed) {
        clearPoint();
        webPlacement = 'floor';
        webHeight = 0;
        wall = wallDefaults();
        guardianDamage = 'radiant';
        exempt = new Set();
        if (next?.spell.id === 'spirit-guardians') point = { x: next.actor.x, y: next.actor.y };
      }
      scope = next;
      if (scope?.spell.id === 'spirit-guardians') point = { x: scope.actor.x, y: scope.actor.y };
      if (point && (refresh || changed)) check();
      else if (changed) render();
      const area = scope?.spellAreas?.find(area => area.id === areaId);
      const preview = result && area ? { ...result, tiles: area.cells } : result;
      return scope && { spell: scope.spell, caster: scope.actor, point, result: preview, ids: override ? [...override] : result?.targets?.filter(actor => !exempt.has(actor.id)).map(actor => actor.id) };
    },
    pick(tile) {
      if (!scope || busy || scope.spell.id === 'spirit-guardians') return;
      point = tile;
      check();
      redraw();
    },
  };
}
