const untouched = 'script, style, svg, template, textarea, select, [contenteditable]:not([contenteditable="false"]), .visually-hidden';

export function scrambleText(text) {
  return text.replace(/(?:\p{L}\p{M}*){3,}/gu, word => {
    const letters = word.match(/\p{L}\p{M}*/gu);
    const middle = letters.splice(1, Math.max(2, letters.length - 2));
    return letters[0] + middle.reverse().join('') + (letters[1] ?? '');
  });
}

export function createDrunkText(body) {
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') decorateText(record.target);
      else for (const node of record.addedNodes) decorate(node);
    }
  });

  function decorateText(text) {
    const parent = text.parentElement;
    if (!parent || !body.contains(parent) || parent.closest(untouched) || !text.data.trim()) return;
    if (parent.hasAttribute('data-drunk-echo')) {
      parent.dataset.drunkEcho = scrambleText(text.data);
      return;
    }
    // Keep the real text in place for selection, editing logic and accessible names.
    const ink = document.createElement('span');
    ink.dataset.drunkEcho = scrambleText(text.data);
    text.replaceWith(ink);
    ink.append(text);
  }

  function decorate(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      decorateText(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || !body.contains(root) || root.closest(untouched)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node => {
      if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
      return node.matches(untouched) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
    });
    const text = [];
    while (walker.nextNode()) text.push(walker.currentNode);
    for (const node of text) decorateText(node);
  }

  return active => {
    if (body.hasAttribute('data-drunk-text') === active) return;
    body.toggleAttribute('data-drunk-text', active);
    if (active) {
      decorate(body);
      observer.observe(body, { childList: true, characterData: true, subtree: true });
    } else {
      observer.disconnect();
      for (const ink of body.querySelectorAll('[data-drunk-echo]')) ink.replaceWith(...ink.childNodes);
    }
  };
}
