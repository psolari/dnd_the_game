const categories = [
  ['note', 'Note'], ['clue', 'Clue'], ['handout', 'Handout'], ['location', 'Location'], ['npc', 'NPC'], ['quest', 'Quest'],
];
const categoryNames = new Map(categories);

function pinned(location) {
  return Number.isInteger(location?.x) && Number.isInteger(location?.y);
}

function locationLabel(location) {
  return pinned(location) ? `${location.mapName} · tile ${location.x + 1}, ${location.y + 1}` : location.mapName;
}

function entryStatus(entry) {
  if (entry.shared) return 'Shared with party';
  if (entry.kind === 'reading') return 'Unshared reading';
  return entry.privateNote ? 'Only you' : 'DM draft';
}

export function createJournalPanel(dialog, { run, onLocate, ui }) {
  const { escape, field, option, feedback, icon } = ui;

  function button(label, command, { glyph, variant = 'ghost' } = {}) {
    return `<button type="button" class="button ${variant} compact" data-journal-action="${command}">${glyph ? icon(glyph) : ''}${escape(label)}</button>`;
  }

  dialog.innerHTML = `
    <header class="dialog-heading journal-heading">
      ${icon('book')}<h2 id="journal-title">Campaign journal</h2>
      <button type="button" class="icon-button" data-journal-action="close" aria-label="Close campaign journal">${icon('x')}</button>
    </header>
    <div class="journal-toolbar">
      ${field('Category', `<select data-journal-filter>${option('', 'All entries')}${categories.map(([id, label]) => option(id, label)).join('')}</select>`)}
      ${button('New entry', 'new', { glyph: 'plus', variant: 'primary' })}
    </div>
    <div class="journal-columns">
      <div class="journal-index"><ul aria-label="Journal entries"></ul></div>
      <div class="journal-content"></div>
    </div>
    <div class="journal-feedback">${feedback()}</div>`;

  const list = dialog.querySelector('.journal-index ul');
  const content = dialog.querySelector('.journal-content');
  const filter = dialog.querySelector('[data-journal-filter]');
  const add = dialog.querySelector('[data-journal-action="new"]');
  const statusScope = dialog.querySelector('.journal-feedback');
  const status = statusScope.querySelector('[data-form-feedback]');
  let view;
  let map;
  let selectedId = null;
  let draft = null;
  let confirmDelete = false;
  let busy = false;
  let listSnapshot;
  let summarySnapshot;

  const entries = () => view?.journal ?? [];
  const selected = () => entries().find(entry => entry.id === selectedId);
  const writable = () => Boolean(view && !view.previewActorId);
  const dm = () => writable() && view.role === 'dm';

  function setStatus(message = '') {
    status.classList.toggle('success', Boolean(message));
    status.textContent = message;
  }

  function locateLabel(location) {
    if (!location || !onLocate) return '';
    const scene = view.maps.find(candidate => candidate.id === location.mapId);
    if (!scene || (!dm() && scene.id !== map?.id)) return '';
    if (pinned(location) && scene.travel?.startedAt == null && scene.travel?.distance === location.travelDistance) return 'Show on map';
    return dm() && scene.id !== map?.id ? 'Open map' : '';
  }

  function summary(entry) {
    if (!entry) return `<p class="empty">${filter.value ? 'No entries in this category.' : 'The campaign journal is empty.'}</p>`;
    const { location } = entry;
    const locate = locateLabel(location);
    return `<article class="journal-article">
      <p class="journal-meta">${categoryNames.get(entry.category)} · ${entryStatus(entry)}${entry.authorName ? ` · ${escape(entry.authorName)}` : ''}</p>
      <h3>${escape(entry.title)}</h3>
      ${entry.body ? `<p class="journal-text">${escape(entry.body)}</p>` : ''}
      ${location ? `<div class="journal-location">${icon('pin')}<span>${escape(locationLabel(location))}</span>${locate ? button(locate, 'locate') : ''}</div>` : ''}
      ${entry.canEdit || entry.canShare || entry.canSetVisibility ? `<div class="journal-actions">
        ${entry.canEdit ? button('Edit entry', 'edit') : ''}
        ${entry.canShare ? button('Share with party', 'share', { glyph: 'send', variant: 'primary' }) : ''}
        ${entry.canSetVisibility ? button(entry.shared ? 'Stop sharing' : entry.privateNote ? 'Publish to party' : 'Reveal to party', 'visibility', { variant: entry.shared ? 'ghost' : 'primary' }) : ''}
        ${entry.canDelete && !confirmDelete ? button('Delete', 'confirm-delete') : ''}
      </div>` : ''}
      ${confirmDelete ? `<div class="journal-actions journal-confirm"><span>Delete this journal entry?</span>${button('Delete entry', 'delete', { variant: 'danger' })}${button('Cancel', 'cancel-delete')}</div>` : ''}
    </article>`;
  }

  function render() {
    if (!dialog.open || !view) return;
    const visible = entries().filter(entry => !filter.value || entry.category === filter.value);
    if (!draft && !visible.some(entry => entry.id === selectedId)) {
      selectedId = visible[0]?.id ?? null;
      confirmDelete = false;
    }
    if (!selected()?.canDelete) confirmDelete = false;
    add.hidden = !writable();
    add.disabled = Boolean(draft) || busy;
    filter.disabled = Boolean(draft) || busy;
    const index = visible.map(entry => `<li><button type="button" class="journal-index-entry" data-journal-entry="${escape(entry.id)}"
      aria-pressed="${entry.id === selectedId}"${draft || busy ? ' disabled' : ''}>
      <strong>${escape(entry.title)}</strong><small>${categoryNames.get(entry.category)}${entry.shared ? '' : ` · ${entryStatus(entry)}`}</small>
    </button></li>`).join('');
    if (index !== listSnapshot) {
      listSnapshot = index;
      const focused = document.activeElement?.dataset.journalEntry;
      list.innerHTML = index;
      if (focused) Array.from(list.querySelectorAll('button')).find(candidate => candidate.dataset.journalEntry === focused)?.focus({ preventScroll: true });
    }
    if (draft) return;
    const nextSummary = summary(selected());
    if (nextSummary !== summarySnapshot) {
      summarySnapshot = nextSummary;
      content.innerHTML = nextSummary;
    }
  }

  function locationEditor(entry) {
    const location = entry?.location;
    if (!dm()) {
      const actor = view.actors.find(candidate => candidate.id === view.characterId);
      const scene = view.maps.find(candidate => candidate.id === actor?.mapId);
      const currentTile = scene && scene.travel?.startedAt == null;
      return field('Map location', `<select name="playerLocation">
        ${location ? option('keep', `Keep ${locationLabel(location)}`, 'keep') : ''}
        ${option('', 'No location')}${currentTile ? option('current', 'Pin my current tile') : ''}
      </select>`);
    }

    const scene = location && view.maps.find(candidate => candidate.id === location.mapId);
    const coordinates = (name, value, maximum) => `<input name="${name}" type="number" min="1"${maximum ? ` max="${maximum}"` : ''}
      value="${Number.isInteger(value) ? value + 1 : ''}"${!scene || scene.travel?.startedAt != null ? ' disabled' : ''}>`;
    return `${field('Map', `<select name="mapId">${option('', 'No map')}${view.maps.map(scene => option(scene.id, scene.name, location?.mapId)).join('')}</select>`)}
      <div class="form-grid">${field('Column (optional)', coordinates('x', location?.x, scene?.width))}${field('Row (optional)', coordinates('y', location?.y, scene?.height))}</div>`;
  }

  function beginDraft(entry = null) {
    draft = { entry };
    confirmDelete = false;
    setStatus();
    summarySnapshot = undefined;
    content.innerHTML = `<form data-journal-form class="form-stack journal-form">
      ${field('Title', `<input name="title" value="${escape(entry?.title)}" maxlength="80" required>`)}
      ${field('Category', `<select name="category">${categories.map(([id, label]) => option(id, label, entry?.category ?? (filter.value || 'note'))).join('')}</select>`)}
      ${field('Entry text', `<textarea name="body" maxlength="4000" rows="7">${escape(entry?.body)}</textarea>`)}
      ${locationEditor(entry)}
      ${!dm() && !entry
        ? field('Visibility', `<select name="visibility">${option('shared', 'Shared with party')}${option('private', 'Only you')}</select>`)
        : `<p class="journal-meta">${entry ? entryStatus(entry) : 'DM draft'}</p>`}
      <div class="journal-actions"><button type="submit" class="button compact">Save entry</button>${button('Cancel', 'cancel')}</div>
      ${feedback()}
    </form>`;
    render();
    content.scrollTop = 0;
    content.querySelector('[name="title"]').focus();
  }

  function locationFromFields(fields, previous) {
    if (!dm()) {
      const choice = fields.get('playerLocation');
      return choice === 'keep' ? undefined : choice || null;
    }
    const mapId = fields.get('mapId');
    if (!mapId) return null;
    const position = name => fields.get(name) ? Number(fields.get(name)) - 1 : undefined;
    const location = { mapId, x: position('x'), y: position('y') };
    if (mapId === previous?.mapId && !fields.has('x')) return undefined;
    if (mapId === previous?.mapId && location.x === previous.x && location.y === previous.y) return undefined;
    return location;
  }

  async function send(type, payload, scope = statusScope) {
    if (busy) return false;
    busy = true;
    setStatus();
    render();
    try {
      return await run(type, payload, scope);
    } finally {
      busy = false;
      render();
    }
  }

  async function shareReading(entryId, scope) {
    const entry = entries().find(candidate => candidate.id === entryId);
    if (!writable() || !entry || entry.kind !== 'reading') return false;
    if (entry.shared) return true;
    return entry.canShare && await send('shareJournalReading', { entryId }, scope);
  }

  function close() {
    draft = null;
    confirmDelete = false;
    if (dialog.open) dialog.close();
  }

  function show() {
    if (!view) return;
    setStatus();
    if (!dialog.open) dialog.showModal();
    render();
  }

  function showEntry(entryId) {
    const entry = entries().find(candidate => candidate.id === entryId);
    if (!entry) return;
    if (selectedId !== entryId) confirmDelete = false;
    selectedId = entryId;
    if (filter.value && entry.category !== filter.value) filter.value = '';
    show();
    content.scrollTop = 0;
    Array.from(list.querySelectorAll('button')).find(candidate => candidate.dataset.journalEntry === entryId)?.focus({ preventScroll: true });
  }

  dialog.addEventListener('click', async event => {
    const control = event.target.closest('button');
    if (!control || control.disabled) return;
    const command = control.dataset.journalAction;
    if (command === 'close') return close();
    if (busy) return;
    if (control.dataset.journalEntry) return showEntry(control.dataset.journalEntry);
    const entry = selected();
    if (command === 'locate' && entry?.location && onLocate(entry.location) !== false) return close();
    if (command === 'new' && writable()) return beginDraft();
    if (command === 'edit' && entry?.canEdit) return beginDraft(entry);
    if (command === 'cancel') {
      draft = null;
      render();
      (content.querySelector('[data-journal-action="edit"]') ?? add).focus();
    }
    if (command === 'share' && await shareReading(entry.id)) setStatus('Reading shared with the party.');
    if (command === 'visibility' && await send('setJournalVisibility', { entryId: entry.id, shared: !entry.shared })) {
      setStatus(entry.shared ? 'Entry is no longer shared.' : 'Entry revealed to the party.');
    }
    if (command === 'confirm-delete' || command === 'cancel-delete') {
      confirmDelete = command === 'confirm-delete';
      render();
      content.querySelector(`[data-journal-action="${confirmDelete ? 'cancel-delete' : 'confirm-delete'}"]`)?.focus();
    }
    if (command === 'delete' && entry?.canDelete && await send('deleteJournalEntry', { entryId: entry.id, version: entry.version })) {
      confirmDelete = false;
      setStatus('Entry deleted.');
      render();
    }
  });

  dialog.addEventListener('change', event => {
    if (event.target === filter) {
      setStatus();
      render();
      content.scrollTop = 0;
    }
    if (event.target.name === 'mapId') {
      const scene = view.maps.find(candidate => candidate.id === event.target.value);
      for (const [name, maximum] of [['x', scene?.width], ['y', scene?.height]]) {
        const input = event.target.form.elements.namedItem(name);
        input.value = '';
        input.disabled = !scene || scene.travel?.startedAt != null;
        if (maximum) input.max = maximum;
        else input.removeAttribute('max');
      }
    }
  });

  dialog.addEventListener('submit', async event => {
    const form = event.target.closest('form[data-journal-form]');
    if (!form) return;
    event.preventDefault();
    if (!draft || !writable() || busy) return;
    const savedDraft = draft;
    const fields = new FormData(form);
    const { entry } = draft;
    const before = new Set(entries().map(candidate => candidate.id));
    const title = fields.get('title').trim();
    const category = fields.get('category');
    const body = fields.get('body').trim();
    const location = locationFromFields(fields, entry?.location);
    if (await send('saveJournalEntry', { entryId: entry?.id, version: entry?.version, title, body, category, location, visibility: fields.get('visibility') ?? undefined }, form) && draft === savedDraft) {
      draft = null;
      const created = entry ?? entries().find(candidate => !before.has(candidate.id) && candidate.canEdit
        && candidate.title === title && candidate.category === category && candidate.body === body);
      if (created) showEntry(created.id);
      else render();
      setStatus('Entry saved.');
    }
  });

  dialog.addEventListener('close', () => {
    if (!dialog.open) {
      draft = null;
      confirmDelete = false;
    }
  });

  function update(next, currentMap) {
    view = next;
    map = currentMap;
    if (!view) {
      close();
      filter.value = '';
      selectedId = null;
      return;
    }
    if (draft && (!writable() || (draft.entry && !entries().find(entry => entry.id === draft.entry.id)?.canEdit))) draft = null;
    render();
  }

  return { show, update, close, showEntry, shareReading };
}
