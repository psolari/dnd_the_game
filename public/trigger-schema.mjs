import { propType } from './prop-catalog.mjs';

export const TRIGGER_EVENTS = Object.freeze(['use', 'enter', 'leave', 'place', 'sequence', 'destroy', 'rotate']);
export const TRIGGER_RESETS = Object.freeze(['auto', 'once', 'manual']);
export const TRIGGER_CONDITION_FIELDS = Object.freeze(['open', 'locked', 'lit', 'armed', 'on', 'spent', 'hidden']);

const triggerActions = Object.freeze({
  door: ['open', 'close', 'toggle', 'unlock'],
  loot: ['open', 'close', 'toggle', 'unlock'],
  light: ['ignite', 'extinguish', 'toggle'],
  trap: ['arm', 'disarm', 'reset'],
  lever: ['reset'],
  drink: ['reset'],
  consume: ['reset'],
});

export function triggerActionsFor(target) {
  if (!target) return [];
  const interaction = propType(target.type)?.interaction;
  return [...(triggerActions[interaction] ?? []), 'reveal', 'hide', ...(target.environmentAttack ? ['release-hazard'] : []), ...(target.mechanism ? ['reset'] : []), ...(target.mimic?['reveal-mimic']:[])];
}

export function configureTrigger(map, source, input, actors) {
  if (input === null) return null;
  const effects = input?.effects;
  if (!TRIGGER_EVENTS.includes(input?.event) || !TRIGGER_RESETS.includes(input?.reset)
    || !Array.isArray(effects) || effects.length < 1 || effects.length > 8) {
    throw new TypeError('Choose a trigger event, reset mode, and one to eight effects.');
  }
  if (input.event === 'rotate' && !source.mechanism) throw new TypeError('Enable rotation before setting a rotate trigger.');
  let condition;
  if(input.condition!=null){const c=input.condition;const target=map.objects?.find(o=>o.id===c.targetId);if(!target||!TRIGGER_CONDITION_FIELDS.includes(c.field)||typeof c.value!=='boolean')throw new TypeError('Choose a valid trigger condition.');condition={targetId:c.targetId,field:c.field,value:c.value};}
  return {
    event: input.event, reset: input.reset, ...(condition?{condition}:{}),
    effects: effects.map(effect => {
      const target = [...(map.objects ?? []), ...actors.filter(actor => actor.mapId === map.id && actor.kind !== 'player')]
        .find(candidate => candidate.id === effect?.targetId && candidate.id !== source.id);
      if (!target || !triggerActionsFor(target).includes(effect.action)) throw new TypeError('Choose a valid target and effect for this trigger.');
      const delay=effect.delay??0;if(!Number.isInteger(delay)||delay<0||delay>20)throw new TypeError('Use a delay of 0–20 DM steps.');
      return { targetId: target.id, action: effect.action, ...(delay?{delay}:{}) };
    }),
  };
}


// Read-only draft validation and timeline; no effects are executed and no queue advances.
export function previewTrigger(map, source, input, actors = []) {
  const trigger = configureTrigger(map, source, input, actors);
  if (!trigger) return { lines: ['Trigger disabled.'], condition: true };
  const target = trigger.condition && (map.objects ?? []).find(o => o.id === trigger.condition.targetId);
  const condition = !trigger.condition || (Boolean(target) && Boolean(target[trigger.condition.field]) === trigger.condition.value);
  const labels = new Map([...(map.objects ?? []), ...actors.filter(a => a.mapId === map.id && a.kind !== 'player')].map(o => [o.id, o.name ?? o.id]));
  let step = 0;
  const lines = [
    'Event: ' + trigger.event + ' · reset: ' + trigger.reset,
    trigger.condition ? 'Condition currently ' + (condition ? 'passes' : 'fails') + ': ' + labels.get(trigger.condition.targetId) + ' / ' + trigger.condition.field + ' = ' + trigger.condition.value : 'No condition',
    ...trigger.effects.map((effect, i) => {
      step += effect.delay ?? 0;
      return (i + 1) + '. ' + (step ? 'DM step ' + step : 'Immediately') + ' → ' + effect.action + ' → ' + labels.get(effect.targetId);
    }),
    'Preview only: actual effect eligibility, occupancy, fired state and pending queue are checked by the server at execution.'
  ];
  return { lines, condition };
}
