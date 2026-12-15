import { DC_TABLE, RULES, TABLE_GUIDE, CONDITIONS, searchReference, privateNotes } from './dm-screen-reference.mjs';

export function createDmScreen(root, opener, { run, navigate, openJournalEntry }) {
  root.innerHTML = '<header class="dm-screen-heading"><h2 id="dm-screen-title">Dungeon Master screen</h2>'
    + '<button type="button" class="button ghost compact" data-close>Close</button></header>'
    + '<p class="empty" data-scene></p><nav class="dm-screen-tabs" aria-label="DM screen sections"></nav>'
    + '<div class="dm-screen-body" data-body></div>';
  const find = selector => root.querySelector(selector);
  const nav = find('nav'), body = find('[data-body]');
  const tabs = [['rules','Rules'],['dc','DCs'],['conditions','Conditions'],['notes','Notes'],['tools','Tools']];
  const buttons = new Map();
  let view = null, map = null, allowed = false, tab = 'rules', query = '', noteSignature = '', notesRoot = null;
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
    generation++; busy = false; root.hidden = true; body.replaceChildren(); notesRoot = null; noteSignature = '';
    opener.setAttribute('aria-expanded', 'false');
    if (restoreFocus && allowed) opener.focus();
  }
  function reset() {
    allowed = false; view = map = null; tab = 'rules'; query = '';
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
    if (tab === 'rules' || tab === 'conditions') {
      body.append(el('p','2024 tabletop rules and Tablebound controls. Rules summaries use SRD 5.2.1.','empty'));
      const search = el('input');
      search.type = 'search'; search.placeholder = 'Search ' + tab; search.value = query;
      search.setAttribute('aria-label', 'Search ' + tab);
      body.append(search);
      const list = el('div', null, 'dm-screen-list');
      body.append(list);
      const fill = () => {
        list.replaceChildren();
        for (const [name, summary] of searchReference(tab === 'rules' ? [...RULES, ...TABLE_GUIDE] : CONDITIONS, query)) {
          const card = el('article', null, 'dm-screen-card');
          card.append(el('strong',name), el('p',summary)); list.append(card);
        }
        if (!list.children.length) list.append(el('p','No matches.','empty'));
      };
      search.addEventListener('input', () => { query = search.value; fill(); });
      fill();
      return;
    }
    if (tab === 'dc') {
      body.append(el('p','Typical ability-check DCs. Use the specific rule when one applies; otherwise the DM chooses the DC.','empty'));
      const table = el('div',null,'dm-screen-list');
      for (const [dc,label] of DC_TABLE) {
        const row = el('div',null,'dm-screen-dc');
        row.append(el('strong',String(dc)),el('span',label));
        row.append(button('Request roll', () => { close(); navigate('rolls', dc); }));
        table.append(row);
      }
      body.append(table,el('p','The shortcut fills the existing roll-request DC field. Choose recipients, check type and visibility before sending.','empty'));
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
    body.append(el('p','Open the existing table controls. No action is sent automatically.','empty'));
    const tools = [['rolls','Request a roll'],['secret','Secret rolls'],['rests','Grant short rest'],['inspiration','Award Inspiration'],
      ['classes','Class abilities'],['grapples','Unarmed manoeuvres'],['npc','NPC generator'],['copy','Duplicate scene'],['recap','Session recap'],['checkpoints','Checkpoints / combat undo'],['conditions','Condition durations'],['hazards','Environmental damage'],['locks','Keys and combinations'],['discoveries','Hidden discoveries'],['puzzles','Puzzle logic'],['legendary','Legendary creatures'],['portable','Campaign import / export'],['pause','Pause/resume gameplay'],['tavern','Tavern activities'],['encounters','Encounter calculator'],['journal','Campaign journal'],['sound','Scene sound'],['combat','Start / end encounter']];
    const list = el('div',null,'dm-screen-tools');
    for (const [key,label] of tools) list.append(button(label,() => { close(); navigate(key); }));
    body.append(list);
  }
  for (const [id,label] of tabs) {
    const node = button(label,() => { if (tab !== id) { tab = id; query = ''; render(); } });
    node.setAttribute('aria-pressed',String(id === tab)); buttons.set(id,node); nav.append(node);
  }
  find('[data-close]').addEventListener('click',() => close(true));
  opener.addEventListener('click',() => {
    if (!allowed) return;
    if (!root.hidden) { close(true); return; }
    root.hidden = false; opener.setAttribute('aria-expanded','true'); render(); find('[data-close]').focus();
  });
  root.addEventListener('keydown',event => { if (event.key === 'Escape') { event.stopPropagation(); close(true); } });
  reset();
  return { reset, update(next, scene) {
    if (next?.role !== 'dm' || next.previewActorId) { reset(); return; }
    allowed = true; view = next; map = scene; opener.hidden = false;
    find('[data-scene]').textContent = (map?.name ?? 'No scene') + ' · DM only';
    renderNotes();
  }};
}
