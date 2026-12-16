export function needsAttackConfirmation(attacker, target) {
  return attacker?.kind === 'player' && Boolean(target && target.id !== attacker.id && target.kind !== 'enemy');
}

export function isOffensiveSpell(spell) {
  return spell?.target === 'enemy' || spell?.type === 'area-save'
    || Boolean(spell?.custom && ['attack', 'save', 'damage'].includes(spell.type));
}
