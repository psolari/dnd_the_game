import { randomUUID } from 'node:crypto';

const categories = new Set(['note', 'clue', 'handout', 'location', 'npc', 'quest']);

export function isPrivatePlayerEntry(entry) {
  return entry.kind === 'entry' && entry.authorRole === 'player' && entry.shared === false;
}

function visible(entry, { full, sessionId, privateAccountId }) {
  if (isPrivatePlayerEntry(entry)) return Boolean(privateAccountId && entry.authorId === privateAccountId);
  return full || entry.shared || (entry.kind === 'reading' && entry.readerIds.includes(sessionId));
}

function canDelete(entry, { full, sessionId }) {
  return entry.kind === 'entry' && (entry.authorId === sessionId || (full && entry.authorRole === 'dm'));
}

function canEdit(entry, access) {
  return canDelete(entry, access) || (access.full && entry.shared === true);
}

function canShareReading(entry, { full, sessionId }) {
  return entry.kind === 'reading' && (full || entry.readerIds.includes(sessionId));
}

function canSetVisibility(entry, { full, privateAccountId }) {
  if (isPrivatePlayerEntry(entry)) return Boolean(privateAccountId && entry.authorId === privateAccountId);
  return full && (entry.kind === 'entry' ? entry.authorRole === 'dm' : entry.shared);
}

function tileReference(map, point) {
  return {
    mapId: map.id, x: point.x, y: point.y,
    ...(map.travel ? { travelDistance: map.travel.distance } : {}),
  };
}

function sameLocation(first, second) {
  return first?.mapId === second?.mapId && first?.x === second?.x && first?.y === second?.y
    && first?.travelDistance === second?.travelDistance;
}

function entryLocation(state, session, location, requireGame) {
  if (location === null) return null;
  if (session.role === 'player') {
    requireGame(location === 'current', 'You can pin your character’s current tile.', 403);
    const actor = state.actors.find(candidate => candidate.kind === 'player' && candidate.id === session.characterId);
    const map = state.maps.find(candidate => candidate.id === actor?.mapId);
    requireGame(map, 'Create a character before pinning your location.', 409);
    requireGame(map.travel?.startedAt == null, 'Wait for the party to stop before pinning this tile.', 409);
    return tileReference(map, actor);
  }

  requireGame(location && typeof location === 'object' && !Array.isArray(location), 'Choose a map for this location.');
  const map = state.maps.find(candidate => candidate.id === location.mapId);
  requireGame(map, 'Choose a map in this campaign.', 404);
  const { x, y } = location;
  if (x === undefined && y === undefined) return { mapId: map.id };
  requireGame(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < map.width && y < map.height,
    'Choose a column and row within the map.');
  requireGame(map.travel?.startedAt == null, 'Pause the journey before pinning this tile.', 409);
  return tileReference(map, { x, y });
}

function findEntry(state, session, id, requireGame) {
  const entry = (state.journal ?? []).find(candidate => candidate.id === id);
  requireGame(entry && visible(entry, { full: session.role === 'dm', sessionId: session.id, privateAccountId: session.role === 'player' ? session.id : undefined }), 'That journal entry is unavailable.', 404);
  return entry;
}

export function captureJournalReading(state, session, map, object, reading) {
  // Props can open an inspection dialog even if they have no campaign writing.
  if (typeof object.text !== 'string' || !object.text.trim()) return reading;

  const { title, body } = reading;
  const location = tileReference(map, object);
  const journal = state.journal ??= [];
  let entry = journal.find(candidate => {
    if (candidate.kind !== 'reading' || candidate.sourceId !== object.id) return false;
    const source = candidate.sourceReading ?? candidate;
    return source.title === title && source.body === body && sameLocation(source.location, location);
  });
  if (!entry) {
    entry = { id: randomUUID(), kind: 'reading', category: 'handout', sourceId: object.id,
      title, body, location, shared: false, readerIds: [] };
    journal.push(entry);
  }
  if (!entry.readerIds.includes(session.id)) entry.readerIds.push(session.id);
  return { id: entry.id, title, body, shared: entry.shared };
}

export function journalView(state, { full, sessionId, privateAccountId, readOnly = false }) {
  const access = { full, sessionId, privateAccountId };
  return (state.journal ?? []).filter(entry => visible(entry, access)).map(entry => {
    const { id, kind, category, title, body, shared, authorName, version, location } = entry;
    const map = location && state.maps.find(candidate => candidate.id === location.mapId);
    return {
      id, kind, category, title, body, shared, authorName, version: version ?? 0,
      ...(isPrivatePlayerEntry(entry) ? { privateNote: true } : {}),
      ...(map ? { location: { ...location, mapName: map.name } } : {}),
      canEdit: !readOnly && canEdit(entry, access),
      canDelete: !readOnly && canDelete(entry, access),
      canShare: !readOnly && !shared && canShareReading(entry, access),
      canSetVisibility: !readOnly && canSetVisibility(entry, access),
    };
  }).reverse();
}

export function journalActions({ requireGame }) {
  return {
    saveJournalEntry(state, session, data) {
      const full = session.role === 'dm';
      const entry = data.entryId === undefined ? null : findEntry(state, session, data.entryId, requireGame);
      if (entry) {
        requireGame(canEdit(entry, { full, sessionId: session.id }), 'Only the author or the DM of a shared entry can edit this entry.', 403);
        requireGame(data.version === undefined || data.version === (entry.version ?? 0), 'This entry has changed. Reopen it to edit the latest version.', 409);
      }

      const title = typeof data.title === 'string' ? data.title.trim() : '';
      const body = data.body === undefined ? '' : data.body;
      const { category } = data;
      requireGame(title.length >= 1 && title.length <= 80, 'Enter a title of 1 to 80 characters.');
      requireGame(typeof body === 'string' && body.length <= 4000, 'Keep the entry to 4,000 characters or fewer.');
      requireGame(categories.has(category), 'Choose a journal category.');
      const location = data.location === undefined ? entry?.location ?? null : entryLocation(state, session, data.location, requireGame);
      const fields = { category, title, body: body.trim(), location };
      if (entry) {
        if (entry.category === category && entry.title === title && entry.body === fields.body && sameLocation(entry.location, location)) return false;
        if (entry.kind === 'reading') {
          entry.sourceReading ??= { title: entry.title, body: entry.body, location: entry.location };
        }
        Object.assign(entry, fields, { version: (entry.version ?? 0) + 1 });
        return;
      }
      const { visibility = 'shared' } = data;
      requireGame(full || ['private', 'shared'].includes(visibility), 'Choose who can see this entry.');
      (state.journal ??= []).push({ ...fields, id: randomUUID(), kind: 'entry', shared: !full && visibility === 'shared', version: 1,
        authorId: session.id, authorRole: session.role, authorName: session.name });
    },

    setJournalVisibility(state, session, data) {
      const full = session.role === 'dm';
      const ownPrivate = !full && (state.journal ?? []).some(entry => entry.id === data.entryId
        && isPrivatePlayerEntry(entry) && entry.authorId === session.id);
      requireGame(full || (ownPrivate && data.shared === true), 'Only the author can publish a private note.', 403);
      const entry = findEntry(state, session, data.entryId, requireGame);
      requireGame(typeof data.shared === 'boolean', 'Choose whether to show this entry to the party.');
      if (entry.kind === 'reading') requireGame(!data.shared, 'Use Share with party to publish a reading.', 403);
      else requireGame(ownPrivate || entry.authorRole === 'dm', 'Party members control the notes they write.', 403);
      if (entry.shared === data.shared) return false;
      entry.shared = data.shared;
    },

    shareJournalReading(state, session, data) {
      const entry = findEntry(state, session, data.entryId, requireGame);
      requireGame(canShareReading(entry, { full: session.role === 'dm', sessionId: session.id }),
        'Read this handout before sharing it.', 403);
      if (entry.shared) return false;
      entry.shared = true;
    },

    deleteJournalEntry(state, session, data) {
      const entry = findEntry(state, session, data.entryId, requireGame);
      requireGame(canDelete(entry, { full: session.role === 'dm', sessionId: session.id }), 'Only the author can remove this entry.', 403);
      requireGame(data.version === undefined || data.version === entry.version, 'This entry has changed. Reopen it before removing it.', 409);
      state.journal.splice(state.journal.indexOf(entry), 1);
    },
  };
}
