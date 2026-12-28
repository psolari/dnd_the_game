import { helpIcon } from './context-help.mjs';
import { canRotateMechanism, ropeSpan } from './prop-mechanics.mjs';
import { OBJECT_DAMAGE_TYPES, objectDamageStage } from './object-interactions.mjs';
import { PROP_CATALOG, PROP_CATEGORIES, canConfigureEnvironmentalAttack, canDamageProp, canMoveProp, propSize, propTiles, propType, propWeight } from './prop-catalog.mjs';
import { propThumbnail } from './world-props.mjs';
import { fuelTimeLabel, itemLight, lightItemForProp, remainingLightMs } from './light-sources.mjs';
import { elevationAt } from './map-geometry.mjs';
import { actorLevel } from './flight.mjs';
import { spaceGap } from './creature-size.mjs';
import { catalogField, equipmentCategory } from './catalog-picker.mjs';

export function propDistance(actor, object, map) {
  if (!actor) return Infinity;
  const height = actorLevel(map, actor);
  return Math.min(...propTiles(object).map(tile => Math.max(...spaceGap(actor, tile),
    Math.abs(elevationAt(map, tile.x, tile.y) - height)))) * 5;
}

export function itemUseLabel(item) {
  if (item?.healing) return 'Drink';
  return ({ 'explorers-pack': 'Unpack', 'healers-kit': 'Stabilize', rations: 'Eat', bell: 'Ring', ale: 'Drink ale' })[item?.id];
}

export function objectUseLabel(object, actor) {
  const definition = propType(object.type);
  if(object.destroyed||object.canUse===false||object.illusion)return [];
  const switchReady = object.canActivate || object.trigger?.event === 'use' && !object.triggerFired;
  switch (definition?.interaction) {
    case 'door': case 'loot':
      if(object.locked&&(object.lockMode==='key'||object.specialLock?.mode==='key'))return ['Use key','use-key'];
      if(object.locked&&(object.lockMode==='combination'||object.specialLock?.mode==='combination'))return ['Enter combination','combination'];
      return object.locked ? ['Try lock', 'unlock'] : [object.open ? 'Close' : 'Open', 'use'];
    case 'seat':
      if (actor?.seatedAt === object.id && (actor.lyingDown || !definition.sleepSurface)) {
        return [actor.lyingDown ? 'Get up' : 'Stand up', 'stand'];
      }
      return definition.sleepSurface ? ['Lie down', 'lie-down'] : ['Sit', 'use'];
    case 'read': return [definition.verb ?? 'Read', 'use'];
    case 'light': return [object.lit ? 'Extinguish' : 'Light', 'use'];
    case 'lever': return ['Pull lever', 'use'];
    case 'trap': return object.armed ? switchReady ? ['Activate', 'use'] : ['Disarm', 'disarm'] : [];
    case 'travel': return object.canTravel || object.targetMapId ? [object.travelScope === 'actor' ? 'Go through' : 'Travel', 'use'] : [];
    case 'drink': return object.spent ? [] : ['Drink', 'use'];
    case 'consume': return object.spent ? [] : [definition.verb ?? 'Use', 'use'];
    default: return switchReady ? ['Activate', 'use'] : [];
  }
}

function statusLabel(object) {
  if (object.destroyed) return 'Destroyed · no longer blocks';
  if (objectDamageStage(object) === 'badly-damaged') return 'Badly damaged';
  if (objectDamageStage(object) === 'damaged') return 'Damaged';
  switch (propType(object.type)?.interaction) {
    case 'door': case 'loot': return object.locked ? 'Locked' : object.open ? 'Open' : 'Closed';
    case 'light': return object.lit ? (object.light?.hooded ?? object.hooded) ? 'Hood lowered' : 'Lit' : 'Unlit';
    case 'trap': return object.armed ? 'Armed' : 'Disarmed';
    case 'drink': return object.spent ? 'Spent' : 'Ready';
    case 'consume': return object.spent ? 'Used' : 'Ready';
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

function environmentalAttackEditor(object, ui) {
  if (!canConfigureEnvironmentalAttack(object)) return '';
  const { action, field, option, feedback, escape } = ui;
  const config = object.environmentAttack;
  return `<details${config ? ' open' : ''}><summary>Environmental attack${object.environmentSpent ? ' · Spent' : ''}</summary>
    <form class="form-stack" data-form="environmental-attack">
      ${checkbox('environment-enabled', 'Enable environmental attack', Boolean(config))}
      ${field('Attack name', `<input name="environment-name" maxlength="60" value="${escape(config?.name ?? (object.type === 'chandelier' ? 'Falling chandelier' : 'Falling debris'))}">`)}
      ${object.type === 'barrel' ? `<div class="form-grid">
        ${field('Impact style', `<select name="environment-style">${option('impact', 'Falling debris', config?.style ?? 'impact')}${option('blast', 'Explosive barrel', config?.style ?? 'impact')}</select>`)}
        ${field('Barrel release', `<select name="environment-on-break">${option('linked', 'DM or linked trigger', config?.onBreak ? 'break' : 'linked')}${option('break', 'Also when broken', config?.onBreak ? 'break' : 'linked')}</select>`)}
        <p class="empty">Explosive barrels need durability. Repair and rearm a spent barrel to reuse it.</p>
      </div>` : ''}
      <div class="form-grid">
        ${field('Radius', `<select name="environment-radius">${[0, 5, 10, 15, 20].map(feet => option(String(feet),
          feet ? feet + ' ft' : 'Source tile only', String(config?.radius ?? 5))).join('')}</select>`)}
        ${field('Damage dice', `<input name="environment-dice" maxlength="50" value="${escape(config?.dice ?? '2d6')}">`)}
        ${field('Damage type', `<select name="environment-type">${[...OBJECT_DAMAGE_TYPES, 'untyped'].map(type =>
          option(type, type[0].toUpperCase() + type.slice(1), config?.type ?? 'bludgeoning')).join('')}</select>`)}
        ${field('Saving throw', `<select name="environment-save">${[
          ['', 'No saving throw'], ['str', 'Strength'], ['dex', 'Dexterity'], ['con', 'Constitution'],
          ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma'],
        ].map(([id, label]) => option(id, label, config ? config.save?.ability ?? '' : 'dex')).join('')}</select>`)}
        ${field('Save DC', `<input type="number" name="environment-dc" min="1" max="40" value="${config?.save?.dc ?? 13}">`)}
        ${field('On success', `<select name="environment-success">${option('none', 'No damage', config?.save?.success ?? 'none')}
          ${option('half', 'Half damage', config?.save?.success ?? 'none')}</select>`)}
      </div>
      <div class="button-row">
        <button type="submit" class="button compact">Save environmental attack</button>
        ${config ? action('Preview impact', 'environment-preview', { value: object.id }) : ''}
        ${object.environmentSpent ? action('Rearm attack', 'environment-rearm', { value: object.id, disabled: object.destroyed }) : ''}
      </div>${feedback()}
    </form>
  </details>`;
}

function ropeAnchorEditor(object, map, ui) {
  if (object.type !== 'rope-anchor') return '';
  const { escape, field, option, feedback } = ui;
  const anchors = (map.objects ?? []).filter(other => other.type === 'rope-anchor' && other.id !== object.id
    && (other.id === object.ropeLink?.targetId || ropeSpan(map, object, other)));
  return `<details${object.ropeLink ? ' open' : ''}><summary>Rope route</summary>
    <form class="form-stack" data-form="rope-link">
      ${field('Other anchor', `<select name="rope-target">
        ${option('', 'Unlinked', object.ropeLink?.targetId ?? '')}
        ${anchors.map(anchor => option(anchor.id, `${anchor.name} · ${anchor.x + 1}, ${anchor.y + 1}`, object.ropeLink?.targetId)).join('')}
      </select>`)}
      ${field('Athletics DC (optional)', `<input name="rope-dc" type="number" min="1" max="40" value="${escape(object.ropeLink?.dc ?? '')}">`)}
      ${helpIcon('rope routes', 'Use adjacent anchors at different heights to climb, or a straight same-level route to cross. Maximum 30 ft.')}
      <button type="submit" class="button compact">Save rope route</button>${feedback()}
    </form>
  </details>`;
}

function rotaryEditor(object, ui) {
  if (!canRotateMechanism(object)) return '';
  const { action, field, feedback } = ui;
  const mechanism = object.mechanism;
  return `<details${mechanism ? ' open' : ''}><summary>Rotating mechanism</summary>
    <form class="form-stack" data-form="rotating-mechanism">
      ${checkbox('mechanism-enabled', 'Enable rotation', Boolean(mechanism))}
      <div class="form-grid">
        ${field('Number of positions', `<input name="mechanism-steps" type="number" min="2" max="8" value="${mechanism?.steps ?? 4}">`)}
        ${field('Starting position', `<input name="mechanism-start" type="number" min="1" max="8" value="${(mechanism?.start ?? 0) + 1}">`)}
        ${field('Activation position', `<input name="mechanism-activation" type="number" min="1" max="8" value="${(mechanism?.activation ?? 1) + 1}">`)}
      </div>
      ${mechanism ? `<p class="empty">Current position ${mechanism.position + 1} of ${mechanism.steps}.</p>` : ''}
      <div class="button-row"><button type="submit" class="button compact">Save mechanism</button>
        ${mechanism && !object.destroyed ? action('Reset dial', 'mechanism-reset', { value: object.id }) : ''}</div>${feedback()}
    </form>
  </details>`;
}

export function renderPropEditor(object, map, maps, items, ui) {
  const { escape, action, field, option, feedback } = ui;
  const definition = propType(object.type);
  const type = definition?.interaction;
  const lockable = type === 'door' || type === 'loot';
  const fixtures = (map.objects ?? []).filter(other => other.id !== object.id && ['door', 'light', 'trap'].includes(propType(other.type)?.interaction));
  const names = new Map(items.map(item => [item.id, item.name]));
  const [width, height] = propSize(object);
  const durability = object.durability;
  const durabilityControls = canDamageProp(object) || durability;
  const movementControls = canMoveProp({ ...object, destroyed: false }) || object.movable;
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
      ${durabilityControls ? `<details${durability ? ' open' : ''}><summary>Destructibility</summary>
        ${checkbox('destructible', 'Allow players to attack this object', Boolean(durability))}
        <div class="form-grid">
          ${field('Maximum HP', `<input name="object-max-hp" type="number" min="1" max="1000" value="${durability?.maxHp ?? 10}">`)}
          ${field('Current HP (0 destroys)', `<input name="object-hp" type="number" min="0" max="1000" value="${durability?.hp ?? 10}">`)}
          ${field('Armor Class', `<input name="object-ac" type="number" min="1" max="40" value="${durability?.ac ?? 10}">`)}
          ${field('Strength check DC (optional)', `<input name="object-break-dc" type="number" min="1" max="40" value="${durability?.breakDc ?? ''}">`)}
        </div>
        <details><summary>Damage defenses</summary>
          <div class="form-grid">${OBJECT_DAMAGE_TYPES.map(type => {
            const value = ['immunities', 'resistances', 'vulnerabilities'].find(key => durability?.[key]?.includes(type)) ?? '';
            return field(type[0].toUpperCase() + type.slice(1), `<select name="defense-${type}">
              ${[['', 'Normal'], ['resistances', 'Resistant'], ['immunities', 'Immune'], ['vulnerabilities', 'Vulnerable']]
                .map(([id, name]) => option(id, name, value)).join('')}</select>`);
          }).join('')}</div></details>
        <p class="empty">Repair by increasing HP. Clear the footprint first if the repaired object blocks movement.</p></details>` : ''}
      ${movementControls ? `<details${object.movable ? ' open' : ''}><summary>Push and drag</summary>
        ${checkbox('movable', 'Allow players to push and drag', object.movable)}
        ${field('Object weight (lb)', `<input type="number" name="move-weight" min="1" max="100000" placeholder="${propWeight({ ...object, moveWeight: undefined })}" value="${object.moveWeight ?? ''}">`)}
        ${helpIcon('scenery load', 'Contents and anything on top count toward the load.')}
      </details>` : ''}
      ${lockable ? `<div class="form-grid">${checkbox('open', 'Open', object.open)}${checkbox('locked', 'Locked', object.locked)}</div>` : ''}
      ${type === 'light' ? checkbox('lit', 'Lit', object.lit) : ''}
      ${type === 'trap' ? checkbox('armed', 'Armed', object.armed) : ''}
      ${['drink', 'consume'].includes(type) ? checkbox('spent', 'Already used', object.spent) : ''}
      ${lockable || type === 'trap' || object.discoverable ? field('Difficulty Class', `<input name="dc" type="number" min="1" max="40" value="${object.dc ?? 13}">`) : ''}
      ${type === 'travel' ? `${field('Destination', `<select name="targetMapId">${option('', 'Choose map', object.targetMapId || '')}${maps.filter(entry => entry.id !== map.id).map(entry => option(entry.id, entry.name, object.targetMapId)).join('')}</select>`)}
        ${field('Who travels', `<select name="travelScope">${option('party', 'Party members on this map', object.travelScope ?? 'party')}${option('actor', 'Only the character who uses it', object.travelScope)}</select>`)}` : ''}
      ${type === 'lever' && object.linkId && !object.trigger ? field('Legacy toggle link', `<select name="linkId">${option('', 'Choose object', object.linkId || '')}${fixtures.map(entry => option(entry.id, entry.name, object.linkId)).join('')}</select>`) : ''}
      ${action(object.trigger ? 'Edit linked trigger' : 'Create linked trigger', 'object-trigger-edit', { icon: 'route' })}
      ${type === 'loot' ? `<div class="object-loot-editor">
        ${field('Gold pieces', `<input type="number" name="coins" min="0" max="100000" value="${object.coins ?? 0}">`)}
        <ul class="object-loot-list">${(object.items ?? []).map((id, i) => `<li><span>${escape(names.get(id) ?? id)}</span>${action('Remove', 'object-remove-loot', { value: i, icon: 'x' })}</li>`).join('')}</ul>
        ${catalogField('Add equipment', 'addItem', items, { blank: 'Choose item', category: equipmentCategory })}
        ${action('Add to container', 'object-add-loot', { icon: 'plus' })}
      </div>` : ''}
      <p class="empty">Ordinary settings save automatically.</p>
      ${durabilityControls || movementControls ? '<button type="submit" class="button compact">Save object rules</button>' : ''}
      ${feedback()}
    </form>
    ${environmentalAttackEditor(object, ui)}
    ${ropeAnchorEditor(object, map, ui)}
    ${rotaryEditor(object, ui)}
  </div>`;
}

export function renderNearbyObjects(objects, actor, selected, ui, map) {
  const { action, escape, panelHeader } = ui;
  const around = (objects ?? []).filter(object => (propType(object.type)?.interaction || object.canActivate || object.canPlace || object.movable || object.destroyed || object.attackable || object.durability || object.mechanism || object.mechanismSteps) && !object.hidden && propDistance(actor, object, map) <= 20)
    .sort((a, b) => propDistance(actor, a, map) - propDistance(actor, b, map)).slice(0, 14);
  return `<div class="detail-content">
    ${panelHeader('Nearby objects', 'compass')}
    ${action('Search nearby', 'object-survey', { icon: 'eye' })}
    <div class="placed-prop-grid player-objects">
      ${around.map(object => `<button class="button ghost compact${selected === object.id ? ' active' : ''}" type="button" data-action="object-select" data-value="${escape(object.id)}">${picture(object.type)}<span>${escape(object.name)}</span><small>${propDistance(actor, object, map)} ft</small></button>`).join('') || '<p class="empty">Explore the map to find objects you can interact with.</p>'}
    </div>
  </div>`;
}

export function renderPropFocus(object, actor, ui, map, combat) {
  const { escape, action, lookupName } = ui;
  const definition = propType(object.type);
  if (!definition) return '';
  const distance = propDistance(actor, object, map);
  const usable = !object.destroyed && distance <= 5 && actor.hp > 0;
  const [verb, command] = objectUseLabel(object, actor);
  const status = statusLabel(object);
  const loot = definition.interaction === 'loot' && (object.open || object.destroyed) && distance <= 5 && actor.hp > 0;
  const available = !combat || combat.activeId === actor.id && !combat.reaction;
  const canAct = available && (!combat || combat.action);
  const attackable = !object.destroyed && (object.attackable || object.durability || object.mechanism || object.mechanismSteps);
  const rotary = object.mechanism ?? (object.mechanismSteps ? { steps: object.mechanismSteps, position: object.mechanismPosition } : null);
  const rope = object.canTraverseRope || object.ropeLink;
  const moveable = usable && object.movable === true && !map.travel && !actor.seatedAt;
  const portable = itemLight(lightItemForProp(object.type));
  const hooded = object.light?.hooded ?? object.hooded;
  const fuel = object.light ? remainingLightMs(object.light) : object.lit ? portable?.durationMs ?? 0 : 0;
  const deadline = object.light?.lit ? object.light.startedAt + object.light.fuelMs : '';
  return `<div class="object-focus-heading">
    ${picture(object.type)}<div><strong>${escape(object.name)}</strong><small>${[status, rotary && `Position ${rotary.position + 1} of ${rotary.steps}`, `${distance} ft`].filter(Boolean).join(' · ')}${portable ? ` · <span data-fuel-until="${deadline}">${fuelTimeLabel(fuel)}</span>` : ''}</small></div>
    <button type="button" class="icon-button" data-action="object-clear" title="Close panel" aria-label="Close panel">${ui.icon('x')}</button>
  </div>
  <div class="object-focus-actions">
    ${rope && usable && !map.travel?.startedAt ? distance > 0
      ? action('Stand at anchor', 'rope-stand', { disabled: !available, icon: 'arrow' })
      : action('Traverse rope', 'rope-traverse', { disabled: !available, icon: 'route', variant: 'primary' }) : ''}
    ${rope && usable && distance === 0 && ui.director ? action('Traverse without check', 'rope-traverse', { value: 'override', disabled: !available }) : ''}
    ${rotary && usable ? action('Turn left', 'mechanism-turn', { value: 'left', disabled: !available, icon: 'rotate-left' })
      + action('Turn right', 'mechanism-turn', { value: 'right', disabled: !available, icon: 'rotate-right' }) : ''}
    ${distance > 5 ? action('Approach', 'object-approach', { icon: 'arrow', variant: 'primary' }) : ''}
    ${usable && (object.canPlace||object.placementPuzzle&&!object.placementPuzzle.completed) ? `<label class="field"><span>Choose item to place</span><select id="puzzle-item">${[...new Set(actor.inventory??[])].map(id=>`<option value="${escape(id)}">${escape(lookupName('items',id))}</option>`).join('')}</select></label>${action('Place item','object-use',{value:'place-item'})}` : ''}
    ${usable && command==='combination' ? '<label class="field"><span>Combination</span><input id="lock-combination" type="password" maxlength="64" autocomplete="off"></label>' : ''}
    ${usable && verb ? action(verb, 'object-use', { value: command, variant: 'primary' }) : ''}
    ${attackable ? action('Attack object', 'object-attack', { value: 'attack', icon: 'swords',
      disabled: !available || Boolean(combat && !combat.action && !combat.attacksRemaining) }) : ''}
    ${attackable && usable && (object.canBreak || object.durability?.breakDc != null)
      ? action('Break with Strength', 'object-attack', { value: 'break', disabled: !canAct }) : ''}
    ${moveable ? action('Push', 'object-shift', { value: 'push', icon: 'arrow', disabled: !canAct }) + action('Drag', 'object-shift', { value: 'drag', disabled: !canAct }) : ''}
    ${usable && object.locked && (object.lockMode||object.specialLock) && (object.canPickLock||object.specialLock?.pickAllowed) ? action('Try lock','object-use',{value:'unlock'}) : ''}
    ${usable && verb ? '<kbd>E</kbd>' : ''}
    ${usable && definition.sleepSurface && actor.seatedAt !== object.id ? action('Sit', 'object-use', { value: 'use' }) : ''}
    ${usable && command === 'lie-down' && actor.seatedAt === object.id ? action('Stand up', 'object-use', { value: 'stand' }) : ''}
    ${usable && portable ? action('Pick up', 'object-use', { value: 'take-light', icon: 'bag', disabled: actor.light?.lit }) : ''}
    ${usable && portable?.hood ? action(hooded ? 'Raise hood' : 'Lower hood', 'object-use', { value: hooded ? 'unhood' : 'hood' }) : ''}
    ${usable && portable?.cone ? action('Turn lantern', 'object-use', { value: 'rotate-light' }) : ''}
    ${usable && portable?.oil && actor.inventory?.includes('oil') ? action('Refuel', 'object-use', { value: 'refuel' }) : ''}
    ${usable && portable?.oil && fuel > 0 ? action('Mark oil used', 'object-use', { value: 'oil-used' }) : ''}
    ${usable && command === 'use' && definition.interaction === 'trap' ? action('Disarm', 'object-use', { value: 'disarm' }) : ''}
    ${loot && ((object.items?.length ?? 0) || object.coins) ? action('Take all', 'object-use', { value: 'take-all', icon: 'bag' }) : ''}
  </div>
  ${loot ? `<ul class="object-loot-list">
    ${object.coins ? `<li><span>${object.coins} gp</span>${action('Take', 'object-use', { value: 'take-coins' })}</li>` : ''}
    ${(object.items ?? []).map(id => `<li><span>${escape(lookupName('items', id))}</span>${action('Take', 'object-take-one', { value: id })}</li>`).join('')}
    ${!(object.items?.length || object.coins) ? '<li class="empty">Empty</li>' : ''}
  </ul>` : ''}`;
}
