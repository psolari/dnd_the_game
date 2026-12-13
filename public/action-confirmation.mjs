let dialog;
let pending = false;

export function confirmAction(title, label, message = '') {
  if (pending) return Promise.resolve(false);
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'dialog action-confirmation';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-labelledby', 'confirmation-title');
    dialog.setAttribute('aria-describedby', 'confirmation-message');
    dialog.innerHTML = `<header class="dialog-heading"><h2 id="confirmation-title"></h2></header>
      <p id="confirmation-message"></p>
      <form method="dialog" class="confirmation-actions">
        <button type="submit" class="button ghost" value="cancel" autofocus>Cancel</button>
        <button type="submit" class="button danger" value="confirm"></button>
      </form>`;
    document.body.append(dialog);
  }
  const description = dialog.querySelector('#confirmation-message');
  dialog.querySelector('#confirmation-title').textContent = title;
  dialog.querySelector('[value="confirm"]').textContent = label;
  description.textContent = message;
  description.hidden = !message;
  dialog.returnValue = 'cancel';
  dialog.showModal();
  pending = true;
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      pending = false;
      resolve(dialog.returnValue === 'confirm');
    }, { once: true });
  });
}

export function cancelConfirmation() {
  if (dialog?.open) dialog.close('cancel');
}
