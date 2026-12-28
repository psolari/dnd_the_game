import { helpIcon } from './context-help.mjs';
import { appendReviewControls } from './roll-review-controls.mjs';
// DM-requested rolls use the existing campaign API and dice tray. User-provided
// names and results are written as text, never inserted into markup.
export function createRollRequestPanel(root, { catalog, run, confirmAction }) {
  root.innerHTML = '<div class="section-heading"><h2>Roll requests</h2><span class="section-count" data-count></span></div>'
    + '<details data-dm hidden><summary>Request a roll</summary><form class="roll-request-form">'
    + '<fieldset><legend>Players</legend><div data-recipients></div></fieldset>'
    + '<label class="field"><span>Roll type</span><select name="kind"><option value="skill">Skill check</option>'
    + '<option value="ability">Ability check</option><option value="save">Saving throw</option><option value="dice">Custom dice</option></select></label>'
    + '<label class="field" data-selection><span>Ability / skill</span><select name="selection"></select></label>'
    + '<label class="field" data-notation hidden><span>Dice expression</span><input name="notation" maxlength="100" placeholder="2d6 + 3"></label>'
    + '<label class="field"><span>Roll mode</span><select name="advantage"><option value="normal">Normal</option>'
    + '<option value="advantage">Advantage</option><option value="disadvantage">Disadvantage</option></select></label>'
    + '<label class="field"><span>DC (optional)</span><input name="dc" type="number" min="1" max="40" step="1"></label>'
    + '<label class="roll-request-checkbox"><input type="checkbox" name="privateDc" checked> Keep DC and outcome private</label>'
    + '<label class="roll-request-checkbox" data-group-check><input type="checkbox" name="groupCheck"> Calculate group ability check (half or more succeed)</label>'
    + '<span data-group-help>' + helpIcon('group checks', 'Select at least two players and enter a DC to calculate a collective outcome.') + '</span>'
    + '<label class="field"><span>Result visibility</span><select name="secretResult"><option value="shared">DM and rolling player</option><option value="blind">DM only (blind roll)</option></select></label>'
    + helpIcon('roll requests', 'Other players never receive private requested results. Custom dice use normal rolls.')
    + '<button class="button compact" type="submit">Send request</button><p class="form-feedback" data-form-feedback role="status"></p></form></details>'
    + '<div data-requests class="roll-request-list" aria-live="polite"></div>'
    + '<details data-request-history hidden><summary>Roll request history <span class="section-count" data-history-count></span></summary>'
    + '<div data-history-list class="roll-request-list"></div></details>';

  const find = selector => root.querySelector(selector);
  const dmControls = find('[data-dm]');
  const form = find('form');
  const input = name => form.elements.namedItem(name);
  const recipients = find('[data-recipients]');
  const list = find('[data-requests]');
  const history = find('[data-request-history]');
  const historyList = find('[data-history-list]');
  const historyCount = find('[data-history-count]');
  let recipientSnapshot = null;
  let optionSnapshot = null;
  let listSnapshot = null;
  let previousRole = null;
  let sending = false;
  const busy = new Set();

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function updateFields() {
    const kind = input('kind').value;
    const custom = kind === 'dice';
    const choices = (kind === 'skill' ? catalog.skills : catalog.abilities) ?? [];
    const signature = JSON.stringify([kind, choices.map(entry => [entry.id, entry.name])]);
    if (signature !== optionSnapshot) {
      const previous = input('selection').value;
      input('selection').replaceChildren(...choices.map(entry => {
        const option = el('option', entry.name);
        option.value = entry.id;
        return option;
      }));
      if (choices.some(entry => entry.id === previous)) input('selection').value = previous;
      optionSnapshot = signature;
    }
    find('[data-selection]').hidden = custom;
    input('selection').disabled = custom;
    find('[data-notation]').hidden = !custom;
    input('notation').disabled = !custom;
    input('notation').required = custom;
    if (custom) input('advantage').value = 'normal';
    input('advantage').disabled = custom;
    const eligible = kind === 'skill' || kind === 'ability';
    find('[data-group-check]').hidden = !eligible;
    find('[data-group-help]').hidden = !eligible;
    input('groupCheck').disabled = !eligible;
    if (!eligible) input('groupCheck').checked = false;
  }

  function updateRecipients(view) {
    const players = (view.actors ?? []).filter(actor => actor.kind === 'player' && actor.playerName)
      .map(actor => [actor.id, actor.name, actor.playerName, view.maps?.find(map => map.id === actor.mapId)?.name]);
    const signature = JSON.stringify(players);
    if (signature === recipientSnapshot) return;
    const checked = new Set([...recipients.querySelectorAll('input:checked')].map(node => node.value));
    recipients.replaceChildren();
    for (const [id, name, playerName, map] of players) {
      const label = el('label', null, 'roll-request-checkbox');
      const checkbox = el('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'actorIds';
      checkbox.value = id;
      checkbox.checked = checked.has(id);
      label.append(checkbox, document.createTextNode(name + ' (' + playerName + ')' + (map ? ' · ' + map : '')));
      recipients.append(label);
    }
    if (!players.length) recipients.append(el('p', 'No active player characters.', 'empty'));
    recipientSnapshot = signature;
  }

  input('kind').addEventListener('change', updateFields);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending) return;
    const actorIds = [...recipients.querySelectorAll('input:checked')].map(node => node.value);
    const feedback = find('[data-form-feedback]');
    if (!actorIds.length) { feedback.textContent = 'Select at least one player.'; return; }
    const kind = input('kind').value;
    const value = input('selection').value;
    const dc = input('dc').value;
    const groupCheck = !input('groupCheck').disabled && input('groupCheck').checked;
    if (groupCheck && (actorIds.length < 2 || dc === '')) { feedback.textContent = 'A group ability check needs at least two characters and a DC.'; return; }
    const payload = { actorIds, kind, advantage: input('advantage').value, privateDc: input('privateDc').checked, secretResult: input('secretResult').value === 'blind', groupCheck,
      ...(dc !== '' ? { dc: Number(dc) } : {}),
      ...(kind === 'dice' ? { notation: input('notation').value } : kind === 'skill' ? { skill: value } : { ability: value }),
    };
    sending = true;
    try {
      if (await run('requestRoll', payload, form)) feedback.textContent = 'Roll request sent.';
    } finally { sending = false; }
  });

  // A batch occupies one history row, so its individual results stay together.
  function requestUnits(requests, isDM) {
    const units = new Map();
    for (const request of requests) {
      const group = isDM ? request.group : null;
      const key = group ? 'group:' + group.id : 'roll:' + request.id;
      if (!units.has(key)) units.set(key, { group, requests: [] });
      units.get(key).requests.push(request);
    }
    return [...units.values()];
  }

  function groupContainer(unit) {
    const group = unit.group;
    const card = el('div', null, 'roll-request-card roll-group-card');
    card.append(el('strong', (group.groupCheck ? 'Group check · ' : 'Group request · ') + unit.requests[0].label));
    card.append(el('p', group.resolved + '/' + group.total + ' rolled'
      + (group.pending ? ' · ' + group.pending + ' pending' : '')
      + (group.cancelled ? ' · ' + group.cancelled + ' cancelled' : ''), 'empty'));
    if (group.groupCheck) {
      card.append(el('p', group.passed + ' successful · ' + group.required + ' needed', 'empty'));
    }
    if (!group.pending) {
      const outcome = group.outcome ? 'Group ' + group.outcome + (group.override ? ' (DM decision)' : ' (automatic)') : 'Awaiting DM decision';
      card.append(el('p', outcome, 'roll-request-result'));
      if (group.sharedOutcome) card.append(el('p', 'Shared with participants: ' + group.sharedOutcome, 'empty'));
      const controls = el('div', null, 'roll-group-actions');
      function action(label, type, payload, confirmation = false) {
        const button = el('button', label, 'button ghost compact');
        button.type = 'button';
        button.dataset.groupId = group.id;
        button.disabled = busy.has(group.id);
        button.addEventListener('click', async () => {
          if (busy.has(group.id)) return;
          busy.add(group.id);
          for (const candidate of root.querySelectorAll('button')) {
            if (candidate.dataset.groupId === group.id) candidate.disabled = true;
          }
          try {
            if (!confirmation || await confirmAction('Share group outcome?', 'Share', 'Only selected participants receive the collective result. Their individual dice and private DCs remain hidden.')) {
              await run(type, { groupId: group.id, ...payload });
            }
          } finally {
            busy.delete(group.id);
            listSnapshot = null;
            for (const candidate of root.querySelectorAll('button')) {
              if (candidate.dataset.groupId === group.id) candidate.disabled = false;
            }
          }
        });
        controls.append(button);
      }
      action('Set success', 'adjudicateGroupRoll', { outcome: 'success' });
      action('Set failure', 'adjudicateGroupRoll', { outcome: 'failure' });
      if (group.override) action(group.automatic ? 'Use automatic result' : 'Clear decision', 'adjudicateGroupRoll', { outcome: 'automatic' });
      if (group.outcome && group.sharedOutcome !== group.outcome) action('Share outcome', 'shareGroupRoll', {}, true);
      card.append(controls);
    }
    const members = el('div', null, 'roll-group-members');
    card.append(members);
    return { card, members };
  }

  function renderList(requests, isDM) {
    const units = requestUnits(requests, isDM);
    const active = units.filter(unit => unit.requests.some(request => request.status === 'pending'));
    const recent = units.filter(unit => unit.requests.every(request => request.status !== 'pending')).slice(-(isDM ? 12 : 5)).reverse();
    const pendingCount = requests.filter(request => request.status === 'pending').length;
    const signature = JSON.stringify([isDM, active, recent]);
    if (signature === listSnapshot) return;
    listSnapshot = signature;
    list.replaceChildren();
    historyList.replaceChildren();
    history.hidden = !isDM;
    historyCount.textContent = recent.length ? recent.length + ' recent' : '';
    find('[data-count]').textContent = pendingCount ? pendingCount + ' pending' : '';
    if (isDM && !active.length) list.append(el('p', 'No pending roll requests.', 'empty'));
    if (isDM && !recent.length) historyList.append(el('p', 'No completed or cancelled requests.', 'empty'));
    if (!isDM && !active.length && !recent.length) list.append(el('p', 'No roll requests.', 'empty'));
    for (const unit of [...active, ...recent]) {
      const target = isDM && unit.requests.every(request => request.status !== 'pending') ? historyList : list;
      let destination = target;
      if (unit.group) {
        const { card, members } = groupContainer(unit);
        target.append(card);
        destination = members;
      }
      for (const request of unit.requests) {
        const card = el('div', null, 'roll-request-card');
        card.append(el('strong', (isDM ? request.actorName + ' · ' : '') + request.label));
        const mode = request.advantage === 'advantage' ? 'Advantage'
          : request.advantage === 'disadvantage' ? 'Disadvantage' : 'Normal';
        card.append(el('p', mode + (request.dc != null ? ' · DC ' + request.dc : ''), 'empty'));
        if (!isDM && request.groupRequest) card.append(el('p', request.groupOutcome ? 'Group outcome: ' + request.groupOutcome : 'Part of a group request', 'empty'));
        if (request.secretResult) card.append(el('p', request.resultRevealed ? 'Blind result revealed to rolling player.' : 'Blind roll · DM only', 'empty'));
        if (request.status === 'resolved') {
          const result = request.result;
          if (result) {
            const outcome = result.passed === undefined ? '' : result.passed ? ' · Success' : ' · Failure';
            card.append(el('p', 'Result: ' + result.total + outcome, 'roll-request-result'));
          } else {
            card.append(el('p', 'Rolled. Waiting for the DM to share the result.', 'empty'));
          }
          if (isDM && request.secretResult && !request.resultRevealed) {
            const button = el('button', 'Reveal to rolling player', 'button ghost compact');
            button.type = 'button';
            button.dataset.requestId = request.id;
            button.disabled = busy.has(request.id);
            button.addEventListener('click', async () => {
              if (busy.has(request.id)) return;
              busy.add(request.id);
              button.disabled = true;
              try {
                if (await confirmAction('Reveal blind roll?', 'Reveal', 'The original rolling player will receive the recorded result. Private DCs stay hidden.')) {
                  await run('revealRequestedRoll', { requestId: request.id });
                }
              } finally {
                busy.delete(request.id);
                button.disabled = false;
                listSnapshot = null;
                for (const candidate of root.querySelectorAll('button')) {
                  if (candidate.dataset.requestId === request.id) candidate.disabled = false;
                }
              }
            });
            card.append(button);
          }
        } else if (request.status === 'cancelled') {
          card.append(el('p', 'Cancelled by the DM.', 'empty'));
        } else {
          if (!request.available) card.append(el('p', 'Character is not currently in play.', 'empty'));
          function action(label, type, payload = {}, disabled = false) {
            const button = el('button', label, 'button compact ghost');
            button.type = 'button';
            button.dataset.requestId = request.id;
            button.dataset.reviewDisabled = disabled ? 'true' : 'false';
            button.disabled = disabled || busy.has(request.id);
            button.addEventListener('click', async () => {
              if (disabled || busy.has(request.id)) return;
              busy.add(request.id);
              function refresh() {
                for (const candidate of root.querySelectorAll('button')) {
                  if (candidate.dataset.requestId === request.id) candidate.disabled = candidate.dataset.reviewDisabled === 'true' || busy.has(request.id);
                }
              }
              refresh();
              try {
                if (payload.decision === 'reroll' && !await confirmAction('Spend Heroic Inspiration?', 'Reroll die', 'The replacement die must be used, even if it is worse.')) return;
                await run(type, { requestId: request.id, ...payload });
              } finally { busy.delete(request.id); refresh(); }
            });
            card.append(button);
          }
          if (request.review) {
            if (isDM || request.available) appendReviewControls(card, request.review, isDM,
              (label, payload, disabled) => action(label, 'decideRequestedRoll', payload, disabled));
            if (isDM) action('Cancel request', 'cancelRollRequest');
          } else if (isDM) action('Cancel request', 'cancelRollRequest');
          else if (request.available) {
            action('Roll now', 'answerRollRequest', request.canReview ? { reviewInspiration: true } : {});
            if (request.canReview) action('Roll without review', 'answerRollRequest');
          }
        }
        destination.append(card);
      }
    }
  }

  return {
    update(view) {
      const role = view?.previewActorId ? null : view?.role ?? null;
      const isDM = role === 'dm';
      const requests = role ? view.rollRequests ?? [] : [];
      if (previousRole !== role) {
        form.reset();
        dmControls.open = false;
        history.open = false;
        find('[data-form-feedback]').textContent = '';
        recipients.replaceChildren();
        recipientSnapshot = optionSnapshot = listSnapshot = null;
        previousRole = role;
      }
      root.hidden = !role || (!isDM && !requests.length);
      dmControls.hidden = !isDM;
      if (isDM) { updateRecipients(view); updateFields(); }
      renderList(requests, isDM);
    },
  };
}
