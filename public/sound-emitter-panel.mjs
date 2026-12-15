import { EMITTER_BY_ID, EMITTER_SOUNDS } from './soundscape.mjs';
import { MAX_EMITTER_RANGE_FT, MIN_EMITTER_RANGE_FT, SOUND_RANGE_FT } from './spatial-audio.mjs';

const tileLabel = ({ x, y }) => `Column ${x + 1}, row ${y + 1}`;

export function createSoundEmitterPanel(root, { escape, act }) {
  root.innerHTML = `
    <summary>Object and tile emitters</summary>
    <ul class="sound-layers" data-emitter-list></ul>
    <button type="button" class="button ghost compact" data-emitter-command="add">Add emitter</button>
    <form class="emitter-editor" hidden></form>`;
  const list = root.querySelector('[data-emitter-list]');
  const add = root.querySelector('[data-emitter-command="add"]');
  const form = root.querySelector('form');
  let map;
  let editingId;
  let snapshot;

  function closeEditor() {
    editingId = undefined;
    form.hidden = true;
    form.replaceChildren();
  }

  function syncTargetFields() {
    const attached = form.elements.anchor.value === 'prop';
    for (const group of form.querySelectorAll('[data-emitter-anchor]')) {
      const enabled = group.dataset.emitterAnchor === (attached ? 'prop' : 'tile');
      group.hidden = !enabled;
      for (const field of group.querySelectorAll('input, select')) field.disabled = !enabled;
    }
  }

  function populateProps(selected) {
    const props = map.objects ?? [];
    form.elements.prop.innerHTML = `<option value="">Choose a prop</option>${props.map(object =>
      `<option value="${escape(object.id)}">${escape(object.name)} · ${tileLabel(object)}${object.hidden ? ' · Hidden' : ''}</option>`).join('')}`;
    if (selected && !props.some(object => object.id === selected)) {
      form.elements.prop.add(new Option('Unavailable prop', selected));
    }
    form.elements.prop.value = selected ?? '';
  }

  function edit(emitter) {
    editingId = emitter?.id;
    const tile = emitter?.position ?? map.spawn ?? { x: 0, y: 0 };
    form.innerHTML = `
      <label class="field">Sound <select name="sound">${EMITTER_SOUNDS.map(sound =>
        `<option value="${sound.id}">${escape(sound.name)}</option>`).join('')}</select></label>
      <label class="field">Source <select name="anchor"><option value="tile">Map tile</option><option value="prop">Placed prop</option></select></label>
      <div class="emitter-target" data-emitter-anchor="tile">
        <label class="field">Column <input name="x" type="number" min="1" max="${map.width}" value="${tile.x + 1}" required></label>
        <label class="field">Row <input name="y" type="number" min="1" max="${map.height}" value="${tile.y + 1}" required></label>
      </div>
      <label class="field emitter-target" data-emitter-anchor="prop">Prop <select name="prop" required></select></label>
      <label class="field">Volume (%) <input name="volume" type="number" min="0" max="100" value="${emitter?.volume ?? EMITTER_SOUNDS[0].volume}" required></label>
      <label class="field">Range (ft) <input name="range" type="number" min="${MIN_EMITTER_RANGE_FT}" max="${MAX_EMITTER_RANGE_FT}" value="${emitter?.range ?? SOUND_RANGE_FT}" required></label>
      <label class="emitter-target emitter-private"><input type="checkbox" name="dmOnly" ${emitter?.hidden ? 'checked' : ''}> DM only</label>
      <div class="sound-buttons emitter-target">
        <button type="submit" class="button compact">${emitter ? 'Save changes' : 'Save emitter'}</button>
        <button type="button" class="button ghost compact" data-emitter-command="cancel">Cancel</button>
      </div>`;
    if (emitter) form.elements.sound.value = emitter.soundId;
    form.elements.anchor.value = emitter?.target.objectId ? 'prop' : 'tile';
    populateProps(emitter?.target.objectId);
    syncTargetFields();
    form.hidden = false;
    form.elements.sound.focus();
  }

  function renderRows(emitters) {
    list.innerHTML = emitters.length ? emitters.map(emitter => {
      const { id, target, name, propName, unavailable, hidden, propHidden, volume, range, startedAt } = emitter;
      const position = target.objectId ? propName ?? 'Unavailable prop' : tileLabel(target);
      const status = unavailable ?? (startedAt != null ? 'Playing' : 'Stopped');
      const button = (command, label, disabled = false) => `<button type="button" class="button ghost compact" data-emitter-command="${command}"
        data-emitter-id="${escape(id)}" ${disabled ? 'disabled' : ''} aria-label="${label} ${escape(name)} at ${escape(position)}">${label}</button>`;
      return `<li class="emitter-row">
        <div><strong>${escape(name)}</strong><small>${escape(position)} · ${status} · ${volume}% · ${range} ft${hidden || propHidden ? ' · DM only' : ''}</small></div>
        <div class="sound-buttons">
          ${startedAt != null ? button('stop', 'Stop') : button('start', 'Start', Boolean(unavailable))}
          ${button('edit', 'Edit')}${button('remove', 'Remove')}
        </div>
      </li>`;
    }).join('') : '<li class="empty">No emitters on this map.</li>';
  }

  function update(next) {
    if (next?.id !== map?.id) closeEditor();
    map = next;
    root.hidden = !map;
    if (!map) { snapshot = undefined; return; }
    const emitters = map.soundscape?.emitters ?? [];
    const key = JSON.stringify([map.id, map.width, map.height, emitters,
      map.objects?.map(({ id, name, x, y, hidden }) => [id, name, x, y, hidden])]);
    if (snapshot === key) return;
    snapshot = key;
    renderRows(emitters);
    add.disabled = emitters.length >= 24;
    if (form.hidden) return;
    if (editingId && !emitters.some(emitter => emitter.id === editingId)) return closeEditor();
    populateProps(form.elements.prop.value);
    form.elements.x.max = map.width;
    form.elements.y.max = map.height;
  }

  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-emitter-command]');
    if (!button || button.disabled || !map) return;
    const command = button.dataset.emitterCommand;
    const emitterId = button.dataset.emitterId;
    if (command === 'add') return edit();
    if (command === 'cancel') return closeEditor();
    if (command === 'edit') return edit(map.soundscape.emitters.find(emitter => emitter.id === emitterId));
    button.disabled = true;
    try {
      if (command === 'remove') await act('removeSoundEmitter', { mapId: map.id, emitterId });
      else await act('setSoundEmitterPlaying', { mapId: map.id, emitterId, playing: command === 'start' });
    } finally {
      button.disabled = false;
    }
  });

  form.addEventListener('change', ({ target }) => {
    if (target.name === 'anchor') syncTargetFields();
    if (target.name === 'sound' && !editingId) form.elements.volume.value = EMITTER_BY_ID.get(target.value).volume;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!map) return;
    const fields = form.elements;
    const target = fields.anchor.value === 'prop' ? { objectId: fields.prop.value }
      : { x: fields.x.valueAsNumber - 1, y: fields.y.valueAsNumber - 1 };
    const button = event.submitter;
    if (button) button.disabled = true;
    try {
      const saved = await act('saveSoundEmitter', {
        mapId: map.id, emitterId: editingId, target, soundId: fields.sound.value,
        volume: fields.volume.valueAsNumber, range: fields.range.valueAsNumber, hidden: fields.dmOnly.checked,
      });
      if (saved && button?.isConnected) closeEditor();
    } finally {
      if (button) button.disabled = false;
    }
  });

  return { update };
}
