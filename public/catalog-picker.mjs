const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
const title = value => String(value ?? '').replace(/-/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
const searchKey = value => value.normalize('NFKD').toLowerCase().replace(/[\p{M}'’]/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const creatureLabels = {
  aberration: 'Aberrations', beast: 'Beasts', celestial: 'Celestials', construct: 'Constructs', dragon: 'Dragons',
  elemental: 'Elementals', fey: 'Fey', fiend: 'Fiends', giant: 'Giants', humanoid: 'Humanoids',
  monstrosity: 'Monstrosities', ooze: 'Oozes', plant: 'Plants', undead: 'Undead',
  'swarm of tiny beasts': 'Beasts', 'swarm of tiny undead': 'Undead',
};
export const creatureCategory = creature => creatureLabels[creature.creatureType] ?? 'Other creatures';

const equipmentLabels = {
  simple: 'Weapons', martial: 'Weapons', weapons: 'Weapons', ammunition: 'Ammunition',
  light: 'Armor & shields', medium: 'Armor & shields', heavy: 'Armor & shields', shield: 'Armor & shields', armor: 'Armor & shields', none: 'Armor & shields',
  'artisans-tools': 'Tools', 'other-tools': 'Tools', 'musical-instruments': 'Instruments & games', 'gaming-sets': 'Instruments & games',
  'arcane-foci': 'Spellcasting foci', 'druidic-foci': 'Spellcasting foci', food: 'Food & drink',
  potion: 'Potions', potions: 'Potions', staffs: 'Staffs & wands', staves: 'Staffs & wands', wands: 'Staffs & wands',
};
export const equipmentCategory = item => equipmentLabels[item.category ?? item.group] ?? (title(item.category) || 'Other equipment');

export function catalogField(label, name, entries, { category, value, blank, fieldClass = 'field' } = {}) {
  const groups = new Map();
  for (const entry of entries) {
    const group = category(entry);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(entry);
  }
  const option = (id, text, note) => `<option value="${escape(id)}"${String(value ?? '') === String(id) ? ' selected' : ''}${note ? ` data-note="${escape(note)}"` : ''}>${escape(text)}</option>`;
  return `<catalog-picker class="${fieldClass}"><span>${escape(label)}</span><select name="${escape(name)}" aria-label="${escape(label)}">
    ${blank ? option('', blank) : ''}${[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([group, items]) =>
      `<optgroup label="${escape(group)}">${items.sort((a, b) => a.name.localeCompare(b.name)).map(entry =>
        option(entry.id, entry.name, [entry.homebrew ? 'Homebrew' : '', entry.note].filter(Boolean).join(' · '))).join('')}</optgroup>`).join('')}
    </select></catalog-picker>`;
}

let nextPicker = 0;
if (globalThis.customElements) customElements.define('catalog-picker', class extends HTMLElement {
  connectedCallback() {
    queueMicrotask(() => {
      if (this.isConnected && !this.trigger && HTMLElement.prototype.showPopover) this.initialize();
    });
  }

  disconnectedCallback() {
    this.openListeners?.abort();
  }

  focus(options) {
    (this.trigger ?? this.querySelector('select'))?.focus(options);
  }

  initialize() {
    const select = this.querySelector('select');
    const label = select.getAttribute('aria-label');
    const focused = document.activeElement === select;
    const groups = [...select.querySelectorAll('optgroup')];
    const options = groups.flatMap(group => [...group.children].map(entry => ({ entry, group: group.label })));
    const blank = select.querySelector(':scope > option');
    const id = `catalog-menu-${++nextPicker}`;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'catalog-trigger';
    trigger.dataset.catalogTrigger = select.name;
    trigger.setAttribute('aria-label', label);
    trigger.setAttribute('aria-controls', id);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span></span><i aria-hidden="true"></i>';
    this.trigger = trigger;
    const updateCaption = () => {
      const selected = select.selectedOptions[0];
      const caption = selected?.textContent ?? 'Choose an option';
      trigger.firstElementChild.textContent = caption;
      trigger.setAttribute('aria-description', caption);
    };
    updateCaption();
    select.hidden = true;
    select.insertAdjacentElement('afterend', trigger);
    const panel = document.createElement('section');
    panel.className = 'catalog-popover';
    panel.id = id;
    panel.setAttribute('popover', 'auto');
    panel.setAttribute('aria-label', label);
    trigger.setAttribute('popovertarget', id);
    panel.innerHTML = `<div class="catalog-search-row"><input type="search" placeholder="Search…" aria-label="Search ${escape(label.toLowerCase())}">
      ${blank ? `<button type="button" class="catalog-reset">${escape(blank.textContent)}</button>` : ''}</div>
      <div class="catalog-columns"><div class="catalog-categories" role="group" aria-label="Categories"></div>
      <div class="catalog-options" role="group" aria-label="Options"></div></div>`;
    this.append(panel);
    const search = panel.querySelector('input');
    const categories = panel.querySelector('.catalog-categories');
    const results = panel.querySelector('.catalog-options');
    const categoryButtons = groups.map(group => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'catalog-category';
      button.textContent = group.label;
      button.dataset.category = group.label;
      return button;
    });
    categories.replaceChildren(...categoryButtons);
    let active;

    function renderOptions() {
      const terms = searchKey(search.value).split(' ').filter(Boolean);
      categories.hidden = terms.length > 0;
      for (const button of categoryButtons) button.setAttribute('aria-pressed', String(button.dataset.category === active));
      const matches = options.filter(({ entry, group }) => {
        if (!terms.length) return group === active;
        const searchable = searchKey(`${entry.textContent} ${group} ${entry.dataset.note ?? ''}`);
        return terms.every(term => searchable.includes(term));
      });
      results.replaceChildren(...matches.map(({ entry, group }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'catalog-option';
        button.dataset.value = entry.value;
        button.setAttribute('aria-pressed', String(entry.selected));
        button.textContent = entry.textContent;
        const context = [terms.length ? group : '', entry.dataset.note].filter(Boolean).join(' · ');
        if (context) {
          const meta = document.createElement('small');
          meta.textContent = context;
          button.append(meta);
        }
        return button;
      }));
      if (!matches.length) {
        const empty = document.createElement('p');
        empty.textContent = 'No matches';
        results.append(empty);
      }
      results.scrollTop = 0;
    }

    function activate(button) {
      if (button && active !== button.dataset.category) {
        active = button.dataset.category;
        renderOptions();
      }
    }

    function position() {
      const rect = trigger.getBoundingClientRect();
      const width = Math.min(465, window.innerWidth - 16);
      const below = window.innerHeight - rect.bottom - 14;
      const above = rect.top - 14;
      const opensAbove = below < 285 && above > below;
      panel.style.setProperty('--catalog-height', `${Math.max(120, Math.min(385, opensAbove ? above : below))}px`);
      panel.style.width = `${width}px`;
      panel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
      panel.style.top = opensAbove ? 'auto' : `${rect.bottom + 6}px`;
      panel.style.bottom = opensAbove ? `${window.innerHeight - rect.top + 6}px` : 'auto';
    }

    function choose(value) {
      panel.hidePopover();
      trigger.focus({ preventScroll: true });
      if (select.value === value) return;
      select.value = value;
      updateCaption();
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    trigger.addEventListener('click', event => {
      event.preventDefault();
      if (panel.matches(':popover-open')) return panel.hidePopover();
      search.value = '';
      active = select.selectedOptions[0]?.closest('optgroup')?.label ?? groups[0]?.label;
      updateCaption();
      renderOptions();
      position();
      panel.showPopover({ source: trigger });
      if (event.pointerType !== 'touch') search.focus({ preventScroll: true });
    });
    trigger.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown') return;
      event.preventDefault();
      if (!panel.matches(':popover-open')) trigger.click();
      else search.focus();
    });
    panel.addEventListener('toggle', () => {
      const open = panel.matches(':popover-open');
      trigger.setAttribute('aria-expanded', String(open));
      this.openListeners?.abort();
      if (!open) return;
      this.openListeners = new AbortController();
      const { signal } = this.openListeners;
      window.addEventListener('resize', position, { signal });
      window.addEventListener('scroll', event => { if (!panel.contains(event.target)) position(); }, { signal, capture: true });
    });
    this.addEventListener('focusout', event => {
      if (panel.matches(':popover-open') && event.relatedTarget && !this.contains(event.relatedTarget)) panel.hidePopover();
    });
    search.addEventListener('input', renderOptions);
    categories.addEventListener('pointerover', event => {
      if (event.pointerType === 'mouse') activate(event.target.closest('[data-category]'));
    });
    panel.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.category) activate(button);
      else choose(button.dataset.value ?? '');
    });
    panel.addEventListener('keydown', event => {
      const { key, target } = event;
      if (key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        panel.hidePopover();
        trigger.focus();
      }
      if (key === 'Enter' && target === search) {
        event.preventDefault();
        results.querySelector('button')?.click();
      }
      if (key === 'ArrowRight' && categories.contains(target)) {
        event.preventDefault();
        activate(target);
        results.querySelector('button')?.focus();
      }
      if (key === 'ArrowLeft' && results.contains(target) && !categories.hidden) {
        event.preventDefault();
        categoryButtons.find(button => button.dataset.category === active)?.focus();
      }
      if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
      const buttons = categories.contains(target) ? categoryButtons : [...results.querySelectorAll('button')];
      if (!buttons.length) return;
      event.preventDefault();
      const index = buttons.indexOf(target);
      buttons[Math.max(0, Math.min(buttons.length - 1, index + (key === 'ArrowDown' ? 1 : -1)))].focus();
    });
    if (focused) trigger.focus({ preventScroll: true });
  }
});
