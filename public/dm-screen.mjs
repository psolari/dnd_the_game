import { privateNotes } from './dm-screen-reference.mjs';

export function createDmScreen(root, opener, { run, navigate, openJournalEntry }) {
  root.innerHTML = '<header class="dm-screen-heading"><h2 id="dm-screen-title">Dungeon Master screen</h2>'
    + '<button type="button" class="button ghost compact" data-close>Close</button></header>'
    + '<p class="empty" data-scene></p><nav class="dm-screen-tabs" aria-label="DM screen sections"></nav>'
    + '<div class="dm-screen-body" data-body></div><div class="dm-screen-live" data-live hidden></div>';
  const find = selector => root.querySelector(selector);
  const nav = find('nav'), body = find('[data-body]');
  const tabs = [['rolls','Roll requests'],['encounters','Encounter calculator'],['notes','Notes'],['tools','Session tools']];
  const live = find('[data-live]');
  const panels = new Map([['rolls', document.getElementById('roll-request-panel')], ['encounters', document.getElementById('encounter-calculator')]]);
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
  const buttons = new Map();
  let view = null, map = null, allowed = false, tab = 'rolls', noteSignature = '', notesRoot = null;
  let generation = 0, busy = false;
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
    generation++; busy = false; root.hidden = true; live.hidden = true; body.replaceChildren(); notesRoot = null; noteSignature = '';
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
  function render() {
    if (!allowed || root.hidden) return;
    generation++; busy = false; body.replaceChildren(); notesRoot = null; noteSignature = '';
    for (const [id, node] of buttons) node.setAttribute('aria-pressed', String(id === tab));
    placePanels(true);
    const showLive = panels.has(tab);
    live.hidden = !showLive;
    body.hidden = showLive;
    if (showLive) {
      const panel = panels.get(tab);
      const details = panel.querySelector(tab === 'rolls' ? '[data-dm]' : '[data-encounter-details]');
      if (details) details.open = true;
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
    body.append(el('p','Session controls. Preparation tools are still available in their existing locations until migration is complete.','empty'));
    const tools = [['checkpoints','Checkpoints / combat undo'],['hazards','Environmental damage'],['portable','Campaign import / export'],['pause','Pause/resume gameplay']];
    const list = el('div',null,'dm-screen-tools');
    for (const [key,label] of tools) list.append(button(label,() => { close(); navigate(key); }));
    body.append(list);
  }
  for (const [id,label] of tabs) {
    const node = button(label,() => { if (tab !== id) { tab = id; render(); } });
    node.setAttribute('aria-pressed',String(id === tab)); buttons.set(id,node); nav.append(node);
  }
  find('[data-close]').addEventListener('click',() => close(true));
  const heading = find('.dm-screen-heading');
  let drag = null;
  heading.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button')) return;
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
  reset();
  return { reset, update(next, scene) {
    if (next?.role !== 'dm' || next.previewActorId) { reset(); return; }
    allowed = true; view = next; map = scene; opener.hidden = false; placePanels(true);
    find('[data-scene]').textContent = (map?.name ?? 'No scene') + ' · DM only';
    renderNotes();
  }};
}
