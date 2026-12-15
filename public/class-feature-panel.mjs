import { featureResources, rageActive, rageDamage, sneakAttackDice, bardicDie, hasBardicInspiration } from './class-features.mjs';
export function createClassFeaturePanel(root, { run }) {
  root.innerHTML = '<details data-class-features><summary>Class abilities</summary><div data-class-list class="class-feature-list"></div></details>';
  const disclosure = root.querySelector('details'), list = root.querySelector('[data-class-list]');
  let signature = null, role = null, latest = null, latestMap = null, latestActor = null;
  const busy = new Set();
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function render(view, map, selected) {
    latest = view; latestMap = map; latestActor = selected;
    const nextRole = view?.previewActorId ? null : view?.role;
    const dm = nextRole === 'dm';
    const actors = nextRole ? (view.actors ?? []) : [];
    const rows = actors.filter(actor => actor.kind === 'player' && (dm ? actor.mapId === map?.id && actor.id===selected?.id : actor.id === view.characterId))
      .map(actor => ({ id: actor.id, name: actor.name, hp: actor.hp, maxHp: actor.maxHp, conditions: actor.conditions ?? [],
        rage: rageActive(actor), rageState: actor.rage, rageDamage: rageDamage(actor), sneak: sneakAttackDice(actor),
        sneakEnabled: actor.sneakAttackEnabled === true, bardic: hasBardicInspiration(actor) ? actor.bardicInspiration : null,
        slots: actor.slots ?? {}, features: featureResources(actor), combat: dm ? view.encounters?.[actor.mapId] : view.combat,
        targets: actors.filter(other => other.kind === 'player' && other.id !== actor.id && other.mapId === actor.mapId && !other.deathSaves?.dead)
          .map(other => ({ id: other.id, name: other.name, inspired: hasBardicInspiration(other) })) }))
      .filter(row => row.features.length || row.sneak || row.bardic);
    root.hidden = !rows.length;
    if (nextRole !== role) { role = nextRole; disclosure.open = false; signature = null; }
    const next = JSON.stringify([role, rows, Boolean(view?.gameplayReview?.waiting), [...busy]]);
    if (next === signature) return;
    signature = next; list.replaceChildren();
    for (const row of rows) {
      const combat = row.combat;
      const waiting = Boolean(view?.gameplayReview?.waiting);
      const blocked = row.hp <= 0 || row.conditions.some(c => ['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(c))
        || Boolean(combat && (combat.activeId !== row.id || combat.reaction)) || waiting;
      const card = el('div', null, 'class-feature-card');
      if (dm) card.append(el('strong',row.name));
      function button(container, label, type, fields, disabled = false, confirmMessage = '') {
        const use = el('button',label,'button compact ghost'); use.type = 'button';
        const key = row.id + ':' + type;
        use.disabled = disabled || busy.has(key);
        use.addEventListener('click',async () => {
          if (use.disabled || busy.has(key) || (confirmMessage && !window.confirm(confirmMessage))) return;
          busy.add(key); use.disabled = true;
          try { await run(type,{actorId:row.id,...(typeof fields === 'function' ? fields() : fields)}); }
          finally { busy.delete(key); signature = null; render(latest, latestMap, latestActor); }
        });
        container.append(use);
        return use;
      }
      if (row.sneak) {
        const line = el('div',null,'class-feature-row');
        line.append(el('strong','Sneak Attack · '+row.sneak+'d6'));
        line.append(el('p','Opt in to add damage to the first qualifying hit each combat turn, including reactions. Finesse or ranged weapon; advantage or an adjacent enemy of the target; no disadvantage. Outside combat, adjudicate manually.','empty'));
        if (combat?.sneakAttackUsed?.includes(row.id)) line.append(el('p','Used this turn.','empty'));
        button(line,row.sneakEnabled?'Automatic Sneak Attack: On':'Automatic Sneak Attack: Off','setSneakAttack',{enabled:!row.sneakEnabled},waiting);
        card.append(line);
      }
      if (row.bardic) {
        const line = el('div',null,'class-feature-row');
        line.append(el('strong','Received Bardic Inspiration · d'+row.bardic.sides));
        line.append(el('p','For failed D20 Tests, spend through the roll decision when offered. For a private/unknown DC, confirm failure with your DM before using the manual die.','empty'));
        if (combat) line.append(el('p',row.bardic.turnsLeft+' personal turns remaining (free-roam time is DM-controlled).','empty'));
        button(line,'Roll for DM-adjudicated failure','spendManualBardic',{grantId:row.bardic.id,confirmFailed:true},waiting,'Has the DM confirmed this D20 Test failed? This consumes the received die; apply the bonus manually, not to an already-resolved automatic effect.');
        if (dm) button(line,'Expire received die','expireBardicInspiration',{},waiting);
        card.append(line);
      }
      for (const feature of row.features) {
        const line = el('div',null,'class-feature-row');
        line.append(el('strong',feature.name + ' · ' + feature.remaining + '/' + feature.max));
        const descriptions = {
          'second-wind':'Bonus action · 1d10 + Fighter level HP; recover one use per short rest.',
          'action-surge':'Extra non-Magic action after normal action; once per turn. Refills on rest.',
          'rage':'Bonus action · +'+row.rageDamage+' Strength attack damage; Strength checks/saves advantage and physical resistance. Recover one use per short rest.',
          'persistent-rage':'Once per long rest, regain all Rage uses on your first turn after initiative.',
          'bardic-inspiration':'Bonus action · grant d'+bardicDie({classId:'bard',level:feature.level})+' to another player character within 60 ft. Uses based on Charisma.',
        };
        line.append(el('p',descriptions[feature.id] ?? '', 'empty'));
        const payload = {featureId:feature.id,expectedRemaining:feature.remaining};
        if (feature.id === 'rage' && row.rage) {
          line.append(el('strong','Raging · '+(combat ? row.rageState.remaining+' turns remaining' : 'DM controls duration')));
          if (feature.level < 15) button(line,'Extend Rage (bonus action)','maintainRage',{},blocked||!combat||!combat.bonus);
          button(line,'End Rage','endRage',{},waiting||(!dm&&Boolean(combat&&(combat.activeId!==row.id||combat.reaction))));
        } else if (feature.id === 'bardic-inspiration') {
          const select = el('select'); select.setAttribute('aria-label','Bardic Inspiration recipient');
          const placeholder = el('option','Choose recipient'); placeholder.value=''; select.append(placeholder);
          for (const target of row.targets) {
            if (target.inspired) continue;
            const option=el('option',target.name); option.value=target.id; select.append(option);
          }
          select.value=''; line.append(select);
          const disabled = blocked||!feature.remaining||Boolean(combat&&!combat.bonus);
          const grant = button(line,'Grant Bardic Inspiration','useClassFeature',()=>({...payload,targetId:select.value}),true);
          // Button helper uses a live disabled guard; select enables only a valid target.
          select.addEventListener('change',()=>{grant.disabled=disabled||!select.value||busy.has(row.id+':useClassFeature');});
          if (feature.level >= 5 && feature.remaining < feature.max) {
            for (const [level,count] of Object.entries(row.slots).filter(([,count])=>count>0)) {
              button(line,'Spend level '+level+' slot to recover 1 use','recoverBardicUse',{slotLevel:Number(level),expectedSlots:count,expectedRemaining:feature.remaining},blocked,'Expend one spell slot to regain one use of Bardic Inspiration?');
            }
          }
        } else {
          const unavailable = feature.id === 'second-wind' ? row.hp >= row.maxHp || Boolean(combat&&!combat.bonus)
            : feature.id === 'rage' ? Boolean(combat&&!combat.bonus)
            : feature.id === 'persistent-rage' ? !combat || combat.round!==1 || !combat.initiativeRecovery?.includes(row.id)
            : !combat || combat.action || combat.attacksRemaining>0 || combat.surgeUsed;
          button(line,'Use '+feature.name,'useClassFeature',payload,blocked||!feature.remaining||unavailable);
        }
        if (dm) {
          const field = el('label',null,'field'); field.append(el('span','DM override remaining uses'));
          const select = el('select'); select.setAttribute('aria-label',row.name+' '+feature.name+' remaining uses');
          for(let i=0;i<=feature.max;i++){const option=el('option',String(i));option.value=String(i);select.append(option);}
          select.value=String(feature.remaining);select.disabled=waiting;
          select.addEventListener('change',()=>run('setClassFeatureRemaining',{actorId:row.id,featureId:feature.id,remaining:Number(select.value)}));
          field.append(select);line.append(field);
        }
        card.append(line);
      }
      list.append(card);
    }
  }
  return { update: render };
}
