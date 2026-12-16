import assert from 'node:assert/strict';
import test from 'node:test';
import { catalog, refreshProgression, makeCharacter } from '../src/rules.mjs';
import { spellcastingPreview, spellStatsLabel, spellDetailsMarkup, spellDetailRows } from '../public/spellbook-info.mjs';
import { createBuiltCharacter } from '../src/character-sheet.mjs';

test('spellcasting preview matches server calculations and respects manual overrides',()=>{
  const actor=makeCharacter({name:'Wizard',classId:'wizard'});
  const preview=()=>spellcastingPreview({classes:actor.classLevels??[{classId:actor.classId,level:actor.level}],catalog:catalog.classes,scores:actor.abilities,overrides:actor.sheetOverrides??{}});
  assert.deepEqual(preview(),{ability:actor.spellAbility,attack:actor.spellAttack,dc:actor.spellSaveDc});
  actor.sheetOverrides={spellAbility:'cha',spellAttack:7,spellSaveDc:16};
  refreshProgression(actor);
  assert.deepEqual(preview(),{ability:'cha',attack:7,dc:16});
  const automatic=spellcastingPreview({classes:[{classId:'wizard',level:1}],catalog:catalog.classes,scores:{int:17},overrides:actor.sheetOverrides,automatic:true});
  assert.deepEqual(automatic,{ability:'int',attack:5,dc:13});
  assert.equal(spellStatsLabel(automatic).attack,'+5');
});
test('an explicitly empty spellbook remains empty after character creation and progression',()=>{
  const actor=createBuiltCharacter({name:'Wizard',classId:'wizard',knownSpellIds:[],spellIds:[]});
  assert.deepEqual(actor.knownSpellIds,[]);
  assert.deepEqual(actor.spellIds,[]);
  refreshProgression(actor);
  assert.deepEqual(actor.spellIds,[]);
});
test('every bundled spell has licensed reference text and its disclosure escapes text',()=>{
  assert.ok(catalog.spells.every(spell=>spell.reference?.description));
  const detect=catalog.spells.find(spell=>spell.id==='detect-magic');
  const facts=Object.fromEntries(spellDetailRows(detect));
  assert.equal(facts.Ritual,'Yes');
  assert.equal(facts.Concentration,'Yes');
  const markup=spellDetailsMarkup({...detect,reference:{description:'<script>unsafe</script>'}});
  assert.ok(markup.includes('&lt;script&gt;'));
  assert.ok(!markup.includes('<script>'));
});
