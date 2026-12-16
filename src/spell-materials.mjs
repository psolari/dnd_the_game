import { customItemKey, formatCustomItem, parseCustomItem } from '../public/inventory-weight.mjs';

const focusClasses = {
  'arcane-foci': ['sorcerer', 'warlock', 'wizard'],
  'druidic-foci': ['druid', 'ranger'],
  'musical-instruments': ['bard'],
  'holy-symbols': ['cleric', 'paladin'],
};
const copperPerCoin = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };

export function prepareSpellMaterials(actor, requirement, items) {
  if (!requirement) return;
  const { name, quantity, costGp, consumed } = requirement;
  const inventory = actor.inventory ?? [];
  const classes = new Set([actor.classId, ...(actor.classLevels ?? []).map(entry => entry.classId)]);
  const canSubstitute = !costGp && !consumed && quantity === 1;
  if (canSubstitute && inventory.some(id => id === 'component-pouch'
    || focusClasses[items.get(id)?.category]?.some(classId => classes.has(classId)))) return;

  const key = customItemKey(name);
  const equipped = [actor.weaponId, actor.shieldId, actor.armorId, actor.light?.itemId, ...(actor.attunements ?? [])];
  const reserved = new Set(consumed ? equipped.filter(Boolean) : []);
  const catalog = [];
  const custom = [];
  let remaining = quantity;
  for (let index = 0; key && remaining && index < inventory.length; index++) {
    const id = inventory[index];
    const item = items.get(id);
    const price = (item?.cost?.quantity ?? 0) * (copperPerCoin[item?.cost?.unit] ?? 0);
    if (!item || customItemKey(item.name) !== key || price < costGp * 100 || reserved.delete(id)) continue;
    catalog.push(index);
    remaining--;
  }
  for (const [index, entry] of (actor.customItems ?? []).entries()) {
    if (!key || !remaining) break;
    const item = parseCustomItem(entry);
    if (customItemKey(item.name) !== key) continue;
    // The named custom inventory entry represents a component of the value declared in the spell.
    const used = Math.min(remaining, item.quantity);
    custom.push({ index, replacement: used < item.quantity ? formatCustomItem(item.name, item.quantity - used) : undefined });
    remaining -= used;
  }
  if (remaining) throw new Error(name
    ? `Missing material component: ${quantity} × ${name}${costGp ? ` (worth ${costGp} gp each)` : ''}.`
    : 'This spell requires a component pouch or a suitable spellcasting focus.');
  if (consumed) return { catalog, custom };
}

export function consumeSpellMaterials(actor, plan) {
  if (!plan) return;
  for (const index of plan.catalog.toReversed()) {
    const [id] = actor.inventory.splice(index, 1);
    if (actor.inventory.includes(id)) continue;
    if (actor.itemUses) delete actor.itemUses[id];
    if (actor.lightReserves) delete actor.lightReserves[id];
  }
  for (const { index, replacement } of plan.custom.toReversed()) {
    if (replacement) actor.customItems[index] = replacement;
    else actor.customItems.splice(index, 1);
  }
  if (plan.custom.length && actor.customItemWeights) {
    const names = new Set(actor.customItems.map(entry => customItemKey(parseCustomItem(entry).name)));
    actor.customItemWeights = Object.fromEntries(Object.entries(actor.customItemWeights).filter(([name]) => names.has(name)));
  }
}
