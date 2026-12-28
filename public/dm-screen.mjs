import { helpControl, installContextHelp } from './context-help.mjs';
import { spellObscurement } from './spell-area.mjs';
import { customSpellFor } from './custom-spells.mjs';
import { privateNotes, RULES } from './dm-screen-reference.mjs';

const sessionGuides = RULES.filter(([title]) => ['Unarmed animations', 'Tavern activities', 'Group relocation', 'Grease', 'Web and Dispel Magic', 'Darkness and Fog Cloud', 'Wall of Fire and Spirit Guardians', 'Custom spells', 'Combat movement planning', 'Companions', 'Jumping and swimming'].includes(title));

export function createDmScreen(root, opener, { run, openJournalEntry, panels: controls, openPanel }) {
  root.innerHTML = '<header class="dm-screen-heading"><h2 id="dm-screen-title">Dungeon Master screen</h2>'
    + '<div class="button-row"><button type="button" class="button ghost compact" data-popout>Pop out</button><button type="button" class="button ghost compact" data-close>Close</button></div></header>'
    + '<p class="empty" data-scene></p><nav class="dm-screen-tabs" aria-label="DM screen sections"></nav>'
    + '<div class="dm-screen-body" data-body></div><div class="dm-screen-live" data-live hidden></div>';
  const find = selector => root.querySelector(selector);
  const nav = find('nav'), body = find('[data-body]');
  const tabs = [['rolls','Roll requests'],['encounters','Encounter calculator'],['combat','Apply damage'],['legendary','Legendary actions'],['campaign','Campaign'],['notes','Notes'],['tools','Session']];
  const live = find('[data-live]');
  const panels = new Map([['rolls', controls['roll-request-panel']], ['encounters', controls['encounter-calculator']], ['combat',controls['damage-preparation']],['legendary',controls['legendary-actions']],['campaign',controls['dm-preparation-panel']]]);
  const homes = new Map();
  for (const [key, panel] of panels) {
    const marker = document.createComment('DM screen panel home: ' + key);
    panel.before(marker); homes.set(key, marker);
  }
  function placePanels(inScreen) {
    for (const [key, panel] of panels) {
      const home = homes.get(key);
      if (inScreen && panel.parentNode !== live) live.append(panel);
      else if (!inScreen && panel.parentNode === live) home.after(panel);
      panel.classList.toggle('dm-screen-inactive', inScreen && key !== tab);
    }
  }
  const home = document.createComment('DM screen window home');
  root.before(home);
  let popup = null;
  const popButton = find('[data-popout]');
  function dock(closeWindow = true) {
    const old = popup;
    popup = null;
    if (root.ownerDocument !== document) home.after(root);
    root.classList.remove('dm-screen-popped');
    popButton.textContent = 'Pop out';
    if (closeWindow && old && !old.closed) old.close();
  }
  function popOut() {
    if (popup && !popup.closed) { dock(); return; }
    const child = window.open('', '_blank', 'popup,width=760,height=720');
    if (!child) { popButton.textContent = 'Pop-up blocked; retry'; return; }
    popup = child;
    try {
      child.document.title = 'Tablebound — DM Screen';
      child.document.documentElement.lang = 'en';
      for (const stylesheet of document.querySelectorAll('link[rel="stylesheet"]')) {
        const link = child.document.createElement('link'); link.rel = 'stylesheet'; link.href = stylesheet.href;
        child.document.head.append(link);
      }
      child.document.body.style.margin = '0';
      child.document.body.append(root);
      installContextHelp(child.document);
      root.classList.add('dm-screen-popped'); popButton.textContent = 'Dock';
      child.addEventListener('pagehide', () => { if (popup === child) dock(false); });
      child.focus();
    } catch { dock(); }
  }
  popButton.addEventListener('click', popOut);
  window.addEventListener('pagehide', () => dock());
  const buttons = new Map();
  let view = null, map = null, allowed = false, tab = 'rolls', noteSignature = '', notesRoot = null;
  let generation = 0, busy = false;
  let spellAreaList, spellAreaSignature = '';
  const areaBusy = new Set();
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function button(label, callback) {
    const node = el('button', label, 'button ghost compact');
    node.type = 'button';
    node.addEventListener('click', () => { if (allowed && !root.hidden) callback(); });
    return node;
  }
  function close(restoreFocus = false) {
    dock(); generation++; busy = false; root.hidden = true; live.hidden = true; body.replaceChildren(); notesRoot = null; noteSignature = '';
    spellAreaList = null;
    opener.setAttribute('aria-expanded', 'false');
    if (restoreFocus && allowed) opener.focus();
  }
  function reset() {
    allowed = false; view = map = null; tab = 'rolls'; placePanels(false);
    close(); opener.hidden = true; find('[data-scene]').textContent = '';
  }
  function renderNotes(force = false) {
    if (!allowed || root.hidden || tab !== 'notes' || !notesRoot) return;
    const notes = privateNotes(view);
    const next = JSON.stringify(notes);
    if (!force && next === noteSignature) return;
    noteSignature = next;
    notesRoot.replaceChildren();
    if (!notes.length) notesRoot.append(el('p','No private journal entries yet.','empty'));
    for (const entry of notes) {
      const card = el('article', null, 'dm-screen-card');
      card.append(el('strong', entry.title));
      card.append(el('p', (entry.category ?? 'note') + (entry.location?.mapName ? ' · ' + entry.location.mapName : '') + ' · DM only','empty'));
      if (entry.body) card.append(el('p', entry.body, 'dm-screen-note'));
      card.append(button('Open in journal', () => { close(); openJournalEntry(entry.id); }));
      notesRoot.append(card);
    }
  }
  function renderSpellAreas() {
    if (!spellAreaList || tab !== 'tools' || root.hidden) return;
    const areas = (view.spellAreas ?? []).filter(area => area.mapId === map?.id);
    const inCombat = Boolean(view.encounters?.[map?.id]);
    const conditions = (view.timedConditions ?? []).filter(row => row.mapId === map?.id && row.duration === 'spell');
    const rituals = view.actors.filter(actor => actor.mapId === map?.id && actor.spellRitual).map(actor => ({
      actorId: actor.id, name: actor.name, id: actor.spellRitual.id,
      spellName: customSpellFor(actor, actor.spellRitual.spellId)?.name ?? 'Custom ritual',
      ready: actor.spellRitual.readyAt <= view.serverTime,
    }));
    const signature = JSON.stringify([areas, conditions, rituals, inCombat, [...areaBusy]]);
    if (signature === spellAreaSignature) return;
    spellAreaSignature = signature;
    spellAreaList.replaceChildren(el('h3', 'Active spell areas'));
    if (!areas.length) {
      spellAreaList.append(el('p', 'No active spell areas on this scene.', 'empty'));
    }
    for (const area of areas) {
      const cell = area.center ?? area.cells[0];
      const name = area.name ?? ({ grease: 'Grease', web: 'Web' }[area.spellId] ?? area.spellId);
      const card = el('article', null, 'dm-screen-card');
      const actions = el('div', null, 'button-row');
      const update = async (choice, selectedCell, rounds) => {
        if (areaBusy.has(area.id)) return;
        areaBusy.add(area.id);
        renderSpellAreas();
        try {
          if (choice === 'ignite') await run('igniteWebCell', { mapId: area.mapId, areaId: area.id, cell: selectedCell });
          else await run('resolveSpellArea', { mapId: area.mapId, areaId: area.id, choice, rounds });
        } finally {
          areaBusy.delete(area.id);
          renderSpellAreas();
        }
      };
      const advance = button('Advance one round', () => update('advance'));
      const obscure = spellObscurement(area.spellId);
      const end = button(area.spellId === 'fog-cloud' ? 'Disperse fog' : 'End effect', () => update('end'));
      advance.disabled = inCombat || areaBusy.has(area.id);
      end.disabled = areaBusy.has(area.id);
      actions.append(advance);
      if (obscure) {
        const minute = button('Advance one minute', () => update('advance', undefined, 10));
        minute.disabled = inCombat || areaBusy.has(area.id);
        actions.append(minute);
      }
      actions.append(end);
      card.append(el('strong', name),
        el('p', `${obscure ? 'Center' : 'Tile'} ${cell.x + 1}, ${cell.y + 1}${obscure ? ` · ${area.radius} ft radius` : ''} · ${area.remaining} round${area.remaining === 1 ? '' : 's'} left${!area.name || area.condition ? ` · DC ${area.saveDc}` : ''}`, 'empty'), actions);
      if (area.spellId === 'web') {
        const choices = area.cells.filter(cell => !cell.burning);
        const label = el('label', 'Web cell', 'field');
        const select = el('select');
        for (const [index, cell] of choices.entries()) {
          const option = el('option', `${cell.x + 1}, ${cell.y + 1} · elevation ${cell.elevation * 5} ft`);
          option.value = index;
          select.append(option);
        }
        const ignite = button('Ignite selected cell', () => update('ignite', choices[Number(select.value)]));
        ignite.disabled = !choices.length || areaBusy.has(area.id);
        label.append(select);
        card.append(label, ignite);
      }
      spellAreaList.append(card);
    }
    if (conditions.length) spellAreaList.append(el('h3', 'Active custom spell conditions'));
    for (const effect of conditions) {
      const card = el('article', null, 'dm-screen-card');
      const actions = el('div', null, 'button-row');
      const target = view.actors.find(actor => actor.id === effect.targetId)?.name ?? 'Creature';
      const update = async (type) => {
        if (areaBusy.has(effect.id)) return;
        areaBusy.add(effect.id);
        renderSpellAreas();
        try { await run(type, { effectId: effect.id }); }
        finally { areaBusy.delete(effect.id); renderSpellAreas(); }
      };
      const advance = button('Advance one round', () => update('advanceSpellCondition'));
      const end = button('End effect', () => update('removeTimedCondition'));
      advance.disabled = inCombat || areaBusy.has(effect.id);
      end.disabled = areaBusy.has(effect.id);
      actions.append(advance, end);
      card.append(el('strong', `${effect.spellEffect.name} · ${target}`),
        el('p', `${effect.condition} · ${effect.remaining} round${effect.remaining === 1 ? '' : 's'} left`, 'empty'), actions);
      spellAreaList.append(card);
    }
    if (rituals.length) spellAreaList.append(el('h3', 'Rituals in progress'));
    for (const ritual of rituals) {
      const card = el('article', null, 'dm-screen-card');
      const actions = el('div', null, 'button-row');
      const advance = button('Advance ritual time', async () => {
        advance.disabled = true;
        try { await run('advanceSpellRitual', { actorId: ritual.actorId, ritualId: ritual.id }); }
        finally { advance.disabled = false; }
      });
      advance.disabled = ritual.ready;
      actions.append(advance, button('Cancel ritual', () => run('endConcentration', { actorId: ritual.actorId })));
      card.append(el('strong', `${ritual.spellName} · ${ritual.name}`),
        el('p', ritual.ready ? 'Ready for the caster to finish' : 'Casting', 'empty'), actions);
      spellAreaList.append(card);
    }
  }
  function render() {
    if (!allowed || root.hidden) return;
    generation++; busy = false; body.replaceChildren(); notesRoot = null; noteSignature = '';
    spellAreaList = null;
    for (const [id, node] of buttons) node.setAttribute('aria-pressed', String(id === tab));
    placePanels(true);
    const showLive = panels.has(tab);
    live.hidden = !showLive;
    body.hidden = showLive;
    if (showLive) {
      const panel = panels.get(tab);
      const details = panel.querySelector(tab === 'rolls' ? '[data-dm]' : '[data-encounter-details]');
      if (details) details.open = true;
      openPanel?.(tab);
      return;
    }
    if (tab === 'notes') {
      body.append(el('p','Private campaign journal entries. New notes are saved on the server as DM-only. Use the journal to edit, delete or explicitly reveal an entry.','empty'));
      const form = el('form',null,'dm-screen-note-form');
      const title = el('input'); title.placeholder = 'Note title'; title.maxLength = 80; title.required = true; title.setAttribute('aria-label','Note title');
      const content = el('textarea'); content.placeholder = 'Private campaign note'; content.maxLength = 4000; content.rows = 4; content.setAttribute('aria-label','Private note');
      const pinLabel = el('label',null,'dm-screen-pin'); const pin = el('input'); pin.type = 'checkbox'; pin.checked = Boolean(map); pin.disabled = !map;
      pinLabel.append(pin,el('span','Link to current scene'));
      const submit = el('button','Save private note','button compact'); submit.type = 'submit';
      const feedback = el('p',null,'form-feedback'); feedback.setAttribute('role','status');
      form.append(title,content,pinLabel,submit,feedback); body.append(form);
      form.addEventListener('submit',async event => {
        event.preventDefault();
        if (!allowed || root.hidden || busy) return;
        if (!title.value.trim()) { feedback.textContent = 'Enter a title.'; return; }
        const current = generation; busy = true; submit.disabled = true;
        try {
          const ok = await run('saveJournalEntry',{category:'note',title:title.value.trim(),body:content.value.trim(),location:pin.checked && map ? {mapId:map.id} : null});
          if (current !== generation || !allowed) return;
          feedback.textContent = ok ? 'Private note saved.' : 'Note not saved. Check the table notification.';
          if (ok) { title.value = ''; content.value = ''; }
        } finally {
          if (current === generation) { busy = false; submit.disabled = false; }
        }
      });
      notesRoot = el('div',null,'dm-screen-list'); body.append(notesRoot); renderNotes(true);
      return;
    }
    body.append(helpControl('pausing gameplay', 'Pause or resume gameplay for the table. Chat remains available.'));
    body.append(button(view?.gamePaused?'Resume gameplay':'Pause gameplay',async()=>{ if(await run('setGamePause',{paused:!view?.gamePaused}))render(); }));
    spellAreaList = el('section', null, 'dm-screen-list');
    spellAreaSignature = '';
    body.append(spellAreaList);
    renderSpellAreas();
    for (const [title, description] of sessionGuides) {
      const guide = el('details', null, 'dm-screen-card');
      guide.append(el('summary', title), el('p', description, 'dm-screen-note'));
      body.append(guide);
    }
  }
  for (const [id,label] of tabs) {
    const node = button(label,() => { if (tab !== id) { tab = id; render(); } });
    node.setAttribute('aria-pressed',String(id === tab)); buttons.set(id,node); nav.append(node);
  }
  find('[data-close]').addEventListener('click',() => close(true));
  const heading = find('.dm-screen-heading');
  let drag = null;
  heading.addEventListener('pointerdown', event => {
    if (popup || event.button !== 0 || event.target.closest('button')) return;
    const rect = root.getBoundingClientRect();
    drag = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    heading.setPointerCapture(event.pointerId);
  });
  heading.addEventListener('pointermove', event => {
    if (!drag) return;
    const left = Math.max(0, Math.min(window.innerWidth - root.offsetWidth, event.clientX - drag.x));
    const top = Math.max(0, Math.min(window.innerHeight - root.offsetHeight, event.clientY - drag.y));
    root.style.left = left + 'px'; root.style.top = top + 'px';
    root.style.right = 'auto'; root.style.bottom = 'auto';
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) heading.addEventListener(name, () => { drag = null; });
  window.addEventListener('resize', () => {
    if (!root.style.left) return;
    root.style.left = Math.max(0, Math.min(window.innerWidth - root.offsetWidth, root.offsetLeft)) + 'px';
    root.style.top = Math.max(0, Math.min(window.innerHeight - root.offsetHeight, root.offsetTop)) + 'px';
  });
  opener.addEventListener('click',() => {
    if (!allowed) return;
    if (!root.hidden) { close(true); return; }
    root.hidden = false; opener.setAttribute('aria-expanded','true'); render(); find('[data-close]').focus();
  });
  root.addEventListener('keydown',event => { if (event.key === 'Escape') { event.stopPropagation(); close(true); } });
  try {
    const geometry = JSON.parse(localStorage.getItem('tablebound-dm-screen-geometry') || 'null');
    if (geometry && [geometry.left,geometry.top,geometry.width,geometry.height].every(Number.isFinite)) {
      root.style.width = Math.min(window.innerWidth - 16, Math.max(320, geometry.width))+'px';
      root.style.height = Math.min(window.innerHeight - 16, Math.max(220, geometry.height))+'px';
      root.style.left = Math.max(0,Math.min(window.innerWidth-320,geometry.left))+'px';
      root.style.top = Math.max(0,Math.min(window.innerHeight-220,geometry.top))+'px';
      root.style.right = root.style.bottom = 'auto';
    }
  } catch {}
  function saveGeometry() {
    if (popup || root.hidden) return;
    const r = root.getBoundingClientRect();
    try { localStorage.setItem('tablebound-dm-screen-geometry',JSON.stringify({left:r.left,top:r.top,width:r.width,height:r.height})); } catch {}
  }
  heading.addEventListener('pointerup', saveGeometry);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(saveGeometry).observe(root);
  reset();
  return { reset, update(next, scene) {
    if (next?.role !== 'dm' || next.previewActorId) { reset(); return; }
    const pauseChanged = view?.gamePaused !== next.gamePaused;
    allowed = true; view = next; map = scene; opener.hidden = false; placePanels(true);
    if(pauseChanged && tab==='tools' && !root.hidden) render();
    find('[data-scene]').textContent = (map?.name ?? 'No scene') + ' · DM only';
    renderNotes();
    renderSpellAreas();
  }};
}
