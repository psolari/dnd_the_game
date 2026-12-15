// Server projection, not the UI, protects secret data.
export function createSecretRollPanel(root, { run, confirmAction }) {
  const toggle = root.querySelector('input');
  const history = root.querySelector('[data-secret-history]');
  const list = root.querySelector('[data-secret-list]');
  const count = root.querySelector('[data-secret-count]');
  let snapshot = null;
  const busy = new Set();
  return {
    enabled() { return !root.hidden && toggle.checked; },
    update(view) {
      const allowed = view?.role === 'dm' && !view.previewActorId;
      root.hidden = !allowed;
      if (!allowed) {
        toggle.checked = false;
        history.open = false;
        list.replaceChildren();
        count.textContent = '';
        snapshot = null;
        return;
      }
      const entries = (view.log ?? []).filter(entry => entry.secretRoll).reverse();
      count.textContent = entries.filter(entry => !entry.secretRoll.revealed).length + ' unrevealed';
      const next = JSON.stringify(entries);
      if (snapshot === next) return;
      snapshot = next;
      list.replaceChildren();
      if (!entries.length) {
        const empty = document.createElement('p');
        empty.className = 'empty';
        empty.textContent = 'No recent secret rolls.';
        list.append(empty);
      }
      for (const entry of entries) {
        const card = document.createElement('div');
        card.className = 'roll-request-card';
        const description = document.createElement('p');
        description.textContent = entry.text;
        card.append(description);
        if (entry.secretRoll.revealed) {
          const status = document.createElement('p');
          status.className = 'empty';
          status.textContent = 'Revealed to all players.';
          card.append(status);
        } else {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'button ghost compact';
          button.textContent = 'Reveal to all players';
          button.disabled = busy.has(entry.id);
          button.addEventListener('click', async () => {
            if (busy.has(entry.id)) return;
            busy.add(entry.id);
            button.disabled = true;
            try {
              if (await confirmAction('Reveal secret roll?', 'Reveal', 'All players will see the recorded roll, including its label and any DC or outcome.')) {
                await run('revealSecretRoll', { entryId: entry.id });
              }
            } finally {
              busy.delete(entry.id);
              button.disabled = false;
              snapshot = null;
              // A subsequent state update may have rendered while this request was busy.
              for (const candidate of list.querySelectorAll('button')) {
                if (candidate.dataset.entryId === entry.id) candidate.disabled = false;
              }
            }
          });
          button.dataset.entryId = entry.id;
          card.append(button);
        }
        list.append(card);
      }
    },
  };
}
