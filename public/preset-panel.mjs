import { MAX_GROUP_MEMBERS, MAX_PIECE_SIZE, presetSize, rotatePresetCreature, selectionBounds } from './preset-geometry.mjs';
import { confirmAction } from './action-confirmation.mjs';
import { catalogField, creatureCategory } from './catalog-picker.mjs';
import { gridWidth, spacesOverlap, spaceTiles } from './creature-size.mjs';

const tools = new Set(['preset-capture', 'preset-stamp', 'preset-spawn']);

export function createPresetPanel({ getView, getMap, getCreatureSize, render, run, activate, notice }) {
  let mapScope;
  let selection = [];
  let placement = null;
  let group = [];
  let memberKey = 0;

  function syncMap() {
    const map = getMap();
    if (mapScope === map?.id) {
      if (map && selection.some(({ x, y }) => x >= map.width || y >= map.height)) selection = [];
      return;
    }
    mapScope = map?.id;
    selection = [];
    placement = null;
  }

  function reset() {
    mapScope = undefined;
    selection = [];
    placement = null;
    group = [];
    memberKey = 0;
  }

  function lists() {
    const view = getView();
    return { templates: view?.dungeonPieces ?? [], groups: view?.enemyGroups ?? [] };
  }

  function selectedPreset() {
    const { templates, groups } = lists();
    return (placement?.kind === 'piece' ? templates : groups).find(preset => preset.id === placement?.id);
  }

  function snapshot() {
    syncMap();
    return [selection, placement, group, lists()];
  }

  function help(tool) {
    if (!tools.has(tool)) return;
    if (tool === 'preset-capture') return selection.length === 1 ? 'Click the opposite corner of the template.' : 'Click the first corner of the template.';
    const preset = selectedPreset();
    if (!preset) return tool === 'preset-stamp' ? 'Choose a saved template to place.' : 'Choose a saved enemy group to place.';
    return `Click the top-left tile to place ${preset.name}.`;
  }

  function editor(tool) {
    if (tool === 'preset-capture' || (tool === 'select' && selection.length === 2 && !placement)) {
      if (!selection.length) return null;
      const { x, y, width, height } = selectionBounds(...selection);
      return { selection: Array.from({ length: width * height }, (_, index) => ({ x: x + index % width, y: y + Math.floor(index / width) })) };
    }
    if (tool !== 'preset-stamp' && tool !== 'preset-spawn') return null;
    const preset = selectedPreset();
    if (!preset) return null;
    const { width, height } = presetSize(preset.width, preset.height, placement.rotation);
    const shape = preset.members?.flatMap(member => spaceTiles({ ...member,
      ...rotatePresetCreature(member, preset.width, preset.height, placement.rotation) }))
      ?? Array.from({ length: width * height }, (_, index) => ({ x: index % width, y: Math.floor(index / width) }));
    return { shape, width, height };
  }

  function renderPanel(ui, monsters, tool, mode) {
    syncMap();
    const { escape, action, field, feedback, panelHeader } = ui;
    const { templates, groups } = lists();
    const map = getMap();
    const selected = (!tool || ['preset-stamp', 'preset-spawn'].includes(tool)) && selectedPreset();
    const numberField = (label, name, value, max, min = 0) =>
      field(label, `<input name="${name}" type="number" min="${min}" max="${max}" required value="${escape(value ?? '')}">`);
    const saved = (items, label, begin, remove, empty) => items.length
      ? `<div class="actor-list">${items.map(preset => `<div class="sheet-item">
          <div><strong>${escape(preset.name)}</strong><small>${escape(label(preset))}</small></div>
          <div class="button-row">${action('Place', begin, { value: preset.id })}${action('Remove', remove, { value: preset.id })}</div>
        </div>`).join('')}</div>`
      : `<p class="empty">${empty}</p>`;
    const groupRows = group.map(member => {
      const monster = monsters.find(entry => entry.id === member.monsterId);
      const key = member.key;
      return `<fieldset class="form-stack preset-member">
        <legend>${escape(monster?.name ?? member.monsterId)}</legend>
        <div class="form-grid">
          ${numberField('Column offset', `x-${key}`, member.x, 12, -12)}
          ${numberField('Row offset', `y-${key}`, member.y, 12, -12)}
        </div>
        ${field('Name', `<input name="name-${key}" maxlength="48" value="${escape(member.name ?? '')}" placeholder="Optional">`)}
        <div class="button-row">
          <label class="field check-field"><input type="checkbox" name="hidden-${key}" ${member.hidden ? 'checked' : ''}> Hidden</label>
          ${action('Remove', 'preset-remove-member', { value: key })}
        </div>
      </fieldset>`;
    }).join('');
    if (!map) return '';
    return `<div class="detail-content">
      ${panelHeader(mode === 'groups' ? 'Enemy groups' : 'Templates', 'book')}
      ${selected ? `<div class="sheet-item" role="status"><div><strong>${escape(selected.name)}</strong>
        <small>Click the top-left tile to place · ${placement.rotation * 90}°</small></div>
        <div class="button-row">${action('Rotate', 'preset-rotate')}${action('Cancel', 'preset-cancel')}</div>
      </div>` : ''}
      ${mode !== 'groups' ? `<section class="sheet-section">
        <details>
          <summary>Save an area</summary>
          <form data-form="preset-save-piece" class="form-stack">
            ${field('Template name', '<input name="name" maxlength="60" required>')}
            <div class="button-row">${action('Pick corners on map', 'preset-capture', { icon: 'target' })}</div>
            <div class="form-grid">
              ${numberField('First column', 'x1', selection[0]?.x, map.width - 1)}
              ${numberField('First row', 'y1', selection[0]?.y, map.height - 1)}
              ${numberField('Opposite column', 'x2', selection[1]?.x, map.width - 1)}
              ${numberField('Opposite row', 'y2', selection[1]?.y, map.height - 1)}
            </div>
            <button class="button compact" type="submit">Save template</button>
            ${feedback()}
          </form>
        </details>
        ${saved(templates, preset => `${preset.width} × ${preset.height} tiles · ${preset.objectCount} objects`, 'preset-begin-piece', 'preset-delete-piece', 'No templates saved.')}
      </section>` : ''}
      ${mode !== 'templates' ? `<section class="sheet-section">
        <details>
          <summary>Build a group</summary>
          <form data-form="preset-save-group" class="form-stack">
            ${field('Group name', '<input name="name" maxlength="60" required placeholder="Five Bandits">')}
            <div class="form-grid">
              ${catalogField('Creature', 'addMonster', monsters, { value: 'bandit', category: creatureCategory })}
              ${numberField('How many', 'addCount', 1, MAX_GROUP_MEMBERS, 1)}
            </div>
            <div class="button-row">${action('Add to group', 'preset-add-members', { icon: 'plus', disabled: !monsters.length || group.length >= MAX_GROUP_MEMBERS })}</div>
            ${group.length ? `<p class="empty">${group.length} creature${group.length === 1 ? '' : 's'} · Adjust offsets to shape the formation.</p>${groupRows}` : ''}
            <button class="button compact" type="submit" ${group.length ? '' : 'disabled'}>Save enemy group</button>
            ${feedback()}
          </form>
        </details>
        ${saved(groups, preset => `${preset.members.length} creatures · ${preset.width} × ${preset.height} tiles`, 'preset-begin-group', 'preset-delete-group', 'No enemy groups saved.')}
      </section>` : ''}
    </div>`;
  }

  function clearDirty(formName, names) {
    const form = document.querySelector(`form[data-form="${formName}"]`);
    for (const input of form?.querySelectorAll('[data-dirty]') ?? []) {
      if (!names || names.includes(input.name)) input.removeAttribute('data-dirty');
    }
  }

  function readMembers(fields) {
    return group.map(member => ({
      ...member,
      x: Number(fields.get(`x-${member.key}`) || member.x),
      y: Number(fields.get(`y-${member.key}`) || member.y),
      name: fields.get(`name-${member.key}`) ?? member.name,
      hidden: fields.has(`hidden-${member.key}`),
    }));
  }

  function addMembers(fields) {
    const monsterId = fields.get('addMonster');
    const count = Number(fields.get('addCount'));
    if (!monsterId || !Number.isInteger(count) || count < 1 || count + group.length > MAX_GROUP_MEMBERS) {
      notice(`Choose a creature and add up to ${MAX_GROUP_MEMBERS - group.length} more to this group.`, true);
      return;
    }
    const size = getCreatureSize(monsterId);
    const columns = [ { size }, ...group ].some(member => gridWidth(member) > 1) ? 13 : 4;
    const next = [];
    for (let index = 0; index < columns * 13 && next.length < count; index++) {
      const point = { x: index % columns, y: Math.floor(index / columns), size };
      if (![...group, ...next].some(member => spacesOverlap(member, point))) next.push(point);
    }
    if (next.length < count) return notice('Adjust the formation offsets to make room for these creatures.', true);
    group = [...group, ...next.map(point => ({ ...point, key: ++memberKey, monsterId, hidden: false, name: '' }))];
    render();
  }

  async function handleAction(command, value, button) {
    syncMap();
    if (command === 'preset-capture') {
      clearDirty('preset-save-piece', ['x1', 'y1', 'x2', 'y2']);
      selection = [];
      placement = null;
      activate('preset-capture');
    }
    if (command === 'preset-begin-piece' || command === 'preset-begin-group') {
      const kind = command === 'preset-begin-piece' ? 'piece' : 'group';
      placement = { kind, id: value, rotation: 0 };
      activate(kind === 'piece' ? 'preset-stamp' : 'preset-spawn');
    }
    if (command === 'preset-rotate' && placement) {
      placement.rotation = (placement.rotation + 1) % 4;
      render();
    }
    if (command === 'preset-cancel') {
      placement = null;
      activate('select');
    }
    if (command === 'preset-add-members' || command === 'preset-remove-member') {
      const form = button.closest('form');
      if (!form) return;
      const fields = new FormData(form);
      group = readMembers(fields);
      if (command === 'preset-add-members') addMembers(fields);
      else {
        group = group.filter(member => member.key !== Number(value));
        render();
      }
    }
    if (command === 'preset-delete-piece' || command === 'preset-delete-group') {
      const template = command === 'preset-delete-piece';
      const kind = template ? 'template' : 'enemy group';
      if (!await confirmAction(`Remove this ${kind} from the library?`, `Remove ${kind}`)) return;
      const type = template ? 'deleteDungeonPiece' : 'deleteEnemyGroup';
      if (await run(type, { presetId: value }) && placement?.id === value) {
        placement = null;
        activate('select');
      }
    }
  }

  async function submit(form, fields) {
    if (form.dataset.form === 'preset-save-piece') {
      const payload = { mapId: getMap()?.id, name: fields.get('name') };
      for (const name of ['x1', 'y1', 'x2', 'y2']) payload[name] = Number(fields.get(name));
      if (await run('saveDungeonPiece', payload, form)) {
        clearDirty('preset-save-piece');
        selection = [];
        render();
      }
    }
    if (form.dataset.form === 'preset-save-group') {
      group = readMembers(fields);
      const members = group.map(({ key, ...member }) => member);
      if (await run('saveEnemyGroup', { name: fields.get('name'), members }, form)) {
        clearDirty('preset-save-group');
        group = [];
        render();
      }
    }
  }

  async function pickTile(tool, x, y) {
    syncMap();
    if (tool === 'preset-capture') {
      const corner = { x, y };
      if (selection.length) {
        const { width, height } = selectionBounds(selection[0], corner);
        if (Math.max(width, height) > MAX_PIECE_SIZE) {
          notice(`Choose an area no larger than ${MAX_PIECE_SIZE} by ${MAX_PIECE_SIZE} tiles.`, true);
          return;
        }
      }
      selection.push(corner);
      if (selection.length === 2) activate('select');
      else render();
      return;
    }
    if (!placement || !selectedPreset()) return;
    const type = tool === 'preset-stamp' ? 'stampDungeonPiece' : 'spawnEnemyGroup';
    await run(type, { mapId: getMap()?.id, presetId: placement.id, rotation: placement.rotation, x, y });
  }

  return { render: renderPanel, snapshot, action: handleAction, submit, pickTile, help, editor, reset, ownsTool: tool => tools.has(tool) };
}
