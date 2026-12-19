const style = (label, tint, shape = 'ring') => ({ label, tint, shape });
export const visualStyles = {
  'second-wind': style('Second Wind', [.43, .94, .65], 'rise'),
  surge: style('Action Surge', [.97, .76, .29], 'rays'),
  'rage-start': style('Rage', [.96, .34, .19], 'rays'),
  'rage-end': style('Rage ended', [.95, .54, .36]),
  sneak: style('Sneak Attack', [.73, .64, .98], 'rays'),
  'bardic-grant': style('Bardic Inspiration', [.92, .49, .95], 'rise'),
  'bardic-spend': style('Inspiration spent', [.92, .49, .95], 'rays'),
  'bardic-recovery': style('Bardic Inspiration recovered', [.92, .49, .95], 'rise'),
  'level-up': style('Level advanced', [1, .81, .35], 'rise'),
  'condition-start': style('Condition applied', [.76, .61, .94], 'rays'),
  'condition-end': style('Condition ended', [.56, .81, .83]),
  hazard: style('Environmental damage', [.98, .61, .32], 'rays'),
  'hazard-fire': style('Fire damage', [1, .44, .23], 'rise'),
  'hazard-cold': style('Cold damage', [.51, .83, 1], 'rays'),
  'hazard-lightning': style('Lightning damage', [.75, .76, 1], 'rays'),
  'hazard-fall': style('Fall impact', [.82, .70, .53]),
  unlock: style('Unlocked', [1, .80, .37], 'rise'),
  discovery: style('Discovered', [.59, .86, 1], 'rise'),
  illusion: style('Illusion dispersed', [.71, .83, 1], 'rays'),
  offering: style('Offering accepted', [.56, .89, .67], 'rise'),
  mechanism: style('Mechanism moved', [.86, .75, .47]),
  mirror: style('Mirror revealed a clue', [.73, .91, 1], 'rise'),
  portal: style('Portal revealed', [.69, .65, 1], 'rise'),
  mimic: style('Disguise broken', [.94, .54, .31], 'rays'),
  emerge: style('Creature revealed', [.94, .60, .38]),
  'legendary-action': style('Legendary action', [.94, .69, .32], 'rays'),
  'legendary-resistance': style('Legendary resistance', [.49, .80, 1], 'rise'),
  'lair-action': style('Lair action declared', [.83, .62, .97]),
  'ready-start': style('Ready', [.65, .81, 1]),
  'ready-release': style('Readied action released', [.65, .81, 1], 'rays'),
  'ready-cancel': style('Readied action cancelled', [.68, .75, .82]),
  'ready-end': style('Readiness ended', [.68, .75, .82]),
  counterspell: style('Spell interrupted', [.67, .67, 1], 'rays'),
  'hellish-rebuke': style('Hellish Rebuke', [1, .42, .22], 'rise'),
  'feather-fall': style('Feather Fall', [.75, .91, .98], 'rise'),
};

export function projectedVisualChanges(previous, next, mapId) {
  if (!previous || next.revision !== previous.revision + 1 || next.visualReset !== previous.visualReset
    || next.characterId !== previous.characterId || next.previewActorId !== previous.previewActorId) return [];
  const oldActors = new Map(previous.actors.filter(actor => actor.mapId === mapId).map(actor => [actor.id, actor]));
  const oldProps = new Map((previous.maps.find(map => map.id === mapId)?.objects ?? []).map(prop => [prop.id, prop]));
  const changes = [];
  const add = (id, cue, extra) => changes.push({ id: `${next.revision}:${id}:${cue}`, mapId, cue, ...extra });
  for (const actor of next.actors) {
    if (actor.mapId !== mapId) continue;
    const old = oldActors.get(actor.id);
    if (!old || old.hidden || actor.hidden) continue;
    const mark = (cue, extra) => add(actor.id, cue, { actorId: actor.id, targetId: actor.id, ...extra });
    if (Boolean(old.raging || old.rage) !== Boolean(actor.raging || actor.rage)) {
      mark(actor.raging || actor.rage ? 'rage-start' : 'rage-end');
    }
    if (old.readied !== actor.readied && !next.visualEvents?.some(event => event.targetId === actor.id && ['ready-release', 'ready-cancel'].includes(event.cue))) {
      mark(actor.readied ? 'ready-start' : 'ready-end');
    }
    const hiddenStatuses = new Set(['invisible', 'grappled', 'prone', 'unconscious']);
    for (const [from, to, cue, verb] of [
      [old, actor, 'condition-start', 'Applied'],
      [actor, old, 'condition-end', 'Ended'],
    ]) {
      const names = (to.conditions ?? []).filter(condition => !hiddenStatuses.has(condition) && !from.conditions?.includes(condition));
      if (names.length) mark(cue, { label: `${verb} · ${names.join(', ')}` });
    }
    const recovered = (old.classFeatureSpent?.['bardic-inspiration'] ?? 0)
      > (actor.classFeatureSpent?.['bardic-inspiration'] ?? 0);
    if (recovered && !next.visualEvents?.some(event => event.actorId === actor.id && event.cue === 'bardic-recovery')) {
      mark('bardic-recovery');
    }
  }
  for (const prop of next.maps.find(map => map.id === mapId)?.objects ?? []) {
    const old = oldProps.get(prop.id);
    if (!old || prop.hidden) continue;
    const cue = prop.illusionRevealed && !old.illusionRevealed ? 'illusion'
      : old.hidden ? (prop.type === 'portal' ? 'portal' : 'discovery')
        : old.locked && !prop.locked ? 'unlock'
          : (prop.placementPuzzle?.completed || prop.canPlace === false)
            && (old.placementPuzzle?.completed === false || old.canPlace === true) ? 'offering'
            : old.open !== prop.open || old.on !== prop.on || (old.mechanismPosition ?? old.mechanism?.position) !== (prop.mechanismPosition ?? prop.mechanism?.position)
              ? 'mechanism' : null;
    if (cue && !next.visualEvents?.some(event => event.propId === prop.id && event.cue === cue)) add(prop.id, cue, { propId: prop.id });
  }
  return changes;
}

export function createTableVisuals() {
  const played = new Set();
  let clips = [];
  return {
    update(events, now, reset) {
      if (reset) clips = [];
      for (const event of events ?? []) {
        if (!Object.hasOwn(visualStyles, event.cue) || played.has(event.id)) continue;
        played.add(event.id);
        if (played.size > 256) played.delete(played.values().next().value);
        clips.push({ ...event, start: now });
      }
      clips = clips.slice(-40);
    },
    frame(now) {
      clips = clips.filter(clip => now - clip.start < 1250);
      return clips.map(clip => ({ ...visualStyles[clip.cue], ...clip, age: (now - clip.start) / 1250 }));
    },
  };
}

export function drawTableCue(mesh, point, cue, reduced) {
  const [x, y, z] = point;
  const age = reduced ? .35 : cue.age;
  const opacity = reduced ? .68 : Math.min(1, .2 + age * 9, (1 - age) * 3);
  const tint = [...cue.tint, opacity];
  mesh.ring(x, y + .025, z, .40 + age * .42, .035, tint, 22);
  if (reduced) return;
  if (cue.shape === 'ring') {
    mesh.ring(x, y + .05, z, .23 + age * .87, .018, [...cue.tint, opacity * .54], 22);
  } else {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const radius = .30 + age * (cue.shape === 'rise' ? .14 : .64);
      const lift = cue.shape === 'rise' ? .08 + age * 1.16 : .18 + Math.sin(age * Math.PI) * .27;
      const end = [x + radius * dx, y + lift, z + radius * dz];
      mesh.beam([end[0] - dx * .13, end[1] - .13, end[2] - dz * .13], end, .026, tint, 4);
    }
  }
}
