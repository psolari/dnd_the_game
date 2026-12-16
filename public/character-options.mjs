// Custom catalogue entries keep the existing string-array save format so older
// saves and portable campaigns remain readable. Unknown legacy text is preserved.
export function parseCustomItem(value) {
  const raw = String(value ?? '');
  const match = /^(.*?)\s+[×xX]\s*(\d+)$/.exec(raw.trim());
  return match && match[1].trim() && Number.isSafeInteger(Number(match[2])) && Number(match[2]) > 0
    ? { name: match[1].trim(), quantity: Number(match[2]) }
    : { name: raw, quantity: 1 };
}

export function formatCustomItem(name, quantity) {
  const label = String(name ?? '').trim();
  if (!label || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) return null;
  const value = quantity === 1 ? label : label + ' ×' + quantity;
  return value.length <= 100 ? value : null;
}

export function parseCustomSpell(value) {
  const raw = String(value ?? '');
  const match = /^(.*?) · (Cantrip|Level [1-9])( · Ritual)?$/.exec(raw);
  return match ? { name: match[1], level: match[2] === 'Cantrip' ? 0 : Number(match[2].slice(6)), ritual: Boolean(match[3]) }
    : { name: raw, level: null, ritual: false };
}

export function formatCustomSpell(name, level, ritual) {
  const label = String(name ?? '').trim();
  if (!label || !Number.isInteger(level) || level < 0 || level > 9) return null;
  const value = label + ' · ' + (level ? 'Level ' + level : 'Cantrip') + (ritual ? ' · Ritual' : '');
  return value.length <= 100 ? value : null;
}

// The built-in list is the SRD 5.2.1 list. These are short prerequisite
// identifiers, not reproductions of the feat descriptions.
export function featPrerequisite(feat) {
  if (feat.type === 'origin') return 'None';
  if (feat.type === 'fighting-style') return 'Fighting Style feature';
  if (feat.id === 'grappler') return 'Level 4+, STR or DEX 13+';
  if (feat.type === 'general') return 'Level 4+';
  if (feat.id === 'boon-of-spell-recall') return 'Level 19+, Spellcasting';
  return feat.type === 'epic-boon' ? 'Level 19+' : 'Table ruling';
}

export function featAutomation(id) {
  if (id === 'alert') return 'Initiative bonus';
  if (id === 'defense' || id === 'archery') return 'Automated';
  return 'Manual';
}

export function fightingStyleCount(classes) {
  return (classes ?? []).reduce((total, row) => total + (row.classId === 'fighter' && row.level >= 1 ? 1 : ['paladin', 'ranger'].includes(row.classId) && row.level >= 2 ? 1 : 0)
    + (row.classId === 'fighter' && row.level >= 7 && /champion/i.test(row.subclassName ?? '') ? 1 : 0), 0);
}
