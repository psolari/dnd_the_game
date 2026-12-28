import { helpIcon } from './context-help.mjs';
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

export function createOverworldPanel(dialog, opener, { escape, run, confirmAction, openJournalEntry, reviewMap }) {
  let view, selected, selectedMarker, snapshot, dirty = false;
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
            ${(world.markers ?? []).map(mark => `<g role="button" tabindex="0" aria-label="${escape(mark.name)}" data-region="pick-marker" data-value="${escape(mark.id)}" transform="translate(${mark.x} ${mark.y})">
              <path d="M0,-12 11,0 0,12 -11,0Z" fill="${selectedMarker === mark.id ? '#f7df8d' : '#b3cf9c'}" stroke="#18291f" stroke-width="2"/>
              <text class="regional-label" x="${mark.x > 800 ? -15 : 15}" text-anchor="${mark.x > 800 ? 'end' : 'start'}" y="5">${escape(mark.name)}</text></g>`).join('')}
            ${items.map(location => `<g role="button" tabindex="0" aria-label="${escape(location.name)}" data-region="pick" data-value="${escape(location.id)}" transform="translate(${location.x} ${location.y})">
              <circle r="17" fill="${location.id === selected ? '#e4bd76' : '#242923'}" stroke="#e4bd76" stroke-width="2"/>
              <text text-anchor="middle" dy=".34em" fill="${location.id === selected ? '#25251c' : '#f6e4c4'}" font-size="22">${kinds[location.kind][1]}</text>
              <text x="${location.x > 800 ? -21 : 21}" text-anchor="${location.x > 800 ? 'end' : 'start'}" y="6" class="regional-label">${escape(location.name)}</text>
            </g>`).join('')}
          </svg>
          ${dm() ? helpIcon('location coordinates', 'Click the map to set the selected location’s coordinates, then save.') : ''}
        </div>
        <aside class="regional-sidebar">
          ${dm() ? button('New location', 'new') : ''}
          ${field('Location', `<select data-region-picker>${option('', 'Choose a location', selected)}${items.map(point =>
            option(point.id, point.name + (dm() && !point.shared ? ' · DM only' : ''), selected)).join('')}</select>`)}
          ${dm() ? renderEditor(item, world) : item ? `<h3>${escape(item.name)}</h3><p>${escape(item.description)}</p>
            ${item.linked && view.role === 'player' && view.characterId && !view.characterOutOfPlay
              ? world.requests.some(row => row.locationId === item.id) ? '<p role="status">Visit requested</p>'
                : button('Request visit', 'request', item.id) : ''}
            ${(world.routes ?? []).filter(route => route.distance && [route.from, route.to].includes(item.id)).map(route =>
              `<p>${escape(byId.get(route.from === item.id ? route.to : route.from)?.name)} · ${escape(route.distance)}</p>`).join('')}` : ''}
          ${renderMarkers(world)}
          ${dm() ? renderJourney(item, world) : ''}
        </aside>
      </div>`;
    const routeForm = dialog.querySelector('[data-regional-form="route"]');
    if (routeForm) {
      const target = routeForm.elements.to.value;
      const route = (world.routes ?? []).find(row => [row.from, row.to].includes(selected) && [row.from, row.to].includes(target));
      routeForm.elements.mapId.value = route?.mapId ?? '';
      routeForm.elements.distance.value = route?.distance ?? '';
    }
  }

  function renderMarkers(world) {
    const markers = world.markers ?? [];
    const mark = markers.find(item => item.id === selectedMarker);
    const entry = view.journal?.find(row => row.id === mark?.journalId);
    const editable = dm() || view.role === 'player' && view.characterId && !view.characterOutOfPlay
      && world.playerMarkers && (!mark || mark.own);
    if (!editable && !markers.length) return '';
    return `<details data-marker-tools${selectedMarker ? ' open' : ''}><summary>World map markers</summary>
      ${field('Marker', `<select data-marker-picker>${option('', 'Choose a marker', selectedMarker)}${markers.map(row =>
        option(row.id, row.name, selectedMarker)).join('')}</select>`)}
      ${mark ? `<p>${escape(mark.body)}</p>${entry ? button('Open journal entry', 'journal', entry.id) : ''}` : ''}
      ${editable ? `<form data-regional-form="marker" class="form-stack">
        ${field('Marker name', `<input name="name" required maxlength="60" value="${escape(mark?.name)}">`)}
        ${field('Annotation', `<textarea name="body" maxlength="600">${escape(mark?.body)}</textarea>`)}
        ${field('Marker type', `<select name="kind">${[['note','Note'], ['quest','Quest'], ['poi','Point of interest']]
          .map(([id,label]) => option(id,label,mark?.kind)).join('')}</select>`)}
        <div class="form-grid">
          ${field('Marker X', `<input name="x" type="number" min="0" max="1000" required value="${mark?.x ?? 500}">`)}
          ${field('Marker Y', `<input name="y" type="number" min="0" max="600" required value="${mark?.y ?? 300}">`)}
        </div>
        ${field('Linked journal entry', `<select name="journalId">${option('', 'None', mark?.journalId ?? '')}
          ${(view.journal ?? []).map(row => option(row.id,row.title,mark?.journalId)).join('')}</select>`)}
        ${dm() ? `<label><input type="checkbox" name="shared"${mark?.shared ? ' checked' : ''}> Share marker with players</label>` : ''}
        <button type="submit" class="button compact">Save marker</button>${feedback}
      </form>` : ''}
      ${mark && (dm() || mark.own) ? button('Remove marker', 'remove-marker', mark.id) : ''}
    </details>`;
  }

  function renderJourney(item, world) {
    const trip = world.journey;
    const links = item ? locations().filter(other => world.roads.some(road => road.includes(item.id) && road.includes(other.id) && other.id !== item.id)) : [];
    const routes = (world.routes ?? []).filter(route => item && [route.from, route.to].includes(item.id));
    return `<details data-journey-tools${trip ? ' open' : ''}><summary>Overworld travel</summary>
      ${trip ? `<p>${trip.moving ? 'Journey underway' : 'Journey paused'}</p><div class="button-row">
        ${button('View travel scene', 'review-journey', trip.mapId)}${button(trip.moving ? 'Pause' : 'Resume', 'journey', trip.moving ? 'pause' : 'resume')}
        ${button('Arrive', 'journey', 'arrive')}${button('Return to origin', 'journey', 'return')}</div>` : ''}
      ${links.length ? `<form data-regional-form="route" class="form-stack">
        ${field('Connected location', `<select name="to" data-route-target>${links.map(other => option(other.id, other.name)).join('')}</select>`)}
        ${field('Scrolling scene', `<select name="mapId">${option('', 'Unassigned')}${view.maps.filter(map => map.travel).map(map => option(map.id,map.name)).join('')}</select>`)}
        ${field('Route distance (optional)', '<input name="distance" maxlength="60">')}
        <button type="submit" class="button compact">Save route</button>${feedback}
      </form>` : ''}
      ${routes.map(route => {
        const to = route.from === item.id ? route.to : route.from;
        return `<div class="regional-request"><span>${escape(locations().find(other => other.id === to)?.name)}${route.distance ? ' · ' + escape(route.distance) : ''}</span>
          ${trip ? '' : button('Start journey from selected location', 'journey-start', to)}</div>`;
      }).join('')}
      <div data-journey-feedback>${feedback}</div>
    </details>`;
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
    ${item ? `<details><summary>Discovery</summary>
      <form data-regional-form="discovery" class="form-stack">
        ${field('Audience', `<select name="actorId">${option('', 'Everyone')}${view.actors.filter(actor => actor.kind === 'player')
          .map(actor => option(actor.id, actor.name + (item.discovered?.includes(actor.id) ? ' · discovered' : ''))).join('')}</select>`)}
        <div class="button-row"><button type="submit" value="reveal" class="button compact">Reveal location</button>
          <button type="submit" value="hide" class="button ghost compact">Hide location</button></div>${feedback}
      </form></details>` : ''}
    <details><summary>Map settings</summary>
      <form data-regional-form="settings" class="form-stack">
        ${field('Map title', `<input name="name" maxlength="60" required value="${escape(world.name)}">`)}
        ${field('DM map artwork', '<input type="file" name="art" accept="image/png,image/jpeg,image/webp">')}
        <label><input type="checkbox" name="playerMarkers"${world.playerMarkers ? ' checked' : ''}> Allow players to create private markers</label>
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
      if (event.target.closest('[data-regional-board]')) {
        const svg = dialog.querySelector('svg');
        const form = dialog.querySelector('[data-marker-tools][open] [data-regional-form="marker"]')
          ?? (dm() ? dialog.querySelector('[data-regional-form="location"]') : null);
        if (!form) return;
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
    if (command === 'pick-marker') { selectedMarker = value; dirty = false; render(); return; }
    if (command === 'journal') { dialog.close(); openJournalEntry(value); return; }
    if (command === 'remove-marker') {
      if (await confirmAction('Remove this marker?', 'Remove')
        && await run('editOverworldMarker', { id: value, remove: true })) {
        selectedMarker = ''; dirty = false; render();
      }
      return;
    }
    if (command === 'request') {
      target.disabled = true;
      const ok = await run('requestOverworldVisit', { locationId: value });
      if (!ok && target.isConnected) target.disabled = false;
      return;
    }
    if (!dm()) return;
    if (command === 'review-journey') { dialog.close(); reviewMap(value); return; }
    if (command === 'journey-start' || command === 'journey') {
      const operation = command === 'journey-start' ? 'start' : value;
      if (['start', 'arrive', 'return'].includes(operation) && !await confirmAction(
        operation === 'start' ? 'Move the characters at the origin onto the scrolling route?' : 'Move the travelers off the scrolling route?',
        operation === 'start' ? 'Set out' : 'Move travelers')) return;
      const destination = operation === 'arrive' ? view.overworld.journey?.to
        : operation === 'return' ? view.overworld.journey?.from : null;
      const ok = await run('manageOverworldJourney', { operation, from: selected, to: command === 'journey-start' ? value : undefined },
        dialog.querySelector('[data-journey-feedback]'));
      if (ok && operation === 'start') { dialog.close(); reviewMap(view.overworld.journey?.mapId); }
      else if (ok && destination) { dialog.close(); reviewMap(destination); }
      return;
    }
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
    if (event.target.matches('[data-route-target]')) {
      const form = event.target.form;
      const route = (view.overworld.routes ?? []).find(row => [row.from, row.to].includes(selected)
        && [row.from, row.to].includes(event.target.value));
      form.elements.mapId.value = route?.mapId ?? '';
      form.elements.distance.value = route?.distance ?? '';
      dirty = true;
    }
    if (!event.target.matches('[data-region-picker], [data-marker-picker]')) return;
    if (event.target.matches('[data-marker-picker]')) selectedMarker = event.target.value;
    else selected = event.target.value;
    dirty = false; render();
    if (!selectedMarker && event.target.matches('[data-marker-picker]')) dialog.querySelector('[data-marker-tools]').open = true;
  });
  dialog.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    if (!dm() && form.dataset.regionalForm !== 'marker') return;
    const fields = new FormData(form);
    const get = key => fields.get(key);
    const operation = form.dataset.regionalForm;
    const payload = { operation };
    const submit = event.submitter ?? form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      if (operation === 'location') Object.assign(payload, { id: selected || null, name: get('name'), kind: get('kind'),
        description: get('description'), x: Number(get('x')), y: Number(get('y')), sceneId: get('sceneId') || null, shared: fields.has('shared') });
      if (operation === 'road') Object.assign(payload, { from: selected, to: get('to') });
      if (operation === 'discovery') Object.assign(payload, { id: selected, actorId: get('actorId') || null, reveal: submit.value !== 'hide' });
      if (operation === 'route') Object.assign(payload, { from: selected, to: get('to'), mapId: get('mapId') || null, distance: get('distance') });
      if (operation === 'marker') Object.assign(payload, { id: selectedMarker || null, name: get('name'), kind: get('kind'),
        body: get('body'), x: Number(get('x')), y: Number(get('y')), journalId: get('journalId') || null, shared: fields.has('shared') });
      if (operation === 'settings') {
        payload.playerMarkers = fields.has('playerMarkers');
        payload.name = get('name');
        if (fields.has('removeArt')) payload.art = null;
        else if (get('art')?.size) payload.art = await mapArt(get('art'));
      }
      const previous = new Set(locations().map(item => item.id));
      const previousMarkers = new Set((view.overworld.markers ?? []).map(mark => mark.id));
      if (await run(operation === 'marker' ? 'editOverworldMarker' : 'editOverworld', payload, form)) {
        if (operation === 'marker' && !payload.id) selectedMarker = view.overworld.markers.find(mark => !previousMarkers.has(mark.id))?.id;
        if (operation === 'location' && !payload.id) selected = locations().find(item => !previous.has(item.id))?.id ?? '';
        dirty = false;
        render();
      }
    } catch (error) { form.querySelector('[data-form-feedback]').textContent = error.message; }
    finally { submit.disabled = false; }
  });
  opener.addEventListener('click', () => {
    selectedMarker = '';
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
