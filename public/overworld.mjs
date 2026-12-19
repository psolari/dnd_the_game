const kinds = { town: ['Town', '⌂'], forest: ['Forest', '▲'], mountain: ['Mountain', '◆'], dungeon: ['Dungeon', '▣'] };

async function mapArt(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error('Choose a JPEG, PNG or WebP under 12 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1000 / bitmap.width, 600 / bitmap.height);
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    for (const quality of [.8, .55, .35, .2]) {
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= 45000) return url;
      canvas.width = Math.max(1, Math.round(canvas.width * .8));
      canvas.height = Math.max(1, Math.round(canvas.height * .8));
    }
    throw new Error('This image is too detailed. Try a smaller map.');
  } finally { bitmap.close(); }
}

export function createOverworldPanel(dialog, opener, { escape, run, confirmAction }) {
  let view, selected, snapshot, dirty = false;
  const dm = () => view?.role === 'dm' && !view.previewActorId;
  const locations = () => view.overworld.locations;
  const option = (id, label, value) => `<option value="${escape(id)}"${id === value ? ' selected' : ''}>${escape(label)}</option>`;
  const button = (label, command, value = '') => `<button type="button" class="button ghost compact" data-region="${command}" data-value="${escape(value)}">${label}</button>`;
  const field = (label, control) => `<label class="field"><span>${label}</span>${control}</label>`;
  const feedback = '<p class="form-feedback" data-form-feedback role="status"></p>';

  function render() {
    if (!view || !dialog.open || !view.overworld) return;
    const world = view.overworld;
    const items = locations();
    const item = items.find(location => location.id === selected);
    const byId = new Map(items.map(location => [location.id, location]));
    dialog.innerHTML = `
      <header class="dialog-heading"><h2 id="overworld-title">${escape(world.name)}</h2>${button('Close', 'close')}</header>
      <div class="regional-layout">
        <div class="regional-board">
          <svg viewBox="0 0 1000 600" aria-label="Regional map" data-regional-board>
            <defs><pattern id="region-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="#cdb88f" stroke-opacity=".2"/></pattern></defs>
            <rect width="1000" height="600" fill="#343e32"/>
            ${dm() && world.art ? `<image href="${escape(world.art)}" width="1000" height="600" preserveAspectRatio="none"/>` : ''}
            <rect width="1000" height="600" fill="url(#region-grid)"/>
            ${world.roads.map(([a,b]) => {
              const from = byId.get(a), to = byId.get(b);
              return from && to ? `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="#e0bd7e" stroke-width="4" stroke-dasharray="9 6"/>` : '';
            }).join('')}
            ${items.map(location => `<g role="button" tabindex="0" aria-label="${escape(location.name)}" data-region="pick" data-value="${escape(location.id)}" transform="translate(${location.x} ${location.y})">
              <circle r="17" fill="${location.id === selected ? '#e4bd76' : '#242923'}" stroke="#e4bd76" stroke-width="2"/>
              <text text-anchor="middle" dy=".34em" fill="${location.id === selected ? '#25251c' : '#f6e4c4'}" font-size="22">${kinds[location.kind][1]}</text>
              <text x="${location.x > 800 ? -21 : 21}" text-anchor="${location.x > 800 ? 'end' : 'start'}" y="6" class="regional-label">${escape(location.name)}</text>
            </g>`).join('')}
          </svg>
          ${dm() ? '<p class="empty">Click the map to set the selected location’s coordinates, then save.</p>' : ''}
        </div>
        <aside class="regional-sidebar">
          ${dm() ? button('New location', 'new') : ''}
          ${field('Location', `<select data-region-picker>${option('', 'Choose a location', selected)}${items.map(point =>
            option(point.id, point.name + (dm() && !point.shared ? ' · DM only' : ''), selected)).join('')}</select>`)}
          ${dm() ? renderEditor(item, world) : item ? `<h3>${escape(item.name)}</h3><p>${escape(item.description)}</p>
            ${item.linked && view.role === 'player' && view.characterId && !view.characterOutOfPlay
              ? world.requests.some(row => row.locationId === item.id) ? '<p role="status">Visit requested</p>'
                : button('Request visit', 'request', item.id) : ''}<p data-region-status role="status"></p>` : ''}
        </aside>
      </div>`;
  }

  function renderEditor(item, world) {
    return `<form data-regional-form="location" class="form-stack">
      ${field('Name', `<input name="name" required maxlength="60" value="${escape(item?.name)}">`)}
      ${field('Type', `<select name="kind">${Object.entries(kinds).map(([key,[label]]) => option(key,label,item?.kind)).join('')}</select>`)}
      ${field('Location information', `<textarea name="description" maxlength="600">${escape(item?.description)}</textarea>`)}
      <div class="form-grid">${field('X', `<input name="x" type="number" required min="0" max="1000" value="${item?.x ?? 500}">`)}
        ${field('Y', `<input name="y" type="number" required min="0" max="600" value="${item?.y ?? 300}">`)}</div>
      ${field('Playable scene', `<select name="sceneId">${option('', 'Unlinked', item?.sceneId ?? '')}
        ${view.maps.map(map => option(map.id,map.name,item?.sceneId)).join('')}</select>`)}
      <label><input type="checkbox" name="shared"${item?.shared ? ' checked' : ''}> Share location with players</label>
      <div class="button-row"><button type="submit" class="button compact">Save location</button>
        ${item ? button('Remove location', 'remove', item.id) : ''}</div>${feedback}
    </form>
    ${item && locations().length > 1 ? `<details><summary>Roads</summary>
      <form data-regional-form="road" class="form-stack">
        ${field('Other location', `<select name="to">${locations().filter(point => point.id !== selected).map(point =>
          option(point.id, point.name + (world.roads.some(road => road.includes(selected) && road.includes(point.id)) ? ' · connected' : ''))).join('')}</select>`)}
        <button type="submit" class="button compact">Add or remove road</button>${feedback}
      </form></details>` : ''}
    <details><summary>Map settings</summary>
      <form data-regional-form="settings" class="form-stack">
        ${field('Map title', `<input name="name" maxlength="60" required value="${escape(world.name)}">`)}
        ${field('DM map artwork', '<input type="file" name="art" accept="image/png,image/jpeg,image/webp">')}
        ${world.art ? '<label><input type="checkbox" name="removeArt"> Remove artwork</label>' : ''}
        <button type="submit" class="button compact">Save map settings</button>${feedback}
      </form>
    </details>
    ${world.requests.length ? `<h3>Visit requests</h3>${world.requests.map(row =>
      `<div class="regional-request"><span>${escape(row.actorName)} → ${escape(locations().find(value => value.id === row.locationId)?.name)}</span>
        ${button('Approve', 'approve', row.actorId)}${button('Decline', 'decline', row.actorId)}</div>`).join('')}` : ''}
    `;
  }

  async function act(event) {
    const target = event.target.closest('[data-region]');
    if (!target) {
      if (dm() && event.target.closest('[data-regional-board]')) {
        const svg = dialog.querySelector('svg');
        const form = dialog.querySelector('[data-regional-form="location"]');
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
        form.elements.x.value = Math.round(Math.max(0, Math.min(1000, point.x)));
        form.elements.y.value = Math.round(Math.max(0, Math.min(600, point.y)));
        dirty = true;
      }
      return;
    }
    const { region: command, value } = target.dataset;
    if (command === 'close') { dialog.close(); return; }
    if (command === 'new' || command === 'pick') { selected = value; dirty = false; render(); return; }
    if (command === 'request') {
      target.disabled = true;
      const ok = await run('requestOverworldVisit', { locationId: value });
      if (!ok && target.isConnected) target.disabled = false;
      return;
    }
    if (!dm()) return;
    if (command === 'remove' && await confirmAction('Remove this location?', 'Remove', 'Its roads and pending visit requests will also be removed.')) {
      if (await run('editOverworld', { operation: 'remove', id: value })) { selected = ''; dirty = false; render(); }
    }
    if (command === 'approve' || command === 'decline') {
      const row = view.overworld.requests.find(entry => entry.actorId === value);
      if (row) await run('resolveOverworldVisit', { requestId: row.id, approve: command === 'approve' });
    }
  }

  dialog.addEventListener('click', act);
  dialog.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('g[data-region]')) {
      event.preventDefault(); act(event);
    }
  });
  dialog.addEventListener('input', event => { if (event.target.closest('form')) dirty = true; });
  dialog.addEventListener('change', event => {
    if (!event.target.matches('[data-region-picker]')) return;
    selected = event.target.value; dirty = false; render();
  });
  dialog.addEventListener('submit', async event => {
    event.preventDefault();
    if (!dm()) return;
    const form = event.target;
    const fields = new FormData(form);
    const get = key => fields.get(key);
    const operation = form.dataset.regionalForm;
    const payload = { operation };
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      if (operation === 'location') Object.assign(payload, { id: selected || null, name: get('name'), kind: get('kind'),
        description: get('description'), x: Number(get('x')), y: Number(get('y')), sceneId: get('sceneId') || null, shared: fields.has('shared') });
      if (operation === 'road') Object.assign(payload, { from: selected, to: get('to') });
      if (operation === 'settings') {
        payload.name = get('name');
        if (fields.has('removeArt')) payload.art = null;
        else if (get('art')?.size) payload.art = await mapArt(get('art'));
      }
      const previous = new Set(locations().map(item => item.id));
      if (await run('editOverworld', payload, form)) {
        if (operation === 'location' && !payload.id) selected = locations().find(item => !previous.has(item.id))?.id ?? '';
        dirty = false;
        render();
      }
    } catch (error) { form.querySelector('[data-form-feedback]').textContent = error.message; }
    finally { submit.disabled = false; }
  });
  opener.addEventListener('click', () => {
    selected = dm() ? '' : view.overworld.locations[0]?.id;
    dirty = false;
    dialog.showModal();
    render();
  });
  return {
    update(next) {
      const permissionChanged = view?.role !== next?.role || view?.previewActorId !== next?.previewActorId || view?.characterId !== next?.characterId;
      view = next;
      opener.hidden = !next?.overworld;
      if (permissionChanged && dialog.open) { dialog.close(); dialog.replaceChildren(); dirty = false; }
      const key = JSON.stringify([next?.overworld, dm() && next?.maps.map(({id,name}) => [id,name])]);
      if (snapshot !== key && !dirty) render();
      snapshot = key;
    },
  };
}
