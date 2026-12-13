import { readCreatureStatBlock } from '../public/creature-stat-block.mjs';
import { catalog, makeMonster } from './rules.mjs';

export function makeCustomCreature(statBlock, { templateId, name } = {}) {
  const { monsterId, ...base } = makeMonster(templateId ?? 'commoner', name ?? (templateId == null ? 'Custom Creature' : undefined));
  const template = templateId == null ? undefined : catalog.monsters.find(monster => monster.id === monsterId);
  const { initiative, traits, ...stats } = readCreatureStatBlock(statBlock, { template, catalog });

  return {
    ...base,
    ...stats,
    ...(template ? { monsterId } : {}),
    ...(initiative === null ? {} : { sheetOverrides: { initiative } }),
    maxHp: stats.hp,
    xp: stats.xpReward,
    attackId: stats.attacks[0]?.id ?? null,
    featureNames: traits,
  };
}
