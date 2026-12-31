import { helpIcon } from './context-help.mjs';
import { BUILDING_CATALOG, BUILDING_CATEGORIES, buildingType, planBuilding } from './building-catalog.mjs';
import { storeyLabel, storeyOf, storeysOf } from './storeys.mjs';

const mapLayouts = {
  'Blank maps': [['grass', 'Open grass'], ['stone', 'Stone floor'], ['sand', 'Sand'], ['wood', 'Wood floor']],
  'Templates': [['tavern', 'Furnished tavern'], ['crypt', 'Furnished crypt'], ['dungeon', 'Furnished dungeon'], ['forest-camp', 'Forest camp'], ['market', 'Market square']],
};

export function renderEditorMapPicker(maps, map, ui) {
  const { field, option, escape } = ui;
  const options = maps.filter(entry => storeyOf(entry).level === 0).map(entry => {
    const name = entry.name + (entry.travel ? ' · Journey' : '');
    const floors = storeysOf(maps, entry);
    return floors.length > 1 ? `<optgroup label="${escape(name)}">${floors.map(floor =>
      option(floor.id, `${storeyLabel(storeyOf(floor).level)} · ${floor.name}`, map?.id)).join('')}</optgroup>`
      : option(entry.id, name, map?.id);
  });
  return `<div class="editor-map-picker">${field('Map to edit', `<select id="editor-map">${options.join('')}</select>`)}</div>`;
}

export function renderMapHistory(history, { action }) {
  const { undo, redo } = history ?? {};
  return `<div class="button-row editor-history" role="group" aria-label="Map edit history">
    ${action(undo ? `Undo ${undo.label}` : 'Undo', 'undo-map-edit', { value: undo?.id, disabled: !undo })}
    ${action(redo ? `Redo ${redo.label}` : 'Redo', 'redo-map-edit', { value: redo?.id, disabled: !redo })}
  </div>`;
}

export function renderMapTools({ map, maps, encounter }, { action, escape, feedback, field, option, panelHeader }) {
  const linkedFloors = map && storeysOf(maps, map).length > 1;
  const otherFloors = linkedFloors && storeyOf(map).level === 0;
  const deleteBlocked = maps.length < 2 || otherFloors || encounter || map?.travel?.startedAt != null;
  const reason = otherFloors ? 'Delete this map’s other floors first.' : maps.length < 2 ? 'Keep at least one map in the campaign.'
    : encounter ? 'End the encounter before deleting this map.' : map?.travel?.startedAt != null ? 'Pause the journey before deleting this map.' : '';
  return `<div class="detail-content">
    ${panelHeader('Map settings', 'map')}
    <details open><summary>Create map</summary><form data-form="create-map" class="form-stack">
      ${field('Map name', '<input name="name" maxlength="64" required>')}
      <div class="form-grid">${field('Width (tiles)', '<input name="width" type="number" min="6" max="48" value="20" required>')}${field('Height (tiles)', '<input name="height" type="number" min="6" max="48" value="16" required>')}</div>
      ${field('Layout', `<select name="theme">${Object.entries(mapLayouts).map(([group, options]) => `<optgroup label="${group}">${options.map(([key, name]) => option(key, name)).join('')}</optgroup>`).join('')}</select>`)}
      <button class="button compact" type="submit">Create map</button>${feedback()}
    </form></details>
    ${map ? `<details><summary>Rename this map</summary><form data-form="rename-map" data-map-id="${escape(map.id)}" class="form-stack">
      ${field('Map name', `<input name="name" maxlength="64" value="${escape(map.name)}" required>`)}
      ${feedback()}
    </form></details>
    <details><summary>Resize this map</summary>${map.travel?.startedAt != null ? '<p class="empty">Pause the journey to resize this map.</p>' : `
      <form data-form="resize-map" data-map-id="${escape(map.id)}" class="form-stack">
        ${helpIcon('map dimensions', linkedFloors ? 'Resize the right and bottom edges. All linked floors resize together.' : 'Resize the right and bottom edges.')}
        <div class="form-grid">
          ${field('Width (tiles)', `<input name="width" type="number" min="6" max="48" value="${map.width}" required>`)}
          ${field('Height (tiles)', `<input name="height" type="number" min="6" max="48" value="${map.height}" required>`)}
        </div>
        ${field(linkedFloors ? 'Fill new ground-floor tiles' : 'Fill new tiles', `<select name="fill">${mapLayouts['Blank maps'].map(([key, name]) => option(key, name)).join('')}</select>`)}
        <p class="empty" data-crop-preview role="status" hidden></p>
        <button class="button ghost compact" type="submit">Resize map</button>
        <div class="map-crop-confirm form-stack" data-crop-confirm hidden>
          <p>Remove the highlighted tiles? Any affected linked floors will be cropped too.</p>
          <div class="button-row">
            <button class="button danger compact" type="submit" value="confirm-crop">Confirm crop</button>
            <button class="button ghost compact" type="button" data-action="cancel-map-crop">Cancel</button>
          </div>
        </div>
        ${feedback()}
      </form>`}</details>
    <details><summary>Duplicate This Map</summary>${map.travel ? '<p class="empty">Create a separate route to copy a travel map.</p>' : `
      <form data-form="duplicate-map" data-map-id="${escape(map.id)}" class="form-stack">
        ${field('New map name', `<input name="name" maxlength="64" value="${escape(map.name.slice(0, 57) + ' — Copy')}" required>`)}
        <button class="button ghost compact" type="submit">Duplicate map</button>${feedback()}
      </form>`}</details>
    <details><summary>Delete this map</summary><div class="form-stack">
      <p class="empty">${reason || 'Creatures on this map are removed. Player characters and journal entries are kept.'}</p>
      ${action('Delete map', 'delete-map', { variant: 'danger', disabled: Boolean(deleteBlocked) })}
    </div></details>` : ''}
  </div>`;
}

export function mapResizeProposal(form, maps, map) {
  if (!map || !form?.closest('details')?.open || form.dataset.mapId !== map.id) return null;
  const { width, height, fill } = form.elements;
  if (!width.validity.valid || !height.validity.valid) return null;
  const nextWidth = width.valueAsNumber, nextHeight = height.valueAsNumber;
  const floors = storeysOf(maps, map).filter(floor => nextWidth < floor.width || nextHeight < floor.height)
    .map(({ id, width, height }) => ({ id, width, height }));
  const removed = floors.reduce((total, floor) => total + floor.width * floor.height
    - Math.min(nextWidth, floor.width) * Math.min(nextHeight, floor.height), 0);
  return { mapId: map.id, width: nextWidth, height: nextHeight, fill: fill.value, floors, removed };
}

export function renderBuildings({ map, category, buildingId, rotation, tool }, ui) {
  const { action, escape, field, option, panelHeader } = ui;
  const selected = buildingType(buildingId);
  const moving = map?.travel?.startedAt != null;
  const needsStationary = selected?.storeys > 1 && map?.travel;
  const cards = BUILDING_CATALOG.filter(building => building.category === category);
  return `<div class="detail-content">
    ${panelHeader('Building library', 'roof')}
    ${field('Building type', `<select id="building-category">${BUILDING_CATEGORIES.map(name => option(name, name, category)).join('')}</select>`)}
    <div class="building-library" aria-label="Building templates">${cards.map(building => `<button type="button" class="building-card${building.id === buildingId ? ' active' : ''}" data-action="select-building" data-value="${escape(building.id)}" aria-pressed="${building.id === buildingId}">
      <strong>${escape(building.name)}</strong><span>${building.width} × ${building.height} tiles · ${building.storeys} ${building.storeys === 1 ? 'storey' : 'storeys'}</span>
    </button>`).join('')}</div>
    ${selected ? `<section class="sheet-section">
      <h3>${escape(selected.name)} ${helpIcon(selected.name, selected.description)}</h3>
      ${moving ? '<p class="empty">Pause the journey to place a building.</p>' : needsStationary ? '<p class="empty">This building needs a stationary map for its upper floors.</p>'
        : `<div class="button-row">${action(tool === 'building' ? 'Cancel placement' : 'Place building', 'map-tool', { value: 'building', variant: 'primary' })}${action(`Rotate · ${rotation * 90}°`, 'rotate-building')}</div>
        ${tool === 'building' ? '<p class="empty">Hover to preview the footprint. Click its top-left tile to place.</p>' : ''}`}
    </section>` : ''}
  </div>`;
}

export function buildingFootprint(id, rotation) {
  const plan = planBuilding(id, { x: 0, y: 0 }, rotation);
  return plan && { shape: plan.levels[0].tiles, width: plan.width, height: plan.height };
}

export function renderFloors({ maps, map, targetId, tool }, { action, escape, feedback, field, option, panelHeader }) {
  if (!map) return '';
  if (map.travel) return `<div class="detail-content">${panelHeader('Building floors', 'roof')}<p class="empty">Floors are available on stationary maps.</p></div>`;
  const floors = storeysOf(maps, map);
  const level = storeyOf(map).level;
  const adjacent = floors.filter(floor => Math.abs(storeyOf(floor).level - level) === 1);
  const available = [1, -1].filter(offset => !floors.some(floor => storeyOf(floor).level === level + offset));
  return `<div class="detail-content">
    ${panelHeader('Building floors', 'roof')}
    <div class="actor-list">${floors.map(floor => `<button class="building-card${floor.id === map.id ? ' active' : ''}" type="button" data-action="select-floor" data-value="${escape(floor.id)}" aria-current="${floor.id === map.id}">
      <strong>${escape(storeyLabel(storeyOf(floor).level))}</strong><span>${escape(floor.name)}</span>
    </button>`).join('')}</div>
    ${available.length ? `<form data-form="add-storey" data-map-id="${escape(map.id)}" class="form-stack sheet-section">
      ${field('New floor', `<select name="direction">${available.map(offset => option(offset, `${storeyLabel(level + offset)} · ${offset > 0 ? 'above' : 'below'}`)).join('')}</select>`)}
      ${field('Floor name (optional)', '<input name="name" maxlength="64">')}
      <button type="submit" class="button compact" ${maps.length >= 24 ? 'disabled' : ''}>Add floor</button>
      ${feedback()}
      ${helpIcon('adding a floor', 'Paint walkable terrain on the new floor, then connect it with stairs.')}
    </form>` : ''}
    ${adjacent.length ? `<section class="sheet-section">
      <h3>Connect floors</h3>
      ${field('Stair destination', `<select id="storey-target">${option('', 'Choose a floor', targetId ?? '')}${adjacent.map(floor => option(floor.id, `${storeyLabel(storeyOf(floor).level)} · ${floor.name}`, targetId)).join('')}</select>`)}
      ${action(tool === 'storey-stairs' ? 'Cancel placement' : 'Place linked stairs', 'map-tool', { value: 'storey-stairs', disabled: !targetId })}
      <p class="empty">Click a tile with a walkable surface on both floors to place a stairway at the same spot on each.</p>
    </section>` : ''}
  </div>`;
}
