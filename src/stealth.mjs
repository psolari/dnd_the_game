import { attackCover } from './cover.mjs';
import { passivePerception } from './rules.mjs';
import { creaturePerception, SIGHT } from './vision.mjs';

export const HIDE_DC = 15;

export function endHiding(actor) {
  if (!actor.stealth) return false;
  delete actor.stealth;
  // A newly visible miniature must not replay the route or emote it took in secret.
  delete actor.lastMove;
  delete actor.emote;
  return true;
}

export function stealthScene(map, roster, incapacitated, lightlyObscured, spellAreas) {
  const actors = roster.filter(actor => actor.mapId === map.id);
  let perception;
  const sight = () => perception ??= creaturePerception(map, actors, lightlyObscured, spellAreas);
  const canObserve = (observer, creature) => observer && observer.mapId === creature.mapId
    && observer.hp > 0 && !incapacitated(observer);
  const opposite = (observer, creature) => (observer.kind === 'enemy') !== (creature.kind === 'enemy');
  const foes = creature => actors.filter(observer => !observer.hidden && canObserve(observer, creature) && opposite(observer, creature));
  const coverFrom = (observer, creature) => attackCover(map, observer, creature, actors);
  function quality(observer, creature) {
    if (!canObserve(observer, creature)) return SIGHT.unseen;
    const sense = sight().observe(observer, creature);
    return sense && coverFrom(observer, creature) !== 'total' ? sense : SIGHT.unseen;
  }
  function detects(observer, creature) {
    if (observer?.id === creature.id) return true;
    const sense = quality(observer, creature);
    return Boolean(sense && (creature.stealth.foundBy?.includes(observer.id)
      || passivePerception(observer, sense === SIGHT.dim) >= creature.stealth.dc));
  }
  return {
    canHide(creature) {
      let shelter = sight().obscured(creature);
      for (const observer of foes(creature)) {
        const cover = coverFrom(observer, creature);
        if (cover === 'total' || cover === 'three-quarters') shelter = true;
        if (cover !== 'total' && sight().observe(observer, creature)) return false;
      }
      return shelter;
    },
    detects,
    observe: (observer, tile) => sight().observe(observer, tile),
    find(observer, creature, normal, dim) {
      const sense = quality(observer, creature);
      if (!sense || (sense === SIGHT.dim ? dim : normal) < creature.stealth.dc) return false;
      if (opposite(observer, creature)) endHiding(creature);
      else (creature.stealth.foundBy ??= []).push(observer.id);
      return true;
    },
    foundByFoe: creature => foes(creature).some(observer => detects(observer, creature)),
  };
}
