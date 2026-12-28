const selector = 'button[data-context-help]';
const installed = new WeakSet();
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

export function helpIcon(label, text) {
  return `<button type="button" class="context-help" data-context-help="${escape(text)}"
    aria-label="About ${escape(label)}" aria-expanded="false"><span aria-hidden="true">i</span></button>`;
}

export function helpControl(label, text) {
  const template = document.createElement('template');
  template.innerHTML = helpIcon(label, text);
  return template.content.firstElementChild;
}

export function installContextHelp(doc) {
  if (installed.has(doc)) return;
  installed.add(doc);
  const win = doc.defaultView;
  const tip = doc.createElement('div');
  tip.id = 'context-help-tooltip';
  tip.className = 'context-help-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.setAttribute('popover', 'manual');
  let active, pinned = false, closeTimer;
  const observer = new win.MutationObserver(position);

  function cancelClose() { win.clearTimeout(closeTimer); }

  function close() {
    cancelClose();
    if (!active) return;
    active.removeAttribute('aria-describedby');
    active.setAttribute('aria-expanded', 'false');
    tip.remove();
    observer.disconnect();
    active = undefined;
    pinned = false;
  }

  function position() {
    if (!active) return;
    if (!active.isConnected || active.ownerDocument !== doc || !active.getClientRects().length) {
      close();
      return;
    }
    const { left, bottom, top } = active.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = tip;
    const below = bottom + 7;
    tip.style.left = Math.max(8, Math.min(left, win.innerWidth - offsetWidth - 8)) + 'px';
    tip.style.top = Math.max(8, below + offsetHeight <= win.innerHeight - 8 ? below : top - offsetHeight - 7) + 'px';
  }

  function show(button) {
    cancelClose();
    if (active === button) return;
    close();
    active = button;
    tip.textContent = button.dataset.contextHelp;
    (button.closest('dialog[open]') ?? doc.body).append(tip);
    tip.showPopover?.();
    button.setAttribute('aria-describedby', tip.id);
    button.setAttribute('aria-expanded', 'true');
    observer.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open'] });
    position();
  }

  function maybeClose() {
    cancelClose();
    if (!pinned) closeTimer = win.setTimeout(() => {
      if (active && !pinned && doc.activeElement !== active && !tip.matches(':hover') && !active.matches(':hover')) close();
    }, 140);
  }

  doc.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    if (tip.contains(event.target)) return cancelClose();
    const button = event.target.closest(selector);
    if (button && !pinned) show(button);
  });
  doc.addEventListener('pointerout', event => {
    const origin = active?.contains(event.target) || tip.contains(event.target);
    if (origin && !active?.contains(event.relatedTarget) && !tip.contains(event.relatedTarget)) maybeClose();
  });
  doc.addEventListener('focusin', event => {
    const button = event.target.closest(selector);
    if (button && !pinned) show(button);
  });
  doc.addEventListener('focusout', event => { if (event.target === active) maybeClose(); });
  doc.addEventListener('click', event => {
    const button = event.target.closest(selector);
    if (!button) {
      if (!tip.contains(event.target)) close();
      return;
    }
    if (button === active && pinned) return close();
    show(button);
    pinned = true;
  });
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }, true);
  doc.addEventListener('scroll', position, true);
  win.addEventListener('resize', position);
  win.addEventListener('pagehide', close);
}
