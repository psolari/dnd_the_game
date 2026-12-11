import { PROP_CATALOG, PROP_CATEGORIES, propSize, propTiles, propType } from './prop-catalog.mjs';
import { propThumbnail } from './world-props.mjs';

export function propDistance(actor, object) {
  if (!actor) return Infinity;
  return Math.min(...propTiles(object).map(tile => Math.max(Math.abs(tile.x - actor.x), Math.abs(tile.y - actor.y)))) * 5;
}

export function objectUseLabel(object, actor) {
  switch (propType(object.type)?.interaction) {
    case 'door': case 'loot':
      return object.locked ? ['Try lock', 'unlock'] : [object.open ? 'Close' : 'Open', 'use'];
    case 'seat':
      return actor?.seatedAt === object.id ? ['Stand up', 'stand'] : ['Sit', 'use'];
    case 'read': return ['Read', 'use'];
    case 'light': return [object.lit ? 'Extinguish' : 'Light', 'use'];
    case 'lever': return ['Pull lever', 'use'];
    case 'trap': return object.armed ? ['Disarm', 'use'] : [];
    case 'travel': return object.canTravel || object.targetMapId ? ['Travel', 'use'] : [];
    case 'drink': return object.spent ? [] : ['Drink', 'use'];
    default: return [];
  }
}

function statusLabel(object) {
  switch (propType(object.type)?.interaction) {
    case 'door': case 'loot': return object.locked ? 'Locked' : object.open ? 'Open' : 'Closed';
    case 'light': return object.lit ? 'Lit' : 'Unlit';
    case 'trap': return object.armed ? 'Armed' : 'Disarmed';
    case 'drink': return object.spent ? 'Spent' : 'Ready';
    default: return '';
  }
}

function picture(type, css = '') {
  return `<img class="${css}" src="${propThumbnail(type)}" alt="" draggable="false">`;
}

function checkbox(name, label, checked) {
  return `<label class="field check-field"><input name="${name}" type="checkbox"${checked ? ' checked' : ''}> ${label}</label>`;
}

export function renderPropLibrary({ map, category, query, selectedType, tool, rotation, moving, copied }, ui) {
  const { escape, action, field, option, panelHeader } = ui;
  const selected = propType(selectedType);
  const choice = query.trim().toLowerCase();
  const library = PROP_CATALOG.filter(entry => choice
    ? `${entry.name} ${entry.category} ${entry.interaction ?? ''}`.toLowerCase().includes(choice)
    : category === 'All' || entry.category === category);
  const objects = map.objects ?? [];
  const brush = tool === 'prop';
  return `
    <div class="detail-content prop-studio">
      ${panelHeader('Object library', 'bag')}
      <div class="prop-toolbar">
        ${action('Select', 'map-tool', { value: 'select', active: tool === 'select', icon: 'target' })}
        ${action('Erase', 'map-tool', { value: 'erase-prop', active: tool === 'erase-prop', icon: 'x' })}
        ${action('Rotate', 'prop-rotate-brush', { disabled: !brush, icon: 'rotate-right' })}
      </div>
      ${brush && selected ? `<div class="prop-brush-info"><span><strong>${escape(moving ? `Move ${moving.name}` : copied ? `Duplicate ${copied.name}` : selected.name)}</strong><small>${selected.size?.join(' × ') ?? '1 × 1'} tiles · ${rotation * 90}°</small></span><kbd>R</kbd></div>` : ''}
      <label class="field"><span>Search objects</span><input id="object-search" type="search" placeholder="Chest, chair, lantern…" value="${escape(query)}"></label>
      ${field('Category', `<select id="object-category">${['All', ...PROP_CATEGORIES].map(value => option(value, value, category)).join('')}</select>`)}
      <div class="prop-library-grid" aria-label="Placeable objects">
        ${library.map(entry => `<button class="prop-card${brush && selectedType === entry.id ? ' active' : ''}" type="button" data-action="prop-brush" data-value="${escape(entry.id)}" aria-pressed="${brush && selectedType === entry.id}">
          ${picture(entry.id)}<span>${escape(entry.name)}</span>${entry.interaction ? '<i aria-hidden="true"></i>' : ''}
        </button>`).join('') || '<p class="empty">No objects match this search.</p>'}
      </div>
      <details class="placed-props"><summary>On this map · ${objects.length}</summary>
        <div class="placed-prop-grid">${objects.map(object => `<button class="button ghost compact" type="button" data-action="object-select" data-value="${escape(object.id)}"><span>${escape(object.name)}</span><small>${object.hidden ? 'Hidden' : `${object.x + 1}, ${object.y + 1}`}</small></button>`).join('') || '<p class="empty">No objects placed yet.</p>'}</div>
      </details>
    </div>`;
}

export function renderPropEditor(object, map, maps, items, ui) {
  const { escape, action, field, option, feedback } = ui;
  const definition = propType(object.type);
  const type = definition?.interaction;
  const lockable = type === 'door' || type === 'loot';
  const fixtures = (map.objects ?? []).filter(other => other.id !== object.id && ['door', 'light', 'trap'].includes(propType(other.type)?.interaction));
  const names = new Map(items.map(item => [item.id, item.name]));
  const [width, height] = propSize(object);
  return `<div class="detail-content prop-inspector">
    <div class="prop-identity">
      ${picture(object.type)}
      <div><h2>${escape(object.name)}</h2><p>${escape(definition.name)} · ${width} × ${height} · ${object.x + 1}, ${object.y + 1}</p></div>
      <button type="button" class="icon-button" data-action="object-clear" title="Back to library" aria-label="Back to library">${ui.icon('x')}</button>
    </div>
    <div class="prop-toolbar">
      ${action('Move', 'object-move', { icon: 'compass' })}
      ${action('Rotate', 'object-rotate', { icon: 'rotate-right' })}
      ${action('Duplicate', 'object-copy', { icon: 'plus' })}
      ${action('Remove', 'object-delete', { variant: 'danger' })}
    </div>
    <form data-form="object-settings" class="form-stack">
      ${field('Object name', `<input name="name" value="${escape(object.name)}" maxlength="60" required>`)}
      ${type === 'read' ? field('Text players can read', `<textarea name="text" maxlength="1200">${escape(object.text)}</textarea>`) : ''}
      ${checkbox('hidden', 'Hidden from players', object.hidden)}
      ${checkbox('discoverable', 'Can be found by searching', object.discoverable)}
      ${lockable ? `<div class="form-grid">${checkbox('open', 'Open', object.open)}${checkbox('locked', 'Locked', object.locked)}</div>` : ''}
      ${type === 'light' ? checkbox('lit', 'Lit', object.lit) : ''}
      ${type === 'trap' ? checkbox('armed', 'Armed', object.armed) : ''}
      ${type === 'drink' ? checkbox('spent', 'Healing used', object.spent) : ''}
      ${lockable || type === 'trap' || object.discoverable ? field('Difficulty Class', `<input name="dc" type="number" min="1" max="40" value="${object.dc ?? 13}">`) : ''}
      ${type === 'travel' ? field('Party destination', `<select name="targetMapId">${option('', 'Choose map', object.targetMapId || '')}${maps.filter(entry => entry.id !== map.id).map(entry => option(entry.id, entry.name, object.targetMapId)).join('')}</select>`) : ''}
      ${type === 'lever' ? field('Linked door, light, or trap', `<select name="linkId">${option('', 'Choose object', object.linkId || '')}${fixtures.map(entry => option(entry.id, entry.name, object.linkId)).join('')}</select>`) : ''}
      ${type === 'loot' ? `<div class="object-loot-editor">
        ${field('Gold pieces', `<input type="number" name="coins" min="0" max="100000" value="${object.coins ?? 0}">`)}
        <ul class="object-loot-list">${(object.items ?? []).map((id, i) => `<li><span>${escape(names.get(id) ?? id)}</span>${action('Remove', 'object-remove-loot', { value: i, icon: 'x' })}</li>`).join('')}</ul>
        ${field('Add equipment', `<select name="addItem">${option('', 'Choose item')}${items.map(item => option(item.id, item.name)).join('')}</select>`)}
        ${action('Add to container', 'object-add-loot', { icon: 'plus' })}
      </div>` : ''}
      <button type="submit" class="button compact">Save object</button>
      ${feedback()}
    </form>
  </div>`;
}

export function renderNearbyObjects(map, actor, selected, ui) {
  const { action, escape, panelHeader } = ui;
  const around = (map?.objects ?? []).filter(object => propType(object.type)?.interaction && !object.hidden && propDistance(actor, object) <= 20)
    .sort((a, b) => propDistance(actor, a) - propDistance(actor, b)).slice(0, 14);
  return `<div class="detail-content">
    ${panelHeader('Nearby objects', 'compass')}
    ${action('Search nearby', 'object-survey', { icon: 'eye' })}
    <div class="placed-prop-grid player-objects">
      ${around.map(object => `<button class="button ghost compact${selected === object.id ? ' active' : ''}" type="button" data-action="object-select" data-value="${escape(object.id)}">${picture(object.type)}<span>${escape(object.name)}</span><small>${propDistance(actor, object)} ft</small></button>`).join('') || '<p class="empty">Explore the map to find objects you can interact with.</p>'}
    </div>
  </div>`;
}

export function renderPropFocus(object, actor, ui) {
  const { escape, action, lookupName } = ui;
  const definition = propType(object.type);
  if (!definition) return '';
  const distance = propDistance(actor, object);
  const usable = distance <= 5 && actor.hp > 0;
  const [verb, command] = objectUseLabel(object, actor);
  const status = statusLabel(object);
  const loot = definition.interaction === 'loot' && object.open && usable;
  return `<div class="object-focus-heading">
    ${picture(object.type)}<div><strong>${escape(object.name)}</strong><small>${[status, `${distance} ft`].filter(Boolean).join(' · ')}</small></div>
    <button type="button" class="icon-button" data-action="object-clear" title="Close panel" aria-label="Close panel">${ui.icon('x')}</button>
  </div>
  <div class="object-focus-actions">
    ${distance > 5 ? action('Approach', 'object-approach', { icon: 'arrow', variant: 'primary' }) : ''}
    ${usable && verb ? action(verb, 'object-use', { value: command, variant: 'primary' }) : ''}
    ${usable && verb ? '<kbd>E</kbd>' : ''}
    ${loot && ((object.items?.length ?? 0) || object.coins) ? action('Take all', 'object-use', { value: 'take-all', icon: 'bag' }) : ''}
  </div>
  ${loot ? `<ul class="object-loot-list">
    ${object.coins ? `<li><span>${object.coins} gp</span>${action('Take', 'object-use', { value: 'take-coins' })}</li>` : ''}
    ${(object.items ?? []).map(id => `<li><span>${escape(lookupName('items', id))}</span>${action('Take', 'object-take-one', { value: id })}</li>`).join('')}
    ${!(object.items?.length || object.coins) ? '<li class="empty">Empty</li>' : ''}
  </ul>` : ''}`;
}
