import { customReactionTriggers, spellMaterialLabel } from './custom-spells.mjs';
// Read-only spell reference and character-builder calculations.
// No effect is inferred or executed from reference descriptions.
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const title = value => String(value ?? '').replaceAll('-',' ').replace(/^./,c=>c.toUpperCase());
const signed = value => value == null ? '—' : value >= 0 ? '+'+value : String(value);
export const spellOverrideKeys = ['spellAbility','spellAttack','spellSaveDc'];

export function spellcastingPreview({classes, catalog, scores, overrides = {}, automatic = false}) {
  const total = classes.reduce((sum,row)=>sum+(Number(row.level)||0),0);
  const proficiency = overrides.proficiency ?? 2 + Math.floor((Math.max(1,total)-1)/4);
  const primary = classes.find(row => catalog.find(c=>c.id===row.classId)?.spellAbility);
  const base = catalog.find(c=>c.id===primary?.classId)?.spellAbility ?? null;
  const ability = (automatic ? null : overrides.spellAbility) ?? base;
  const attack = (automatic ? null : overrides.spellAttack) ?? (ability ? proficiency + Math.floor(((scores[ability] ?? 10)-10)/2) : null);
  const dc = (automatic ? null : overrides.spellSaveDc) ?? (ability ? 8 + attack : null);
  return {ability,attack,dc};
}
export function spellStatsLabel(stats) {
  return {ability:stats.ability ? ({str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'}[stats.ability] ?? title(stats.ability)) : 'None',attack:signed(stats.attack),dc:stats.dc ?? '—'};
}

function damageFormula(record) {
  if (!record) return '';
  const entries = obj => Object.entries(obj ?? {}).map(([level,dice])=>level+': '+dice).join(', ');
  const slots = entries(record.bySlot);
  const character = entries(record.byCharacterLevel ?? record.byLevel);
  return [record.type, slots ? 'Slot level '+slots : '', character ? 'Character level '+character : '', record.dice ?? record.notation].filter(Boolean).join(' · ');
}
export function spellDetailRows(spell) {
  const ref = spell.reference ?? {};
  const damage = Array.isArray(spell.damage) ? spell.damage.map(damageFormula).filter(Boolean).join('; ') : '';
  const referenceDamage = damageFormula(ref.damage);
  const area = spell.area;
  const target = spell.target;
  const diceCount = spell.custom ? spell.diceCount : spell.damageDice;
  const flat = spell.custom && spell.modifier ? ` ${signed(spell.modifier)}` : '';
  const damageDice = diceCount && spell.die ? diceCount+'d'+spell.die+flat+(spell.damageType?' '+spell.damageType:'') : '';
  const healing = spell.healBySlot ? Object.entries(spell.healBySlot).map(([level,dice])=>'Slot '+level+': '+dice).join(', ') : '';
  return [
    ['Level',spell.level === 0 ? 'Cantrip' : spell.level],
    ['School',title(spell.school)],
    ['Casting time',spell.castingTime],
    ['Range',spell.rangeLabel ?? (spell.range != null ? spell.range+' ft' : '')],
    ['Target',title(target)],
    ['Maximum targets',spell.targetCount],
    ['Area',area ? [title(area.type),area.size!=null?area.size+(spell.custom && area.type === 'sphere' ? ' ft radius' : ' ft'):'',area.width!=null?area.width+' ft wide':''].filter(Boolean).join(' · ') : '—'],
    ['Components',(spell.components ?? []).join(', ')],
    ['Materials',ref.material ?? spell.material],
    ['Inventory requirement',spellMaterialLabel(spell.materialRequirement)],
    ['Reaction trigger',customReactionTriggers.find(([id]) => id === spell.reactionTrigger)?.[1]],
    ['Trigger range',spell.triggerRange ? `${spell.triggerRange} ft` : ''],
    ['Duration',spell.ongoing ? `${spell.ongoing.rounds} rounds` : spell.duration],
    ['Condition',title(spell.ongoing?.condition)],
    ['Terrain',spell.ongoing?.difficult ? 'Difficult terrain' : ''],
    ['Concentration',spell.concentration ? 'Yes' : 'No'],
    ['Ritual',spell.ritual ? spell.custom ? '10 extra minutes · no spell slot' : 'Yes' : 'No'],
    ['Attack',title(spell.attackMode)],
    ['Saving throw',ref.save?.ability ?? (spell.save ? title(spell.save) : '')],
    ['Save DC',spell.fixedDc],
    ['Successful save',ref.save?.success ?? spell.saveSuccess],
    ['Damage',referenceDamage || damage || (spell.type !== 'heal' ? damageDice : '')],
    ['Healing',healing || (spell.type === 'heal' ? damageDice : '')],
    ['Extra dice per slot level',spell.upcastDice || undefined],
    ['Animation',spell.animation ? title(spell.animation) : ''],
    ['Classes',(spell.classes ?? []).map(title).join(', ')],
    ['Game resolution',spell.type === 'manual' ? 'DM adjudicates' : spell.type === 'area-save' ? 'Area saving throws' : spell.type ? title(spell.type) : 'See effect'],
  ].filter(([,value])=>value !== undefined && value !== null && value !== '');
}
export function spellDetailsMarkup(spell) {
  const ref = spell.reference ?? {};
  const description = ref.description ?? spell.description;
  const paragraphs = Array.isArray(description) ? description : description ? String(description).split('\n').filter(Boolean) : [];
  const higher = ref.higherLevel ?? spell.higherLevel;
  return '<details class="wb-spell-info"><summary>Spell details</summary><dl class="wb-spell-facts">'+spellDetailRows(spell).map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>'
    +paragraphs.map(p=>'<p class="wb-spell-description">'+esc(p)+'</p>').join('')
    +(higher?'<p class="wb-spell-description"><strong>At higher levels:</strong> '+esc(Array.isArray(higher)?higher.join(' '):higher)+'</p>':'')
    +(spell.note?'<p class="wb-spell-description"><strong>Game note:</strong> '+esc(spell.note)+'</p>':'')+'</details>';
}
