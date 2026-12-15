import { featureResources } from './class-features.mjs';
export function createClassFeaturePanel(root, { run }) {
  root.innerHTML = '<details data-class-features><summary>Class abilities</summary><div data-class-list class="class-feature-list"></div></details>';
  const disclosure = root.querySelector('details'), list = root.querySelector('[data-class-list]');
  let signature = null, role = null;
  const busy = new Set();
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  return { update(view, map) {
    const nextRole = view?.previewActorId ? null : view?.role;
    const dm = nextRole === 'dm';
    const rows = nextRole ? (view.actors ?? []).filter(actor => actor.kind === 'player' && (dm ? actor.mapId === map?.id : actor.id === view.characterId))
      .map(actor => ({ id: actor.id, name: actor.name, hp: actor.hp, maxHp: actor.maxHp, conditions: actor.conditions ?? [],
        features: featureResources(actor), combat: dm ? view.encounters?.[actor.mapId] : view.combat })).filter(row => row.features.length) : [];
    root.hidden = !rows.length;
    if (nextRole !== role) { role = nextRole; disclosure.open = false; signature = null; }
    const next = JSON.stringify([role, rows, Boolean(view?.gameplayReview?.waiting)]);
    if (next === signature) return;
    signature = next; list.replaceChildren();
    for (const row of rows) {
      const combat = row.combat;
      const blocked = row.hp <= 0 || row.conditions.some(c => ['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(c))
        || Boolean(combat && (combat.activeId !== row.id || combat.reaction)) || Boolean(view?.gameplayReview?.waiting);
      const card = el('div', null, 'class-feature-card');
      if (dm) card.append(el('strong',row.name));
      for (const feature of row.features) {
        const line = el('div',null,'class-feature-row');
        line.append(el('strong',feature.name + ' · ' + feature.remaining + '/' + feature.max));
        line.append(el('p',feature.id === 'second-wind' ? 'Bonus action · 1d10 + Fighter level HP; recover one use per short rest.' : 'Extra non-Magic action after normal action; once per turn. Refills on rest.','empty'));
        const use = el('button','Use ' + feature.name,'button compact ghost'); use.type = 'button';
        const key = row.id + ':' + feature.id;
        use.disabled = busy.has(key) || blocked || !feature.remaining || (feature.id === 'second-wind'
          ? row.hp >= row.maxHp || Boolean(combat && !combat.bonus)
          : !combat || combat.action || combat.attacksRemaining > 0 || combat.surgeUsed);
        use.addEventListener('click',async () => {
          if (use.disabled || busy.has(key)) return;
          busy.add(key); use.disabled = true;
          try { await run('useClassFeature',{actorId:row.id,featureId:feature.id,expectedRemaining:feature.remaining}); }
          finally { busy.delete(key); signature = null; if (use.isConnected) use.disabled = false; }
        });
        line.append(use);
        if (dm) {
          const field = el('label',null,'field'); field.append(el('span','DM override remaining uses'));
          const select = el('select'); select.setAttribute('aria-label',row.name + ' ' + feature.name + ' remaining uses');
          for (let i=0;i<=feature.max;i++) { const option=el('option',String(i)); option.value=String(i); select.append(option); }
          select.value=String(feature.remaining); select.disabled=Boolean(view?.gameplayReview?.waiting);
          select.addEventListener('change',()=>run('setClassFeatureRemaining',{actorId:row.id,featureId:feature.id,remaining:Number(select.value)}));
          field.append(select); line.append(field);
        }
        card.append(line);
      }
      list.append(card);
    }
  }};
}
