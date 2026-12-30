import assert from 'node:assert/strict';
import test from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

import { portableState } from '../src/portable-campaign.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Dungeon Master').session;
  const alice = register(state, 'player', 'Alice').session;
  const bob = register(state, 'player', 'Bob').session;
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  const createMap = name => {
    act(dm, 'createMap', { name, width: 12, height: 12, theme: 'stone' });
    const map = state.maps.at(-1);
    act(dm, 'setSpawn', { mapId: map.id, x: 3, y: 3 });
    return map;
  };
  const archive = createMap('Archive');
  const hideout = createMap('Unmarked Hideout');
  act(dm, 'activateMap', { mapId: archive.id });
  act(alice, 'createCharacter', { name: 'Ada', ancestryId: 'human', classId: 'fighter' });
  act(bob, 'createCharacter', { name: 'Bram', ancestryId: 'human', classId: 'fighter' });
  return { state, dm, alice, bob, archive, hideout, act };
}

test('DM journal drafts reveal only when published and preview stays read-only', () => {
  const { state, dm, alice, bob, archive, hideout, act } = table();
  delete state.journal;
  assert.deepEqual(viewFor(state, alice).journal, []);
  const data = { title: 'Find the lost seal', category: 'quest', body: 'Ask Vella about the seal.', location: { mapId: hideout.id, x: 2, y: 9 } };
  act(dm, 'saveJournalEntry', data);
  const [draft] = viewFor(state, dm).journal;
  assert.equal(draft.shared, false);
  assert.equal(draft.canEdit, true);
  assert.deepEqual(draft.location, { ...data.location, mapName: hideout.name });
  const privateView = JSON.stringify(viewFor(state, alice));
  assert.ok(!privateView.includes(data.title));
  assert.ok(!privateView.includes(hideout.name));
  assert.throws(() => act(alice, 'saveJournalEntry', { ...data, entryId: draft.id }), { status: 404 });
  assert.throws(() => act(alice, 'setJournalVisibility', { entryId: draft.id, shared: true }), { status: 403 });
  assert.throws(() => act(dm, 'saveJournalEntry', { ...data, location: { ...data.location, x: hideout.width } }), { status: 400 });

  act(dm, 'setJournalVisibility', { entryId: draft.id, shared: true });
  const published = viewFor(state, bob);
  assert.deepEqual(published.maps.map(map => map.id), [archive.id]);
  assert.equal(published.journal[0].body, data.body);
  assert.equal(published.journal[0].location.mapName, hideout.name);
  assert.equal(published.journal[0].canEdit, false);
  assert.equal(published.journal[0].canSetVisibility, false);

  act(alice, 'saveJournalEntry', { title: 'The party’s notes', category: 'note' });
  act(dm, 'setVisionPreview', { actorId: alice.characterId });
  assert.equal(viewFor(state, dm).journal.length, 2);
  assert.ok(viewFor(state, dm).journal.every(entry => !entry.canEdit && !entry.canShare && !entry.canSetVisibility));
  assert.throws(() => act(dm, 'setJournalVisibility', { entryId: draft.id, shared: false }), { status: 409 });
  act(dm, 'setVisionPreview', { actorId: null });
  act(dm, 'setJournalVisibility', { entryId: draft.id, shared: false });
  assert.deepEqual(viewFor(state, alice).journal.map(entry => entry.category), ['note']);
  assert.equal(viewFor(state, dm).journal.find(entry => entry.id === draft.id).title, data.title);
});

test('players share their notes from their own scene and keep edit ownership', () => {
  const { state, dm, alice, bob, archive, hideout, act } = table();
  act(dm, 'sendCharacters', { mapId: hideout.id, actorIds: [alice.characterId] });
  const actor = state.actors.find(candidate => candidate.id === alice.characterId);
  const data = { title: 'Low entrance', category: 'location', body: 'A narrow stair leads down.' };
  assert.throws(() => act(alice, 'saveJournalEntry', { ...data, location: { mapId: archive.id, x: 3, y: 3 } }), { status: 403 });
  act(alice, 'saveJournalEntry', { ...data, location: 'current', shared: false, authorId: bob.id });
  const [note] = viewFor(state, alice).journal;
  assert.equal(note.shared, true);
  assert.equal(note.canEdit, true);
  assert.equal(note.authorName, alice.name);
  assert.deepEqual(note.location, { mapId: hideout.id, mapName: hideout.name, x: actor.x, y: actor.y });
  assert.equal(viewFor(state, bob).mapId, archive.id);
  assert.equal(viewFor(state, bob).journal[0].body, data.body);
  assert.equal(viewFor(state, bob).journal[0].canEdit, false);
  assert.throws(() => act(bob, 'saveJournalEntry', { ...data, entryId: note.id }), { status: 403 });
  assert.throws(() => act(bob, 'deleteJournalEntry', { entryId: note.id }), { status: 403 });
  assert.equal(act(alice, 'saveJournalEntry', { ...data, entryId: note.id, version: note.version }), false);

  act(alice, 'saveJournalEntry', { ...data, entryId: note.id, version: note.version, title: 'Passage confirmed' });
  assert.deepEqual(viewFor(state, bob).journal[0].location, note.location);
  assert.throws(() => act(alice, 'saveJournalEntry', { ...data, entryId: note.id, version: note.version }), { status: 409 });
  act(alice, 'deleteJournalEntry', { entryId: note.id, version: note.version + 1 });
  assert.deepEqual(viewFor(state, bob).journal, []);
});

test('discovered writing survives log rollover and a save reload while sharing only what was read', () => {
  const { state, dm, alice, bob, archive, hideout, act } = table();
  act(dm, 'sendCharacters', { mapId: hideout.id, actorIds: [bob.characterId] });
  act(dm, 'placeObject', { mapId: archive.id, objectType: 'scroll', x: 4, y: 3 });
  const letter = archive.objects.at(-1);
  const text = 'The seal was moved at midnight.';
  act(dm, 'updateObject', { mapId: archive.id, objectId: letter.id, name: 'Sealed dispatch', text, hidden: true });
  const read = () => act(alice, 'interactObject', { objectId: letter.id, action: 'use' });
  assert.throws(read, { status: 404 });
  assert.deepEqual(viewFor(state, alice).journal, []);
  act(dm, 'updateObject', { mapId: archive.id, objectId: letter.id, hidden: false });
  read();
  read();
  const aliceView = viewFor(state, alice);
  assert.equal(aliceView.journal.length, 1);
  const [reading] = aliceView.journal;
  assert.equal(reading.body, text);
  assert.equal(reading.canShare, true);
  const readingEvent = aliceView.log.findLast(event => event.reading);
  assert.deepEqual(readingEvent.reading, { title: 'Sealed dispatch', body: text });
  assert.equal(readingEvent.journalEntryId, reading.id);
  assert.deepEqual(viewFor(state, bob).journal, []);
  assert.throws(() => act(bob, 'shareJournalReading', { entryId: reading.id }), { status: 404 });

  state.log = [];
  const restored = JSON.parse(JSON.stringify(state));
  const replacement = 'The seal was taken to a secret room.';
  perform(restored, dm, { type: 'updateObject', mapId: archive.id, objectId: letter.id, text: replacement });
  assert.equal(viewFor(restored, alice).journal[0].body, text);
  perform(restored, alice, { type: 'shareJournalReading', entryId: reading.id });
  assert.equal(viewFor(restored, bob).journal[0].body, text);
  assert.ok(!JSON.stringify(viewFor(restored, bob)).includes(replacement));
  assert.equal(perform(restored, alice, { type: 'shareJournalReading', entryId: reading.id }), false);

  perform(restored, alice, { type: 'interactObject', objectId: letter.id, action: 'use' });
  assert.equal(viewFor(restored, alice).journal.length, 2);
  assert.equal(viewFor(restored, alice).journal[0].body, replacement);
  assert.equal(viewFor(restored, alice).journal[0].shared, false);
  perform(restored, dm, { type: 'setJournalVisibility', entryId: reading.id, shared: false });
  assert.deepEqual(viewFor(restored, bob).journal, []);
  assert.equal(viewFor(restored, alice).journal.find(entry => entry.id === reading.id).body, text);
});

test('inspecting an ordinary prop leaves the campaign journal empty', () => {
  const { state, dm, alice, archive, act } = table();
  act(dm, 'placeObject', { mapId: archive.id, objectType: 'table', x: 4, y: 3 });
  act(alice, 'interactObject', { objectId: archive.objects.at(-1).id, action: 'use' });
  const view = viewFor(state, alice);
  const event = view.log.findLast(event => event.reading);
  assert.ok(event.reading.body);
  assert.equal(event.journalEntryId, undefined);
  assert.deepEqual(view.journal, []);
});

test('private player notes belong to the account and stay out of DM views and exports until publication', () => {
  const { state, dm, alice, bob, act } = table();
  const title = 'Private acceptance note';
  act(alice, 'saveJournalEntry', { title, body: 'Only Alice can see this.', category: 'note', visibility: 'private', location: 'current' });
  const [note] = viewFor(state, alice).journal;
  assert.equal(note.privateNote, true);
  assert.equal(note.canEdit && note.canSetVisibility, true);
  act(dm, 'editOverworld', { operation: 'settings', name: 'Acceptance world', playerMarkers: true });
  act(alice, 'editOverworldMarker', { name: 'Private trail', body: '', kind: 'note', x: 30, y: 30, journalId: note.id });
  assert.equal(viewFor(state, alice).overworld.markers[0].journalId, note.id);
  assert.equal(viewFor(state, dm).overworld.markers[0].journalId, null);
  const checkHidden = viewer => {
    const payload = JSON.stringify(viewFor(state, viewer));
    assert.ok(!payload.includes(title) && !payload.includes(note.id) && !payload.includes(note.body));
  };
  checkHidden(dm);
  checkHidden(bob);
  act(dm, 'setVisionPreview', { actorId: alice.characterId });
  checkHidden(dm);
  act(dm, 'setVisionPreview', { actorId: null });
  const exported = JSON.stringify(portableState(state));
  assert.ok(!exported.includes(title) && !exported.includes(note.id));
  for (const viewer of [dm, bob]) {
    assert.throws(() => act(viewer, 'saveJournalEntry', { entryId: note.id, title: 'Override', category: 'note' }), { status: 404 });
    assert.throws(() => act(viewer, 'deleteJournalEntry', { entryId: note.id }), { status: 404 });
    assert.throws(() => act(viewer, 'setJournalVisibility', { entryId: note.id, shared: true }), { status: viewer === dm ? 404 : 403 });
  }
  act(alice, 'createCharacter', { name: 'Second character' });
  const restored = JSON.parse(JSON.stringify(state));
  const reconnected = register(restored, 'player', 'Alice').session;
  assert.equal(viewFor(restored, reconnected).journal[0].id, note.id);
  perform(restored, reconnected, { type: 'setJournalVisibility', entryId: note.id, shared: true });
  assert.equal(viewFor(restored, bob).journal[0].title, title);
  assert.equal(viewFor(restored, dm).journal[0].shared, true);
  assert.equal(portableState(restored).journal[0].id, note.id);
});

test('the DM edits a shared player note while preserving authorship, permissions, and version checks', () => {
  const { state, dm, alice, bob, act } = table();
  act(alice, 'saveJournalEntry', { title: 'Old route', category: 'note', location: 'current' });
  act(alice, 'saveJournalEntry', { title: 'Secret route', category: 'note', visibility: 'private' });
  const [note] = viewFor(state, dm).journal;
  assert.equal(note.title, 'Old route');
  assert.equal(note.canEdit, true);
  assert.equal(note.canDelete, false);
  const edit = { entryId: note.id, version: note.version, title: 'Safe route', body: 'Take the western road.', category: 'location' };
  assert.throws(() => act(bob, 'saveJournalEntry', edit), { status: 403 });
  assert.throws(() => act(dm, 'deleteJournalEntry', { entryId: note.id }), { status: 403 });
  act(dm, 'saveJournalEntry', edit);
  assert.throws(() => act(alice, 'saveJournalEntry', edit), { status: 409 });
  for (const player of [alice, bob]) {
    const changed = viewFor(state, player).journal.find(entry => entry.id === note.id);
    assert.equal(changed.title, edit.title);
    assert.equal(changed.body, edit.body);
    assert.equal(changed.authorName, alice.name);
    assert.equal(changed.canEdit, player === alice);
    assert.deepEqual(changed.location, note.location);
  }
  assert.deepEqual(viewFor(state, dm).journal.map(entry => entry.title), [edit.title]);
});

test('the DM edits a published reading without changing its source or creating another copy on reread', () => {
  const { state, dm, alice, bob, archive, act } = table();
  act(dm, 'placeObject', { mapId: archive.id, objectType: 'scroll', x: 4, y: 3 });
  const object = archive.objects.at(-1);
  act(dm, 'updateObject', { mapId: archive.id, objectId: object.id, name: 'Crossing rules', text: 'Pay two silver.' });
  const read = () => act(alice, 'interactObject', { objectId: object.id, action: 'use' });
  read();
  const [reading] = viewFor(state, alice).journal;
  const edit = { entryId: reading.id, version: reading.version, title: 'Annotated crossing rules', category: 'handout', body: 'The guard waived the toll.' };
  assert.throws(() => act(dm, 'saveJournalEntry', edit), { status: 403 });
  act(alice, 'shareJournalReading', { entryId: reading.id });
  act(dm, 'saveJournalEntry', edit);
  assert.throws(() => act(dm, 'saveJournalEntry', edit), { status: 409 });
  read();
  const [updated] = viewFor(state, alice).journal;
  assert.equal(updated.id, reading.id);
  assert.equal(updated.title, edit.title);
  assert.equal(updated.version, 1);
  assert.equal(viewFor(state, alice).journal.length, 1);
  assert.equal(viewFor(state, bob).journal[0].body, edit.body);
  assert.equal(viewFor(state, alice).log.findLast(event => event.reading).reading.body, 'Pay two silver.');
});
