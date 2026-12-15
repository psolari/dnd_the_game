import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DC_TABLE, RULES, CONDITIONS, searchReference, privateNotes } from '../public/dm-screen-reference.mjs';
import { newCampaign, register, perform, viewFor } from '../src/game.mjs';

test('reference includes all typical DCs and 15 conditions, with case-insensitive multi-word search', () => {
  assert.deepEqual(DC_TABLE.map(row => row[0]), [5,10,15,20,25,30]);
  assert.equal(CONDITIONS.length, 15);
  assert.equal(new Set(CONDITIONS.map(row => row[0])).size, 15);
  assert.equal(searchReference(RULES, '  CONCENTRATION constitution ')[0][0], 'Concentration');
  assert.deepEqual(searchReference(CONDITIONS,'not a condition'), []);
  assert.equal(searchReference(CONDITIONS,'').length,15);
});

test('private notes selector excludes shared entries, readings, non-editable entries and preview', () => {
  const journal = [
    {id:'a',kind:'entry',shared:false,canEdit:true},
    {id:'b',kind:'entry',shared:true,canEdit:true},
    {id:'c',kind:'reading',shared:false,canEdit:false},
    {id:'d',kind:'entry',shared:false,canEdit:false},
  ];
  assert.deepEqual(privateNotes({role:'dm',journal}).map(n=>n.id),['a']);
  assert.deepEqual(privateNotes({role:'dm',previewActorId:'x',journal}),[]);
  assert.deepEqual(privateNotes({role:'player',journal}),[]);
  assert.deepEqual(privateNotes(null),[]);
});

test('DM screen notes reuse private journal persistence and require explicit sharing', () => {
  const state = newCampaign();
  const dm = register(state,'dm','Guide').session;
  const player = register(state,'player','One').session;
  perform(state,player,{type:'createCharacter',name:'Mira',classId:'fighter'});
  perform(state,dm,{type:'saveJournalEntry',category:'note',title:'Hidden plan',body:'Secret clue',location:{mapId:state.maps[0].id}});
  const note = privateNotes(viewFor(state,dm))[0];
  assert.equal(note.title,'Hidden plan');
  assert.equal(note.shared,false);
  assert(!viewFor(state,player).journal.some(entry=>entry.id===note.id));
  assert(!viewFor(state,{...dm,previewActorId:player.characterId}).journal.some(entry=>entry.id===note.id));
  const saved = JSON.parse(JSON.stringify(state));
  const again = register(saved,'dm','Guide').session;
  assert.equal(privateNotes(viewFor(saved,again))[0].body,'Secret clue');
  perform(state,dm,{type:'setJournalVisibility',entryId:note.id,shared:true});
  assert.equal(privateNotes(viewFor(state,dm)).length,0);
  assert(viewFor(state,player).journal.some(entry=>entry.id===note.id));
});
