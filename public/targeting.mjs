export function needsAttackConfirmation(attacker, target) {
  return (attacker?.kind === 'player' || attacker?.isCompanion || attacker?.companionOwnerId) && Boolean(target && target.id !== attacker.id && (target.kind !== 'enemy' || target.isCompanion || target.companionOwnerId));
}

export function isOffensiveSpell(spell) {
  return spell?.target === 'enemy' || spell?.type === 'area-save'
    || Boolean(spell?.custom && ['attack', 'save', 'damage'].includes(spell.type));
}
